// npm run test:weapons — no browser, renderer, network or artificial clock needed.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor,firstPerson} from '../public/rig.mjs'
import {levelWeapon} from '../public/weapon-actions.mjs'
import {applyViewKick} from '../public/shot-motion.mjs'
import {pumpRelease,twinRelease} from '../public/shot-shell.mjs'
import {effects} from '../public/effects.mjs'
import {guns,rng} from '../public/world.mjs'
import {Trigger,cone} from '../public/arsenal.mjs'
import {fullDraw,nockTime} from '../public/archery.mjs'
import {part,primaries,recoilScale,sightRate} from '../public/loadout.mjs'
import {comparison} from '../public/gear.mjs'
import {WeaponRecoil,handling,movementSpread,pumpPull} from '../public/recoil.mjs'
import {GunMotion} from '../public/gun-motion.mjs'
import {sightBreath} from '../public/controls.mjs'
import {incomingRay,incomingDisplay,DamageLabels,HitMarker,strikeDelayMs} from '../public/hit-marker.mjs'
import {start,lobby,fire} from './authority.mjs'

const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,a+' != '+b)
const finite=pose=>assert(Object.values(pose).every(Number.isFinite),JSON.stringify(pose))
assert.deepEqual(handling.map(g=>g.family),['AK','UMP45','pistol','blade','AK','M3','bolt','M249','UMP45','AK','M3','pistol','bow'])

// Interleave real 30 Hz trigger ticks and independent display times. Repeated
// frames and late shot echoes must never double the kick or move the ray.
function burst(i,hz,bits=0,ads=0){
 const motion=new WeaponRecoil(rng(126)),trigger=new Trigger()
 const mags=guns.map(g=>g.mag)
 trigger.sync({mags,cd:0,report:{shots:0},time:2,seq:0},{weapon:i,hp:100},[])
 let t=0,seq=0,frames=0,highest=0,peak=0,bank=0,first=0,serial=0
 const result=[]
 while(t<2.99){
  const cmdTime=(seq+1)/30,frameTime=(frames+1)/hz
  const next=Math.min(cmdTime,frameTime)
  motion.advance(next-t);t=next
  if(cmdTime<=next){
   const aim=motion.aim(0,0)
   const loose=i===12&&(seq===fullDraw||seq===fullDraw*2+Math.ceil(nockTime*30)+1)
   if(trigger.step({seq:++seq,fire:!loose,loose})){
    motion.fire(i,bits,ads)
    close(aim.pitch,motion.aim(0,0).pitch)
    close(aim.yaw,motion.aim(0,0).yaw)
    assert.equal(trigger.accept(++serial),false)
    assert.equal(trigger.accept(serial),false)
    if(!first)first=motion.pitch
    assert(motion.pitch<=handling[i].cap*Math.PI/180+.000001)
    highest=Math.max(highest,motion.pitch)
    result.push([aim.pitch,aim.yaw])
   }
  }
  if(frameTime<=next){
   frames++
   const p=motion.pose(ads)
   if(serial)finite(p)
   peak=Math.max(peak,p.z);bank=Math.max(bank,Math.abs(p.bank))
   const reduced=motion.pose(ads,true)
   assert.equal(reduced.bank,0);assert.equal(reduced.cameraPitch,0);assert.equal(reduced.cameraYaw,0)
   assert(motion.history.length<=10)
  }
 }
 motion.advance(3)
 assert.equal(motion.history.length,0)
 close(motion.pitch,0);close(motion.yaw,0)
 return {first,highest,peak,bank,result}
}
for(const i of [0,1,2,4,5,6,7,8,9,10,11,12]){
 const a=burst(i,60),aimed=burst(i,60,0,1)
 assert(a.first>0&&a.peak>.015&&a.bank>0&&a.peak<.105)
 assert(aimed.first<a.first&&aimed.peak<a.peak)
 if(i!==2&&i!==10)close(burst(i,60,4).first/a.first,.84)
 for(const rate of [30,45,90,144]){
  const b=burst(i,rate)
  assert.equal(a.result.length,b.result.length)
  for(let j=0;j<a.result.length;j++)for(const axis of [0,1])close(a.result[j][axis],b.result[j][axis])
 }
}
const control=new WeaponRecoil(()=>.73)
control.fire(4,0,0);control.advance(.11)
const startAim=control.aim(0,0)
const mouse=control.look(0,0,-startAim.yaw,-startAim.pitch-.022)
control.advance(.85)
close(control.aim(mouse.yaw,mouse.pitch).pitch,-.022)
close(control.aim(mouse.yaw,mouse.pitch).yaw,0)
control.fire(7,0,0);control.advance(.03);control.equip(1)
assert.equal(control.pose(0).z,0)
assert.equal(control.count,0)
control.advance(.3);close(control.pitch,0,.00002)
control.reset();control.fire(3,0,0);assert.equal(control.count,0)
assert(movementSpread(7,1,0,.15)>movementSpread(1,1,0,.15))
assert(movementSpread(1,1,0,.15)>movementSpread(8,1,0,.15))
close(pumpPull(.68*.45),.074)
close(pumpPull(.68*.85),0)
console.log('PASS 11 guns and bow at 30/45/60/90/144 Hz, ADS, attachments, counter-steering, equip and duplicate confirmations')

