// node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/armory-check.mjs
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {install,mounts,accessory,muzzleZ,walnut} from '../public/furniture.mjs'
import {actor,firstPerson} from '../public/rig.mjs'
import {attachments,primaries,firearms} from '../public/loadout.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const loader=new GLTFLoader()
async function model(key){
 const bytes=await readFile('public/assets/'+key+'.glb')
 return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
}
const extent=o=>new T.Box3().setFromObject(o,true)
// Before attaching anything, weld seams across material groups and gather
// the bounds of each connected shell. A separated bound is a definite gap.
// Touching bounds are still checked visually in the Blender proof render.
function checkGaps(root,label){
 root.updateMatrixWorld(true)
 const ids=new Map(),vertices=[],index=[]
 function weld(v){
  const key=v.toArray().map(c=>Math.round(c*1e6)).join(' ')
  if(!ids.has(key)){ids.set(key,vertices.length);vertices.push(v);index.push(index.length)}
  return ids.get(key)
 }
 const find=i=>i===index[i]?i:(index[i]=find(index[i]))
 function join(a,b){a=find(a);b=find(b);if(a!==b)index[b]=a}
 root.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry,p=g.attributes.position
  const vertex=Array.from({length:p.count},(_,j)=>weld(new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld)))
  const a=g.index.array
  for(let i=0;i<a.length;i+=3){
   join(vertex[a[i]],vertex[a[i+1]])
   join(vertex[a[i]],vertex[a[i+2]])
  }
 })
 const boxes=new Map()
 vertices.forEach((point,i)=>{
  const id=find(i)
  if(!boxes.has(id))boxes.set(id,new T.Box3())
  boxes.get(id).expandByPoint(point)
 })
 for(const [i,a] of boxes){
  const bound=a.clone().expandByScalar(.00012)
  for(const [j,b] of boxes)if(i<j&&bound.intersectsBox(b))join(i,j)
 }
 const groups=new Map()
 for(const [id,box] of boxes){
  const k=find(id)
  if(!groups.has(k))groups.set(k,new T.Box3())
  groups.get(k).union(box)
 }
 if(groups.size>1){
  const mm=p=>p.toArray().map(c=>Math.round(c*1e4)/10)
  for(const box of groups.values())console.error(label,'centre mm',mm(box.getCenter(new T.Vector3())),'size mm',mm(box.getSize(new T.Vector3())))
 }
 assert.equal(groups.size,1,'separate geometry in '+label)
}
async function inspectReload(weapons){
 const scene=new T.Scene()
 const bytes=await readFile('public/assets/sleeves.glb')
 const sleeves=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const fp=firstPerson(scene,sleeves,weapons),gun=weapons[10]
 const hinge=gun.getObjectByName('F07_Barrels')
 const optic=gun.getObjectByName('F07_Prism')
 const cases=gun.getObjectByName('F07_Magazine')
 const arm=scene.getObjectByName('PalmL')
 assert.equal(hinge,optic.parent)
 const pivot=hinge.position.clone(),seat=cases.position.clone()
 const state={id:1,loc:{x:0,y:0,z:0},play:true,weapon:10,bits:192,ads:0,yaw:0,pitch:0,sway:0,pace:0}
 scene.add(gun)
 let maxTravel=0,lastPalm
 for(let j=0;j<=204;j++){
  state.reload=j/204;state.loading=Math.sin(Math.PI*state.reload)
  gun.position.set(.182,-.182,-.419);gun.rotation.set(0,.098,-.08)
  fp.update(state,.01,j*.01,gun)
  const palm=arm.getWorldPosition(new T.Vector3())
  if(lastPalm)maxTravel=Math.max(maxTravel,palm.distanceTo(lastPalm))
  lastPalm=palm
  assert(Number.isFinite(palm.length()))
  assert(hinge.position.equals(pivot))
  assert(optic.visible)
  if(j===100)assert(Math.abs(hinge.rotation.x+.698)<.001&&cases.position.distanceTo(seat)>.078)
  if(j===0||j===204)assert(cases.visible&&cases.position.distanceTo(seat)<.00001&&Math.abs(hinge.rotation.x)<.0001)
 }
 assert(maxTravel<.09,'left hand discontinuity '+maxTravel)
 console.log('TW-2, 205 reload samples, largest 10ms palm movement in mm',Math.round(maxTravel*1000))
 const wheel=weapons[11],drum=wheel.getObjectByName('F07_Drum'),crane=wheel.getObjectByName('F07_Crane')
 const shells=wheel.getObjectByName('F07_Magazine'),hammer=wheel.getObjectByName('F07_Hammer')
 const seatAt=drum.position.clone(),radius=seatAt.distanceTo(crane.position)
 scene.add(wheel)
 state.weapon=11;state.bits=0;state.loading=state.reload=0
 function sample(){
  wheel.position.set(.151,-.152-.12*state.loading,-.419)
  wheel.rotation.set(-.47*state.loading,.098+.31*state.loading,-.08-state.loading*.72)
  fp.update(state,.01,0,wheel)
  const palm=arm.getWorldPosition(new T.Vector3())
  if(lastPalm)maxTravel=Math.max(maxTravel,palm.distanceTo(lastPalm))
  lastPalm=palm
  assert(Number.isFinite(palm.length()))
  assert(Math.abs(radius-drum.position.distanceTo(crane.position))<1e-5)
 }
 lastPalm=null;maxTravel=0
 sample()
 for(let n=0;n<6;n++){
  fp.shot()
  for(let j=0;j<36;j++){
   sample()
   if(j===9)assert(hammer.rotation.x>.49)
  }
  assert(Math.abs(Math.cos(drum.rotation.z)-Math.cos((n+1)*Math.PI/3))<1e-5)
 }
 for(let j=0;j<=280;j++){
  state.reload=j/280;state.loading=Math.sin(Math.PI*state.reload)
  sample()
  if(j===82)assert(crane.rotation.z>1.6&&drum.position.x<-.05&&shells.position.z>.045)
  if(j===98)assert(!shells.visible)
  if(j===185)assert(shells.visible&&drum.position.distanceTo(shells.position)<.003)
 }
 assert(maxTravel<.042,'support hand discontinuity '+maxTravel)
 assert(shells.visible&&drum.position.distanceTo(seatAt)<1e-5&&shells.position.distanceTo(seatAt)<1e-5)
 console.log('R-6, six hammer strokes, 281 reload samples, largest 10ms palm movement in mm',Math.round(maxTravel*1000))
}
async function inspectCulling(weapons){
 const bytes=await readFile('public/assets/crew.glb')
 const crew=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const avatar=actor(new T.Scene(),crew,weapons,1)
 const player={id:1,hp:100,x:2,y:0,z:1,pitch:0,yaw:0,weapon:9,pace:0,travel:0,load:0}
 const s={id:0,players:[player],play:true,loc:{x:0,y:0,z:0}}
 avatar.update(s,.02,0)
 assert(avatar.root.visible)
 avatar.update(s,.02,.02,true)
 assert(!avatar.root.visible)
 player.weapon=10
 avatar.update(s,.02,.04)
 assert(avatar.root.visible)
 player.hp=0
 for(let j=1;j<=225;j++)avatar.update(s,.02,.04+j*.02,true)
 avatar.update(s,.02,4.56)
 assert(!avatar.root.visible,'culled death must still expire')
 player.hp=100
 avatar.update(s,.02,4.58)
 assert(avatar.root.visible,'next round visibility')
}
const counts={}
let rays=0,mountCount=0
const maps=walnut()
assert.equal(maps,walnut())
for(const map of maps)assert(map.isDataTexture&&map.generateMipmaps&&map.image.data.length===4*256*256)
for(const suffix of ['','-far']){
 const library=await model('6'+suffix)
 if(!suffix)for(const o of library.children)checkGaps(o,o.name)
 const weapons=[]
 for(let i=0;i<muzzleZ.length;i++){
  if(!firearms.includes(i)){
   if(!suffix)checkGaps(await model(i),i)
   weapons.push(new T.Group());continue
  }
  const key=(i<6?'':'w')+i+suffix,g=await model(key)
  if(!suffix)checkGaps(g,key)
  weapons.push(g)
  assert(Math.abs(extent(g).min.z-muzzleZ[i])<.003,key+' muzzle tip')
  for(const piece of i===11?['Hammer','Crane','Drum','Magazine','Sights','weapon']:i===2?['Bolt','Magazine','weapon']:['Bolt','Magazine','Sights','weapon'])assert(g.getObjectByName('F07_'+piece),key+' '+piece)
  let triangles=0
  g.traverse(o=>{
   if(!o.isMesh)return
   for(const attr of ['position','normal','uv','color'])assert(o.geometry.getAttribute(attr),key+' '+attr)
   if(i>=9)assert(!o.geometry.getAttribute('uv1'),key+' chart count')
   triangles+=o.geometry.index.count/3
  })
  counts[key]=triangles
 }
 const magBounds=weapons.map((w,i)=>primaries.includes(i)?extent(w.getObjectByName('F07_Magazine')):null)
 install(weapons,library)
 for(const i of firearms){
  const weapon=weapons[i],mount=mounts(weapon)
  const iron=weapon.getObjectByName('F07_Sights')
  const mag=weapon.getObjectByName('F07_Magazine')
  for(const a of attachments){
   const o=accessory(weapon,a)
   assert.equal(!!o,a.allow.includes(i))
   if(!o)continue
   mount(a.bit)
   assert(o.visible)
   if(iron)assert.equal(iron.visible,a.slot!==0)
   if(i===2&&a.slot===0)assert.equal(o.parent,weapon.getObjectByName('F07_Bolt'))
   if(a.slot===1)assert.equal(o.position.z,muzzleZ[i])
   if(a.slot===2){
    assert.equal(o.parent,mag)
    assert(magBounds[i].intersectsBox(extent(o)))
   }
   mount(0);assert(!o.visible)
   mountCount++
  }
  if(suffix)continue
  for(const bit of [0,...attachments.filter(a=>a.slot===0&&a.allow.includes(i)).map(a=>a.bit)]){
   mount(bit)
   weapon.updateMatrixWorld(true)
   const parts=[]
   weapon.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
   const radius=bit?(i===2?.0105:.022):.001
   for(let k=-1;k<12;k++){
    const x=k<0?0:radius*Math.sin(Math.PI*k/6)
    const y=(i===2||i===11?(bit?.05584:.039):(bit?.108:.079))+(k<0?0:radius*Math.cos(Math.PI*k/6))
    const ray=new T.Raycaster(new T.Vector3(x,y,.362),new T.Vector3(0,0,-1))
    assert.equal(ray.intersectObjects(parts,false).length,0,'ADS obstruction '+i+' '+bit+' '+k)
    rays++
   }
  }
 }
 if(!suffix)await inspectReload(weapons)
 else await inspectCulling(weapons)
}
console.log(JSON.stringify({rays,mountCount,triangles:counts}))
