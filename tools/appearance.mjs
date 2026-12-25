// Run using the same local three/webgpu alias loader as posture.mjs.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor,firstPerson} from '../public/rig.mjs'
import {normalizeLook,looks} from '../public/outfit.mjs'
import {fieldWeave} from '../public/field-weave.mjs'

for(const [i,s] of looks.entries()){
 assert.equal(normalizeLook(s),s)
 for(const bad of [undefined,null,'',s+'\n',s.slice(0,-1),'abcdefghij','8886889988',Number(s),{},['0']])assert.equal(normalizeLook(bad,i),s)
}
const read=async id=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+id+'.glb')).buffer,'')
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
const asset=await read('crew'),sleeves=await read('sleeves')
const guns=Array.from({length:9},()=>new T.Group())
const scene=new T.Scene(),arms=new T.Scene(),man=actor(scene,asset,guns,1),peer=actor(scene,asset,guns,2)
const hands=firstPerson(arms,sleeves,guns)
function meshes(root){
 const res={}
 root.traverse(o=>{if(o.isSkinnedMesh)res[o.material.name]=o.geometry})
 return res
}
const source=meshes(asset.scene),actorA=meshes(man.root),actorB=meshes(peer.root)
const glove=meshes(sleeves.scene),handsA=meshes(arms)
const q={x:0,y:0,z:0,id:1,hp:100,weapon:3,travel:0,pace:0,pitch:0,yaw:0,fitting:true,look:looks[0]},other={...q,id:2,look:looks[1]}
const state={id:0,play:true,players:[q,other],loc:q,weapon:3,ads:0,pace:0,sway:0,loading:0,yaw:0,pitch:0}
let time=0
function render(code){
 q.look=state.look=code
 man.update(state,1/60,time+=1/60)
 hands.update(state,1/60,time,guns[3])
}
function stats(base,instance,code){
 const groups=new Set(),dyes=new Set(),shapes=new Set()
 let triangles=0,points=0,tone=0
 for(const [name,g] of Object.entries(instance)){
  const input=base[name]
  assert(input.attributes._gear,'Missing Blender _gear attribute '+name)
  assert.equal(g.attributes.normal,input.attributes.normal)
  assert.equal(g.attributes.skinWeight,input.attributes.skinWeight)
  assert.notEqual(g.attributes.position,input.attributes.position)
  const recipes=input.attributes._gear.array
  const idx=g.index.array,n=Math.min(g.drawRange.count,idx.length)
  for(let i=0;i<n;i+=3){
   const group=recipes[idx[i]]>>6
   assert.equal(group,recipes[idx[i+1]]>>6)
   assert.equal(group,recipes[idx[i+2]]>>6)
   groups.add(group)
  }
  for(let i=0;i<recipes.length;i++){
   const dye=recipes[i]&7,shape=(recipes[i]>>3)&7
   dyes.add(dye);shapes.add(shape)
   const attr=g.attributes.color,p=g.attributes.position
   const value=attr.getX(i)+attr.getY(i)+attr.getZ(i)
   assert(Number.isFinite(value+p.getX(i)+p.getY(i)+p.getZ(i)))
   if(dye)tone+=value
   if(!shape)assert.equal(p.getX(i),input.attributes.position.getX(i))
  }
  points+=recipes.length;triangles+=n/3
 }
 assert(tone/points>.04,'Linear normalized colours were crushed to black')
 const active=[0]
 if(base===source){
  if(+code[5])active.push(+code[5])
  if(+code[6])active.push(+code[6]+2)
  assert.deepEqual([...dyes].sort(),[0,1,2,3,4,5])
  assert.deepEqual([...shapes].sort(),[0,1,2])
 }
 assert.deepEqual([...groups].sort(),active)
 return {triangles,points}
}
peer.update(state,1/60,0)
const peerDye=actorB.Ripstop.attributes.color.array.slice()
const peerShape=actorB.Ceramic.attributes.position.array.slice()
const peerOrder=actorB.Ceramic.index.array.slice()
const core='0210100444'
render(core)
const bare=stats(source,actorA,core),forearm=stats(glove,handsA,core)
const colors=actorA.Ripstop.attributes.color.array.slice()
const printed=actorA.FieldWeave.attributes.color.array.slice()
const roll=fieldWeave()
assert.equal(fieldWeave(),roll,'The print should be shared across all uniforms')
assert(roll.generateMipmaps&&roll.wrapS===T.RepeatWrapping&&roll.wrapT===T.RepeatWrapping)
for(const mesh of [source,glove]){
 assert(mesh.FieldWeave.attributes.uv.array.every(Number.isFinite))
 assert(mesh.FieldWeave.attributes._gear.array.every(t=>(t&7)===1),'Print outside fabric dye region')
}
const vertices=actorA.Ceramic.attributes.position.array.slice()
const sleeve=handsA.FieldWeave.attributes.color.array.slice()
let maxTris=0
for(let i=0;i<3;i++)for(let j=0;j<3;j++){
 const look='72342'+i+j+'880'
 render(look)
 const result=stats(source,actorA,look)
 if(i||j)assert(result.triangles>bare.triangles)
 maxTris=Math.max(maxTris,result.triangles)
 assert(!same(colors,actorA.Ripstop.attributes.color.array))
 assert(!same(printed,actorA.FieldWeave.attributes.color.array))
 assert(!same(vertices,actorA.Ceramic.attributes.position.array))
 assert(!same(sleeve,handsA.FieldWeave.attributes.color.array))
}
// Restoring the exact original preset must also restore every colour and
// bind position. Repeated toggles may never compound per-vertex tinting.
for(let i=0;i<3;i++)for(const look of looks)render(look)
render(core)
assert(same(colors,actorA.Ripstop.attributes.color.array))
assert(same(printed,actorA.FieldWeave.attributes.color.array))
assert(same(vertices,actorA.Ceramic.attributes.position.array))
assert(same(sleeve,handsA.FieldWeave.attributes.color.array))
assert(same(peerDye,actorB.Ripstop.attributes.color.array))
assert(same(peerShape,actorB.Ceramic.attributes.position.array))
assert(same(peerOrder,actorB.Ceramic.index.array))
assert.equal(stats(source,actorA,core).triangles,bare.triangles)
// All distance levels must be prefixes of the fitted mesh. Moving through a
// boundary updates a draw count only, never the underlying skin/index buffers.
q.fitting=false
state.loc={...q}
function at(range,zoom=0){
 state.loc.z=range
 state.weapon=0;state.bits=2;state.ads=zoom
 man.update(state,.1,time+=.11)
 let triangles=0
 for(const geom of Object.values(actorA))triangles+=Math.min(geom.index.count,geom.drawRange.count)/3
 return triangles
}
const levels=[]
for(let a=0;a<3;a++)for(let b=0;b<3;b++){
 q.look='02101'+a+b+'444'
 const near=at(2)
 const buffers=Object.values(actorA).map(g=>[g.index,g.index.version])
 const distances=[near,at(8),at(18),at(45)]
 for(let k=1;k<4;k++)assert(distances[k]<distances[k-1],'Missing clothing detail band')
 assert(distances[3]<near*.5,'Far actor mesh exceeds 50% of near detail')
 assert.equal(at(8,1),near,'Scope should restore near trim')
 assert.equal(at(2),near)
 Object.values(actorA).forEach((g,i)=>{
  assert.equal(g.index,buffers[i][0])
  assert.equal(g.index.version,buffers[i][1])
 })
 levels.push(distances)
}
assert(same(peerOrder,actorB.Ceramic.index.array))
console.log(JSON.stringify({presets:looks.length,variants:9,bare,maxTris,forearm,distances:[2,8,18,45],levels:levels[0]}))
