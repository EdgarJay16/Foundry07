"""Build a standalone file:// client and a local room referee from the game sources."""
import argparse, base64, gzip, json, posixpath, re
from pathlib import Path

base = Path(__file__).resolve().parents[1]
mime = {'.mp3':'audio/mpeg', '.wav':'audio/wav', '.glb':'model/gltf-binary', '.png':'image/png', '.jpg':'image/jpeg'}
style_link = re.compile(r'<link rel="stylesheet" href="([A-Za-z0-9_./-]+\.css)">')

def read(p):
    return p.read_text(encoding='utf-8-sig')

def replace(s, a, b):
    if s.count(a) != 1:
        raise ValueError('source drift: '+a)
    return s.replace(a,b)

def code(name, s, modules):
    def spec(m):
        path=posixpath.normpath(posixpath.join(posixpath.dirname(name),m[3]))
        if path not in modules:
            raise ValueError((name,path))
        return m[1]+m[2]+'f07/'+path+m[2]
    return re.sub(r"""(\bfrom\s*|\bimport\s*(?:\(\s*)?)(["'])(\.\.?/[^"']+)\2""",spec,s)

def simulation(root):
    s=read(root/'server.mjs')
    imports='\n'.join(line.replace('./public/','./') for line in s.splitlines()
                      if line.startswith('import ') and ('./public/' in line or './navigation' in line))
    body=s[s.index('const num='):s.index("io.on('error'")]
    body=replace(body,'setInterval(()=>{','const timer=setInterval(()=>{')
    body=replace(body,"if(m.type==='create'){\n    let code;do{","if(m.type==='create'&&ws.owner){\n    let code;do{")
    # PeerJS must advertise the same code as the single local referee. The
    # Node code allocator also handles other rooms, which don't exist here.
    start=body.index('let code;do{')
    end=body.index('r={code,players:',start)
    if 'isSchoolCode(code)!==school||isTrainCode(code)!==train' not in body[start:end]:
        raise ValueError('source drift: room routing')
    body=body[:start]+'const code=roomCode\n    '+body[end:]
    return imports+"""
function randomBytes(n){
 const a=crypto.getRandomValues(new Uint8Array(n))
 return {toString:()=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')}
}
export function referee(roomCode){
 if(!/^[A-F0-9]{6}$/.test(roomCode)||isSchoolCode(roomCode)!==school||isTrainCode(roomCode)!==train)throw Error('Invalid room code')
 // A peer referee is untrusted for account earnings. It owns only the match.
 const settle=()=>{},beginSeries=()=>{},recordDeath=()=>{},recordActivity=()=>{}
 const creationError=()=>null,reserveGroup=()=>{},reservedElsewhere=()=>false,boardingCount=()=>0,announceRoom=()=>0
 const io={on(_,cb){this.accept=cb}},rooms=new Map(),dt=1/30,speed=1
 // Only the local owner creates the room. Reject any remote reservation.
 rooms.reserve=()=>false
"""+body+"""
 return {accept:io.accept,stop(){clearInterval(timer);rooms.clear()}}
}
"""

def client(s):
    s=replace(s,"new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+arenaPath)",'openRoom(data,notify,L)')
    s=replace(s,"if((dest||dedicated)&&data.event==='frame')","if((dest||dedicated||ws.requiresAck)&&data.event==='frame')")
    s=replace(s,"$('connection').textContent=room?L('已连接','CONNECTED')+'   '+room:L('服务器在线','ONLINE')","badge(L,room)")
    s=replace(s,"if(webPlay&&!dedicated&&$('copy')&&!remoteInvite","if(!dedicated&&$('copy')&&!remoteInvite")
    s=replace(s,"if(sessionStorage.f07&&!linkedRoom){","if(sessionStorage.f07owner==='1')sessionStorage.removeItem('f07')\nif(sessionStorage.f07&&!linkedRoom){")
    s=replace(s,"else notify(L('无法连接到服务器','Server unavailable'))","else notify(ws.reason||L('连接失败，请确认房主在线及房间码','Check host and code'))")
    # On file:// a six-character code, not an origin-relative invite URL, is
    # copied. Cross-map joins now reuse the shared base and device.
    s=replace(s,"let linkedRoom=webPlay?linkTarget(location.href,location.origin):''", """let linkedRoom=webPlay?linkTarget(location.href,location.origin):(/^#join=([A-F0-9]{6})$/i.exec(location.hash)?.[1]?.toUpperCase()||'')
if(!webPlay&&linkedRoom){
 try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
}""")
    s=replace(s,'lobbyHome(L,webPlay&&!friendHome','lobbyHome(L,!friendHome')
    s=replace(s,'webPlay&&!entry.invite&&mapForCode(entry.code)!==arenaName','!entry.invite&&mapForCode(entry.code)!==arenaName')
    s=replace(s,'webPlay&&arenaName!==mapForCode(code)','arenaName!==mapForCode(code)')
    s=replace(s,"'空位将由电脑补齐','Bots fill open seats'","'空位补电脑 · 房主请保持前台','Bots fill seats · Keep host active'")
    return "import {openRoom,badge} from './portable.mjs'\n"+s

def styles(public, html, site=False):
    def inline(m):
        name=m[1]
        if site and name in ('design.css','customize.css'):
            return m[0]
        if '..' in name or name.startswith('/'):
            raise ValueError('unexpected stylesheet '+name)
        return '<style data-style="'+name+'">'+read(public/name)+'</style>'
    return style_link.sub(inline,html).replace('</head>',"""<style>
#connection[data-state="wait"]:before{background:#ffbd5f;box-shadow:none}
#connection[data-state="offline"]:before{background:#e17b65;box-shadow:none}
</style></head>""")

