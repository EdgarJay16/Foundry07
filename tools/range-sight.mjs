// Run with the local tools/three-alias.mjs loader. Exercise the actual
// movement collision grid and compare every triangle intersecting the skyline.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three/webgpu'
import {blocks,eyePoint,move,switchWorld} from '../public/world.mjs'
import {line,installDeck,createRange} from '../public/range.mjs'
import {build} from '../public/foundry.mjs'
import {buildRange} from '../public/range-scene.mjs'

await switchWorld('foundry',true)
const range=createRange()
const {horizon,near}=range
const baseCount=blocks.length
const deck=installDeck()
const floor=deck.find(b=>b.tag==='deck')
const walls=deck.filter(b=>b.tag==='baffle')
assert.equal(walls.length,4)
assert(!blocks.slice(0,baseCount).some(b=>b.hi>floor.hi&&b.r>floor.l&&b.l<floor.r&&b.n<floor.s&&b.s>floor.n))
assert(walls.every(b=>b.hi>horizon&&b.lo<=floor.hi))
const boxes=walls.map(b=>new T.Box3(new T.Vector3(b.l,b.lo,b.n),new T.Vector3(b.r,b.hi,b.s)))
const ray=new T.Ray(),hit=new T.Vector3()
let high=0,rays=0,eyeClearance=Infinity,cameraChecks=0
// Measure the actual raised profile of the range fascia, including flanges,
// sign boards and metal bands. Text rasterization has no effect on bounds.
const drawing=new Proxy({},{get:()=>()=>{}})
const scene=new T.Scene()
globalThis.document={createElement(){return {getContext:()=>drawing}}}
try{buildRange(scene,range)}finally{delete globalThis.document}
scene.updateMatrixWorld()
const trims=[]
const tmp=new T.Matrix4()
scene.traverse(mesh=>{
 if(!mesh.isMesh)return
 mesh.geometry.computeBoundingBox()
 for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
  if(mesh.isInstancedMesh)mesh.getMatrixAt(i,tmp)
  else tmp.identity()
  const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(tmp).applyMatrix4(mesh.matrixWorld)
  if(bounds.max.y<=line.y+.1)continue
  if(boxes.some(w=>w.distanceToPoint(bounds.getCenter(hit))<.6))trims.push(bounds)
 }
})
assert(boxes.every(b=>trims.filter(t=>b.distanceToPoint(t.getCenter(hit))<.6).length>=15))
const fov=Math.tan(34*Math.PI/180)
// The sphere encloses all four near-plane corners, regardless of roll or pitch.
const corner=near*Math.hypot(1,fov*32/9,fov)
const xEdges=walls.filter(b=>b.w<b.d).sort((a,b)=>a.x-b.x)
const zEdges=walls.filter(b=>b.w>b.d).sort((a,b)=>a.z-b.z)
for(const x of [xEdges[0].r+.361,line.x,xEdges[1].l-.361]){
 for(const z of [zEdges[0].s+.361,line.z,zEdges[1].n-.361]){
  for(const peek of [-1,1])for(const crouch of [false,true])for(let angle=0;angle<360;angle+=5){
   const yaw=angle*Math.PI/180
   const stance={x,y:line.y,z,vx:0,vy:0,vz:0,crouch:0,peek:0}
   for(let j=0;j<8;j++)move(stance,{x:0,z:0,yaw,crouch,peek},1/30)
   const eye=eyePoint(stance,yaw)
   hit.set(eye.x,eye.y,eye.z)
   for(const box of trims)eyeClearance=Math.min(eyeClearance,box.distanceToPoint(hit))
   cameraChecks++
  }
  const p={x,y:line.y,z,vx:0,vy:0,vz:0,crouch:0,peek:0}
  for(let tick=0;tick<32;tick++){
   move(p,{x:0,z:0,yaw:0,jump:tick===0,peek:tick>20?1:0},1/30)
   const eye=eyePoint(p)
   high=Math.max(high,eye.y)
   ray.origin.set(eye.x,eye.y+.2,eye.z)
   assert(ray.origin.y<horizon)
   for(let deg=0;deg<360;deg++){
    const a=deg*Math.PI/180
    ray.direction.set(Math.cos(a),0,Math.sin(a))
    assert(boxes.some(b=>ray.intersectBox(b,hit)), 'Gap at '+JSON.stringify({eye,deg}))
    rays++
   }
  }
 }
}

assert(eyeClearance>corner,'The range wall or trim crossed the front of the camera')
function geometry(lite,clipped){
 const scene=new T.Scene()
 const mats=new Proxy({},{get:(map,id)=>map[id]??=new T.MeshBasicMaterial({name:id})})
 const start=performance.now()
 build(scene,mats,lite,1536,clipped?horizon:undefined)
 const buildMs=Math.round(performance.now()-start)
 let bytes=0,triangles=0,skyTriangles=0
 const signatures=[]
 const face=new Float32Array(33)
 for(const mesh of scene.children){
  const g=mesh.geometry,a=g.attributes,ix=g.index.array
  bytes+=ix.byteLength
  for(const attr of Object.values(a))bytes+=attr.array.byteLength
  triangles+=ix.length/3
  const hash=createHash('sha256').update(mesh.material.name)
  let used=false
  for(let i=0;i<ix.length;i+=3){
   if(Math.max(a.position.getY(ix[i]),a.position.getY(ix[i+1]),a.position.getY(ix[i+2]))<horizon)continue
   skyTriangles++
   let j=0
   for(let k=0;k<3;k++){
    for(const attr of [a.position,a.normal,a.uv,a.color]){
     const offset=ix[i+k]*attr.itemSize
     for(let n=0;n<attr.itemSize;n++)face[j++]=attr.array[offset+n]
    }
   }
   hash.update(face)
   used=true
  }
  if(used)signatures.push(hash.digest('hex'))
  g.dispose()
 }
 return {signatures:signatures.sort(),skyTriangles,buildMs,triangles,draws:scene.children.length,MiB:+(bytes/1048576).toFixed(2)}
}
await switchWorld('foundry',true)
assert.equal(blocks.length,baseCount)
for(const lite of [true,false]){
 const {signatures:fullFaces,...full}=geometry(lite,false)
 const {signatures:cutFaces,...cut}=geometry(lite,true)
 assert(cut.skyTriangles>0)
 assert.deepEqual(fullFaces,cutFaces)
 assert(cut.MiB<full.MiB*.65,'Hidden yard geometry still being built')
 console.log({lite,full,cut})
}
console.log('PASS', {rays,horizon,highestEye:high,cameraChecks,eyeClearance,corner})
