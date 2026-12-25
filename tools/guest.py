"""Package a self-hosted static ZIP. No accounts, external signaling or cloud APIs.

Run Dev.cmd python tools/guest.py [output.zip] and serve the extracted root.
The room owner runs the same referee as portable.py. Hosting never needs Node.
"""
from pathlib import Path
import sys, tempfile, zipfile, hashlib, re
import devcache
from portable import sources, read, replace, base
from website import write_site


def splice(src, start, end, insert=''):
    if src.count(start) != 1:
        raise ValueError('source drift: '+start)
    a=src.index(start)
    return src[:a]+insert+src[src.index(end,a+len(start)):]


def local_client(game):
    # Remove the online join, relay, account and resume paths from the export.
    game=splice(game,'import {parseFriend,','import {WeaponRecoil', "import {pair,closePair} from './portable.mjs'\n")
    game=splice(game,'const friendHome=',"let page='home'", """const friendHome=false,webPlay=true,dedicated=false,diagnostics=null
let linkedRoom=''
""")
    game=splice(game,'const career=careerPanel(', 'function currentLoot()', 'const career=careerPanel()\n')
    game=splice(game,'function bridgeUI(){','let replayDeadline=')
    game=splice(game," }else if(name==='join'){"," }else if(name==='lobby'){")
    game=splice(game," bind('join',"," for(const b of document.querySelectorAll('[data-entry]'))", """ bind('join',()=>{
  saveName()
  pair(L,'',code=>{
   const map=mapForCode(code)
   if(map===arenaName)connect({type:'join',code,name:localStorage.f07name,air,look:dresser.saved})
   else openStage(map,'join',{code})
  })
 })
 if($('copy')){
  badge(L,room)
  if(host)bind('copy',()=>pair(L,room))
 }
""")
    game=game.replace(' bridgeUI()\n','\n').replace('stopPeers();','closePair();')
    game=game.replace("sessionStorage.removeItem('f07')","").replace(" remoteInvite=hostInvite=bridgeState=''\n","")
    game=splice(game,' const ticket=data.invite',' // Only complete world updates',""" const dest=data.type!=='create'
 let ws=socket=openRoom(data,notify,L)
""")
    game=replace(game,'  if(dest){rtt=0;bridgeUI()}','')
    game=splice(game,'  if(!recoveryStart)recoveryStart=', ' ws.onmessage=e=>{',"""  leave()
  notify(L('连接已断开，请重新配对。','Disconnected. Pair again to rejoin.'))
 }
""")
    game=splice(game," case 'awarded':"," case 'error':")
    game=splice(game,"  if(m.reason==='duplicate')","  if(m.reason==='busy'")
    game=splice(game,';sessionStorage.f07=JSON.stringify',';pending=[]')
    game=splice(game,' else if(playing&&remoteInvite', " else html('perf','')")
    game=splice(game,"if(webPlay&&location.hash.startsWith(", 'boot=true\n')
    game=splice(game," show(linkedRoom?'join':'home')",'\n}\nrequestAnimationFrame(frame)'," show('home')")
    game=replace(game,"show(field?'field':intent==='join'?'join':'home',true)","show(field?'field':'home',true)")
    game=replace(game," if(e.isComposing)return"," if(e.isComposing||$('pairLink')?.open)return")
    game=replace(game,"if(live){document.body.classList","if(live){closePair();document.body.classList")
    game=replace(game,"点击画面重新控制视角','Click the game to recapture the mouse","点击画面恢复控制。如果预览窗口限制鼠标，请在新标签页打开游戏。','Click to capture the mouse. If blocked by the preview, open the game in a new tab.")
    return game