def sources(root, site=False):
    public=root/'public'
    modules={p.name:read(p) for p in public.glob('*.mjs')}
    for p in (public/'vendor').glob('*.js'):
        if p.name not in ['three.module.min.js','three.webgpu.nodes.min.js','peerjs.min.js','CSMHelper.js','CSM.js','CSMShader.js']:
            modules['vendor/'+p.name]=read(p)
    modules['navigation.mjs']=read(root/'navigation.mjs').replace('./public/','./')
    modules['portable-core.mjs']=simulation(root)
    modules['portable.mjs']=read(root/'tools/portable.mjs')
    modules['game.mjs']=replace(client(modules['game.mjs']),"careerPanel(L,dresser,webPlay&&!friendHome,","careerPanel(L,dresser,false,")
    home=replace(modules['operations.mjs'],'点击房间码可复制邀请链接。','创建或加入即通过公共信令建立直连，对方可能看到你的网络地址。')
    modules['operations.mjs']=replace(home,'Click your room code to copy an invitation.','Rooms use public signaling. Peers may see your IP address.')
    html=styles(public, read(public/'index.html'),site)
    if site:
        return modules,html
    # Keep both references to the academy's shared halo usable until all
    # loader calls (including retries) have completed. Rack and audio remain live.
    render=replace(modules['render.mjs'],"'assets/'+file+'?retry'",'f07Asset(file)')
    render=replace(render,"'assets/'+file",'f07Asset(file)')
    anchor=' let [sky,vapor,halo,yard]=textures'
    # A different map may need an omitted texture later in the same document.
    modules['render.mjs']=replace(render,anchor," for(const file of new Set([...names,...rigs.map(k=>k+'.glb')]))if(pool.assets.has(file))f07Release(file)\n"+anchor)
    modules['sound.mjs']=replace(modules['sound.mjs'],"'assets/'+(field?'field/':'')+key+'.wav'","f07Asset((field?'field/':'')+key+'.wav')")
    html=re.sub('<script type="importmap">.*?</script>','',html,flags=re.S)
    head,run=html.split('<script type="module">')
    run=replace(run.split('</script>')[0],"await import('/game.mjs')","await initialize();await import('f07/game.mjs')")
    table={k:code(k,v,modules) for k,v in sorted(modules.items())}
    return table,head,'(async()=>{\n'+boot+run+'\n})()'

boot=r"""
async function initialize(){
 const urls=new Map(),imports={}
 window.f07Asset=key=>{if(!urls.has(key))throw Error('Missing asset '+key);return urls.get(key)}
 window.f07Release=key=>{if(urls.has(key)){URL.revokeObjectURL(urls.get(key));urls.delete(key)}}
 for(const el of document.querySelectorAll('script[data-asset]')){
  const str=el.textContent
  let raw
  if(Uint8Array.fromBase64)raw=Uint8Array.fromBase64(str)
  else{const b=atob(str);raw=new Uint8Array(b.length);for(let i=0;i<b.length;i++)raw[i]=b.charCodeAt(i)}
  el.textContent='';el.remove()
  let blob=new Blob([raw],{type:el.dataset.mime})
  if(el.dataset.z==='1')blob=new Blob([await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()],{type:el.dataset.mime})
  urls.set(el.dataset.asset,URL.createObjectURL(blob))
 }
 const node=document.querySelector('#source'),modules=JSON.parse(node.textContent)
 node.textContent='';node.remove()
 for(let [path,source] of Object.entries(modules))imports['f07/'+path]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
 imports.three=imports['three/webgpu']=imports['f07/vendor/three.webgpu.min.js']
 imports['three/tsl']=imports['f07/vendor/three.tsl.min.js']
 document.head.append(Object.assign(document.createElement('script'),{type:'importmap',textContent:JSON.stringify({imports})}))
}
"""

def asset_files(root):
    assets=root/'public'/'assets'
    return {p.relative_to(assets).as_posix():p for p in sorted(assets.rglob('*'))
            if p.is_file() and p.suffix in mime and p.parent.name!='stream'}

def peer_source(root):
    return read(root/'public/vendor/peerjs.min.js').split('//# sourceMappingURL')[0]

def build(root):
    table,head,run=sources(root)
    output=root.parent/(root.name+'.html')
    temp=output.with_suffix('.html.tmp')
    with temp.open('w',encoding='utf-8',newline='\n') as f:
        f.write(head)
        for p in [root/'LICENSE',*sorted((root/'public/vendor').glob('LICENSE-*'))]:
            f.write('<!-- '+read(p).replace('--','- -')+' -->\n')
        f.write('<script>'+peer_source(root)+'</script>\n')
        for key,path in asset_files(root).items():
            data=path.read_bytes()
            packed=gzip.compress(data,compresslevel=4,mtime=0) if path.suffix in ['.wav','.glb'] else data
            compress=int(len(packed)<len(data))
            f.write(f'<script type="application/octet-stream" data-asset="{key}" data-z="{compress}" data-mime="{mime[path.suffix]}">')
            f.write(base64.b64encode(packed if compress else data).decode('ascii')+'</script>\n')
        encoded=json.dumps(table,ensure_ascii=False).replace('<','\\u003c')
        f.write('<script type="application/json" id="source">'+encoded+'</script>\n')
        f.write('<script>'+run+'</script></body></html>\n')
    temp.replace(output)
    print(output,output.stat().st_size)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site',action='store_true',help='Build the hosted P2P edition instead')
    args=parser.parse_args()
    if args.site:
        from website import publish
        publish(base,*sources(base,site=True))
    else:
        build(base)
