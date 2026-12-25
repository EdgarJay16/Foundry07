"""Build a cloud release from the current worktree, without republishing Sites."""
import json, sys, gzip, hashlib, tarfile, os, shutil, re
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base/'tools'))
from PIL import Image
import devcache
out=base.parent/(base.name+'-cloud')
out.mkdir(exist_ok=True)
release=out/'runtime'
release.mkdir(exist_ok=True)
paths=set()
digest=hashlib.sha256()
stamps={}
def file(rel,src):
    dst=release/rel
    dst.parent.mkdir(parents=True,exist_ok=True)
    if not dst.resolve().is_relative_to(release.resolve()) or dst.is_symlink():raise ValueError(rel)
    if isinstance(src,Path):
        if src.is_symlink():raise ValueError(src)
        if not dst.exists() or dst.stat().st_size!=src.stat().st_size or src.read_bytes()!=dst.read_bytes():
            shutil.copyfile(src,dst)
    else:
        data=src.encode('utf8')
        if not dst.exists() or dst.read_bytes()!=data:dst.write_bytes(data)
    with dst.open('rb') as f:
        identity=hashlib.file_digest(f,'sha256').digest()
        digest.update(rel.encode('utf8')+b'\0'+identity)
        if rel.startswith('public/assets/'):stamps[rel[14:]]=identity.hex()[:16]
    paths.add(rel)
def inject(html,before,after):
    assert html.count(before)==1,before
    return html.replace(before,after)
html=(base/'public/index.html').read_text(encoding='utf8')
html=inject(html,'<html lang=', '<html data-dedicated data-compact-textures data-foundry-web lang=')
html=inject(html,'</head>','''<link rel="stylesheet" href="/diagnostics.css">
<meta name="referrer" content="no-referrer"></head>''')
html=inject(html,'},24000)','},90000)')
html=inject(html,"await import('/game.mjs')","""try{(await import('/diagnostics.mjs')).install()}catch{}
  await import('/game.mjs')""")
html=inject(html,'}catch(error){',"}catch(error){\n  window.f07Diagnostics?.fault('boot','game',0)")
file('public/index.html',html)
for name in ('LICENSE','server.mjs','arena-host.mjs','navigation.mjs','package.json','cloud/service.mjs','cloud/schema.mjs','cloud/report.mjs'):
    file(name,base/name)
for name in ('schema.mjs','diagnostics.mjs','diagnostics.css'):
    file('public/'+name,base/'cloud'/name)
for p in sorted((base/'ws').rglob('*')):
    if p.is_file() and (p.suffix in {'.js','.mjs','.json'} or p.name=='LICENSE'):file(p.relative_to(base).as_posix(),p)
for p in sorted((base/'public').rglob('*')):
    if not p.is_file():continue
    if p.suffix not in {'.png','.glb','.wav','.mp3','.jpg','.css','.js','.mjs'} and p.name!='LICENSE-three':continue
    if p.name in {'peerjs.min.js','three.module.min.js','three.webgpu.nodes.min.js','CSMHelper.js','CSM.js','CSMShader.js'}:continue
    rel=p.relative_to(base).as_posix()
    if rel=='public/base-stage.mjs':
        file(rel,inject(p.read_text(encoding='utf8'),"const assetUrl=name=>'assets/'+name","import {assetUrl} from './asset-url.mjs'"))
    elif rel in {'public/render.mjs','public/sound.mjs'}:
        code=p.read_text(encoding='utf8')
        if p.name=='render.mjs':
            code=inject(code,"loader.loadAsync('assets/'+file)","loader.loadAsync(assetUrl(file))")
        else:
            code=inject(code,"'assets/base.mp3'","assetUrl('base.mp3')")
            code=inject(code,"fetch('assets/'+(field?'field/':'')+key+'.wav',","fetch(assetUrl((field?'field/':'')+key+'.wav'),")
        file(rel,"import {assetUrl} from './asset-url.mjs'\n"+code)
    else:file(rel,p)
