// Scan generated GPU geometry for large, equally oriented, coplanar quads.
// Dev.cmd node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/facing.mjs
import * as T from 'three/webgpu'
import {build} from '../public/foundry.mjs'
import assert from 'node:assert/strict'
const lite=process.argv.includes('--lite')
const scene=new T.Scene()
const mats=Object.fromEntries(['floor','metal','concrete','brick','shell','glass','bulb','window','ink'].map(k=>[k,Object.assign(new T.MeshStandardMaterial(),{name:k})]))
build(scene,mats,lite)
const planes=new Map(),conflicts=[]
let checked=0
const small=process.argv.includes('--small')?.02:.16
for(const mesh of scene.children){
 const g=mesh.geometry
 const pos=g.attributes.position.array,n=g.attributes.normal.array,index=g.index.array
 for(let j=0;j<index.length-5;j+=3){
  const a=3*index[j],b=3*index[j+1],c=3*index[j+2]
  const ax=[0,1,2].find(k=>Math.abs(n[a+k])>.99999&&n[a+k]===n[b+k]&&n[a+k]===n[c+k])
  if(ax==null)continue
  const u=(ax+1)%3,v=(ax+2)%3
  const lo=Math.min(pos[a+u],pos[b+u],pos[c+u]),hi=Math.max(pos[a+u],pos[b+u],pos[c+u])
  const left=Math.min(pos[a+v],pos[b+v],pos[c+v]),right=Math.max(pos[a+v],pos[b+v],pos[c+v])
  if((hi-lo)*(right-left)<small)continue
  const pair=new Set(index.subarray(j,j+6))
  if(pair.size!==4)continue
  const corners=new Set()
  for(const q of pair){
   const x=pos[3*q+u],y=pos[3*q+v]
   if((x===lo||x===hi)&&(y===left||y===right)&&pos[3*q+ax]===pos[a+ax]&&n[3*q+ax]===n[a+ax])corners.add(Number(x===lo)*2+Number(y===left))
  }
  if(corners.size!==4)continue
  j+=3
  // Ground-level undersides are buried, never co-visible to a player.
  if(ax===1&&n[a+ax]<0&&Math.abs(pos[a+ax])<1e-4)continue
  const plane='xyz'[ax]+(n[a+ax]<0?'-':'+')+'@'+pos[a+ax].toFixed(4)
  checked++
  if(!planes.has(plane))planes.set(plane,[])
  const name=mesh.material.name
  const records=planes.get(plane)
  for(const f of records){
   const w=Math.min(f.hi,hi)-Math.max(f.lo,lo),h=Math.min(f.right,right)-Math.max(f.left,left)
   if(w<.001||h<.001||w*h<small)continue
   conflicts.push({plane,pair:f.name+'/'+name,area:w*h,r:[Math.max(f.lo,lo),Math.max(f.left,left),w,h].map(q=>+q.toFixed(3))})
  }
  records.push({name,lo,hi,left,right})
 }
}
conflicts.sort((a,b)=>b.area-a.area)
console.log('Coplanar candidates:',JSON.stringify({lite,checked,overlaps:conflicts.length,area:Math.round(conflicts.reduce((a,v)=>a+v.area,0)*100)/100}))
for(const {plane,pair,r} of conflicts.slice(0,process.argv.includes('--all')?Infinity:22))console.log(plane,pair,r.join(' '))
if(process.argv.includes('--strict'))assert.equal(conflicts.length,0)