// Compare the same trigger sequence with and without grips, including
// sustained fire at the climb limit. A grip must not change the other axis.
const factors=[[4,.84,.84],[16,.88,1],[128,1,.82],[20,.7392,.84],[132,.84,.6888],[32,1,1]]
for(const i of primaries)for(const [bits,v,h] of factors){
 if(bits&4&&!part(10).allow.includes(i)||bits&32&&!part(13).allow.includes(i))continue
 const scale=recoilScale(bits)
 close(scale.vertical,v);close(scale.horizontal,h)
 for(const ads of [0,1]){
  const bare=new WeaponRecoil(rng(923)),fitted=new WeaponRecoil(rng(923))
  for(let n=0;n<32;n++){
   bare.fire(i,0,ads);fitted.fire(i,bits,ads)
   const t=.032
   bare.advance(t);fitted.advance(t)
   const a=bare.aim(0,0),b=fitted.aim(0,0)
   close(b.pitch,a.pitch*v)
   // advance() clears residual yaw under 1 microradian. A smaller kick
   // can cross that threshold one tick before the bare gun.
   close(b.yaw,a.yaw*h,1e-6)
   const x=bare.pose(ads),y=fitted.pose(ads)
   close(y.cameraYaw,x.cameraYaw*h)
   if(n===0){
    close(y.cameraPitch,x.cameraPitch*v)
    close(y.pitch,x.pitch*v);close(y.yaw,x.yaw*h)
    close(y.x,x.x*h);close(y.bank,x.bank*h)
   }
   bare.advance(guns[i].delay-t);fitted.advance(guns[i].delay-t)
  }
 }
}
close(cone(4,0,1,false,0,16)/cone(4,0,1,false,0),.80)
close(sightRate(4,128)/sightRate(4,0),1.17)
// A 30 Hz referee reaches the bolt rifle's shoulder in ten frames, or
// eleven with magnification. Its reflex optic remains the quicker option.
assert.deepEqual([0,2,1].map(bits=>Math.ceil(30/sightRate(6,bits))),[10,11,8])
const preview=comparison(zh=>zh,4,16,part(22))
assert(preview.includes('垂直后坐 88% → 100%')&&preview.includes('水平后坐 100% → 82%'))
assert(comparison(zh=>zh,4,1,part(9)).includes('瞄具横摆系数 60% → 40%'))
assert(!comparison(zh=>zh,5,0,part(21)).includes('横摆'))
for(const [id,pct] of [[10,16],[12,12],[22,18]])assert(part(id).hint.every(s=>s.includes('−'+pct+'%')))
console.log('PASS vertical foregrip, horizontal angled grip, muzzle stacking, sights and loadout comparison')

