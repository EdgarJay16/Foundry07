import {allies,startRun,expeditionZone,runTick,runDeath,runDamage,runGoal,draftMessage,runLocked,onMission,passParcel} from './public/expedition.mjs'
import {arenaName,expedition,coop,roomSize,mapForCode,train,school,outsideZone,zoneDamage,capacity as seats,isSchoolCode,isTrainCode,stageSeconds,matchSeconds,levelOf,floorOrder,evacuation,floorGuide} from './public/arena.mjs'
import {child,Rooms,route} from './arena-host.mjs'
import {createCareer,beginSeries,finishSeries,recordDeath,recordActivity} from './ws/career.mjs'
import {creationError,reserveGroup,reservedElsewhere,boardingCount,announceRoom} from './ws/career-boarding.mjs'
import {lootFor} from './public/distribution.mjs'
import {encodeSnapshot,wireVersion} from './public/wire.mjs'
import {bowId,bowStep,fullDraw} from './public/archery.mjs'
import {launchArrow,advanceArrow} from './public/arrow-flight.mjs'
import {normalizeLook} from './public/outfit.mjs'
import {flightPlan,advance} from './public/deploy.mjs'
import {spawnArmor,recovery,isPlate,armorUnit,interrupt,beginUse,advanceUse,itemAction,itemLabel,suppliesKit} from './public/support.mjs'
import {reloadTime,part,mask,capacity,fit,mountPlan,arrange,discard,freshLoadout,armorCap,attachments,gunFor,primaries,firearms,isSidearm,quickSlots,slots} from './public/loadout.mjs'
import http from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,extname,sep} from 'node:path'
import {randomBytes} from 'node:crypto'
import {networkInterfaces} from 'node:os'
import {WebSocketServer} from './ws/wrapper.mjs'
import {halfWidth,halfDepth,initialRadius,spawns,guns,loot,move,trace,floor,eyeHeight,distance,visible,mix,clamp,blocked,roadY,eyePoint} from './public/world.mjs'
import {has,options,inReach,supplies,transfer,fallen,searchTime,resolveShot,applyDamage,advanceHandling,decayDelay,cycleDelay,beginSwitch,advanceSwitch} from './public/arsenal.mjs'
import {path} from './navigation.mjs'
const privateHost=process.env.F07_PRIVATE_HOST==='1'
const cloud=process.env.F07_ORIGIN?(await import('./cloud/service.mjs')).createCloud():null
if(cloud&&privateHost)throw Error('Conflicting hosting modes')
const career=createCareer({child,cloud,privateHost})
await career.restore?.()
const settle=(room,abandoned=false)=>finishSeries(room,arenaName,career,abandoned)
const root=fileURLToPath(new URL('./public/',import.meta.url))
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.css':'text/css','.wav':'audio/wav','.mp3':'audio/mpeg'}
export const server=http.createServer((req,res)=>{
 if(career.handle?.(req,res))return
 if(cloud&&cloud.handle(req,res))return
 if(privateHost&&req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403).end();return}
 let p
 try{p=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400).end();return}
 if(p.includes('\0')||(cloud&&!/^\/[A-Za-z0-9_./-]*$/.test(p))){res.writeHead(400).end();return}
 let f=resolve(root,'.'+(p==='/'?'/index.html':p)),type=mime[extname(f)]
 const info=f.startsWith(root)&&type&&statSync(f,{throwIfNoEntry:false})
 if(!info||!info.isFile()){res.writeHead(404).end();return}
 const compressed=cloud&&/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')&&statSync(f+'.gz',{throwIfNoEntry:false})
 const etag='W/"'+info.size+'-'+Math.floor(info.mtimeMs)+(compressed?'-gz':'')+'"'
 const headers={'Cache-Control':cloud?.immutable(p,req.url)?'public, max-age=2592000, immutable':'no-cache',ETag:etag,'X-Content-Type-Options':'nosniff'}
 if(cloud)headers.Vary='Accept-Encoding'
 if(compressed){headers['Content-Encoding']='gzip';f+='.gz'}
 if(req.headers['if-none-match']===etag){res.writeHead(304,headers).end();return}
 let span
 if(type==='audio/mpeg'){
  headers['Accept-Ranges']='bytes'
  if(req.headers.range&&!req.headers['if-range']){
   const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
   if(m&&(m[1]||m[2])){
    const start=m[1]?+m[1]:Math.max(info.size-Number(m[2]),0)
    const end=m[1]&&m[2]?Math.min(+m[2],info.size-1):info.size-1
    if(start>end){res.writeHead(416,{...headers,'Content-Range':'bytes */'+info.size}).end();return}
    span={start,end}
    headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size
   }
  }
 }
 res.writeHead(span?206:200,{...headers,'Content-Type':type,'Content-Length':span?span.end-span.start+1:compressed?compressed.size:info.size})
 if(req.method==='HEAD'){res.end();return}
 const read=createReadStream(f,span)
 res.once('close',()=>read.destroy())
 read.on('error',()=>res.destroy()).pipe(res)
})
const io=new WebSocketServer({server,maxPayload:2048,verifyClient:cloud?info=>cloud.verify(info,io.clients.size):privateHost?({origin,req})=>{
 const host='127.0.0.1:'+server.address().port
 return req.headers.host===host&&origin==='http://'+host&&['/','/direct'].includes(req.url)
}:undefined}), rooms=new Rooms(),dt=1/30
if(!child)io.addListener('connection',career.attach)
route(io,cloud,privateHost,career.settle)
if(privateHost){
 const {attachFriends}=await import('./tools/host.mjs')
 await attachFriends(io,server,rooms)
}
const speed=cloud?1:clamp(Number(process.env.F07_TEST_SPEED)||1,1,30)
const num=(x,l=1)=>Number.isFinite(x)?clamp(x,-l,l):0
const token=()=>randomBytes(18).toString('hex')
const send=(ws,msg)=>{if(ws?.readyState===1&&ws.bufferedAmount<262144)ws.send(JSON.stringify(msg))}
const empty=()=>({x:0,z:0,yaw:0,pitch:0})
const botNames=['ARGON','VESPER','CINDER','LARCH','QUARTZ','KITE','FALCON','ORBIT','RAVEN','TUNDRA','SLATE','EMBER']
const rnum=(a,b)=>a+Math.random()*(b-a)
function reset(p){
 p.drawTicks=p.drawSeq=0;p.blockTrigger=false
 Object.assign(p,spawns[p.id],{hp:100,armor:spawnArmor,stamina:100,winded:false,staminaWait:0,swapTicks:0,feedSent:0,crouch:0,vx:0,vz:0,vy:0,yaw:0,pitch:0,kills:0,weapon:3,...freshLoadout(),drop:null,use:'',landed:0,peek:0,inventoryNext:0,receivedSeq:0,rtt:0,heat:0,speed:0,moveCone:0,lift:0,travel:0,sight:0,search:null,nGrab:0,damage:0,survival:0,place:0,hits:0,lootNext:0,load:0,heal:0,cd:0,ads:false,history:[],input:empty(),queue:[],seq:0,route:[],think:0,next:0,focus:null,pace:0,shot:0})
 delete p.climb;p.patrol=null;p.memory=null;p.lastHeard=-99;p.lostAt=-99;p.lastReport=-99;p.noise=null;p.underFire=-99;p.evade=0;p.coverAfter=0;p.hold=0;p.sprint=false;p.stuckTime=0;p.switchAfter=0;p.strafeAfter=0;p.sprintUntil=0;p.recoverAfter=0;p.arcError=null
 p.lateral=0;p.forward=1
 if(p.bot){p.route=[];p.targetError=[0,0];p.lootNext=0;p.side=p.id%2?1:-1}
}
function broadcast(r,m){for(let p of r.players)send(p.ws,m)}
function action(r,kind,data={}){broadcast(r,{event:kind,...data})}
function lobby(r){
 r.arrows=[]
 r.trip=null
 r.warm=null
 if(train){
  r.scores=[0,0];r.duelRound=0;r.totals=[{},{}];r.pause=0;r.elapsed=0;r.lastWin=null
 }
 const host=r.players[r.host]
 r.feed=[];r.serial=0;r.seed=0;r.loot=loot;r.phase='lobby';r.players=r.players.filter(p=>!p.bot&&(p.ws||p.token&&Date.now()-p.left<=12000))
 r.players.forEach((p,i)=>{p.id=i;reset(p);send(p.ws,{event:'seat',id:i})})
 r.host=host?.ws?host.id:0;r.winner=null;r.time=0;r.zone={x:0,z:0,r:initialRadius,stage:0,left:0,...(train?{duel:{target:r.target||1,score:r.scores,number:0}}:{})};r.items=[];r.drops=[]
}
// Clients opt in on their opening packet. Until everyone has drawn a frame
// after the host's request, no match exists and nobody can take damage.
function requestStart(r){
 if(r.warm)return
 if(!r.players.some(p=>p.ws?.readyGate))return start(r)
 const id=r.gateSerial=(r.gateSerial||0)+1
 r.warm={id,until:Date.now()+90000}
 r.zone.warm={id,total:r.players.length,ready:0,left:90}
 r.snapshotDue=0
}
function checkStart(r){
 const {id,until}=r.warm
 const left=Math.ceil((until-Date.now())/1000)
 const ready=r.players.filter(p=>p.ws&&(!p.ws.readyGate||p.ws.prepared===id)).length
 const total=r.players.length
 r.zone.warm={id,ready,total,left}
 if(left>0&&(ready!==total||!total))return
 r.warm=null;delete r.zone.warm
 if(total&&ready===total)start(r)
 else action(r,'launchTimeout')
}
function start(r){
 r.arrows=[]
 if(train){r.duelRound++;r.pause=0;r.lastWin=null;r.waitUntil=0;r.forfeit=null}
 r.round=(r.round||0)+1;r.feed=[]
 // Fill seats in the same insertion mix as the people already in this room.
 // A solo parachutist no longer arrives ten seconds behind the ground bots.
 const entries=r.players.map(p=>!!p.air)
 while(r.players.length<seats){
  const id=r.players.length,air=entries.length?entries[id%entries.length]:false
  r.players.push({id,name:botNames[id],bot:true,air})
 }
 // Each rematch gets a fresh independent layout. Only its seed and pickup
 // bitmap go over the wire. The loopback fixture injects a fixed range.
 if(!train||r.duelRound===1)beginSeries(r)
 r.seed=flightPlan.fixed?0:parseInt(randomBytes(4).toString('hex'),16)||1
 r.loot=lootFor(r.seed)
 const plan=flightPlan(Math.random,r.players,r.loot,r.seed)
 for(const p of r.players){
  reset(p);Object.assign(p,plan[p.id])
  Object.assign(p.input,{yaw:p.yaw,pitch:p.pitch})
 }
 r.time=-3;r.phase='play';r.winner=null;r.drops=[];r.items=r.loot.map(l=>!l.inactive)
 let zones=r.zones=[{x:0,z:0,r:initialRadius}]
 if(expedition)startRun(r)
 else if(school)r.order=floorOrder()
 else if(train)zones.push({x:0,z:0,r:59})
 else for(let [rad,d] of [[87,31],[43,29],[9,20]]){
  let prev=zones.at(-1),candidate
  for(let n=0;n<80;n++){
   let angle=Math.random()*6.283
   candidate={x:prev.x+d*Math.cos(angle),z:prev.z+d*Math.sin(angle),r:rad}
   if(roadY(candidate.x,candidate.z)===0&&!blocked(candidate.x,candidate.z,0,1.4))break
  }
  zones.push(candidate)
 }
 r.zone=zone(r);action(r,'start')
}
function zone(r){
 if(expedition)return expeditionZone(r)
 if(train)return {x:0,z:0,r:59,next:{x:0,z:0,y:0,r:24},stage:1,left:0,
  duel:{score:r.scores,target:r.target||1,number:r.duelRound,pause:Math.max(0,r.pause),winner:r.lastWin,
   ...(r.waitUntil?{wait:Math.max(1,Math.ceil((r.waitUntil-Date.now())/1000))}:{}),
   ...(r.forfeit!=null?{forfeit:r.forfeit}:{})}}
 if(school)return evacuation(r.order,r.time)
 let t=Math.max(r.time,0),i=Math.min(2,Math.floor(t/stageSeconds)),a=r.zones[i],b=r.zones[i+1],u=t-i*stageSeconds
 const wait=65
 let f=clamp((u-wait)/(stageSeconds-wait),0,1)
 return {x:mix(a.x,b.x,f),z:mix(a.z,b.z,f),r:mix(a.r,b.r,f),stage:i+1,next:b,closing:u>=wait,left:Math.ceil(Math.max(0,(u<wait?wait:stageSeconds)-u))}
}
function lowerBow(p){
 p.drawTicks=p.drawSeq=0
 // Buffered commands belong to the old weapon. A held string must never
 // turn into gunfire after a swap (or a delayed loose after a treatment).
 p.input.fire=p.input.loose=false
 for(const u of p.queue)u.fire=u.loose=false
}
function equip(p,i){
 if(!Number.isInteger(i)||i<0||i>=guns.length||i===p.weapon||!has(p,i))return
 if(i===bowId||p.weapon===bowId)lowerBow(p)
 p.weapon=i;p.search=null;p.heat=p.sight=0;p.load=0;interrupt(p);beginSwitch(p)
}
function reload(p){
 let i=p.weapon,g=guns[i]
 if(i!==3&&!p.swapTicks&&!p.load&&!p.heal&&p.mags[i]<capacity(p)&&p.ammo[i]>0){p.search=null;p.load=reloadTime(i,mask(p));send(p.ws,{event:'reload',i,duration:p.load})}
}
const itemAt=(r,i)=>i<loot.length?r.loot[i]:r.drops[i-loot.length]
function collect(r,p,i,l,add){
 r.items[i]=transfer(p,l,add)
 if(l.t===5)l.rev=++r.serial
 if(add.gun>=0&&(l.t!==5||p.weapon===3)&&(!p.bot||p.weapon===3||isSidearm(p.weapon)))equip(p,add.gun)
 p.nGrab++
 send(p.ws,{event:'grab',t:l.t,add,i})
}
function interact(r,p,i,sweep=false,pack){
 if(p.drop||p.search||p.heal)return
 if(i===undefined)i=options(p,p,r.items,r.drops,-1,r.loot).find(v=>v.add)?.i
 if(!Number.isInteger(i)||i<0||!r.items[i])return
 const l=itemAt(r,i)
 if(pack!==undefined&&l.pack!==pack)return
 if(!inReach(p,l,2.85))return
 const add=supplies(p,l)
 if(!add)return
 if(l.t===5){
  if(!p.load)p.search={i,left:searchTime,started:r.time,active:false,pack:l.pack}
 }else if(!sweep||add.gun<0)collect(r,p,i,l,add)
}
function search(r,p,u){
 const job=p.search,l=itemAt(r,job.i)
 if(!u.gather&&!job.active&&r.time-job.started<.14)return
 if(!u.gather||u.fire||p.load||p.heal||l.pack!==job.pack||!r.items[job.i]||!inReach(p,l)){p.search=null;return}
 job.active=true
 if((job.left-=dt)>0)return
 const add=supplies(p,l)
 if(add)collect(r,p,job.i,l,add)
 p.search=null
}
function packSite(r,p){
 // A small spiral, biased toward the direction of view. Check the floor at
 // the rim so a pack cannot hover over the lip of a catwalk or stair.
 const base=loot.length
 let fallback,score=-Infinity
 for(let k=0;k<60;k++){
  const radius=k===0?0:Math.sqrt(k)*.303+.17,angle=p.yaw+k*2.39996
  const x=p.x+Math.sin(angle)*radius,z=p.z-Math.cos(angle)*radius
  const y=floor(x,z,p.y,.015)
  if(Math.abs(x)>halfWidth-.4||Math.abs(z)>halfDepth-.4||blocked(x,z,y,.33,.48))continue
  if(Math.abs(y-p.y)>1.2&&p.hp||!inReach({...p,y:Math.max(y,Math.min(p.y,y+1))},{x,y,z,t:5}))continue
  if(r.drops.some((d,i)=>r.items[base+i]&&Math.abs(d.y-y)<.5&&(x-d.x)**2+(z-d.z)**2<.42))continue
  const support=(dx,dz)=>Math.abs(floor(x+dx,z+dz,y,.01)-y)<.05
  const supported=support(.19,.25)&&support(-.19,.25)&&support(.19,-.25)&&support(-.19,-.25)
  if(!supported&&p.hp)continue
  const site={x,y,z}
  let free=1
  for(let i=0;i<base;i++){
   const d=r.loot[i]
   if(r.items[i]&&Math.abs(d.y-y)<.5)free=Math.min(free,((x-d.x)**2+(z-d.z)**2)/(gunFor(d.t)>=0?.88:.4))
  }
  if(supported&&free>=1)return site
  const quality=free*2+(supported?1:0)
  if(!p.hp&&quality>score){score=quality;fallback=site}
 }
 return fallback
}
function placePack(r,p,bag,site=packSite(r,p)){
 if(!site){
  if(p.hp)return false
  site={x:p.x,y:floor(p.x,p.z,p.y),z:p.z}
 }
 Object.assign(bag,site)
 bag.pack=bag.rev=++r.serial
 const free=r.drops.findIndex((_,j)=>!r.items[loot.length+j])
 if(free<0){r.drops.push(bag);r.items.push(true)}
 else{
  for(const q of r.players)if(q.search?.i===loot.length+free)q.search=null
  r.drops[free]=bag;r.items[loot.length+free]=true
 }
 return true
}
function canDiscard(r,p){
 return (r.drops.length<24||r.items.slice(loot.length).some(v=>!v))&&Math.abs(p.vy)<.01&&!blocked(p.x,p.z,floor(p.x,p.z,p.y),.18,.41)
}
function inventory(r,p,m){
 if(expedition&&(runLocked(r)||m.type==='discard'||m.type==='loot'))return 'invalid'
 if(p.weapon===bowId)lowerBow(p)
 if(p.search||p.heal||p.load||p.inventoryNext>r.time||p.input.fire)return 'busy'
 if(m.type==='arrange'){
  const result=arrange(p,m)
  if(result==='ok'){
   if(m.kind==='mounted'&&(p.weapon===m.i||p.weapon===m.j)){p.sight=0;p.cd=Math.max(p.cd,.27)}
   p.inventoryNext=r.time+.075
  }
  return result
 }
 const item=itemAction(m.type)
 if(item){
  const result=beginUse(p,item)
  if(result==='ok')send(p.ws,{event:'healing',kind:item.type,use:item.type,duration:item.duration})
  return result
 }
 if(m.type==='loot'){
  if(m.round!==r.round||!Number.isInteger(m.i)||m.i<0||!r.items[m.i])return 'changed'
  const l=itemAt(r,m.i)
  if(!inReach(p,l)||m.rev!==(l.rev||0))return 'changed'
  if(typeof m.key!=='string'||m.key.length>11||l.t!==5&&m.key)return 'changed'
  if(m.mount!==undefined){
   const t=l.t===5?Number(m.key.slice(1)):l.t,a=part(t)
   if(!a||l.t===5&&m.key!=='p'+t||!a.allow.includes(m.mount)||!has(p,m.mount))return 'changed'
   if((mask(p,m.mount)&slots[a.slot])!==m.replacing)return 'changed'
   const add=supplies({...p,bag:[]},l,m.key,false)
   if(!add||add.parts.length!==1||add.parts[0]!==t)return 'changed'
   const {draft,result}=mountPlan(p,m.mount,t)
   if(!draft)return result
   collect(r,p,m.i,l,add)
   Object.assign(p,draft)
   p.inventoryNext=r.time+.09
   return 'ok'
  }
  if(isPlate(l.t)&&p[itemLabel(l.t).key]>=itemLabel(l.t).limit)return 'reserve'
  const to=m.primary
  if(to!==undefined){
   const gun=l.t===5?Number(m.key.slice(1)):gunFor(l.t)
   if(l.t===5&&(m.key!=='g'+gun||![l.contents.gun,...(l.contents.extra||[])].includes(gun)))return 'changed'
   if((to!==0&&to!==1)||!primaries.includes(gun)||has(p,gun)||quickSlots(p)[to]!==m.swap)return 'changed'
  }
  let add=supplies(p,l,m.key,m.store!==true)
  if(!add&&firearms.includes(m.swap)&&has(p,m.swap)){
   // Validate every precondition before detaching a weapon. The old gun,
   // remaining rounds and installed parts are placed together at the feet.
   const owned=p.owned.slice();owned[m.swap]=false
   add=supplies({...p,owned},l,m.key)
   if(!add||!firearms.includes(add.gun)||isSidearm(add.gun)!==isSidearm(m.swap)||has(p,add.gun))return 'full'
   const site=canDiscard(r,p)&&packSite(r,p)
   if(!site)return 'busy'
   const pack=discard(p,'weapon',m.swap)
   placePack(r,p,pack,site)
  }
  if(!add)return m.key==='restock'?'reserve':'full'
  collect(r,p,m.i,l,add)
  if(add.gun>=0)equip(p,add.gun)
  if(to!==undefined&&primaries.includes(add.gun)&&p.rack[to]!==add.gun)p.rack.reverse()
  p.inventoryNext=r.time+.09
  return 'ok'
 }
 if(m.type==='fit'){
  if(m.replacing!==undefined&&(!part(m.t)||(mask(p,m.i)&slots[part(m.t).slot])!==m.replacing))return 'changed'
  const result=fit(p,m.i,m.t,m.remove===true)
  if(result!=='ok')return result
  if(m.i===p.weapon){p.sight=0;p.cd=Math.max(p.cd,.27)}
 }else{
  if(r.drops.length>=24&&!r.items.slice(loot.length).some(v=>!v))return 'full'
  if(Math.abs(p.vy)>.01||blocked(p.x,p.z,floor(p.x,p.z,p.y),.18,.41))return 'busy'
  const site=packSite(r,p)
  if(!site)return 'full'
  if(m.kind==='weapon'&&m.expected!==undefined){
   const i=m.i,v=m.expected
   if(!Number.isInteger(i)||!Array.isArray(v)||v[0]!==p.mods[i]||v[1]!==p.mags[i]||v[2]!==p.ammo[i])return 'changed'
  }
  const pack=discard(p,m.kind,m.i,m.t)
  if(!pack)return 'missing'
  placePack(r,p,pack,site)
  if(m.kind==='mounted'&&m.i===p.weapon){p.sight=0;p.cd=Math.max(p.cd,.27)}
  if(m.kind==='weapon'&&m.i===p.weapon)equip(p,quickSlots(p).find(i=>has(p,i))??3)
 }
 p.inventoryNext=r.time+.12
 return 'ok'
}
// Maintain an ordered cursor per connection across every elimination.
 // Never replay sounds or damage. The receiver ages each notice by match time.
