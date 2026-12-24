import {blocked,trace,loot} from '../public/world.mjs'
import assert from 'node:assert/strict'
const sets=[[-117,-97,5,24,1.57],[-118,-98,3,44,1.57],[-117,-97,3,36,1.17],[-115,-95,4,52,1.7]]
const tests=[]
for(const [x0,z0,step,n,h] of sets){
 let seen=0,extended=0,longest=0,line
 for(let x=x0;x<120;x+=step)for(let z=z0;z<100;z+=step){
  if(blocked(x,z,0))continue
  for(let i=0;i<n;i++){
   const a=i*Math.PI/n,dx=Math.sin(a),dz=Math.cos(a),d=trace(x,h,z,dx,0,dz,300)
   seen++
   if(d>90)extended++
   if(d>longest){longest=d;line=[x,z,i]}
  }
 }
 tests.push({step,n,h,seen,extended,longest:+longest.toFixed(3),line})
}
console.log(JSON.stringify(tests))
for(const test of tests)assert.equal(test.extended,0,JSON.stringify(test))
assert.equal(loot.filter(o=>blocked(o.x,o.z,o.y,.28,.55)).length,0)