function breathing(hz,stamina,ads=0){
 const motion=new GunMotion(),state={id:1,loc:{x:0,y:0,z:0,stamina},ads,weapon:4,yaw:0,pitch:0}
 const samples=[]
 for(let j=0;j<8*hz;j++){
  const pose=motion.step(state,1/hz,j/hz)
  finite(pose)
  if(j>=2*hz)samples.push(pose.y)
 }
 return Math.max(...samples)-Math.min(...samples)
}
for(const rate of [30,60,120]){
 const resting=breathing(rate,100),tired=breathing(rate,0)
 assert(resting>.005&&tired>1.6*resting&&tired<.017)
 close(breathing(rate,0,1),0)
 close(breathing(60,0),tired,.0001)
}
function strides(weapon,hz){
 const motion=new GunMotion(),dt=1/hz
 const loc={x:0,y:0,z:0,vx:0,vy:0,vz:0}
 const state={weapon,id:1,loc,ads:0,yaw:0,pitch:0,run:false}
 let t=0
 function step(vx,vz,age=Infinity){
  Object.assign(loc,{vx,vz,x:loc.x+dt*vx,z:loc.z+dt*vz})
  state.impulse={age}
  const p=motion.step(state,dt,t+=dt);finite(p);return p
 }
 step(0,0)
 state.run=true
 let pose
 for(let j=0;j<hz;j++)pose=step(0,-7.6)
 assert(pose.pitch<-.12&&pose.yaw>.12)
 if(weapon===1)assert(pose.x<-.12)
 state.run=false
 const start=step(0,-6.7,0)
 assert(Math.abs(start.x-pose.x)<.058)
 for(let n=1;n<=Math.ceil(.17*hz);n++)pose=step(0,-5.15,n*dt%.071)
 assert(Math.abs(pose.yaw)<.025&&Math.abs(pose.pitch)<.03)
 for(let j=0;j<hz;j++)step(5.15,0)
 assert(motion.lean.x>.95)
 for(let j=0;j<hz;j++)step(-5.15,0)
 assert(motion.lean.x<-.95)
 for(let j=0;j<hz;j++)pose=step(0,0)
 close(motion.lean.x,0,1e-5)
 const phase=motion.phase
 state.run=true
 for(let j=0;j<hz;j++)step(0,0)
 close(phase,motion.phase)
 loc.vy=-7;step(0,0)
 loc.vy=0;assert(step(0,0).y<0)
 state.run=false;state.ads=1
 for(let j=0;j<hz;j++)pose=step(0,0)
 assert(Math.abs(pose.pitch)+Math.abs(pose.x)+Math.abs(pose.roll)<1e-5)
 loc.x+=30;step(0,0);close(motion.gait,0)
}
for(const i of [1,4,5,7,8,10])for(const hz of [30,60,144])strides(i,hz)
console.log('PASS planted stride, blocked sprint, first hip shot, reversal, landing, ADS lock and teleport reset')

// Resolve a real server-side volley. Room setup bypasses loot only.
const saved=Math.random
Math.random=rng(37)
const room={players:[]}
lobby(room);start(room)
for(const p of room.players)Object.assign(p,{hp:0,drop:null,history:[]})
const [owner,a,b]=room.players,events=[]
Object.assign(owner,{hp:100,x:-98,y:0,z:93,yaw:Math.PI/2,pitch:-.08,weapon:5,sight:1,
 ws:{readyState:1,bufferedAmount:0,send:raw=>events.push(JSON.parse(raw))}})