def export(dest):
    modules,html=sources(base,site=True)
    for name in ('friends','career-layout','career-social','settings-sync','melee-viewer'):
        del modules[name+'.mjs']
    old=modules['career.mjs']
    modules['career.mjs']=old[old.index('const defaultApi='):old.index('export function careerPanel(')]+'export function careerPanel(){return defaultApi}\n'
    modules['game.mjs']=local_client(modules['game.mjs'])
    p=modules['portable.mjs']
    # Keep the shared guest socket adapter, never include the public PeerJS path.
    p=p[:p.index('// Shared by')] + p[p.index('const random='):p.index('let active=')] + p[p.index('function refereeSocket'):p.index('export function openRoom')]
    modules['portable.mjs']=p+read(base/'tools/guest-lan.mjs')
    home=modules['operations.mjs']
    home=splice(home,' const help=friend?', " return '<div class=\"operationHome", """ const help=L('空位由电脑补齐。邀请好友时，请在房间内选择局域网配对。','Bots fill vacant seats. Use LAN pairing in the lobby to invite a friend.')
""")
    modules['operations.mjs']=home.replace("'加入房间','Join room'","'局域网加入','Join via LAN'")
    # Keep local preferences apart from other applications hosted on this origin.
    # If an embedded preview denies storage, preferences last for this tab only.
    shim="""<script>
 window.f07Prefs=(()=>{
  const memory=new Map()
  return new Proxy({getItem(key){return this[key]??null},setItem(key,value){this[key]=value}},{
   get(obj,k){if(k in obj)return obj[k]
    if(memory.has(k))return memory.get(k)
    try{return localStorage.getItem('foundry.lan.'+k)??undefined}catch{return undefined}
   },
   set(obj,k,v){memory.set(k,String(v));try{localStorage.setItem('foundry.lan.'+k,String(v))}catch{}return true}
  })
 })()
</script>"""
    html=html.replace('localStorage.', 'window.f07Prefs.').replace('<script type="importmap">',shim+'<script type="importmap">')
    html=replace(html,'<meta charset="UTF-8">', """<meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'self' data: blob:; object-src 'none'; form-action 'none'">""")
    html=replace(html,'</head>', '<style>'+read(base/'tools/guest.css')+'</style></head>')
    write_site(base/'public',modules,html,dest/'assets',local_only=True)
    for path in dest.glob('*.js'):
        code=read(path)
        if 'localStorage.' in code:
            code=code.replace('localStorage.', 'window.f07Prefs.')
            path.write_text(code,encoding='utf8',newline='\n')
    for path in dest.rglob('*'):
        if path.suffix in ('.html','.js','.css') and 'assets' not in path.relative_to(dest).parts:
            src=read(path)
            if re.search(r'\b(?:stun|turn)s?:',src):raise ValueError('Unexpected signaling in '+path.name)
            if path.parent==dest and re.search(r'\b(?:https?|wss?)://',src):raise ValueError('External URL in '+path.name)
            for marker in ('/api/', 'new WebSocket','new Peer(', 'peerjs.min', 'sessionStorage.', '注册账号','/game.mjs'):
                if marker in src:raise ValueError(f'Unexpected dependency {path.name} {marker}')
    # Preserve all license notices in the only entry document. Packaging
    # below includes only executable web files and the original web images.
    notices=[read(p) for p in sorted((dest/'vendor').glob('LICENSE-*.txt'))]
    for file in [base/'LICENSE',base.parent/'OpenSource/Foundry07/LICENSE']:
        if file.exists():
            notices.insert(0,read(file))
            break
    if not notices:raise ValueError('Missing third-party notices')
    footer='\n<!-- '+('\n\n'.join(notices)).replace('--','- -')+' -->\n'
    index=dest/'index.html'
    index.write_text(read(index)+footer,encoding='utf8',newline='\n')


def build(output):
    if output.suffix.lower()!='.zip':raise ValueError('expected a ZIP path')
    output.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=devcache.ROOT) as tmp:
        root=Path(tmp)
        export(root)
        names=sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()
                     and not (p.name.startswith('LICENSE') and p.suffix=='.txt'))
        for name in names:
            if Path(name).suffix not in {'.html','.css','.js','.png','.jpg'}:
                raise ValueError('Unsupported static file '+name)
        if 'index.html' not in names or sum((root/n).stat().st_size for n in names)>500_000_000:raise ValueError('Invalid package')
        staged=output.with_suffix('.zip.building')
        with zipfile.ZipFile(staged,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as arc:
            for name in names:
                arc.writestr(zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0)),(root/name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(staged) as arc:
            if arc.namelist()!=names or arc.testzip():raise ValueError('Archive verification failed')
        staged.replace(output)
    print(output,output.stat().st_size,'bytes',len(names),'files')
    with output.open('rb') as f:print('SHA256',hashlib.file_digest(f,'sha256').hexdigest())

if __name__=='__main__':
    build(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else base.parent/'Foundry07-Guest.zip')