# Generate a separate, smaller mip source for constrained GPUs. Channels
# carry independent data (including wetness), never premultiply by alpha.
cache=devcache.ROOT/'cloud-textures'
cache.mkdir(exist_ok=True,parents=True)
source_size=packed_size=0
for src in sorted((base/'public/assets').glob('*.png')):
    if not re.fullmatch(r'(?:yard|pane|[cnm][012456])\.png',src.name):continue
    fingerprint=hashlib.sha256(src.read_bytes()).hexdigest()[:16]
    target=cache/f'{src.stem}-box1-{fingerprint}.png'
    if not target.is_file():
        with Image.open(src) as image:
            size=(image.width//2,image.height//2)
            result=Image.merge(image.mode,[c.resize(size,Image.Resampling.BOX) for c in image.split()])
            result.save(target.with_suffix('.tmp'),format='PNG',compress_level=3)
            target.with_suffix('.tmp').replace(target)
    file('public/assets/compact/'+src.name,target)
    source_size+=src.stat().st_size
    packed_size+=target.stat().st_size
print('Compact PBR texture transfer',source_size,'->',packed_size)
# Map switches keep the same cache key for all unmodified models and sounds.
assert len(stamps)>=213 and 'field/roomtone.wav' in stamps
manifest=json.dumps(stamps,sort_keys=True,separators=(',',':'))
file('cloud/files.json',manifest)
file('public/asset-url.mjs',"const tags="+manifest+"\nexport const assetUrl=f=>'assets/'+f+'?v='+tags[f]\n")
for p in sorted((base/'cloud/linux').glob('*')):
    if p.is_file():file('linux/'+p.name,p.read_text(encoding='utf8'))
for ext,n in {'.glb':27,'.wav':140,'.jpg':2,'.png':44}.items():
    assert sum(name.endswith(ext) for name in paths)>=n,ext
version=json.loads((base/'package.json').read_text(encoding='utf8'))['version']
build=('y07-' if '-' in version else 'm07-')+digest.hexdigest()[:12]
file('RELEASE',build+'\n')
for name in sorted(paths):
    if not name.startswith('public/') or not name.endswith(('.js','.mjs','.css','.glb','.wav','.html')):continue
    src=release/name
    gz=release/(name+'.gz')
    assert not gz.is_symlink() and gz.resolve().is_relative_to(release.resolve())
    if not gz.exists() or gz.stat().st_mtime_ns<=src.stat().st_mtime_ns:
        with src.open('rb') as f,gz.open('wb') as outstream,gzip.GzipFile(fileobj=outstream,mode='wb',mtime=0,compresslevel=3) as dest:
            shutil.copyfileobj(f,dest)
    with gzip.open(gz) as inp,src.open('rb') as raw:
        assert hashlib.file_digest(inp,'sha256').digest()==hashlib.file_digest(raw,'sha256').digest()
if '--stage' in sys.argv:
    print('Prepared',build,release)
    raise SystemExit()
assert {'linux/install.sh','linux/renew.sh','linux/server.conf','linux/foundry07.service'}<=paths
# Do not ship duplicate precompressed files. Recreate them on the server.
target=out/'Foundry07-cloud.tar.gz'
with tarfile.open(target.with_suffix('.building'),'w:gz',compresslevel=3) as tar:
    for name in sorted(paths):
        tar.add(release/name,arcname=name,recursive=False)
with tarfile.open(target.with_suffix('.building'),'r:gz') as tar:
    assert set(tar.getnames())==paths
    for member in tar:
        assert member.isfile()
        with tar.extractfile(member) as src,(release/member.name).open('rb') as raw:
            assert hashlib.file_digest(src,'sha256').digest()==hashlib.file_digest(raw,'sha256').digest()
target.with_suffix('.building').replace(target)
with target.open('rb') as f:checksum=hashlib.file_digest(f,'sha256').hexdigest()
(out/'Foundry07-cloud.sha256').write_text(checksum+'  '+target.name+'\n',encoding='ascii')
print(build,target.name,len(paths),'files',target.stat().st_size,'bytes',checksum)
