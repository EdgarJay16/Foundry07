"""Check the single-file game. --source tests the generated code without writing an HTML."""
import argparse, base64, gzip, hashlib, json, mmap, re, subprocess
from pathlib import Path
from portable import base, asset_files, mime, peer_source, sources

def digest(path):
    with path.open('rb') as file:
        return hashlib.file_digest(file,'sha256').hexdigest()

def compare(artifact,expected,table,head,run,peer):
    seen=set()
    with artifact.open('rb') as inp, mmap.mmap(inp.fileno(),0,access=mmap.ACCESS_READ) as buf:
        assert buf[:len(head.encode())]==head.encode(), 'Stale HTML or styles'
        assert buf.find(('<script>'+peer+'</script>').encode())>=0,'Missing PeerJS'
        script=rb'<script type="application/octet-stream" data-asset="([^"]+)" data-z="([01])" data-mime="([^"]+)">'
        for item in re.finditer(script,buf):
            name=item[1].decode('utf-8')
            assert name in expected and name not in seen,name
            assert item[3].decode()==mime[expected[name].suffix],name
            seen.add(name)
            encoded=buf[item.end():buf.find(b'</script>',item.end())]
            raw=base64.b64decode(encoded,validate=True)
            if item[2]==b'1':
                raw=gzip.decompress(raw)
            assert hashlib.sha256(raw).hexdigest()==digest(expected[name]),name
            del raw,encoded
        assert set(expected)==seen,set(expected)-seen
        key=b'<script type="application/json" id="source">'
        pos=buf.find(key)
        assert pos>=0,'Missing source table'
        pos+=len(key)
        packed=json.loads(buf[pos:buf.find(b'</script>',pos)])
        assert table.keys()==packed.keys(),set(table)^set(packed)
        for name,src in table.items():
            assert src==packed[name], 'Stale module '+name
        suffix=('<script>'+run+'</script></body></html>\n').encode()
        assert buf[-len(suffix):]==suffix,'Stale boot script'

def dependencies(expected,table,head):
    assert 'rel="stylesheet"' not in head and 'type="importmap"' not in head
    for style in ('design','customize','operations','base'):
        assert f'<style data-style="{style}.css">' in head,style
    required={'base.mp3','base-hangar.jpg','melee.png','fittings.png','sectors.jpg','rack.png','front.png','yard.png','sky.jpg','estuary.jpg','starbay.jpg','pane.png','campus-day.jpg','halo.png','vapor.png'}
    required.update(f'{kind}{n}.png' for kind in 'cnm' for n in (0,1,2,4,5,6))
    required.update(f'{n}.glb' for n in [*range(8),'sleeves','crew','cargo'])
    required.update(f'{n}-far.glb' for n in (0,1,2,4,5,6))
    required.update(f'w{n}{lod}.glb' for n in range(6,12) for lod in ('','-far'))
    required.update(f'field/{key}.wav' for key in ('surf','atrium','draught','roomtone','duct','vapor','buzz'))
    for key,count in [('tile',6),('husk',2),('wren',2),('heavy',4),('twin',4),('revolver',4),('bow',2)]:
        required.update(f'field/{key}{i}.wav' for i in range(count))
    assert required<=expected.keys(),required-expected.keys()
    for name in ('game','base-stage','melee','weapon-actions','bow','controls','render','navigation','world','portable','portable-core','arena','campus',
                 'district-render','midway','midway-kit','park-paving','park-zones','plaza','beacon','panels','ridgeline','district-pad','terminal','terminal-floor','terminal-panels','terminal-hall','terminal-suites','archery','augment-procs','augments','round-rules','draft-controls','campus-render','train','operations','postcards','preferences','fittings','fitting-sheet','sound','acoustics','wire','backpack'):
        assert table.get(name+'.mjs'),name
    for name,src in table.items():
        for match in re.finditer(r"""(?:from\s*|import\s*\(?\s*)['"]f07/([^'"]+)['"]""",src):
            assert match[1] in table,(name,match[1])
    assert 'f07Release(file)' in table['render.mjs'] and "'assets/'+file" not in table['render.mjs']
    assert 'fetch(f07Asset(' in table['sound.mjs']
    assert 'openRoom(data,notify,L)' in table['game.mjs'] and 'ws.requiresAck' in table['game.mjs']
    assert 'lobbyHome(L,!friendHome' in table['game.mjs']
    assert "await import('f07/campus.mjs')" in table['arena.mjs']

