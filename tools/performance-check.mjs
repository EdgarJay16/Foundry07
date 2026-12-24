import assert from 'node:assert/strict'
import {shadowCoverage} from '../public/performance.mjs'
for(const zoom of [1.17,1.5,2,4,6]){
 let previous=68,refits=0
 for(let i=0;i<=200;i++){
  const aim=1-Math.abs(i-100)/100,fov=68-aim*(68-68/zoom)
  const next=shadowCoverage(fov,aim,true,previous)
  assert(next>=fov&&next<=68)
  if(next!==previous)refits++
  previous=next
 }
 assert(refits<=2)
}
import {visualBudget,presentationMeter,sustainedRate,glTiming,scheduleCascades,foundryShadows,softwareDevice} from '../public/performance.mjs'
assert(softwareDevice({isFallbackAdapter:true}))
for(const id of ['ANGLE SwiftShader Device','Microsoft Basic Render Driver','llvmpipe','D3D WARP'])assert(softwareDevice({},id))
for(const id of ['AMD Radeon RX 7900 XT','Intel Arc B580','RTX 3060','Unknown'])assert(!softwareDevice({},id))
const measure=presentationMeter()
const locked=visualBudget(1)
for(let i=0;i<30;i++)locked.update(30,true,true,1920,1080,i>=2)
assert.equal(locked.scale,.89)
locked.update(7,true,true,1920,1080)
assert(locked.rescue)
let pace
for(let i=0;i<130;i++)pace=measure(i/30,true,false)||pace
assert.equal(pace.steady30,true)
for(let i=260;i<350;i++)pace=measure(i/60,true,false)||pace
assert.equal(pace.steady30,false)
assert(sustainedRate(10,2.15,2)>59)
assert(Math.abs(sustainedRate(7,1.05,.15)-6.6667)<.01)
for(const cap of [.68,.84,1]){
 const b=visualBudget(cap)
 for(const fps of [7,6,10,11,9])b.update(fps,true,true)
 assert(b.rescue&&b.scale===.36&&b.ratio(3840,2160)<.26)
 for(let i=0;i<4;i++)b.update(60,true,true)
 b.update(60,false,true)
 assert(b.rescue&&b.scale===.36)
 for(let i=0;i<100;i++)b.update(60,true,true)
 assert(!b.rescue&&b.scale===cap)
 b.update(18,true,true);assert(!b.rescue)
 b.update(21,true,true);assert(b.rescue)
 b.update(1,true,false);assert(!b.rescue&&b.scale===cap)
}
console.log('PASS slow frames, 4K cap, hidden tab, hysteresis, manual settings')

for(const fps of [2,3,4,7,10]){
 const meter=presentationMeter(),b=visualBudget(.68)
 let t=0
 for(let i=0;i<20;i++)meter(t+=.05,false,false)
 for(let i=0;i<=fps*4;i++){
  const sample=meter(t+=1/fps,true,false)
  if(!sample)continue
  assert.equal(sample.fps,fps)
  b.update(sample.sustained,true,true,1920,1080)
 }
 assert(b.rescue&&b.scale===.36)
 assert.equal(meter(t+1,true,true),undefined)
 assert.equal(meter(t+4,true,false),undefined)
}
for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160],[7680,4320]]){
 for(const fps of [60,120]){
  const b=visualBudget(1)
  for(let i=0;i<5;i++)b.update(7,true,true,w,h)
  let ratio=b.ratio(w,h)
  assert(ratio*ratio*w*h<=540001)
  for(let t=0;t<150;t++){
   b.update(fps,true,true,w,h)
   const next=b.ratio(w,h)
   assert(next>=ratio&&next/ratio<1.24,'Recovery should not cause expensive resolution jumps')
   ratio=next
  }
  assert(!b.rescue&&ratio===1)
 }
}
const b=visualBudget(.68)
const tries=[]
for(let i=0;i<180;i++){
 const slow=!b.rescue
 b.update(slow?17:75,true,true,3840,2160)
 if(!slow&&!b.rescue)tries.push(i)
}
assert(tries.length>=3&&tries.length<=5)
assert(tries[2]-tries[1]>tries[1]-tries[0])
const sw=visualBudget(.84,true)
for(let i=0;i<90;i++)sw.update(120,true,true,3840,2160)
assert(sw.rescue&&sw.ratio(3840,2160)<.26)
sw.update(12,true,false,3840,2160)
assert(sw.rescue&&sw.ratio(3840,2160)<.2)
sw.update(120,true,true,3840,2160)
assert(sw.rescue&&sw.ratio(3840,2160)<.26)
console.log('PASS 2-10 FPS presentation cadence, 720p-8K gradual recovery, retries',tries)

