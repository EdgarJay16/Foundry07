import {station} from './yard.mjs'
// Normal-speed room test, all actions use the public protocol.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {loot,spawns,distance,walkSpeed} from '../public/world.mjs'
const port=23500+Math.floor(Math.random()*400)
const server=spawn(process.execPath,['tools/range.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',F07_TEST_SPEED:'1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
const sleep=t=>new Promise(r=>setTimeout(r,t))
async function until(test,ms=5400){
 const deadline=Date.now()+ms
 while(!test()){if(Date.now()>deadline)throw Error('Timeout '+test);await sleep(12)}
}
const seats=[]
async function open(v){
 const ws=new WebSocket('ws://127.0.0.1:'+port)
 const c={ws,seq:0,u:{},sent:0,results:[],shots:[],grabs:[],send:m=>ws.send(JSON.stringify(m))}
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.event==='state'){c.s=m;c.p=m.players[m.id]}
  if(m.event==='joined')c.key=m
  if(m.event==='inventory')c.results.push(m.result)
  if(m.event==='shot')c.shots.push(m)
  if(m.event==='grab')c.grabs.push(m)
  if(m.event==='probe')c.send({type:'echo',n:m.n})
 }
 await once(ws,'open');c.send(v);await until(()=>c.p)
 return c
}
let c,timer
const input=()=>{if(c?.ws.readyState===1&&!c.paused)c.send({type:'input',seq:++c.seq,...c.u})}
async function moveTo(x,z){
 const seconds=Math.hypot(x-c.p.x,z-c.p.z)/walkSpeed
 await until(()=>{
  const dx=x-c.p.x,dz=z-c.p.z
  c.u={x:dx,z:dz}
  return Math.hypot(dx,dz)<.38
 },Math.max(5400,Math.ceil((seconds+1.5)*1000)))
 c.u={};await sleep(190)
}
async function take(t){
 const i=loot.findIndex(o=>o.t===t&&distance(o,c.p)<2.6)
 assert(i>=0,JSON.stringify({t,x:c.p.x,z:c.p.z}))
 const n=c.grabs.length
 c.send({type:'take',i});c.send({type:'take',i})
 await until(()=>c.grabs.length>n);await sleep(128)
 assert.equal(c.grabs.length,n+1);assert.equal(c.s.items[i],'0')
}
async function kit(msg,expect='ok'){
 await sleep(205)
 const j=c.results.length
 c.send(msg);await until(()=>c.results.length>j)
 assert.equal(c.results.at(-1),expect,JSON.stringify(msg))
 await sleep(87)
}
try{
 await once(server.stdout,'data')
 c=await open({type:'create',name:'KIT'})
 seats.push(c)
 for(let i=1;i<spawns.length;i++)seats.push(await open({type:'join',code:c.key.code,name:'TARGET '+i}))
 c.send({type:'start'});await until(()=>c.s.time>.03&&!c.p.drop)
 assert.equal(c.p.weapon,3);assert(c.s.ammo.every(v=>!v))
 timer=setInterval(input,1000/30)
 // The authored equipment lane stays fixed when seat spacing changes.
 const x=-100
 await moveTo(x,spawns[0].z)
 assert.equal(c.s.report.stamina,100)
 assert.equal(c.s.report.winded,false)
 await moveTo(x,81.88);await take(8);await take(11);await take(6)
 assert.equal(c.p.weapon,4);assert(!c.p.bits)
 await kit({type:'fit',i:4,t:8})
 await kit({type:'fit',i:4,t:11})
 await kit({type:'fit',i:4,t:8},'missing')
 assert.equal(c.p.bits,9);assert.equal(c.s.bag.length,0)
 assert(seats.every(s=>s.s.players[0].bits===9))
 c.send({type:'reload'});await until(()=>c.p.load>0)
 await kit({type:'fit',i:4,t:11,remove:true},'busy')
 await until(()=>c.s.mags[4]===40);assert.equal(c.s.ammo[4],44)
 c.u={peek:1,yaw:0,ads:true};await until(()=>c.p.peek>.99)
 c.u.fire=true;await until(()=>c.shots.length>=5);c.u={yaw:.76};await sleep(360)
 assert(c.shots.every(s=>s.bits===9&&s.from[0]>x+.245))
 assert.equal(c.s.mags[4]+c.s.ammo[4]+c.shots.length,84)
 c.paused=true;await sleep(260)
 assert(Math.abs(c.p.yaw-.76)<.01)
 const key=c.key,rounds=c.s.mags[4]
 c.ws.close();await until(()=>!seats[1].s.players[0].online)
 c=seats[0]=await open({type:'resume',code:key.code,token:key.token})
 assert.equal(c.s.mags[4],rounds);assert.equal(c.p.bits,9)
 console.log('PASS authenticated rejoin, conserved reserve, bare gun, visible mounts, lean origin, frozen heading')
 await kit({type:'fit',i:4,t:11,remove:true});assert.equal(c.s.mags[4],28)
 await kit({type:'discard',kind:'weapon',i:4})
 assert.equal(c.p.weapon,3);assert(!c.s.owned[4]);assert.equal(c.s.drops[0].contents.parts[0],8)
 await kit({type:'discard',kind:'weapon',i:4},'missing')
 c.u={gather:true};c.send({type:'take',i:loot.length})
 await until(()=>c.s.owned[4]);c.u={}
 assert.equal(c.s.mods[4],1);assert.deepEqual(c.s.bag,[11])
 assert.equal(c.s.mags[4]+c.s.ammo[4]+(40-rounds),84)
 await moveTo(x+1,81)
 await take(7);assert.equal(c.p.weapon,5)
 await kit({type:'fit',i:5,t:9},'incompatible')
 c.u={fire:true};await until(()=>c.s.mags[5]===5);c.u={}
 await moveTo(x,73.8);await take(14);assert.equal(c.p.armor,50)
 assert.equal(c.s.plates,1);assert.equal(c.s.heavyPlates,0)
 assert(!c.p.heal&&!c.p.use)
 await kit({type:'plate',duration:0,value:1000})
 assert(c.p.heal>1&&c.p.use==='plate'&&c.p.armor===50&&c.s.plates===1)
 await kit({type:'discard',kind:'plate',i:0},'busy')
 c.send({type:'cancelUse',use:'plate'});await until(()=>!c.p.heal)
 assert.equal(c.s.plates,1);assert.equal(c.p.armor,50)
 await kit({type:'plate'});await until(()=>c.p.armor===75)
 assert.equal(c.s.plates,0);await kit({type:'plate'},'missing')
 console.log('PASS drop, duplicate rejection, search and re-equip, shotgun fire, field armor')
}finally{
 clearInterval(timer);for(const p of seats)p.ws.close();server.kill()
}
