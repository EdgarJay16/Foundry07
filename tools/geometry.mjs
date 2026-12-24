// Memory and CPU of the same world assembly as the browser. No renderer, no GPU.
import * as T from 'three/webgpu'
import {build} from '../public/foundry.mjs'
import {createHash} from 'node:crypto'
const scene=new T.Scene()
const mats=Object.fromEntries(['floor','metal','concrete','brick','shell','glass','bulb','window'].map(k=>[k,new T.MeshStandardMaterial()]))
const lite=process.argv.includes('--lite')
const start=performance.now(),b=build(scene,mats,lite),elapsed=performance.now()-start
const hash=createHash('sha256')
let bytes=0,vertices=0,triangles=0
for(let o of scene.children){
 const g=o.geometry;vertices+=g.attributes.position.count;triangles+=g.index.count/3
 for(let a of [g.attributes.position,g.attributes.normal,g.attributes.uv,g.attributes.color,g.index]){
  hash.update(a.array);bytes+=a.array.byteLength
 }
}
const cam=new T.PerspectiveCamera(68,16/9,.105,440)
const views=[[27,7.8,88,-.37,.057],[-20,1.62,91,-.155,.075],[-30,3.32,11,-.34,.163],[4,2.1,-28,-.34,.36]]
const frustum=new T.Frustum(),mat=new T.Matrix4()
const projected=views.map(([x,y,z,yaw,pitch])=>{
 cam.position.set(x,y,z);cam.rotation.set(pitch,-yaw,0,'YXZ');cam.updateMatrixWorld()
 frustum.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 let calls=0,faces=0
 b.cull(cam.position,process.argv.includes('--rescue'))
 for(const m of scene.children)if(m.visible&&frustum.intersectsObject(m)){
  calls++;faces+=Math.min(m.geometry.drawRange.count,m.geometry.index.count)/3
 }
 return {calls,faces}
})
console.log(JSON.stringify({lite,projected,elapsed:Math.round(elapsed),rss:Math.round(process.resourceUsage().maxRSS/1024),allocated:bytes,vertices,triangles,meshes:scene.children.length,details:b.surfaces.length,digest:hash.digest('hex')}))