owner.mags[5]=6
Object.assign(a,{hp:100,x:-94,y:0,z:93,yaw:0,pitch:0,armor:25})
fire(room,owner)
const one=events.find(e=>e.event==='shot'),hit=events.find(e=>e.event==='hit')
assert.equal(one.count,8);assert(one.shield&&!one.kill&&!one.extra)
assert(hit.shield&&hit.amount===125-a.hp-a.armor)
assert.equal(owner.hits,1);assert.equal(owner.mags[5],5)
events.length=0
Object.assign(owner,{cd:0,pitch:-.68,heat:0,sight:0})
fire(room,owner)
assert(!events.some(e=>e.event==='hit'))
const ground=events.find(e=>e.event==='shot')
assert(!ground.body&&ground.extra.length===7&&ground.extra.every(h=>h.normal&&!h.body))
assert.equal(owner.hits,1)
events.length=0
Object.assign(owner,{cd:0,pitch:-.08,heat:0})
Object.assign(a,{hp:100,x:-92,z:93.2,armor:0})
Object.assign(b,{hp:100,x:-92,y:0,z:92.8,yaw:0,pitch:0,armor:0})
Math.random=rng(176);fire(room,owner)
assert.equal(events.filter(e=>e.event==='hit').length,1)
const combined=events.find(e=>e.event==='hit')
assert.equal(combined.amount,200-a.hp-b.hp)
assert.equal(combined.marks.length,2)
assert.equal(combined.marks.find(mark=>mark.victim===b.id).amount,100-b.hp)
assert.equal(combined.marks.find(mark=>mark.victim===a.id).amount,100-a.hp)
assert(!events.find(e=>e.event==='shot').marks)
const multi=events.find(e=>e.event==='shot')
assert(multi.body&&multi.extra.some(h=>h.body&&h.victim!==multi.victim))
assert.equal(owner.hits,2)
events.length=0
Object.assign(owner,{cd:0,pitch:.01,heat:0,sight:1,weapon:0});owner.mags[0]=12
Object.assign(a,{hp:7,x:-94,z:93});b.hp=0
fire(room,owner)
const fatal=events.find(e=>e.event==='hit'),last=events.find(e=>e.event==='shot')
assert(fatal.kill&&fatal.head&&fatal.amount===7&&last.head&&last.kill)
assert.equal(events.filter(e=>e.event==='kill').length,1)
Math.random=saved
const labels=new DamageLabels()
const all=events.find(e=>e.event==='hit')
assert.equal(all.marks.length,1)
const entry={victim:1,amount:7,head:false,kill:false,to:[4,0,0]}
labels.add(entry,0);labels.add({...entry,to:[3,0,0]},110)
assert.equal(labels.items.length,1);assert.equal(labels.items[0].amount,14)
assert.equal(labels.items[0].to[0],3)
labels.add({...entry,victim:2},111)
labels.add({...entry,head:true},115)
labels.add({...entry,head:true,kill:true},125)
assert.equal(labels.items.length,4)
labels.expire(780);assert.equal(labels.items.length,0)
// A steady sight picture must move a little while the underlying aim stays
// fixed. Compare projected displacement, not angular width, across optics.
for(const fov of [8,17,34,59]){
 const rest=sightBreath(1,1,.35,fov),tired=sightBreath(1,1,.35,fov,0,0)
 const y=450*Math.tan(rest.pitch)/Math.tan(fov*Math.PI/360)
 assert(y>2&&y<3)
 assert(tired.pitch>rest.pitch&&tired.pitch<rest.pitch*1.4)
 assert(sightBreath(1,1,.35,fov,1).pitch<rest.pitch)
 assert(sightBreath(3,1,.35,fov).pitch<0)
 close(sightBreath(1,0,.35,fov).pitch,0)
 close(sightBreath(1,1,0,fov).yaw,0)
}
for(const [w,h] of [[1600,900],[3440,1440],[1280,1024]]){
 for(const [angle,x,y] of [[0,.5,0],[Math.PI/2,1,.5],[Math.PI,.5,1],[-Math.PI/2,0,.5]]){
  const edge=incomingRay(angle+.83,.83,w,h)
  close(edge.x/w,x);close(edge.y/h,y)
 }
}
const children=new Set()
const doc=globalThis.document
try{
 globalThis.document={createElement(){return {style:{setProperty(){}},appendChild(){},remove(){children.delete(this)}}}}
 const marks=incomingDisplay({appendChild:node=>children.add(node)})
 const add=(x,z,t)=>marks.add({x,z},{x:0,z:0},t)
 add(.01,2,0);add(-.01,2,20);add(0,0,50)
 assert.equal(children.size,1)
 add(1,0,300);add(0,-1,400);add(-1,0,500)
 assert.equal(children.size,3)
 marks.update(Math.PI/3,840,1600,900)
 for(const child of children)assert(child.style.opacity>0&&child.style.opacity<1)
 marks.update(0,1200,1600,900);assert.equal(children.size,2)
 marks.clear();assert.equal(children.size,0)
}finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc}
const hud=new HitMarker()
assert.equal(hud.step(.05,0).hit,null)
hud.push(hit)
assert.equal(hud.step(.04,0).hit.color,'#9cd9ff')
hud.push({...hit,shield:false,head:true})
const pair=hud.step(.045,1)
assert(pair.hit.double&&hud.chain===2&&pair.hit.opacity>.9)
hud.push(fatal)
const kill=hud.step(.04,0)
assert(kill.kill.double&&!kill.hit)
hud.push(hit)
const follow=hud.step(.11,0)
assert(follow.kill.radius>kill.kill.radius+10&&follow.hit)
assert.deepEqual(hud.step(.42,0),{kill:null,hit:null})
// A delayed confirmation never adds another wind-up. Gun marks stay immediate.
for(const [ms,expected] of [[0,100],[40,60],[100,0],[215,0]]){
 assert.equal(strikeDelayMs({swing:22},22,2100,2000+ms),expected)
 assert.equal(strikeDelayMs({swing:21},22,2100,2000+ms),0)
 assert.equal(strikeDelayMs({amount:74},22,2100,2000+ms),0)
}
assert.equal(strikeDelayMs({swing:3},0,0,300,true),100)
console.log('PASS ground misses, shield break, multi-target pellets, fatal headshot, exact damage and marker lifetime')

