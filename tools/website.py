"""Build the browser-only edition from the same client and room referee as the HTML."""
from pathlib import Path
import gzip, json, shutil

def publish(root,modules,html):
    target=root/'.site'
    public=root/'public'
    dist=target/'dist'
    assets=dist/'assets'
    write_site(public,modules,html,assets)

def write_site(public,modules,html,assets,*,local_only=False):
    root,dist=public.parent,assets.parent
    assets.mkdir(parents=True,exist_ok=True)
    files={}
    def save(name,text):
        if local_only and name in ('vendor/peerjs.min.js','vendor/LICENSE-peerjs.txt'):return
        path=dist/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(text,encoding='utf-8',newline='\n')
        files[name]=path.stat().st_size
    def read(p):return p.read_text(encoding='utf-8-sig')
    def substitute(source,old,new):
        if source.count(old)!=1:raise ValueError('Drift: '+old)
        return source.replace(old,new)
    # Expose only browser modules and game media. No launcher, SSH, logs or server files.
    modules['sound.mjs']=read(public/'sound.mjs')
    render=read(public/'render.mjs')
    # Retain the shared renderer cache, per-map omissions and resource ownership.
    # Only the transport of compressed GLBs differs in the static edition.
    hosted=""" async function loadHosted(loader,file,retry=false){
  const suffix=retry?'?retry':''
  if(!file.endsWith('.glb'))return loader.loadAsync('assets/'+file+suffix)
  const response=await fetch('assets/'+file+'.bin'+suffix)
  if(!response.ok)throw Error('Model '+file+' '+response.status)
  const source=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return loader.parseAsync(source,'')
 }
"""
    if local_only:
        import base64
        # The guest build brings its own browser module for compressed media.
        hosted=''
        prefix="import {loadHosted} from './guest-media.mjs'\n"
        render=prefix+render
        modules['base-stage.mjs']=prefix+modules['base-stage.mjs']
        modules['guest-media.mjs']=read(root/'tools/guest-media.mjs')
        sound="import {mediaBytes} from './guest-media.mjs'\n"+modules['sound.mjs']
        sound=substitute(sound,"""  const res=await fetch('assets/'+(field?'field/':'')+key+'.wav',{cache:i?'reload':'default'})
  if(!res.ok)throw Error('audio '+key)
  const clip=await context.decodeAudioData(await res.arrayBuffer())""",
          "  const clip=await context.decodeAudioData(await mediaBytes('sound',(field?'field/':'')+key,i))")
        sound=substitute(sound,"function playScore(){","let scoreURL,scoreTask,attempt=0\nfunction playScore(){")
        sound=substitute(sound," if(!track){",""" if(!scoreURL){
  if(!scoreTask)scoreTask=mediaBytes('music','base',attempt++).then(data=>{
   scoreURL=URL.createObjectURL(new Blob([data],{type:'audio/mpeg'}))
   scoreTask=null
   playScore()
  }).catch(()=>{
   scoreTask=null
   if(attempt<3&&atBase)retryMusic=setTimeout(()=>{retryMusic=0;playScore()},1400)
  })
  return
 }
 if(!track){""")
        modules['sound.mjs']=substitute(sound,"window.f07Asset?.('base.mp3')||'assets/base.mp3'","scoreURL")
    render=substitute(render," async function fetchAsset(loader,file){",hosted+" async function fetchAsset(loader,file){")
    render=substitute(render,"loader.loadAsync('assets/'+file)","loadHosted(loader,file)")
    render=substitute(render,"loader.loadAsync('assets/'+file+'?retry')","loadHosted(loader,file,true)")
    modules['render.mjs']=render
    bay=substitute(modules['base-stage.mjs'],' async function load(file){',hosted+' async function load(file){')
    modules['base-stage.mjs']=substitute(bay,'loader.loadAsync(fromAsset(file))','loadHosted(loader,file)')
    game=modules['game.mjs']
    game=substitute(game,"icon='→'","icon=''").replace("true,'→'","true").replace("false,'↗'","false").replace("true,'▷'","true")
    game=substitute(game,"function progress(n){","""function progress(n){
 const stage=n
 n=n<=.12?n*.65:n<=.41?.078+.728*(n-.12)/.29:.806+.194*(n-.41)/.59""")
    game=game.replace("textContent=n<.12?", "textContent=stage<.12?").replace(":n<.41?L(",":stage<.41?L(").replace(":n<.7?L(",":stage<.7?L(")
    home=modules['operations.mjs'].replace('创建或加入即通过公共信令建立直连，对方可能看到你的网络地址。','开房后点击房间码分享链接。直连时对方可能看到你的网络地址。')
    modules['operations.mjs']=home.replace('Rooms use public signaling. Peers may see your IP address.','Click the room code to share a link. Peers may see your IP address.')
    modules['game.mjs']=game
    for name,code in modules.items():
        save(name.replace('.mjs','.js'),code.replace(".mjs'",".js'").replace('.mjs"','.js"'))
    for name in ('design.css','customize.css'):
        save(name,read(public/name))
    save('web.css',read(root/'tools'/'web.css'))
    save('LICENSE.txt',read(root/'LICENSE'))
    for p in (public/'vendor').glob('LICENSE-*'):
        save('vendor/'+p.name+'.txt',read(p))
    save('vendor/peerjs.min.js',read(public/'vendor'/'peerjs.min.js').split('//# sourceMappingURL')[0])
    count=0
    for path in sorted((public/'assets').rglob('*')):
        if path.suffix not in ('.png','.jpg','.wav','.mp3','.glb'):continue
        if local_only and path.suffix in ('.glb','.wav','.mp3'):
            group={'.glb':'mesh','.wav':'sound','.mp3':'music'}[path.suffix]
            stem=path.relative_to(public/'assets').with_suffix('').as_posix()
            name=f'assets/{group}/{stem}.js'
            if name in files:raise ValueError('Duplicate media asset '+name)
            raw=path.read_bytes()
            packed=gzip.compress(raw,compresslevel=6,mtime=0) if path.suffix!='.mp3' else raw
            compress=len(packed)<len(raw)
            payload=base64.b64encode(packed if compress else raw).decode('ascii')
            save(name,'export const gzip='+json.dumps(compress)+'\nexport default "'+payload+'"\n')
            count+=1
            continue
        out=assets/path.relative_to(public/'assets')
        out.parent.mkdir(parents=True,exist_ok=True)
        if path.suffix=='.glb':
            with path.open('rb') as raw,open(str(out)+'.bin','wb') as packed:
                with gzip.GzipFile(mode='wb',fileobj=packed,compresslevel=6,mtime=0) as stream:
                    shutil.copyfileobj(raw,stream)
        else:shutil.copyfile(path,out)
        media=Path(str(out)+'.bin') if path.suffix=='.glb' else out
        files[media.relative_to(dist).as_posix()]=media.stat().st_size
        count+=1
    html=html.replace('<html lang=', '<html data-foundry-web lang=')
    html=html.replace('熔铸 07 · YANFA','熔铸 07 · Foundry 07 | 多人在线射击')
    html=html.replace('</head>','''<meta name="referrer" content="no-referrer">
<meta name="description" content="十二人铸造厂、四人教学楼与跨海列车双人对决。支持桌面浏览器键鼠操作与链接邀请。">
<link rel="stylesheet" href="web.css"><script defer src="vendor/peerjs.min.js"></script></head>''')
    html=html.replace('<span id="loadStep" role="status">准备客户端</span>', '''<span id="loadStep" aria-live="polite">正在连接…</span>
<p id="loadNote">建议使用电脑浏览器和键鼠。</p>''')
    html=html.replace("const gl=url.searchParams.has('gl')","""const gl=url.searchParams.has('gl')
 if(en){
  q('#loadStep').textContent='Connecting…'
  q('#loadNote').textContent='Use a desktop browser with a keyboard and mouse.'
 }""")
    html=html.replace('},24000)','},90000)').replace("await import('/game.mjs')","""if(matchMedia('(pointer:coarse) and (hover:none)').matches){
   q('#loadStep').textContent=en?'Keyboard and mouse required':'需要键盘和鼠标'
   q('#loadNote').textContent=en?'Open this link in Chrome or Edge on your computer.':'请在电脑上使用 Chrome 或 Edge 打开此链接。'
   clearTimeout(check)
  }else await import('/game.js')""")
    if local_only:
        html=substitute(html,'<script defer src="vendor/peerjs.min.js"></script>','')
        html=html.replace('"/vendor/','"./vendor/').replace("import('/game.js')","import('./game.js')")
        html=html.replace('与链接邀请','与局域网对战').replace('正在连接…','准备客户端').replace('Connecting…','Preparing client')
    save('index.html',html)
    if not local_only:
        (root/'tools'/'web-files.json').write_text(json.dumps(files,sort_keys=True,indent=2)+'\n',encoding='utf8')
    print('Web client',count,'assets',len(modules),'modules',sum(p.stat().st_size for p in dist.rglob('*') if p.is_file()),'bytes')
