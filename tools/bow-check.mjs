// Exercise the same world trace, socket frame format and drill as play.
import assert from 'node:assert/strict'
import {guns} from '../public/world.mjs'
import {gunFor,discard,fit,freshLoadout,attachments,capacity} from '../public/loadout.mjs'
import {supplies,transfer,fallen,entries,arrowTrace,resolveShot} from '../public/arsenal.mjs'
import {encodeSnapshot,decoder} from '../public/wire.mjs'
import {createRange,installDeck,line} from '../public/range.mjs'
import * as T from 'three/webgpu'
import {compoundBow,bowAction,arrowEffects} from '../public/bow.mjs'
import {fullDraw,minimumDraw,nockTime,drawLimit,steadyUntil,arrowSpread,arrowProfile,bowCant} from '../public/archery.mjs'
import {levelWeapon} from '../public/weapon-actions.mjs'
import {sightHeight} from '../public/sight-fit.mjs'

const i=gunFor(27),g=guns[i]
assert.equal(g.id,'bow')
const player=()=>({...freshLoadout(),weapon:3,x:0,y:0,z:0,id:0})
const give=(p,item,key='')=>{
 const plan=supplies(p,item,key)
 assert(plan)
 transfer(p,item,plan)
}
const p=player()
give(p,{t:27});p.weapon=i
assert.equal(p.mags[i],40)
assert.equal(p.ammo[i],0)
assert.equal(capacity(p),40)
assert.deepEqual(attachments.filter(a=>a.allow.includes(i)).map(a=>a.id),[8,9,21])
give(p,{t:9});assert.equal(p.mods[i],2)
for(const a of attachments.filter(a=>a.slot!==0))assert.equal(fit(p,i,a.id,false),'incompatible')