// Exercise the actual three.js instancing, GLB nodes, muzzle sockets and IK.
const scene=new T.Scene(),arms=new T.Scene()
const fx=effects(scene,arms,Array.from({length:8},()=>new T.Texture()))
const hand=new T.Group()
fx.prime(true);fx.prime(false)
const count=name=>scene.getObjectByName(name).count
const frame=()=>fx.draw(1/60,hand,5,0,0)
fx.onShot(ground);frame()
assert(count('Impact fragments')>0&&!count('Impact glints')&&!count('Contact stains'))
fx.clear();fx.onShot(one);frame()
assert(count('Impact fragments')>0&&count('Impact glints')>0)
for(let i=0;i<300;i++){
 fx.onShot(i%3?last:multi);frame()
 assert(count('Impact fragments')+count('Impact glints')<=384)
 assert(count('Contact stains')<=64)
}
for(const obj of scene.children)if(obj.isInstancedMesh)assert(obj.instanceMatrix.array.every(Number.isFinite))
for(let i=0;i<500;i++)frame()
assert(!count('Impact glints')&&!count('Impact fragments')&&!count('Contact stains'))
fx.clear()
const casings=()=>arms.children.filter(o=>o.isInstancedMesh).reduce((sum,b)=>sum+b.count,0)
fx.muzzle(5);frame()
assert.equal(casings(),0)
const hulls=arms.getObjectByName('Spent shotshells')
assert.equal(hulls.geometry.attributes.color.count,hulls.geometry.attributes.position.count)
const vertices=hulls.geometry.attributes.color
assert(vertices.array.some((v,i)=>i%3===0&&v>vertices.array[i+1]*6),'red hull')
hulls.geometry.computeBoundingBox()
const size=hulls.geometry.boundingBox.getSize(new T.Vector3())
assert(size.z>.06&&size.x>.02&&size.x<.026)
close(pumpRelease,.476)
fx.draw(.01,hand,5,0,0,0,pumpRelease-.001)
assert.equal(casings(),0)
fx.draw(.001,hand,5,0,0,0,pumpRelease)
assert.equal(hulls.count,1);assert.equal(casings(),1)
const matrix=new T.Matrix4(),point=new T.Vector3()
const position=n=>{hulls.getMatrixAt(n,matrix);return point.setFromMatrixPosition(matrix).clone()}
const origin=position(0)
hand.position.set(1,1,1)
fx.draw(.05,hand,5,1,0,0,pumpRelease+.05)
const next=position(0)
assert(next.x>origin.x+.06&&next.y>origin.y+.035&&next.distanceTo(origin)<.11)
hand.position.set(0,0,0);fx.clear()
fx.muzzle(10);fx.draw(1/60,hand,10,0,0)
close(fx.tip.x,-.023)
fx.muzzle(10);fx.draw(1/60,hand,10,0,0)
close(fx.tip.x,.023)
assert.equal(casings(),0)
fx.draw(.05,hand,10,0,0,twinRelease)
assert.equal(hulls.count,2);assert.equal(casings(),2)
assert(position(0).distanceTo(position(1))>.04)
fx.draw(.04,hand,10,0,0,.35);assert.equal(casings(),2);fx.clear()
for(const i of [10,11]){
 fx.draw(1/60,hand,i,0,0,.74,undefined,0)
 assert.equal(casings(),0,'late snapshot must not eject cases')
 fx.clear()
}
fx.muzzle(11);fx.draw(.01,hand,11,0,0,0)
assert.equal(casings(),0,'revolver retains its cases until the extractor stroke')
fx.draw(.01,hand,11,0,0,.30);assert.equal(casings(),0)
fx.draw(.01,hand,11,0,0,.33);assert.equal(casings(),6)
fx.draw(.01,hand,11,0,0,.34);assert.equal(casings(),6)
fx.draw(.35,hand,11,0,0,.48);assert.equal(casings(),0);fx.clear()
const load=async file=>new GLTFLoader().parseAsync(Uint8Array.from(await readFile('public/assets/'+file+'.glb')).buffer,'')
import {compoundBow} from '../public/bow.mjs'
const models=await Promise.all(guns.map(async (_,i)=>i===12?compoundBow():(await load(i<6?i:'w'+i)).scene))
const hands=firstPerson(arms,await load('sleeves'),models)
const loc={x:-98,y:0,z:93,vx:0,vz:0,vy:0}
const state={loc,weapon:5,id:0,yaw:0,pitch:0,ads:0,loading:0,run:false,play:true,bits:0}
const recoil=new WeaponRecoil(rng(421))
let time=0
for(const i of [1,2,4,5,7,8,9,10,11,12]){
 const model=models[i];arms.add(model);state.weapon=i
 recoil.reset(i)
 for(let k=0;k<150;k++){
  const dt=1/120
  loc.vz=k<40?-7.6:0;loc.z+=loc.vz*dt;state.run=k<40
  if(k===40){recoil.fire(i,0,0);hands.shot(i);fx.muzzle(i)}
  state.impulse=recoil.pose(0)
  model.position.set(.182,-.182,-.419);model.rotation.set(0,.098,-.08)
  hands.update(state,dt,time+=dt,model)
  fx.draw(dt,model,i,0,0)
  if(k===40)assert(fx.tip.toArray().every(Number.isFinite))
  if(i===5&&k===77)close(model.getObjectByName('F07_Bolt').position.z,.074)
  arms.updateMatrixWorld(true)
  arms.traverse(o=>{if(o.isBone)assert(o.matrixWorld.elements.every(Number.isFinite))})
  recoil.advance(dt)
 }
 arms.remove(model)
}
console.log('PASS bounded particle batches, expiry, live weapon GLBs, action timing, muzzle and first-person skeleton')

