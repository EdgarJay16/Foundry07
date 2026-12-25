import {rng,loot,blocked,guns} from '../public/world.mjs'
import {gunFor,freshLoadout} from '../public/loadout.mjs'
import {flightPlan,advance,predicted} from '../public/deploy.mjs'
import {beginUse,advanceUse,interrupt,suppliesKit} from '../public/support.mjs'
import {sector} from '../public/wheel.mjs'
import assert from 'node:assert/strict'
const random=rng(59817),areas=new Set(),range=loot.filter(l=>l.y===0&&gunFor(l.t)>=0)
let blockedCount=0,total=0,minDist=Infinity,maxDist=0,maxDuration=0,high=0
for(let i=0;i<Number(process.argv[2]||180);i++){
 const group=flightPlan(random)
 const mode=i%4
 for(const a of group){
  const p=predicted(a),twin=predicted(a)
  assert.notEqual(p.drop,twin.drop)
  const exitFrame=1+Math.floor(random()*63),dir=random()*6.28
  let n=0
  while(p.drop&&n<630){
   const u={jump:mode!==0&&(n===exitFrame||mode===2&&n===exitFrame+11),
    x:mode<2?0:Math.cos(dir+.008*n),z:mode<2?0:Math.sin(dir+.008*n)}
   advance(p,u,1/30);advance(twin,u,1/30);n++
   if(n%68===0)assert.deepEqual(p,twin)
  }
  assert(!p.drop&&p.vy===0)
  maxDuration=Math.max(maxDuration,n/30)
  if(blocked(p.x,p.z,p.y)||blocked(+p.x.toFixed(4),+p.z.toFixed(4),p.y)){if(!blockedCount)console.log('blocked',p);blockedCount++}
  if(p.y!==0)high++
  if(!mode){
   assert.equal(p.y,0,'unsteered automatic approach missed ground')
   areas.add(Math.round(p.x)+'/'+Math.round(p.z))
   const nearest=Math.min(...range.map(l=>Math.hypot(l.x-p.x,l.z-p.z)))
   minDist=Math.min(nearest,minDist);maxDist=Math.max(nearest,maxDist)
  }
  total++
 }
}
console.log({total,blockedCount,high,sites:areas.size,minDist,maxDist,maxDuration})
assert.equal(blockedCount,0)
assert(minDist>2.85&&maxDist<=12)
const a=freshLoadout()
assert.equal(a.owned.length,guns.length);assert(a.owned.every((v,i)=>v===(i===3)));assert(!a.ammo.some(Boolean))
assert(a.mags.every((v,i)=>v===(i===3?1:0)))
assert.deepEqual([[0,0],[0,-24],[46,0],[0,31],[-30,0],[8,-6]].map(([x,y])=>sector(x,y)),[-1,0,3,1,2,-1])
assert.deepEqual(suppliesKit.map(k=>k.duration),[4.8,2.24,2,3.2])
for(const item of suppliesKit){
 const p={...freshLoadout(),hp:21,armor:0}
 assert.equal(beginUse(p,item),'missing')
 p[item.key]=2
 assert.equal(beginUse(p,item),'ok');advanceUse(p,item.duration-.001)
 assert.equal(beginUse(p,item),'busy');interrupt(p);advanceUse(p,1)
 assert.equal(p[item.key],2)
 const prior=p[item.stat]
 assert.equal(beginUse(p,item),'ok')
 const ticks=Math.ceil(30*item.duration)
 for(let j=1;j<ticks;j++)advanceUse(p,1/30)
 assert.equal(p[item.stat],prior);assert.equal(p[item.key],2)
 advanceUse(p,1/30)
 assert.equal(p[item.stat],Math.min(prior+item.value,item.cap))
 assert.equal(p[item.key],1);assert.equal(p.use,'')
 p[item.stat]=item.cap
 assert.equal(beginUse(p,item),'reserve')
}
console.log('PASS flight prediction, knife loadout, wheel directions and supply transactions')