const lights=Array.from({length:3},()=>({shadow:{mapSize:{x:2048,setScalar(v){this.x=v}}}}))
const cast=(frame,rescue,cut=false)=>{
 for(const {shadow} of lights)shadow.needsUpdate=false
 scheduleCascades(lights,rescue,frame,cut)
 return lights.map(({shadow})=>shadow.needsUpdate||shadow.autoUpdate)
}
assert.deepEqual(cast(1,true,true),[true,true,true])
assert.deepEqual(lights.map(l=>l.shadow.mapSize.x),[2048,2048,2048])
assert.deepEqual(cast(2,true),[true,false,true])
assert.deepEqual(cast(3,true),[true,true,false])
assert.deepEqual(cast(4,true,true),[true,true,true])
assert.deepEqual(cast(5,false),[true,true,true])
assert(lights.every(l=>l.shadow.autoUpdate&&l.shadow.mapSize.x===2048))
console.log('PASS cascade load shedding, camera cut invalidation, normal quality restoration')

for(const count of [1,2,3])for(const hz of [24,60,144,240]){
 const schedule=foundryShadows(),times=Array(count).fill(0)
 const atlas=Array.from({length:count},()=>({shadow:{autoUpdate:true,needsUpdate:false}}))
 for(let f=0;f<=hz*3;f++){
  const cut=f===hz||f===0
  const t=f/hz
  schedule(atlas,t,cut,t>1.5,f%4===0)
  const updated=atlas.map(({shadow:s},i)=>{
   const render=s.autoUpdate||s.needsUpdate
   if(render)times[i]=t
   assert(t-times[i]<.13)
   s.needsUpdate=false
   return render
  })
  assert(updated[0])
  if(cut)assert(updated.every(Boolean))
  else assert(updated.filter(Boolean).length<=2)
 }
 for(const t of [8,.01]){
  schedule(atlas,t,false,false,true)
  assert(atlas.every(({shadow:s})=>s.autoUpdate||s.needsUpdate))
  for(const {shadow:s} of atlas)s.needsUpdate=false
 }
}
console.log('PASS foundry cascade pacing, mirror load, camera cuts, time discontinuities')

assert.equal(glTiming(null),null)
const stats={ms:0}
let complete=false,disjoint=false,starts=0,ends=0,reads=0
const timer=glTiming({
 getExtension:()=>({TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}),
 createQuery:()=>({}),getQuery:()=>null,isContextLost:()=>false,
 beginQuery(){starts++},endQuery(){ends++},
 QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,
 getQueryParameter:(_,param)=>param===3?complete:(reads++,12300000),
 getParameter:()=>disjoint
})
function tick(frame){timer.begin(frame,stats);timer.end()}
tick(30);tick(60);assert.equal(starts,1);assert.equal(ends,1);assert.equal(reads,0)
complete=true;tick(65);assert.equal(stats.ms,12.3)
tick(90);disjoint=true;tick(95);assert.equal(stats.ms,0);assert.equal(reads,1)
console.log('PASS asynchronous GL timing, unavailable and disjoint results')