// The camera can rebound beyond the aim ray, but that motion is absent
// from the next command. Sample the full cycle, including in-between frames.
function capture(i,ads,hz,reports=1,bits=0){
 const r=new WeaponRecoil(()=>.78),samples=[]
 const camera=new T.PerspectiveCamera(68/(ads?guns[i].zoom:1),16/9,.105,440)
 for(let n=1;n<reports;n++){r.fire(i,bits,ads);r.advance(guns[i].delay)}
 r.fire(i,bits,ads)
 for(let j=0;j<=Math.ceil(guns[i].delay*hz);j++){
  const a=r.aim(0,0),v=r.pose(ads)
  camera.rotation.set(a.pitch,-a.yaw,0,'YXZ')
  applyViewKick(camera,v,ads)
  assert.deepEqual(a,r.aim(0,0))
  const angles=camera.rotation.toArray().slice(0,3).map(x=>x*180/Math.PI)
  assert(angles.every(Number.isFinite))
  samples.push({t:j/hz,...v,angles})
  r.advance(1/hz)
 }
 return samples
}
for(const hz of [30,45,60,90,120,144]){
 for(const ads of [0,1]){
  const trace=capture(5,ads,hz)
  const peak=(start,end,axis,max)=>Math[max?'max':'min'](...trace.filter(p=>p.t>=start&&p.t<end).map(p=>p.angles[axis]))
  assert(peak(0,.1,0,false)<-4.6)
  assert(peak(.18,.33,0,true)>(ads?6:8))
  assert(peak(.01,.12,1,true)-peak(.01,.12,1,false)>1.9)
  assert(peak(0,.11,2,false)<-2.3)
  assert(peak(.45,.59,2,false)<-.3)
  assert(trace.some(p=>p.t<.12&&p.pitch>(ads?.115:.195)))
  for(const i of [5,10]){
   const samples=i===5?trace:capture(i,ads,hz)
   const rest=samples.at(-1)
   close(rest.cameraPitch,0);close(rest.cameraYaw,0);close(rest.bank,0)
   close(rest.pitch,0);close(rest.z,0)
   assert(samples.every(p=>Math.abs(p.bank)<.098))
  }
 }
}
for(const ads of [0,1]){
 const checks=[1,2,3].map(n=>capture(5,ads,120,n)[8])
 for(const [i,a] of checks.entries()){
  const b=checks[(i+1)%checks.length]
  assert(Math.hypot(a.cameraYaw-b.cameraYaw,a.cameraPitch-b.cameraPitch,a.bank-b.bank)>.01)
 }
 close(capture(5,ads,120,1,4)[8].cameraPitch/checks[0].cameraPitch,.84)
 close(capture(5,ads,120,1,4)[62].roll,capture(5,ads,120)[62].roll)
}
assert(capture(4,0,120,5).some(p=>Math.abs(p.cameraYaw)>.0001))
assert(capture(7,0,120).filter(p=>p.bank<0).length>0)
console.log('PASS independent sight / hip horizon response, three impact variants, reduced motion and pump recovery at 30–144 Hz')

