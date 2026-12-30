import {bench,station} from './yard.mjs'
// Offline geometric rules and an actual full-room pickup race. Uses the fixed descent fixture in yard.mjs.
import {path} from '../navigation.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {spawns,loot,trace,dir,guns,box,blocked,distance,eyeHeight,move} from '../public/world.mjs'
import {supplies,transfer,fallen,options,has,inReach,characterHit,reserve,cone,resolveShot} from '../public/arsenal.mjs'
import {advanceArrow,launchArrow} from '../public/arrow-flight.mjs'
import {fullDraw} from '../public/archery.mjs'
const player=()=>({...spawns[0],vy:0,yaw:0,pitch:0,weapon:2,owned:[false,false,true,true],mags:[0,0,15,1],ammo:[0,0,45],armor:0,med:1})
const all='1'.repeat(loot.length),p=player(),give=(p,l)=>transfer(p,l,supplies(p,l))
for(let [i,v] of loot.entries()){
 const origin={...v,pitch:-1.48,yaw:0}
 assert(inReach(origin,v),'item embedded '+i)
 assert(!inReach({...origin,y:v.y+6},v))
}
const {armor,...backpack}=p
const onPlate={x:loot[2].x,y:0,z:loot[2].z,yaw:0,pitch:0,armor:0}
for(const armor of [0,97,100])assert.equal(options({...onPlate,armor},backpack,all).find(v=>v.i===2).add.plates,1)
assert.equal(options(onPlate,{...backpack,plates:4},all).find(v=>v.i===2).add,null)
p.x=(loot[0].x+loot[1].x)/2;p.z=89.6;p.yaw=1.31
assert.equal(options(p,p,all)[0].i,1)
p.yaw=-1.31;assert.equal(options(p,p,all)[0].i,0)
give(p,loot[0]);p.mags[1]=0
give(p,loot[0])
assert.equal(p.mags[1],0);assert.equal(p.ammo[1],96)
p.ammo[1]=0;assert(has(p,1));give(p,{t:2})
assert.equal(p.ammo[1],32)
p.armor=100;p.med=3;p.plates=4
assert.equal(supplies(p,{t:4}),null);assert.equal(supplies(p,{t:3}),null)
p.ammo=reserve.slice()
assert(!supplies(p,loot[0]));assert.equal(options(p,p,all)[0].i,1)
const fallenPlayer=player();give(fallenPlayer,loot[1])
let pack=fallen(fallenPlayer),buyer=player()
const rounds=pack.contents.rounds.slice()
assert(give(buyer,pack));assert(!supplies(buyer,pack))
assert(has(buyer,0));assert.equal(buyer.med,2)
for(let i=0;i<3;i++)assert.equal(pack.contents.rounds[i]+buyer.ammo[i],rounds[i]+(i===2?45:0))
box(-100.48,1,89.31,.13,2,.94,'crete','block')
assert(!inReach(p,loot[0]));assert(inReach(p,loot[1]))
assert(cone(0,1,0,0,0)<cone(0,0,0,0,0))
let test=(x,y,d=41)=>characterHit([x,y,0],[0,0,-1],{x:0,y:0,z:-40,yaw:Math.PI},d)
assert(test(0,1.625)?.head);assert.equal(test(0,1.2)?.head,false)
assert(!test(.29,1.63));assert(!test(0,.22));assert(!test(0,1.63,39))
for(const [x,y,region] of [[0,1.64,'head'],[0,1.23,'chest'],[0,.94,'abdomen'],[.28,1.15,'arm'],[.14,.27,'leg']]){
 assert.equal(test(x,y)?.region,region)
 const shooter={...player(),id:0,heat:0},target={id:1,hp:100,x:0,y:60,z:-5,yaw:Math.PI},from=[x,60+y,0]
 const regions=[]
 function contact(q,n,head,area){
  assert.equal(q,target);assert.equal(head,area==='head')
  regions.push(area)
  return {amount:n}
 }
 resolveShot(shooter,[[target,target]],from,contact,true,()=>0)
 shooter.weapon=12
 const arrow=launchArrow(shooter,from,fullDraw,()=>0)
 for(let i=0;i<2;i++)if(advanceArrow(arrow,1/30,[target],(q,n,head,shot,area)=>contact(q,n,head,area)))break
 assert.deepEqual(regions,[region,region])
}
let duck=player()
for(let j=0;j<6;j++)move(duck,{crouch:true,x:0,z:0},1/30)
assert(eyeHeight(duck)<1.15)
assert(!characterHit([0,1.64,0],[0,0,-1],{x:0,y:0,z:-30,crouch:1,yaw:0},40))
assert(characterHit([0,1.19,0],[0,0,-1],{x:0,y:0,z:-30,crouch:1,yaw:0},40)?.head)
box(duck.x,1.632,duck.z,1,.166,1,'steel','test')
for(let j=0;j<10;j++)move(duck,{x:0,z:0},1/30)
assert(eyeHeight(duck)<1.35,'Crouch must stick under a low ceiling')
console.log('PASS '+loot.length+' pickup sites, aim priority, proximity, wall, height, reserve cap, empty slot, transfer conservation, hit geometry')
if(process.argv.includes('--geometry'))process.exit(0)
const wait=m=>new Promise(r=>setTimeout(r,m))
const port=23101+Math.floor(Math.random()*500)
const server=spawn(process.execPath,['tools/range.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:'1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
const clients=[]
async function until(fn,max=15500){
 const limit=Date.now()+max
 while(!fn()){if(Date.now()>limit)throw Error('Timeout '+fn);await wait(20)}
}
async function join(code){
 let ws=new WebSocket('ws://127.0.0.1:'+port)
 let c={ws,send:m=>ws.send(JSON.stringify(m)),input:{},count:0,grabs:[]}
 ws.onmessage=e=>{
  let m=JSON.parse(e.data);c[m.event]=m
  if(m.event==='state')c.p=m.players[m.id]
  if(m.event==='grab')c.grabs.push(m)
 }
 await once(ws,'open')
 c.send({type:code?'join':'create',code,name:'F'+clients.length})
 await until(()=>c.p)
 clients.push(c)
 return c
}
let loop
try{
 await once(server.stdout,'data')
 const owner=await join()
 for(let i=1;i<spawns.length;i++)await join(owner.joined.code)
 const target=clients[1],other=clients[2]
 owner.send({type:'start'});await until(()=>owner.state.time>.1)
 loop=setInterval(()=>{for(let c of clients)if(c.p.hp)c.send({type:'input',seq:++c.count,...c.input})},1000/30)
 owner.send({type:'take',i:0});await wait(125);assert(!owner.grabs.length)
 await until(()=>clients.every(c=>!c.p.drop))
 for(const c of [owner,target,other]){
  for(const i of station[c.p.id].slice(c===other?1:0,2))c.send({type:'take',i})
 }
 await until(()=>[owner,target,other].every(c=>c.state.med===1&&c.p.weapon===(c===other?3:2)))
 for(let j=0;j<2;j++)target.send({type:'take',i:bench[target.p.id][j]})
 await until(()=>target.state.bag.length===2)
 owner.input={fire:true,ads:true,yaw:Math.PI/2,pitch:-.012}
 await until(()=>!target.p.hp)
 const id=loot.length
 assert(owner.state.drops.length===1&&owner.state.items[id]==='1')
 const approach=async c=>{
  const steps=path(c.p,target.p)
  await until(()=>{
   while(steps.length&&distance(steps[0],c.p)<.88)steps.shift()
   let n=steps[0]||target.p
   c.input={x:n.x-c.p.x,z:n.z-c.p.z,run:true}
   return distance(c.p,target.p)<1.8
  })
  c.input={}
 }
 await Promise.all([owner,other].map(approach))
 await wait(186)
 assert(distance(owner.p,target.p)<2.65&&distance(other.p,target.p)<2.65)
 const row={type:'loot',i:id,round:owner.state.round,key:'p22',rev:owner.state.drops[0].rev}
 owner.send(row);other.send(row)
 await until(()=>owner.inventory&&other.inventory)
 assert.deepEqual([owner.inventory.result,other.inventory.result].sort(),['changed','ok'])
 await until(()=>owner.state.bag.length+other.state.bag.length===1)
 assert.deepEqual([...owner.state.bag,...other.state.bag],[22])
 assert.deepEqual(owner.state.drops[0].contents.parts,[21])
 await wait(190)
 owner.inventory=null;owner.send({...row,key:'p21'})
 await until(()=>owner.inventory);assert.equal(owner.inventory.result,'changed')
 assert.deepEqual(owner.state.drops[0].contents.parts,[21])
 console.log('PASS concurrent selective pickup, exact part kind and stale revision rejection')
 const start=(c)=>{c.input={gather:true};c.send({type:'take',i:id})}
 start(owner)
 await until(()=>owner.state.search)
 await wait(160)
 owner.input={};owner.send({type:'cancelSearch'})
 await until(()=>!owner.state.search);await wait(770)
 assert.equal(owner.state.med,1);assert.equal(owner.state.items[id],'1')
 start(owner);start(other)
 await until(()=>owner.state.search&&other.state.search)
 await until(()=>!owner.state.search&&!other.state.search)
 await wait(200)
 assert.equal(owner.state.med+other.state.med,3)
 assert.equal(owner.state.ammo[2]+other.state.ammo[2],75)
 assert.deepEqual([...owner.state.bag,...other.state.bag].sort(),[21,22])
 assert.equal(owner.state.items[id],'0')
 owner.send({type:'take',i:id});await wait(159)
 assert.equal(owner.state.med+other.state.med,3)
 console.log('PASS normal-speed full-room reach, death pack, cancel, two searchers, stale requests, once-only supplies')
 const fitter=clients[4],rowIds=bench[fitter.p.id]
 fitter.send({type:'take',i:rowIds[3]})
 await until(()=>fitter.p.weapon===6)
 const plan={type:'loot',i:rowIds[0],round:fitter.state.round,key:'',rev:0,mount:6,replacing:2}
 const expect=async (action,result)=>{
  fitter.inventory=null;fitter.send(action);await until(()=>fitter.inventory)
  assert.equal(fitter.inventory.result,result)
 }
 await expect(plan,'changed')
 assert.equal(fitter.state.items[plan.i],'1')
 await expect({...plan,replacing:0},'ok')
 await until(()=>fitter.p.bits===64)
 assert.equal(fitter.state.items[plan.i],'0')
 assert.equal(fitter.state.bag.length,0)
 await wait(205)
 await expect({type:'discard',kind:'weapon',i:6},'ok')
 await until(()=>fitter.state.items[id]==='1')
 const stock=fitter.state.drops[0]
 assert.deepEqual(stock.contents.parts,[21])
 fitter.send({type:'take',i:rowIds[4]});await until(()=>fitter.p.weapon===7);await wait(201)
 const packFit={...plan,i:id,mount:7,replacing:0,rev:stock.rev,key:'p21'}
 await expect({...packFit,key:''},'changed')
 await expect({...packFit,key:'p23'},'changed')
 await expect(packFit,'ok')
 await until(()=>fitter.state.mods[7]===64)
 assert.equal(fitter.state.drops[0].contents.gun,6)
 assert.equal(fitter.state.drops[0].contents.parts.length,0)
 assert.equal(fitter.state.bag.length,0)
 console.log('PASS mount direct from ground and pack, stale destination and wrong key rejected')
}finally{clearInterval(loop);for(let c of clients)c.ws.close();server.kill()}
