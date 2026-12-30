import assert from 'node:assert/strict'
import {box,move,blocked,floor,blocks,clamp} from '../public/world.mjs'
const dt=1/30,zero={x:0,z:0,yaw:0}
const step=(p,u=zero,n=1)=>{for(let j=0;j<n;j++)move(p,u,dt)}
// Side contact, end-cap clearance, a jump at its apex and a drop from above.
// Put the isolated rail above any real props to distinguish actual penetrations.
const key=box(0,80.57,0,.1,1.14,8,'','rail')
box(0,79.9,0,18,.2,18,'crete','deck')
const player=(x,y=80,z=0)=>({x,y,z,vy:0,peek:0,crouch:0})
const slide=player(-.5,80,-2)
step(slide,{...zero,x:1,z:1},42)
assert(slide.z>1&&slide.x<0)
// A jump from rest falls short. The approach steps carry a moving
// player over the rail's lip without relying on instant mid-air speed.
const standing=player(-.91)
step(standing,{...zero,x:1,jump:true})
step(standing,{...zero,x:1},11)
step(standing,zero,45)
assert(standing.x<-.409&&standing.y===80)
const jump=player(-.91)
step(jump,{...zero,x:1},2)
step(jump,{...zero,x:1,jump:true})
step(jump,{...zero,x:1},11)
step(jump,zero,45)
const fall=player(0,82.9)
step(fall,zero,40)
for(const p of [jump,fall]){
 assert(!blocked(p.x,p.z,p.y),'player embedded after landing '+JSON.stringify(p))
 step(p,{...zero,x:1},20)
 assert(p.x>1,'unable to move after landing '+JSON.stringify(p))
}
for(const sign of [-1,1]){
 const p=player(sign*.029,80)
 step(p,{...zero,x:sign},10)
 assert(sign*p.x>.8&&!blocked(p.x,p.z,p.y))
}
assert(!blocked(.37,80,4.21),'rail should have a round cap')
const hit=player(-.44);step(hit,{...zero,x:1},60);assert(hit.x<=-.409)
const grouped=blocks.filter(b=>b.tag==='rail'&&!b.contact&&b.hi<79)
let samples=0
for(const b of grouped){
 for(const s of [-1,0,1]){
  const x=b.x+s*b.w*.34,z=b.z+s*b.d*.34,y=b.hi+.45
  if(blocked(x,z,y)||floor(x,z,y)>b.hi+.02||blocked(x,z,b.hi))continue
  const p=player(x,y,z)
  step(p,zero,30)
  assert(!blocked(p.x,p.z,p.y),'stuck on rail at '+JSON.stringify(p))
  samples++
 }
}
for(const rail of blocks.filter(b=>b.tag==='rail'&&b.contact)){
 for(let j=0;j<120;j++){
  const a=j*Math.PI/60,r=rail.w/2-.04
  const x=rail.x+Math.cos(a)*r,z=rail.z+Math.sin(a)*r
  if(blocked(x,z,rail.hi))continue
  const p=player(x,rail.hi+.45,z)
  step(p,zero,20)
  assert(!blocked(p.x,p.z,p.y));samples++
  const stuck=player(x,rail.lo,z)
  step(stuck)
  assert(!blocked(stuck.x,stuck.z,stuck.y),'embedded at curved rail '+j)
 }
}
assert(samples>0,'no map contacts tested')
console.log('PASS rail jump, drop, recovery, sliding, cap and',samples,'map contact points')