// Compare each optic with the same seeded iron-sight shot. Only the
// horizontal visual layer is scaled. Aim commands remain identical.
const ironGuns=[0,1,4,7,8,9]
assert.equal(new Set(ironGuns.map(i=>handling[i].ironYaw)).size,ironGuns.length)
for(const i of ironGuns)for(const hz of [30,45,60,90,120,144]){
 const sights=[[0,1],[1,.60],[64,.50],[2,.40]].filter(([bits])=>bits!==2||part(9).allow.includes(i))
 const shots=sights.map(([bits,fraction])=>{
  const motion=new WeaponRecoil(()=>.86)
  motion.fire(i,bits,1)
  return {motion,fraction}
 })
 const iron=shots[0].motion,trace=[]
 for(let j=0;j<=Math.ceil(.19*hz);j++){
  const ref=iron.pose(1)
  trace.push(ref.cameraYaw)
  for(const {motion,fraction} of shots){
   const view=motion.pose(1)
   assert.deepEqual(iron.aim(0,0),motion.aim(0,0))
   close(view.cameraYaw,ref.cameraYaw*fraction)
   close(view.cameraPitch,ref.cameraPitch)
   close(view.bank,ref.bank);close(view.pitch,ref.pitch)
   assert.deepEqual(iron.pose(1,true),motion.pose(1,true))
  }
  for(const {motion} of shots)motion.advance(1/hz)
 }
 close(trace[0],0);close(trace.at(-1),0)
 assert(Math.max(...trace)>.002&&Math.min(...trace)<-.001,i+' at '+hz+' Hz')
 for(const [bits] of sights)for(const [fireAim,view] of [[0,0],[0,1],[1,0]]){
  const shot=new WeaponRecoil(()=>.86)
  shot.fire(i,bits,fireAim);shot.advance(.03)
  close(shot.pose(view).cameraYaw,0)
 }
}
console.log('PASS six distinct sight swings at 30–144 Hz, optic ratios, hip, ADS release and reduced motion')