# The same room adapter, codec and server used in the HTML run over an in-memory
# ordered channel. Manual ticks make loss of guest acknowledgements reproducible
# without rendering a frame, opening a socket or contacting a signaling service.
smoke=r"""
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
let input=''
process.stdin.setEncoding('utf8')
for await(const chunk of process.stdin)input+=chunk
const {source,boot,peer}=JSON.parse(input)
new vm.Script(boot);new vm.Script(peer)
const peers=new Map()
class Link extends EventEmitter {
 dataChannel={bufferedAmount:0}
 open=true
 send(data){queueMicrotask(()=>{if(this.open)this.other.emit('data',data)})}
 close(){if(!this.open)return;this.open=this.other.open=false;this.emit('close');this.other.emit('close')}
}
class Peer extends EventEmitter {
 links=new Set()
 constructor(id){super();this.id=id;peers.set(id,this);queueMicrotask(()=>this.emit('open',id))}
 connect(id){
  const host=peers.get(id),a=new Link(),b=new Link()
  a.other=b;b.other=a;this.links.add(a);host.links.add(b)
  queueMicrotask(()=>{host.emit('connection',b);b.emit('open');a.emit('open')})
  return a
 }
 destroy(){peers.delete(this.id);for(const link of this.links)link.close()}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
async function run(school,train=false,mission=''){
 let now=0
 const timers=new Set(),intervals=new Set()
 const location=new URL('file:///game.html'+(mission?'?map='+mission:train?'?map=train':school?'?map=school':''))
 const context=vm.createContext({Peer,URL,URLSearchParams,location,document:{getElementById:()=>({dataset:{}})},
  sessionStorage:{},console,performance:{now:()=>now},Date:class extends Date{static now(){return 1e6+now}},
  crypto,queueMicrotask,setInterval:f=>intervals.add(f)&&f,clearInterval:f=>intervals.delete(f),
  setTimeout:f=>timers.add(f)&&f,clearTimeout:f=>timers.delete(f)})
 const mods=new Map()
 const resolve=name=>{assert(mods.has(name),'Unresolved '+name);return mods.get(name)}
 async function dynamic(name){
  const m=resolve(name)
  if(m.status==='unlinked')await m.link(resolve)
  if(m.status==='linked')await m.evaluate()
  return m
 }
 for(const [key,src] of Object.entries(source)){
  const identifier='f07/'+key
  mods.set(identifier,new vm.SourceTextModule(src,{context,identifier,importModuleDynamically:dynamic}))
 }
 for(const key of ['three','three/webgpu'])mods.set(key,resolve('f07/vendor/three.webgpu.min.js'))
 mods.set('three/tsl',resolve('f07/vendor/three.tsl.min.js'))
 await resolve('f07/game.mjs').link(resolve)
 for(const m of mods.values())if(m.status==='unlinked')await m.link(resolve)
 const {openRoom}=(await dynamic('f07/portable.mjs')).namespace
 const {capacity,roomSize,mapForCode,isSchoolCode,isTrainCode,school:actual}=resolve('f07/arena.mjs').namespace
 const {wireVersion,decoder}=resolve('f07/wire.mjs').namespace
 const {guns}=resolve('f07/world.mjs').namespace
 assert.equal(actual,school);assert.equal(capacity,mission==='relay'?8:train?2:school?4:12)
 assert.equal(guns.length,13);assert.equal(guns[12].id,'bow');assert.equal(guns[11].id,'revolver');assert.equal(guns[9].id,'heavy');assert.equal(guns[10].id,'twin')
 async function connect(intent,first=intent){
  const ws=openRoom(intent,()=>{},(cn,en)=>en),decode=decoder()
  const seat={ws,frames:0,ack:true,send:m=>ws.send(JSON.stringify(m))}
  ws.onopen=()=>seat.send({wire:wireVersion,...first})
  ws.onmessage=({data})=>{
   const raw=JSON.parse(data),m=decode(raw)
   if(m.event==='joined')seat.join=m
   if(m.event==='error')seat.error=m.reason
   if(m.event==='probe')seat.send({type:'echo',n:m.n})
   if(m.event==='state')seat.state=m
   if(raw.event==='frame'){
    seat.frames++
    seat.seen={type:'seen',round:raw.round,at:raw.time}
    if(seat.ack&&ws.requiresAck)seat.send(seat.seen)
   }
  }
  await flush()
  return seat
 }
 async function ticks(n){for(let i=0;i<n;i++){now+=51;for(const f of intervals)f();await flush()}}
 const host=await connect({type:'create',target:10}),code=host.join.code,join={type:'join',code}
 if(mission)assert.equal(mapForCode(code),mission)
 assert.equal(isSchoolCode(code),school)
 assert.equal(isTrainCode(code),train)
 if(train)assert.equal(host.state.zone.duel.target,10)
 assert.equal((await connect({type:'join',code:school?'012345':'A01234'})).ws.readyState,3)
 assert.equal((await connect(join,{...join,wire:-1})).ws.readyState,3)
 assert.equal((await connect(join,{type:'create'})).ws.readyState,3)
 const players=[host]
 for(let i=1;i<roomSize;i++){
  const guest=await connect(join)
  assert.equal(guest.join.id,i);assert.equal(guest.join.code,code)
  players.push(guest)
 }
 const refused=await connect(join)
 assert.equal(refused.error,'full');refused.ws.close()
 assert.equal(host.state.players.length,roomSize)
 const paused=players[train?1:2];paused.ack=false
 host.send({type:'start'});await ticks(18)
 if(train)assert(paused.frames<16)
 else assert(players[1].frames>=16&&paused.frames<players[1].frames)
 const held=paused.frames;paused.ack=true;paused.send(paused.seen);await flush();await ticks(5)
 assert(paused.frames>=held+4)
 const old=players[1];old.ws.close();await flush()
 const restored=players[1]=await connect({type:'resume',code,token:old.join.token})
 await ticks(50)
 assert.equal(restored.join.id,old.join.id)
 assert(restored.frames>36&&restored.state.time>0)
 assert.equal(restored.state.players.length,capacity)
 if(mission){
  assert.equal(restored.state.items.length,0)
  assert.equal(restored.state.zone.ex.phase,0)
  assert.equal(restored.state.zone.ex.hands[1].length,3)
  assert.equal(restored.state.zone.ex.cards[1],'')
 }else assert(restored.state.items.length>0)
 if(school)assert.equal(new Set(restored.state.players.map(p=>Math.round(p.y/4))).size,4)
 for(const guest of players.slice(1))guest.ws.close()
 host.ws.close();await flush()
 assert.equal(peers.size,0);assert.equal(intervals.size,0);assert.equal(timers.size,0)
 return {map:mission?mission:train?'train':school?'school':'foundry',seats:roomSize,weapons:guns.length,frames:host.frames,resumed:restored.frames}
}
console.log(JSON.stringify([await run(false),await run(true),await run(false,true),await run(false,false,'tide'),await run(false,false,'relay')]))
"""

def verify(project,source_only=False):
    table,head,run=sources(project)
    expected=asset_files(project)
    peer=peer_source(project)
    dependencies(expected,table,head)
    result=dict(assets=len(expected),modules=len(table),sourceOnly=source_only)
    if not source_only:
        artifact=project.parent/(project.name+'.html')
        compare(artifact,expected,table,head,run,peer)
        result.update(name=artifact.name,bytes=artifact.stat().st_size,sha256=digest(artifact))
    check=subprocess.run(['node','--experimental-vm-modules','--no-warnings','--input-type=module','-e',smoke],
                         input=json.dumps(dict(source=table,boot=run,peer=peer),ensure_ascii=False),
                         stdout=subprocess.PIPE,encoding='utf8',check=True,timeout=60)
    result.update(simulatedRooms=json.loads(check.stdout),verified=True)
    print(json.dumps(result))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project',nargs='?',type=Path,default=base)
    parser.add_argument('--source',action='store_true',help='Do not read or create an HTML artifact')
    args=parser.parse_args()
    verify(args.project.resolve(),args.source)