const link={deltas:true},decode=decoder()
const state=time=>decode(JSON.parse(encodeSnapshot({round:1,seed:42,items:'',time,drops:[],players:[{...p,rounds:p.mags[i]}]},p,link,0)))
assert.equal(state(11).players[0].weapon,i)
for(const remaining of [39,12,1,0]){
 p.mags[i]=remaining
 const decoded=state(12-remaining/100)
 assert.equal(decoded.players[0].rounds,remaining);assert.equal(decoded.mags[i],remaining)
 assert.equal(decoded.mods[i],2)
 assert.equal(supplies(p,{t:2}),null)
 assert.equal(supplies(p,{t:27}),null)
 assert(!discard(p,'ammo',i))
 const pack=fallen(p),next=player()
 assert(!entries(pack.contents).some(r=>r.ammo===i))
 give(next,pack,'g'+i)
 assert.equal(next.mags[i],remaining);assert.equal(pack.contents.rounds[i],0)
 const drop=discard(p,'weapon',i)
 give(p,drop)
 assert.equal(p.mags[i],remaining);assert.equal(p.ammo[i],0)
}
const from=[0,121.61,0],ray=[0,0,-1]
const clear=arrowTrace(from,ray,[])
assert.equal(clear.d,g.range)
assert(Math.abs(from[1]-clear.to[1]-g.gravity/2*(clear.d/g.arrowSpeed)**2)<1e-5)
const target={id:1,x:0,y:120,z:-50,yaw:Math.PI}
const poses=[[target,target]]
const pitch=.5*Math.asin(50*g.gravity/g.arrowSpeed**2)
assert.equal(arrowTrace(from,ray,poses).target,undefined)
const actor={...p,weapon:i,vy:0,yaw:0,pitch,heat:0,sight:1,speed:0}
const {hit,shot}=resolveShot(actor,poses,from,(q,amount)=>({amount,kill:false}),true,()=>0)
// Low-power profiles are physics fixtures only. No live partial draw can fire.
assert.equal(minimumDraw,fullDraw)
const partial=resolveShot({...actor},poses,from,()=>assert.fail('partial draw should fall short'),true,()=>0,5)
assert(!partial.hit&&partial.shot.flight>shot.flight)
const short=arrowProfile(g,5)
assert(short.damage<g.damage&&short.arrowSpeed<g.arrowSpeed)
assert(arrowSpread(5)>arrowSpread(drawLimit));assert.equal(arrowSpread(steadyUntil),0)
assert(arrowSpread(drawLimit)>0)
assert.equal(shot.victim,target.id)
assert(hit.head);assert(hit.amount>g.damage)
installDeck()
const blocked=arrowTrace([line.x,line.y+1.61,line.z],ray,[[target,{...target,...line,z:line.z-49}]])
assert(!blocked.target)
assert.equal(blocked.surface.tag,'baffle')
assert(Math.abs(shot.flight-50/g.arrowSpeed)<.003)
const scene=new T.Scene(),fx=arrowEffects(scene,g),batch=scene.getObjectByName('CB-40 flights')
const end=[0,120.61,-40],flight=40/g.arrowSpeed
for(let n=0;n<20;n++)fx.launch({from,to:end,flight,normal:[0,0,1]})
fx.draw(flight/2);assert.equal(batch.count,12)
assert(Math.abs(batch.instanceMatrix.array[13]-(121.11+g.gravity*flight**2/8))<.001)
fx.draw(flight/2);assert(Math.abs(batch.instanceMatrix.array[14]+40)<.03)
fx.draw(9);assert(!batch.visible)
const events=[]
const range=createRange(m=>events.push(m),()=>0)
range.select(i)
let seq=0
const hold=(n,fire=true,loose=false,ads=true)=>{while(n--)range.step({x:0,z:0,fire,loose,ads,yaw:0,pitch:0,seq:++seq})}
const release=(ads=true)=>hold(1,false,true,ads)
hold(fullDraw+5,false)
assert.equal(range.player.drawTicks,0)
hold(minimumDraw-1);release();assert.equal(range.player.mags[i],40)
assert.equal(range.player.drawTicks,0)
hold(minimumDraw);hold(1,false);release();assert.equal(range.player.mags[i],40)
hold(fullDraw-6);hold(6,true,false,false)
assert.equal(range.player.ads,false)
assert.equal(range.player.drawTicks,fullDraw)
assert.equal(range.player.mags[i],40)
release(false);assert.equal(events.at(-1).draw,fullDraw)
release(false)
assert.equal(range.player.mags[i],39)
hold(90);assert(range.player.drawTicks>fullDraw)
assert.equal(range.player.mags[i],39)
range.mount(8);range.setOption('endless');range.reload()
range.select(4);range.select(i)
release()
assert.equal(range.player.mags[i],39)
for(let n=0;n<43;n++){hold(fullDraw+Math.ceil(nockTime*30)+1);release()}
assert.equal(range.player.mags[i],0)
assert.equal(range.scores[i].shots,40)
assert.equal(range.player.load,0)
range.reset();assert.equal(range.player.mags[i],40)
for(const bits of [0,1,2,64]){
 const mount=new T.Group()
 for(const ads of [0,1])for(const ticks of [0,16,24,27,fullDraw,drawLimit]){
  levelWeapon(mount,i,bits,ads,bowCant(ticks,ads))
  assert.equal(mount.rotation.z,-bowCant(ticks,ads))
  assert.equal(mount.rotation.z<0,ticks<fullDraw)
  if(ads){
   const centre=new T.Vector3(0,sightHeight(i,bits),0).applyQuaternion(mount.quaternion).add(mount.position)
   assert(Math.hypot(centre.x,centre.y)<1e-6)
  }
 }
}
for(const low of [true,false]){
 const bow=compoundBow(low).clone(),pose=bowAction(bow)
 const shaft=bow.getObjectByName('F07_Shaft'),wheel=bow.getObjectByName('F07_CamUpper')
 const far=pose(i,0,0,3,40,false,null,0).nock
 const near=pose(i,0,0,4,40,false,null,fullDraw).nock
 assert(near>far+.1&&shaft.position.z===near)
 if(!low)assert(wheel.rotation.x>1)
 const separation=pose(i,0,0,.06,39)
 assert(separation.grasp-separation.nock>.1)
 for(const t of [Infinity,0,.01,.14,.38,.79,1,1.2]){
  pose(i,0,0,t,40)
  bow.updateMatrixWorld(true)
  bow.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)))
  assert.equal(bow.getObjectByName('F07_Shaft').visible,t>.333)
 }
 pose(i,0,0,1,0)
 assert(!bow.getObjectByName('F07_Shaft').visible)
}
console.log('PASS CB-40 early let-down, held draw, loose edge, fatigue, optics, fixed 40 arrows, arc at 50 m, cover, range and dual rigs')