// A top-off must leave the unfired shell in its chamber. A full reload
// must not emit both the original magazine mesh and two more flying rounds.
for(const rounds of [1,0]){
 fx.clear()
 const gun=models[10],pair=gun.getObjectByName('F07_Magazine')
 const pose={...state,loc:{...loc,vx:0,vz:0},weapon:10,run:false,rounds,impulse:null}
 arms.add(gun)
 for(let n=rounds;n<2;n++)fx.muzzle(10)
 let max=0,frames=0
 for(let j=0;j<=200;j++){
  const t=pose.reload=j/200
  pose.loading=Math.sin(t*Math.PI)
  levelWeapon(gun,10,pose.bits,pose.ads)
  hands.update(pose,.0102,time+=.0102,gun)
  fx.draw(.0102,gun,10,0,0,t,undefined,rounds)
  const kept=gun.getObjectByName('Retained shotshell')
  if(t<twinRelease)assert(!hulls.count)
  if(t>=twinRelease&&t<.399){
   assert(!pair.visible)
   assert.equal(kept.visible,rounds===1)
   assert.equal(hulls.count,2-rounds)
  }
  if(hulls.count){
   assert(position(0).z<-.02)
   frames++
  }
  max=Math.max(max,hulls.count)
 }
 assert.equal(max,2-rounds);assert(frames>24&&frames<36)
 assert(pair.visible&&pair.position.length()<.00001)
 assert.equal(hulls.count,0)
 arms.remove(gun)
}
console.log('PASS red open shells with brass rims, pump release, twin extraction and retained live chamber')

const crew=actor(scene,await load('crew'),models,1)
const victim={id:1,weapon:3,hp:100,x:-98,y:0,z:83,pitch:0,yaw:0,vy:0,pace:0,speed:0,travel:0,bits:0}
const testState={play:true,id:0,players:[victim],loc}
crew.update(testState,1/60,0)
const emission=()=>{
 const result=[]
 crew.root.traverse(o=>{if(o.isSkinnedMesh&&o.material.emissive)result.push(...o.material.emissive.toArray())})
 return result
}
const skin=emission();assert(skin.length>0)
for(const hit of [{},{head:true},{shield:true},{kill:true}]){
 crew.onImpact(hit)
 for(let f=0;f<10;f++){
  crew.update(testState,1/60,time+=1/60)
  assert.deepEqual(emission(),skin)
 }
}
console.log('PASS no body emission on hit, headshot, shield break or elimination')