function flushFeed(r,p,live=0){
 const ws=p.ws
 while(ws?.readyState===1&&p.feedSent<(r.feed?.length||0)&&ws.bufferedAmount<262144){
  const m=r.feed[p.feedSent++]
  send(ws,m.n===live?m:{...m,replay:true,age:Math.max(0,r.time-m.at)})
 }
}
function damage(r,p,amt,k=null,head=false,shot){
 if(expedition&&k&&(runLocked(r)||allies(p,k)))return
 if(p.hp<=0)return
 const healthBefore=p.hp
 const result=applyDamage(p,expedition&&k?runDamage(r,p,k,amt,shot):amt,!!k)
 if(k){
  p.underFire=r.time;interrupt(p);p.search=null;k.damage+=result.amount
  send(p.ws,{event:'hurt',armor:result.armored,flesh:p.hp<healthBefore,x:shot?.from[0]??k.x,z:shot?.from[2]??k.z})
 }
 if(p.hp<=0){
  recordDeath(r,p,k)
  if(p.weapon===bowId)lowerBow(p)
  interrupt(p);p.search=null;p.load=0;p.drop=null
  if(k)k.kills++
  if(expedition)runDeath(r,p,k,shot)
  else{
   p.place=r.players.filter(q=>q.hp>0).length+1;p.survival=Math.max(0,Math.floor(r.time))
   if(!train&&(p.owned.some((v,i)=>v&&i!==3)||p.bag.length||suppliesKit.some(a=>p[a.key])))placePack(r,p,fallen(p))
  }
  const n=r.feed.length+1
  r.feed.push({event:'kill',n,at:r.time,round:r.round,source:k?.id,target:p.id,weapon:shot?.i??k?.weapon,head})
  for(const player of r.players)flushFeed(r,player,n)
 }
 return result
}
function fire(r,p,draw){
 if(expedition&&runLocked(r))return
 const i=p.weapon
 if(i===bowId&&!draw)return
 if(p.cd>0||p.load>0||p.heal>0)return
 if(!p.mags[i])return reload(p)
 if(expedition)p.grace=0
 if(i!==3)p.mags[i]--
 p.cd=cycleDelay(p.cd,i);p.shot++;p.lastReport=r.time
 const {x,y,z}=eyePoint(p),from=[x,y,z],bits=mask(p)
 // Queue a fixed sound origin with a limited range. Never use an unheard
 // player's live position while routing toward an old report.
 p.noise={x:p.x,y:p.y,z:p.z,at:r.time,reach:i===3?5:i===12?12:bits&32?19:i===2?34:i===11?46:i===6?63:48}
 const rewind=Math.round(clamp(p.bot?0:(p.rtt||0)/2000+.053,0,.2)*30)
 if(i===bowId){
  const arrow=launchArrow(p,from,draw,Math.random,rewind)
  Object.assign(arrow,{owner:p,sent:r.time,round:r.round,stage:r.ex?.i})
  r.arrows.push(arrow)
  action(r,'shot',arrow.shot)
  return
 }
 const targets=r.players.filter(q=>q!==p&&q.hp>0&&q.drop?.stage!==1&&(!expedition||!allies(p,q)&&q.grace<=r.time)).map(q=>[q,q.history.at(-1-rewind)||q])
 const {hit,shot}=resolveShot(p,targets,from,(target,n,head)=>damage(r,target,n,p,head),!!p.ws)
 if(hit){p.hits++;send(p.ws,hit)}
 action(r,'shot',shot)
}
function flyArrows(r){
 let n=0
 for(const arrow of r.arrows){
  const p=arrow.owner
  // A posthumous hit still belongs to the original archer, until the next
  // spawn. Never score on a new body, over a round boundary or after victory.
  if(arrow.round!==r.round||arrow.stage!==r.ex?.i||p.landed>arrow.sent||r.players[p.id]!==p)continue
  if(!expedition&&r.players.filter(q=>q.hp>0).length<=1)break
  if(arrow.sent>=r.time){r.arrows[n++]=arrow;continue}
  const result=advanceArrow(arrow,dt,r.players,
   (q,amt,head,shot)=>damage(r,q,amt,p,head,shot),
   expedition?q=>q.landed<=arrow.sent&&q.grace<=r.time&&!allies(p,q):null)
  if(!result){r.arrows[n++]=arrow;continue}
  if(result.hit){p.hits++;send(p.ws,result.hit)}
  if(result.impact)action(r,'arrowImpact',result.impact)
 }
 r.arrows.length=n
}
const angleGap=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
function sense(r,p,q){
 if(q.hp<=0||q===p||q.drop?.stage===1||expedition&&(allies(p,q)||q.grace>r.time))return false
 const d=distance(q,p)
 if(d>Math.min(Math.max(21,guns[p.weapon].range+8),p.underFire<r.time-3?51:64))return false
 const sound=q.noise&&r.time-q.noise.at<1.3&&distance(p,q.noise)<q.noise.reach||d<10&&q.speed>.5&&q.crouch<.35
 const facing=Math.cos(angleGap(Math.atan2(q.x-p.x,p.z-q.z),p.yaw))
 if(!sound&&p.focus!==q&&r.time-p.underFire>1.85&&d>5.5&&facing<.095)return false
 return visible(p,q)
}
function listenForThreat(r,p){
 let cost=Infinity,origin
 for(const q of r.players){
  const n=q.noise
  if(p===q||allies(p,q)||!n||n.at<=p.lastHeard||r.time-n.at>1.1)continue
  const d=distance(n,p)
  if(d>=cost||d>n.reach||d>n.reach*.64&&!visible(p,n))continue
  cost=d;origin=n
 }
 if(!origin)return
 p.lastHeard=origin.at
 const jitter=Math.min(5,.12*cost)
 return {x:origin.x+rnum(-jitter,jitter),y:origin.y,z:origin.z+rnum(-jitter,jitter),until:r.time+3.9}
}
// Loot priorities reflect needs and compatibility. Unarmed routes favor the
// nearest reachable firearm. Once equipped, detours are short and purposeful.
function supplyGoal(r,p){
 const radius=p.weapon===3?65:21
 let best,score=Infinity
 for(let j=0;j<r.loot.length+r.drops.length;j++){
  const l=itemAt(r,j)
  if(!r.items[j]||Math.abs(p.y-l.y)>1.4)continue
  const x=p.x-l.x,z=p.z-l.z
  if(x*x+z*z>radius*radius||p.weapon!==3&&x*x+z*z<2.25)continue
  const g=gunFor(l.t),a=part(l.t)
  let weight=Infinity
  if(l.t===5){
   const add=supplies(p,l)
   if(!add)continue
   if(add.gun>=0&&(p.weapon===3||isSidearm(p.weapon)))weight=-1
   else if(p.weapon!==3){
    if((add.wraps||add.med)&&!p.wraps&&!p.med)weight=-3
    else if((add.plates||add.heavyPlates)&&!p.plates&&!p.heavyPlates)weight=-2
    else if(add.ammo[p.weapon]&&p.ammo[p.weapon]<guns[p.weapon].mag||add.mounted)weight=1
    else if(add.gun>=0)weight=4
   }
  }else if(g>=0&&!has(p,g)){
   if(p.weapon===3)weight=isSidearm(g)?3:0
   else if(!isSidearm(g)&&primaries.filter(i=>has(p,i)).length<2)weight=isSidearm(p.weapon)?-4:3
  }else if(p.weapon!==3){
   if(isPlate(l.t)){
    const plate=itemLabel(l.t)
    if(p[plate.key]<plate.limit&&p.plates+4*p.heavyPlates<(p.armor<armorCap?2:1))weight=p.armor<spawnArmor?-3:1
   }
   else if((l.t===4||l.t===16)&&p.med+p.wraps<(p.hp<85?2:1))weight=p.hp<75?-3:2
   else if(l.t===2&&p.weapon!==12&&p.ammo[p.weapon]<guns[p.weapon].mag)weight=-1
   else if(a&&a.allow.includes(p.weapon)&&!(mask(p)&slots[a.slot])&&!p.bag.includes(l.t))weight=1
  }
  const d=weight+Math.sqrt(x*x+z*z)
  if(d<score){best=l;score=d}
 }
 return best
}
function cover(r,p,q){
 const side=Math.atan2(q.z-p.z,q.x-p.x)
 let attempts=0
 for(const radius of [2.8,4.9,7.3])for(const offset of [1.48,-1.48,2.24,-2.24,Math.PI,.87,-.87]){
  const a=side+p.side*offset,x=p.x+radius*Math.cos(a),z=p.z+radius*Math.sin(a)
  if(Math.abs(x)>halfWidth-1||Math.abs(z)>halfDepth-1||Math.hypot(x-r.zone.x,z-r.zone.z)>r.zone.r-1)continue
  const y=floor(x,z,p.y)
  if(Math.abs(y-p.y)>.4||blocked(x,z,y,.47))continue
  if(!visible(q,{x,y,z})){
   const route=path(p,{x,y,z})
   // Snapping a destination to the metre grid can expose it again.
   const end=route.at(-1)
   if(end&&distance(end,{x,y,z})<1.1&&route.length<=radius*1.65&&!visible(q,end))return route
   if(++attempts===3)return null
  }
 }
 return null
}
// Bots use the same pickup and attachment transactions as human players.
function manageKit(r,p,threat){
 if(p.load||p.heal||p.input.fire||p.cd>0||p.search)return
 const t=r.time
 // Duelists and allied escorts exploit the first opening after a confirmed close
 // hit. The target must be perceived normally. Never interrupt a bow draw.
 if(expedition&&(!coop||allies(p,r.players[0]))&&p.aug?.families[5]&&t>p.switchAfter){
  const main=p.rack[0],side=quickSlots(p)[2]
  if(main>=0&&main!==bowId&&side>=0&&isSidearm(side)){
   const recent=threat&&p.aug.target===threat.id&&t-p.aug.hit<=2.35
   const close=recent&&distance(p,threat)<14
   const low=p.mags[main]<=Math.max(2,Math.floor(.33*capacity(p,main)))
   const link=p.aug.families[5]>=2||p.aug.set[33]||p.aug.set[35]
   if(p.weapon===main&&close&&p.mags[side]&&(low||link&&p.aug.chain>=2)){
    equip(p,side);p.switchAfter=t+1.1;return
   }
   if(p.weapon===side&&(p.mags[main]||!threat&&p.ammo[main])&&
      (!threat||distance(p,threat)>15||p.mags[side]<=2||link&&recent)){
    equip(p,main);p.switchAfter=t+1.85;return
   }
  }
 }
 const usable=primaries.filter(i=>has(p,i)&&p.mags[i]+p.ammo[i]>0)
 if(t>=p.switchAfter&&!p.drawTicks){
  // Recover a primary after a panic draw. Never swap away from loaded
  // rounds while someone is already in striking distance.
  if(!threat&&isSidearm(p.weapon)&&usable.length){
   equip(p,usable.find(i=>p.mags[i])??usable[0]);p.switchAfter=t+1.6;return
  }
  if(threat&&!p.mags[p.weapon]&&distance(p,threat)<13){
   const next=[...usable,quickSlots(p)[2]].find(i=>has(p,i)&&p.mags[i]&&i!==bowId)
   if(next!==undefined){equip(p,next);p.switchAfter=t+1.45;return}
  }
 }
 if(threat&&usable.length>1&&t>p.switchAfter){
  const d=distance(p,threat)
  const order=d<9?[10,5,8,1,4,9,7,0,6,12]:d<25?[4,1,9,7,8,0,5,6,10,12]:[6,0,9,12,7,4,1,8,5,10]
  const next=order.find(i=>usable.includes(i))
  if(next!==p.weapon&&p.mags[next]&&(!p.mags[p.weapon]||d>guns[p.weapon].range*.78||guns[next].pellets&&d<8||guns[p.weapon].pellets&&!guns[next].pellets&&d>13||[0,6].includes(next)&&d>34||[6,0].includes(p.weapon)&&d<16)){
   equip(p,next);p.switchAfter=t+3.1
  }
 }
 if(threat)return
 for(const i of [p.weapon,...usable.filter(i=>i!==p.weapon)]){
  const a=attachments.find(a=>p.bag.includes(a.id)&&a.allow.includes(i)&&!(mask(p,i)&slots[a.slot]))
  if(a){inventory(r,p,{type:'fit',t:a.id,i});return}
 }
}
// A character can cut inside an A* corner while accelerating. Replanning
// from the same grid cell then repeats the obstructed first step. Try
// brief, collision-tested steering inputs and use the best reachable
// position as a waypoint. The real player still moves through move().
function turnAroundObstacle(p){
 const goal=p.route[0]
 if(!goal)return
 const angle=Math.atan2(goal.z-p.z,goal.x-p.x)
 let best,score=-Infinity
 for(let j=0;j<16;j++){
  const a=angle+j*Math.PI/8
  const input={x:Math.cos(a),z:Math.sin(a),yaw:p.yaw,run:true}
  const probe={x:p.x,y:p.y,z:p.z,vx:p.vx,vz:p.vz,vy:p.vy,crouch:p.crouch}
  for(let i=0;i<11;i++)move(probe,input,dt)
  const travel=distance(p,probe)
  if(travel<.72||Math.abs(probe.y-p.y)>.4||blocked(probe.x,probe.z,probe.y,.44))continue
  const value=travel*.48-distance(probe,goal)
  if(value>score){score=value;best={x:probe.x,y:probe.y,z:probe.z}}
 }
 if(best)p.route.unshift(best)
 return !!best
}
function brain(r,p){
 let u=p.input,z=r.zone,t=r.time,loot=r.loot
 if(t<p.id*.061+.36)return
 if(t>=p.think){
  p.think=t+(p.focus?rnum(.14,.28):rnum(.18,.35))
  let prey=r.players.filter(q=>sense(r,p,q)).sort((a,b)=>distance(a,p)-(a===p.focus?5:0)-distance(b,p)+(b===p.focus?5:0))[0]
  if(prey!==p.focus){
   const known=prey&&p.memory?.id===prey.id&&p.memory.until>t
   if(!prey){p.lostAt=t;p.next=Math.min(p.next,t+.41)}
   p.focus=prey;p.react=t+(known?rnum(.19,.38):rnum(.34,.69));p.burst=0;p.acquired=t;p.arcError=null
  }
  if(prey)p.memory={x:prey.x,y:prey.y,z:prey.z,id:prey.id,until:t+5.3}
  else if(!p.memory||p.memory.until<t){
   p.memory=listenForThreat(r,p)
   if(p.memory)p.next=Math.min(p.next,t+.23)
  }
  const urgent=school&&z.warning===levelOf(p.y)&&z.left<21
  const peril=urgent||outsideZone(p,z)||Math.hypot(p.x-z.x,p.z-z.z)>z.r-(school?1:5)
  const danger=prey||(p.memory?.until>t&&t-p.underFire<2?p.memory:null)
  if(expedition&&p.objective!==r.ex.version)p.next=p.evade=p.hold=0
  if(peril||expedition&&onMission(r,p)){p.evade=p.hold=0}
  else if(danger&&t>=p.coverAfter&&!p.search&&(p.hp<56||p.load||t-p.underFire<1.15||p.armor<armorUnit)){
   p.coverAfter=t+1.05
   const flank=cover(r,p,danger)
   if(flank){
    p.route=flank;p.side*=-1
    p.evade=t+.32+flank.length*.17;p.hold=p.evade+1.35
    p.coverAfter=p.hold+.75;p.next=p.hold
   }
  }
  if(!peril&&!prey&&p.heal&&t<p.hold)p.hold=p.next=Math.max(p.hold,t+p.heal+.12)
  // Finish arriving behind cover before stopping to repair or reload.
  if(!prey&&!peril&&!p.route.length&&p.hold>t&&p.memory?.until>t&&
     t-p.lostAt<2.7&&p.armor<armorUnit&&p.heavyPlates&&!p.plates){
   p.hold=p.next=Math.max(p.hold,t+.56)
  }
  // Let movement and exposure disturb the sight picture, while sustained tracking settles.
  const settled=clamp((t-(p.acquired??t))/1.78,0,1)
  const precision=[0,6,9,12].includes(p.weapon)
  const err=mix(.1,precision?.014:.025,settled)*(1+(prey?.speed||0)*.37)
  p.targetError=[rnum(-err,err),rnum(-err*.74,err*.74)]
  if(t>p.next||peril&&p.next>t+3){
   let radius=z.next.r*(t<320?.87:.45)
   let dest={x:z.next.x+rnum(-radius,radius),z:z.next.z+rnum(-radius,radius),y:0}
   let theta=p.id*2*Math.PI/seats+.18*Math.sin(t*.035)+rnum(-.14,.14)
   if(!expedition&&!school&&!train&&t<363){
    let factor=clamp((t%stageSeconds-28)/95,0,1)
    let prior=r.zones[z.stage-1]
    let radius=mix(Math.min(121,prior.r*.85),z.next.r*.83,factor)*rnum(.78,1.02)
    dest={x:clamp(mix(prior.x,z.next.x,factor)+radius*Math.cos(theta),-142,142),y:0,z:clamp(mix(prior.z,z.next.z,factor)+radius*Math.sin(theta),-91,91)}
   }
   if(t-p.landed<35)dest={x:clamp(p.x+rnum(-17,17),-145,145),z:clamp(p.z+rnum(-19,19),-94,94),y:0}
   const unarmed=p.weapon===3
   if(!peril&&!expedition){
    if(!unarmed&&!prey&&p.memory&&t<p.memory.until&&(p.memory.id==null||p.hp>=60)&&distance(p,p.memory)>3){
     dest={...p.memory,x:p.memory.x+p.side*2.6,z:p.memory.z-p.side*1.3}
    }else if(unarmed||!prey&&t<309)dest=supplyGoal(r,p)||dest
   }
   if(expedition){
    dest=runGoal(r,p)
   }else if(train){
    if(prey&&Math.abs(p.y-prey.y)>1.2)dest={...prey}
    else if(!unarmed&&!prey&&!Number.isFinite(dest.t)){
     // Sweep both decks all the way to the far vestibule. A fresh
     // decision at mid-train must not send the bot back to its own end.
     if(!p.patrol)p.patrol={x:0,z:-Math.sign(p.z||1)*42.5,y:p.y>1.6?3.2:0}
     else if(distance(p,p.patrol)<2){
      if(!p.patrol.checked)p.patrol={...p.patrol,checked:true,y:p.patrol.y?0:3.2}
      else p.patrol={x:0,z:-p.patrol.z,y:p.patrol.y}
     }
     dest=p.memory&&p.memory.until>t?p.memory:p.patrol
    }
   }else if(school){
    const route=floorGuide(p,z)
    if(route&&peril)dest={x:p.side*12,z:-1.5,y:(route.goal-1)*4}
    else if(z.final!==undefined&&t>199)dest={...z.next}
    else if(!unarmed&&!Number.isFinite(dest.t)&&t>30&&!(p.memory&&p.memory.until>t)&&!prey){
     const floorIndex=clamp(Math.round(p.y/4),0,3)
     const next=floorIndex===0?1:floorIndex===3?2:floorIndex+(Math.random()<.5?1:-1)
     dest={x:p.side*rnum(1,15),z:-1.5,y:next*4}
    }else if(!Number.isFinite(dest.t)&&!peril)dest={...dest,x:clamp(dest.x,-19,19),z:clamp(dest.z,-7,7),y:p.y}
   }else if(peril||t>382)dest={...z.next,y:0}
   if(prey&&!expedition&&!peril&&!p.load&&!Number.isFinite(dest.t)&&t>p.evade&&distance(p,prey)>guns[p.weapon].range*.83)
    dest={x:prey.x,y:prey.y,z:prey.z}
   if(school&&!peril&&(z.sealed&(1<<levelOf(dest.y))||z.warning===levelOf(dest.y)&&z.left<18))dest={x:p.side*8,z:-1.5,y:levelOf(p.y)*4}
   p.route=path(p,dest)
   p.next=t+(!p.route.length?rnum(.58,1.25):peril?2.1:unarmed?1.18:expedition?rnum(1.35,2.25):rnum(5,10))
  }
  if((!prey||p.weapon===3)&&t>=p.lootNext&&!p.heal&&!p.load&&!p.search&&t>=p.evade){
   let found=!expedition&&options(p,p,r.items,r.drops,-1,r.loot,true).find(k=>{
    const i=gunFor(k.l.t)
    if(p.weapon===3)return k.add?.gun>=0
    if(isPlate(k.l.t)&&peril)return false
    return k.add&&(i<0||!has(p,i)||p.ammo[i]<guns[i].mag)&&(!part(k.l.t)||!p.bag.includes(k.l.t))
   })
   if(found){
    interact(r,p,found.i)
    p.lootNext=t+.55
    if(found.add.gun>=0||isPlate(found.l.t))p.next=t+.27
   }
   if(!p.search&&!p.load&&p.mags[p.weapon]<capacity(p)*.54)reload(p)
  }
  manageKit(r,p,prey)
  if(!prey&&!p.heal&&!p.load&&!peril&&!p.search&&(!p.route.length||t>=p.evade)){
   const type=t>=p.recoverAfter&&recovery(p,t,t<p.hold&&!p.route.length)
   if(type&&inventory(r,p,{type})==='ok'&&p.memory?.until>t){
    p.hold=p.next=t+p.heal+.15
    p.route.length=0
   }
  }else if(p.heal&&(peril||prey&&p.heal>(distance(p,prey)<12?.16:.44))){
   interrupt(p);p.next=t;p.hold=0;p.recoverAfter=t+1.15
  }
 }
 let q=p.focus
 u.gather=!!p.search&&(!q||p.weapon===3&&distance(p,q)>4)
 u.fire=u.loose=false;u.ads=false;u.crouch=false;u.peek=0
 while(p.route.length&&distance(p,p.route[0])<(train?.265:.56))p.route.shift()
 let n=p.route[0]
 u.x=n?n.x-p.x:0;u.z=n?n.z-p.z:0
 // A node is a heading, not a throttle. Only brake at the final destination.
 const step=Math.hypot(u.x,u.z),remaining=step+p.route.length-1
 if(p.route.length>1&&step>.001){u.x/=step;u.z/=step}
 const rush=!!n&&t<p.evade
 if(!p.sprint&&(remaining>3.6||rush))p.sprintUntil=t+.81
 p.sprint=rush||!!n&&(remaining>(p.sprint?1.35:3.6)||t<p.sprintUntil&&remaining>.88)
 u.run=p.sprint&&!p.load&&!p.heal
 if(!n&&!q&&!p.search&&!p.heal&&!p.load)p.next=Math.min(p.next,t+1.2)
 if(p.search){u.x=u.z=0;u.run=false}
 if(!n&&t<p.hold&&!q)u.crouch=true
 const engaged=q?.hp>0&&visible(p,q)&&(!n||t>=p.evade)&&(!u.gather)&&(p.weapon!==3||!n||distance(p,q)<3.8)
 if(engaged){
  const d=distance(p,q),inside=Math.hypot(p.x-z.x,p.z-z.z)<z.r-4
  const A=eyePoint(p),B=eyePoint(q)
  const travel=p.weapon===bowId?d/guns[bowId].arrowSpeed:0
  const lead=Math.min(.83,travel*.91),dx=B.x-A.x+(q.vx||0)*lead,dz=B.z-A.z+(q.vz||0)*lead
  const aim=Math.atan2(dx,-dz),elevation=Math.atan2(B.y-A.y-(p.weapon===6?.244:.318)+.5*guns[bowId].gravity*travel*travel,Math.max(.34,Math.hypot(dx,dz)))
  // Correlated hand corrections instead of snapping to a fresh error
  // sample at each decision. Still use only current line-of-sight targets.
  const arc=p.arcError??=p.targetError.slice()
  for(let j=0;j<2;j++)arc[j]=mix(arc[j],p.targetError[j],.34)
  const offset=angleGap(aim+arc[0],u.yaw)
  u.yaw+=clamp(offset*.31,-.118,.118)
  u.pitch+=clamp((elevation+arc[1]-u.pitch)*.36,-.088,.088)
  u.ads=p.weapon!==3&&!p.load;u.run=false
  if(p.weapon===bowId&&t>p.react&&d<guns[bowId].range&&!p.load&&!p.heal){
   // Begin drawing while tracking. Turning to follow a strafe must not
   // restart the draw. Let go only with the sight settled on the target.
   u.loose=p.drawTicks>=fullDraw&&Math.abs(offset)<.044&&Math.abs(u.pitch-elevation)<.065
   u.fire=!u.loose
   if(u.loose){p.react=t+rnum(.27,.59);p.side*=-1}
  }else if(p.weapon!==bowId&&t>p.react&&Math.abs(offset)<.058&&Math.abs(u.pitch-elevation)<.113&&d<guns[p.weapon].range){
   u.fire=true
   if(p.cd<=dt&&!p.load&&!p.heal&&++p.burst>=[2,6,3,2,5,2,1,9,7,4,2,2][p.weapon]){p.burst=0;p.react=t+(p.weapon===6?1.22:rnum(.36,.82));p.side*=-1}
  }
  if(inside&&(!expedition||!onMission(r,p)&&(!n||d<7))&&(!train||Math.abs(p.y-q.y)<1.2&&(d>4||t-p.underFire<1.3))&&d<Math.min(36,guns[p.weapon].range*.86)&&p.weapon!==3){
   const w=p.side*(.55+.22*Math.cos(t*3.6)),v=d<8?-.63:d>25?.36:0
   u.x=w*Math.cos(aim)+v*Math.sin(aim);u.z=w*Math.sin(aim)-v*Math.cos(aim)
   // Reverse a blocked strafe, rather than spending a burst pushing the wall.
   const clear=(dx,dz)=>{
    const x=p.x+dx*1.15,z=p.z+dz*1.15
    return !(train&&Math.abs(x)>2.24)&&Math.abs(floor(x,z,p.y)-p.y)<.65&&!blocked(x,z,p.y,.39)
   }
   if(!clear(u.x,u.z)){
    if(t>p.strafeAfter&&clear(-u.x,-u.z)){
     p.side*=-1;u.x*=-1;u.z*=-1;p.strafeAfter=t+.52
    }else u.x=u.z=0
   }
   u.crouch=d>14&&t-p.underFire<1.44
   if(d>11&&d<31&&t-p.underFire<2.1&&!p.load&&!p.heal){
    u.peek=p.side;u.x*=.36;u.z*=.36
   }
  }
 }else if(p.memory&&t<p.memory.until&&distance(p,p.memory)<28&&p.weapon!==3){
  const a=Math.atan2(p.memory.x-p.x,p.z-p.memory.z)
  u.yaw+=clamp(angleGap(a,u.yaw)*.26,-.112,.112);u.pitch*=.87
  if(!n||t>=p.evade&&distance(p,p.memory)<10){u.ads=!p.load&&!p.heal;u.run=false}
 }else if(n){
  u.yaw+=clamp(angleGap(Math.atan2(u.x,-u.z),u.yaw)*.29,-.117,.117)
  u.pitch*=.87
 }else if(!p.heal)u.yaw+=dt*.48
 if(!p.heal&&!p.load&&!p.mags[p.weapon]&&!p.ammo[p.weapon])equip(p,[4,9,7,8,1,0,6,12,5,10,11,2,3].find(i=>has(p,i)&&(p.mags[i]||p.ammo[i])))
 if(p.weapon===3&&engaged&&(distance(p,q)<3.8||!n)){u.x=q.x-p.x;u.z=q.z-p.z;u.run=true;u.ads=false}
}
function tick(r){
 if(r.phase==='lobby'&&r.warm)return checkStart(r)
 if(r.phase!=='play')return
 if(train&&r.pause>0){
  // Wait out a transient loss before dealing a new rack of weapons.
  const lost=r.players.find(q=>!q.bot&&!q.ws)
  if(lost&&(!lost.token||Date.now()-lost.left>30000)){
   const victor=r.players[1-lost.id]
   r.forfeit=lost.id;r.waitUntil=0
   victor.place=1;lost.place=2;r.phase='end';r.pause=0;r.winner=victor.id;r.zone=zone(r)
   settle(r);action(r,'end',{winner:r.winner});return
  }
  r.waitUntil=lost?lost.left+30000:0
  if(!lost)r.pause-=dt
  if(r.pause<=0)start(r)
  else r.zone=zone(r)
  return
 }
 r.time+=dt
 if(r.time<0)return
 if(expedition&&runTick(r,dt)){
  r.zone=zone(r);settle(r);action(r,'end',{winner:r.winner});return
 }
 r.zone=zone(r)
 if(expedition&&runLocked(r))return
 for(let p of r.players){
  if(p.hp<=0)continue
  if(!expedition&&r.players.filter(q=>q.hp>0).length<=1)break
  if(p.bot&&!p.drop)brain(r,p)
  else if(p.queue.length)p.input=p.queue.shift()
  let u=p.input
  if(!p.bot&&(!p.ws||Date.now()-p.last>170)){
   u={...empty(),yaw:p.yaw,pitch:p.pitch,crouch:p.crouch>.5,seq:p.receivedSeq}
   p.input=u;p.queue.length=0
  }
  advanceSwitch(p,u)
  if(r.series)recordActivity(r,p,u,dt)
  p.seq=u.seq||p.seq;p.yaw=u.yaw;p.pitch=u.pitch
  if(p.drop){
   advance(p,u,dt);u.jump=false
   if(!p.drop){p.landed=r.time;p.history=[];p.next=0;u.fire=false;u.gather=false}
   else if(p.drop.stage!==1)p.history.push({x:p.x,y:p.y,z:p.z,pitch:p.drop?p.pitch*.42:p.pitch,pace:p.pace,yaw:p.yaw})
   if(p.history.length>10)p.history.shift()
   continue
  }
  // Enforce the same stance priority on queued, combined and legacy inputs.
  if(!p.bot&&(u.crouch||u.peek||u.fire||u.ads||p.heal||p.load))u.run=false
  if(train&&p.bot){
   // Leave room to brake after a sidestep near the roof edge or loading door.
   for(const [axis,limit] of [['x',2.21],['z',45.45]]){
    const projected=p[axis]+p['v'+axis]*.14
    if(Math.abs(projected)>limit&&u[axis]*projected>=0){
     u[axis]=-Math.sign(projected)*.68;p.side=projected<0?1:-1
    }
   }
  }
  p.ads=!!u.ads&&!p.load&&!p.heal
  p.pace=Math.min(1,Math.hypot(u.x,u.z))
  const oldX=p.x,oldZ=p.z
  // Derive these restrictions here. Never trust a client movement multiplier.
  u.treat=p.heal>0
  if(u.treat){u.run=false;u.ads=false}
  if(p.load||u.fire&&!p.ads)u.jump=false
  move(p,u,dt);u.jump=false
  if(p.climb){p.ads=false;u.fire=u.loose=false;u.gather=false;p.search=null}
  if(train&&(p.y<-.36||Math.abs(p.x)>3.18||Math.abs(p.z)>46.58)){
   damage(r,p,200);continue
  }
  const travel=Math.hypot(p.x-oldX,p.z-oldZ)
  if(travel>.001){
   const x=(p.x-oldX)/travel,z=(p.z-oldZ)/travel,cs=Math.cos(p.yaw),sn=Math.sin(p.yaw)
   p.lateral=mix(p.lateral,cs*x+sn*z,.44)
   p.forward=mix(p.forward,sn*x-cs*z,.44)
  }
  if(p.bot){
   p.stuckTime=travel<.005&&p.pace>.41?p.stuckTime+dt:0
   if(p.stuckTime>.62){
    p.stuckTime=0;p.side*=-1
    p.next=!p.focus&&turnAroundObstacle(p)?r.time+.54:0
   }
  }
  p.speed=clamp(travel/(dt*7.6),0,1);p.travel+=travel;p.pace=clamp(p.speed*1.5,0,1)
  advanceHandling(p,dt)
  if(p.search)search(r,p,u)
  p.history.push({x:p.x,y:p.y,z:p.z,pitch:p.pitch,pace:p.pace,yaw:p.yaw,peek:p.peek,crouch:p.crouch,sink:p.pace*(.061-.025*Math.cos(p.travel*4.34)),stride:Math.sin(p.travel*2.17)*p.pace,forward:p.forward,lateral:p.lateral,lean:.045*p.pace});if(p.history.length>10)p.history.shift()
  p.cd=decayDelay(p.cd,u.fire)
  if(p.load>0&&(p.load-=dt)<=0){
   let i=p.weapon,n=Math.min(p.ammo[i],capacity(p,i)-p.mags[i])
   p.mags[i]+=n;p.ammo[i]-=n;p.load=0
  }
  advanceUse(p,dt)
  const draw=p.weapon===bowId?bowStep(p,u,p.cd<=0&&p.mags[bowId]&&!p.heal&&!p.load&&!p.climb):0
  if(p.weapon===bowId?draw:u.fire){
   const before=p.kills
   fire(r,p,draw)
   // A final elimination ends combat before the same tick's zone damage.
   if(p.kills>before&&!r.players.some(q=>q!==p&&q.hp>0))break
  }else if(!p.mags[p.weapon]&&p.ammo[p.weapon]&&p.cd<=0)reload(p)
  if(!p.ws&&!p.bot&&Date.now()-p.left>30000)damage(r,p,200)
  if(Math.floor(r.time)!==Math.floor(r.time-dt)){
   const loss=zoneDamage(p,r.zone)
   if(loss)damage(r,p,loss)
  }
 }
 if(r.arrows.length)flyArrows(r)
 if(expedition)return
 let live=r.players.filter(p=>p.hp>0)
 if(live.length<=1||!train&&r.time>=matchSeconds){
  r.arrows.length=0
  let z=r.zone
  const radius=p=>Math.hypot(p.x-z.x,p.z-z.z,school?p.y-z.y:0)
  live.sort((a,b)=>school?Number(outsideZone(a,z))-Number(outsideZone(b,z))||b.kills-a.kills||b.damage-a.damage||b.hp-a.hp:
   radius(a)-radius(b)||b.kills-a.kills||b.damage-a.damage)
  if(live.length){live[0].place=1;live[0].survival=Math.floor(r.time)}
  if(train&&live.length){
   const won=live[0].id
   r.scores[won]++;r.elapsed+=Math.max(0,r.time)
   for(const p of r.players){
    const a=r.totals[p.id]
    for(const k of ['shot','hits','damage','kills','survival','nGrab'])a[k]=(a[k]||0)+p[k]
   }
   const forfeit=r.players.find(q=>!q.bot&&!q.ws&&(!q.token||Date.now()-q.left>30000))
   if(forfeit)r.forfeit=forfeit.id
   if(!forfeit&&r.scores[won]<(r.target||1)){
    r.lastWin=won;r.pause=5;r.zone=zone(r);return
   }
   r.zone=zone(r)
  }
  r.phase='end';r.winner=live[0]?.id??null
  for(let p of live.slice(1).reverse())damage(r,p,200)
  settle(r)
  action(r,'end',{winner:r.winner})
 }
}
const quant=v=>Math.round(v*10000)/10000
function snapshot(r){
 if(!r.players.some(p=>p.ws?.readyState===1))return
 let players=r.players.map(({id,name,melee,bot,ws,look,air,x,y,z,yaw,pitch,hp,armor,kills,weapon,ads,pace,load,heal,travel,speed,forward,lateral,vy,shot,place,crouch,peek,mods,drop,use,drawTicks})=>({id,name,melee:melee||0,look,air:air||undefined,bot:!!bot,online:!!ws||!!bot,x:quant(x),y:quant(y),z:quant(z),yaw:quant(yaw),pitch:quant(pitch),hp,armor,kills,weapon,ads,pace:quant(pace),load:quant(load),heal:quant(heal),travel:quant(travel),speed:quant(speed),forward:quant(forward),lateral:quant(lateral),vy:quant(vy),shot,place,crouch:quant(crouch),peek:quant(peek),bits:mods[weapon],drop:drop||undefined,use:use||undefined,drawTicks:weapon===bowId&&drawTicks||undefined}))
 let base={event:'state',seed:r.seed,round:r.round||0,phase:r.phase,time:r.time,zone:r.zone,host:r.host,players,drops:r.drops,items:r.items.map(Number).join(''),winner:r.winner}
 const waiting=announceRoom(r)
 if(waiting)base.waiting=waiting
 if(train&&r.phase==='end'){
  base.time=r.elapsed
  base.players=players.map(q=>({...q,kills:r.totals[q.id]?.kills||0}))
 }
 if(r.phase==='end')base.standings=r.players.map(({id,place,damage,kills,survival})=>({id,place,damage,kills,survival,...(train?r.totals[id]:{})})).sort((a,b)=>a.place-b.place)
 const watching=r.players.some(p=>p.ws&&!p.hp)&&r.phase==='play'?players.map((v,i)=>({...v,rounds:r.players[i].mags[v.weapon],heat:r.players[i].heat,moveCone:quant(r.players[i].moveCone)})):null
 // Encode common world data once. Under backpressure skip replaceable snapshots,
 // preserving space on the ordered channel for reliable actions and identity messages.
 let common,observer,aliveFrame,watchFrame
 for(let p of r.players)if(p.ws?.readyState===1&&p.ws.bufferedAmount<49152){
  const kit={id:p.id,climb:p.climb,mags:p.mags,ammo:p.ammo,bag:p.bag,wraps:p.wraps,plates:p.plates,heavyPlates:p.heavyPlates,mods:p.mods,med:p.med,armor:p.armor,owned:p.owned,rack:p.rack,search:p.search,cd:p.cd,heat:p.heat,moveCone:quant(p.moveCone),report:{items:p.nGrab,shots:p.shot,hits:p.hits,damage:p.damage,stamina:quant(p.stamina??100),staminaWait:quant(p.staminaWait||0),winded:!!p.winded,swapTicks:p.swapTicks||0},seq:p.seq,lift:p.lift||0,vx:quant(p.vx),vz:quant(p.vz),vy:p.vy}
  if(expedition&&p.hp&&p.aug?.until>r.time)kit.report.cue=p.aug.cue
  if(coop&&r.ex?.i>=2){
   kit.report.late=p.late
   kit.report.bonus=p.bonus
   kit.report.contributed=p.jobs>0||p.frags>=2
  }
  if(train&&r.phase==='end'){
   const a=r.totals[p.id]
   kit.report={items:a.nGrab||0,shots:a.shot||0,hits:a.hits||0,damage:a.damage||0}
  }
  const observing=!p.hp&&watching
  if(p.ws.compact&&r.phase==='play'){
   // A tunnel's local write buffer does not measure the guest's backlog.
   // Bound outstanding snapshots per guest; never queue obsolete poses.
   if(p.ws.guest||p.ws.roomLimit){
    const ws=p.ws,now=Date.now()
    if(ws.frameRound!==r.round){ws.frameRound=r.round;ws.flight=[]}
    // One flight window per peer, including RTT and jitter. Don't drop
    // to a 1 Hz probe when a healthy but long-distance player fills five slots.
    const window=clamp(Math.ceil((p.rtt||360)/50)+3,5,12)
    if(ws.flight.length>=window){
     if(now-ws.flight.at(-1).sent<1000)continue
     ws.flight.shift()
    }
    ws.flight.push({time:r.time,sent:now})
   }
   const group=observing?(watchFrame??={}):(aliveFrame??={})
   p.ws.send(encodeSnapshot(observing?{...base,players:watching}:base,kit,p.ws,r.serial,group))
  }else{
   p.ws.lastWorld=null
   const prefix=observing?(observer??=JSON.stringify({...base,players:watching}).slice(0,-1)+','):(common??=JSON.stringify(base).slice(0,-1)+',')
   const packet=prefix+JSON.stringify(kit).slice(1)
   // Remote lobby and scoreboard changes go out immediately. A periodic
   // refresh suffices when every byte of the state is unchanged.
   if(!(p.ws.guest||p.ws.roomLimit)||r.phase==='play'||packet!==p.ws.previous||Date.now()-p.ws.lastRoster>=1900){
    if(p.ws.guest||p.ws.roomLimit){p.ws.previous=packet;p.ws.lastRoster=Date.now()}
    p.ws.send(packet)
   }
  }
  if(p.feedSent<r.feed?.length)flushFeed(r,p)
 }
}
io.on('connection',ws=>{
 if(ws.bridged)return
 let p,r,count=0,since=Date.now()
 const unclaimed=setTimeout(()=>{if(!p)ws.close(1008)},ws.guest?14500:22000)
 if(ws.ping)ws.on('pong',()=>ws.pongAt=Date.now())
 const err=reason=>send(ws,{event:'error',reason})
 ws.on('message',raw=>{
  if(Date.now()-since>=1000){since=Date.now();count=0}
  if(++count>125)return ws.close(1008)
  let m;try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(m.type==='ping'){send(ws,{event:'pong',at:num(m.at,1e12)});return}
  if(!p){
   // New gun IDs, deck and seat indices must agree with the client's seed.
   if((ws.roomLimit||m.wire!==undefined)&&m.wire!==wireVersion){err('version');ws.close(1008);return}
   if(m.type==='create'){
    const reason=creationError(ws,roomSize)
    if(reason){err(reason);ws.close(1008);return}
   }
   if(ws.roomLimit){
    if(m.type==='create'&&!rooms.reserve(ws.roomLimit)){err('busy');ws.close(1013);return}
    if(m.type!=='create'&&(typeof m.code!=='string'||!/^([A-F0-9]{6})$/.test(m.code))){err('missing');ws.close(1008);return}
   }
   if(ws.guest){
    const target=rooms.get(m.code)
    if(!target?.friendPass||target.friendPass!==m.pass||m.wire!==wireVersion){
     err('invite');ws.close(1008);return
    }
    if(m.type==='pair'&&ws.pair){ws.pair(target,m.signal);return}
    if(!['join','resume'].includes(m.type)){
     err('invite');ws.close(1008);return
    }
   }
   if(m.type==='create'){
    let code;do{
     const hex=randomBytes(4).toString('hex').slice(0,6).toUpperCase()
     code=school?'A'+hex.slice(1):train?'B'+hex.slice(1):expedition?(coop?'C':'D')+hex.slice(1):hex
    }while(rooms.has(code)||mapForCode(code)!==arenaName)
    r={code,players:[],target:train&&[10,30].includes(m.target)?m.target:1,reserved:!!ws.roomLimit};lobby(r);rooms.set(code,r)
    reserveGroup(r,ws)
    if(ws.share)r.friendPass=randomBytes(16).toString('hex')
   }else if(m.type==='join'||m.type==='resume'){
    r=rooms.get(m.code)
    if(!r)return err('missing')
    if(m.type==='resume'){
     if(typeof m.token!=='string'||m.token.length!==36)return err('expired')
     let old=r.players.find(q=>!q.bot&&q.token===m.token&&(q.ws||Date.now()-q.left<=(r.phase==='lobby'?12000:30000)))
     if(!old||old.account!==ws.account)return err('expired')
     // A duplicated tab must not get into an endless reconnect contest.
     // Detach first, since an in-page peer can fire close synchronously.
     const previous=old.ws
     p=old;old.ws=ws
     if(previous){send(previous,{event:'replaced'});previous.close()}
    }else if(r.phase!=='lobby'||r.warm||r.players.length>=roomSize)return err('full')
    else if(ws.account&&r.players.some(q=>q.account===ws.account))return err('duplicate')
    else if(reservedElsewhere(r,ws,roomSize))return err('reserved')
   }else return
   if(!p){
    p={id:r.players.length,melee:ws.melee||0,name:ws.nickname||(typeof m.name==='string'?m.name:'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,14)||'Operator '+(r.players.length+1),token:token()}
    p.account=ws.account
    p.look=normalizeLook(m.look,p.id);p.air=!school&&!train&&!expedition&&m.air===true
    r.players.push(p);reset(p)
   }
   clearTimeout(unclaimed);ws.pongAt=Date.now();ws.compact=m.wire===wireVersion
   ws.deltas=ws.compact&&m.deltas===1
   ws.readyGate=m.readyGate===1
   p.drawTicks=p.drawSeq=0
   p.ws=ws;p.last=Date.now();p.queue=[];p.input={...empty(),yaw:p.yaw,pitch:p.pitch};p.seq=p.receivedSeq=0;p.rtt=0;p.probe=null;if(r.unused||(ws.share&&r.friendPass))r.host=p.id;r.unused=0
   if(m.type==='resume'&&m.round===r.round&&Number.isInteger(m.seen))p.feedSent=clamp(m.seen,0,r.feed?.length||0)
   send(ws,{event:'joined',code:r.code,token:p.token,id:p.id,ackInputs:true})
   ws.share?.(r)
   snapshot(r);return
  }
  if(p.ws!==ws)return
  if(m.type==='answer'&&ws.answer){ws.answer(m.id,m.signal);return}
  if((ws.guest||ws.roomLimit)&&(m.type==='seen'||m.type==='input'&&Number.isFinite(m.ack))){
   const at=m.type==='seen'?m.at:m.ack
   if(ws.flight&&m.round===ws.frameRound){
    const i=ws.flight.findIndex(entry=>entry.time===at)
    if(i!==-1){ws.flight.splice(0,i+1);ws.pongAt=Date.now()}
   }
   if(m.type==='seen')return
  }
  if(m.type==='leave'){
   if(ws.share)r.friendPass=null
   p.left=0;p.token=null;p.search=null;p.queue=[];p.ws=null
   const other=r.players.find(q=>q.ws)
   if(!other){
    // Only a disconnected player can need the grace period. Release a
    // deliberately vacated slot before confirming closure to the client.
    if(r.players.some(q=>q.token))r.unused=Date.now()
    else{settle(r,true);rooms.delete(r.code)}
   }
   else if(p.id===r.host)r.host=other.id
   if(r.phase==='play'&&!r.pause&&p.hp&&(expedition||r.players.filter(q=>q.hp).length>1))damage(r,p,200)
   ws.close();return
  }
  if(m.type==='echo'&&p.probe&&m.n===p.probe.n){
   ws.pongAt=Date.now()
   const sample=clamp(performance.now()-p.probe.at,0,750)
   p.rtt=p.rtt?mix(p.rtt,sample,.24):sample;p.probe=null
   return
  }
  // Check before receivedSeq or any inventory state can change.
  if(m.round!==undefined&&m.round!==(r.round||0))return
  if(m.type==='entry'&&r.phase==='lobby'){p.air=!school&&!train&&!expedition&&m.air===true;return}
  if(m.type==='prepared'&&r.warm&&m.gate===r.warm.id){
   ws.prepared=m.gate;return
  }
  if(p.id===r.host&&m.type==='start'&&r.phase==='lobby'){
   if(boardingCount(r))return err('party_wait')
   requestStart(r)
  }
  if(p.id===r.host&&m.type==='again'&&r.phase==='end')lobby(r)
  if(expedition&&r.phase==='play'){
   if(m.round!==r.round||m.stage!==r.ex.i)return
   if(m.type==='draft'){draftMessage(r,p,m);return}
  }
  if(r.phase!=='play'||p.hp<=0||r.pause>0||p.climb&&m.type!=='input')return
  if(expedition){
   if(m.type==='pass'){
    if(m.round===r.round)passParcel(r,p,m.stage,m.version)
    return
   }
   if(m.type==='take')return
   if(runLocked(r)){
    if(m.type==='input'&&Number.isSafeInteger(m.seq)&&m.seq>p.receivedSeq&&m.seq<=1e9)p.seq=p.receivedSeq=m.seq
    return
   }
  }
  if(m.type==='input'){
   if(!Number.isSafeInteger(m.seq)||m.seq<=p.receivedSeq||m.seq>1e9)return
   p.last=Date.now();p.receivedSeq=m.seq
   // A cancel click (including held samples in a burst) belongs entirely
   // to treatment. Only a fresh release can arm the next trigger press.
   if(p.blockTrigger||p.heal>0){
    p.blockTrigger=!!(m.fire||m.loose)
    if(p.blockTrigger)m={...m,fire:false,loose:false}
   }
   p.queue.push({x:num(m.x),z:num(m.z),yaw:num(m.yaw,1e5),pitch:num(m.pitch,1.51),jump:!!m.jump,crouch:!!m.crouch,peek:num(m.peek),gather:!!m.gather,fire:!!m.fire,loose:p.weapon===bowId&&!!m.loose,ads:!!m.ads,run:!!m.run,seq:num(m.seq,1e9)})
   if(p.queue.length>2){
    const lost=p.queue.shift()
    // Keep a one-tick click or jump that arrived in a burst.
    if(lost.jump)p.queue[0].jump=true
    if(p.weapon===bowId){
     // Coalesce late release with the aim at that edge, never manufacture
     // extra draw time from several held samples delivered in one packet.
     if(lost.loose&&!lost.fire)Object.assign(p.queue[0],{fire:false,loose:true,yaw:lost.yaw,pitch:lost.pitch})
    }else if(lost.fire)p.queue[0].fire=true
   }
  }else if(r.time>=0&&!p.drop){
   if(m.type==='cancelUse'){
    if(p.heal>0&&m.use===p.use){
     interrupt(p)
     lowerBow(p) // Also clears held and queued gunfire.
     p.blockTrigger=true
    }
    return
   }
   if(itemAction(m.type)||['fit','discard','loot','arrange'].includes(m.type)){
    const result=inventory(r,p,m)
    send(p.ws,{event:'inventory',result,use:result==='ok'&&p.use||undefined})
    return
   }
   if(m.type==='take')interact(r,p,m.i,!!m.sweep,m.pack)
   if(m.type==='cancelSearch')p.search=null
   if(m.type==='weapon')equip(p,m.i)
   if(m.type==='reload')reload(p)
  }
 })
 ws.on('error',()=>ws.terminate())
 ws.on('close',()=>{
  clearTimeout(unclaimed)
  if(!p||p.ws!==ws)return
  p.drawTicks=p.drawSeq=0
  p.ws=null;p.search=null;p.left=Date.now();p.input={...empty(),yaw:p.yaw,pitch:p.pitch};p.queue=[]
  const other=r.players.find(q=>q.ws)
  if(!other)r.unused=Date.now()
  else if(p.id===r.host)r.host=other.id
 })
})
function wsAlive(ws){
 if(!ws.ping&&ws.owner)return true
 if(Date.now()-ws.pongAt>16000){ws.terminate();return false}
 if(ws.readyState===1&&ws.ping)ws.ping()
 return true
}
let last=performance.now(),debt=0
setInterval(()=>{
 let now=performance.now(),gap=now-last;debt+=Math.min(300,gap)*speed;last=now
 while(debt>=dt*1000){
  for(let r of rooms.values()){
   if(r.phase!=='play'){tick(r);continue}
   const started=performance.now()
   tick(r)
   ;(r.costs??=[]).push(performance.now()-started)
  }
  debt-=dt*1000
 }
 for(let r of rooms.values()){
  if(r.unused&&Date.now()-r.unused>(r.players.some(p=>p.token)?35000:1000)){settle(r,true);rooms.delete(r.code);continue}
  if(r.phase==='lobby'&&r.players.some(q=>!q.ws&&Date.now()-q.left>12000)){
   const host=r.players[r.host]
   r.players=r.players.filter(q=>q.ws||Date.now()-q.left<=12000)
   r.players.forEach((q,i)=>{q.id=i;send(q.ws,{event:'seat',id:i})})
   r.host=host?.ws?host.id:r.players.find(q=>q.ws)?.id??0
  }
  r.maxGap=Math.max(r.maxGap||0,gap)
  if(now>=(r.probeDue??0)){
   r.probeDue=now+1500
   const costs=r.costs||[]
   costs.sort((a,b)=>a-b)
   const step95=Math.round((costs[Math.ceil(costs.length*.95)-1]||0)*100)/100
   costs.length=0
   for(const p of r.players)if(p.ws){
    if(wsAlive(p.ws)===false)continue
    p.probe={n:randomBytes(5).toString('hex'),at:performance.now()}
    send(p.ws,{event:'probe',n:p.probe.n,loop:Math.round(r.maxGap),step95})
   }
   r.maxGap=0
  }
  // The Windows timer quantum can be 15.6 ms. Schedule by elapsed time so
  // a delayed callback cannot silently reduce the network rate to 10 Hz.
  if(r.sentPhase!==r.phase||now>=r.snapshotDue){
   const period=r.phase==='play'?50:200
   r.snapshotDue=r.sentPhase===r.phase&&now-r.snapshotDue<period?r.snapshotDue+period:now+period
   r.sentPhase=r.phase;snapshot(r)
  }
 }
},1000/60)
io.on('error',e=>{
 if(e.code==='EADDRINUSE'){console.error('Port already in use. If Foundry is running, open http://localhost:'+port);process.exit(1)}
 else{console.error(e);process.exit(1)}
})
const port=privateHost?0:Number(process.env.PORT)||7071
if(!child)server.listen(port,privateHost||cloud?'127.0.0.1':process.env.HOST||'127.0.0.1',()=>{
 if(cloud){console.log('FOUNDRY CLOUD listening on loopback '+server.address().port);return}
 if(privateHost){console.log('FOUNDRY FRIENDS http://127.0.0.1:'+server.address().port+'/?friends=1');return}
 console.log('FOUNDRY 07   http://localhost:'+port)
 if(process.env.HOST==='0.0.0.0')for(let net of Object.values(networkInterfaces()).flat())if(net.family==='IPv4'&&!net.internal)console.log('LAN  http://'+net.address+':'+port)
})
