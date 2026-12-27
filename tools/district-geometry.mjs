// node tools/district-geometry.mjs
// Exercises the actual render batches without a browser or graphics driver.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

if(!process.argv.includes('--room')){
 const loader=new URL('./three-alias.mjs',import.meta.url).href
 for(const map of ['tide','relay']){
  const run=spawnSync(process.execPath,['--no-warnings','--experimental-loader',loader,fileURLToPath(import.meta.url),'--room'],{
   env:{...process.env,F07_MAP:map},stdio:'inherit'
  })
  if(run.error)throw run.error
  assert.equal(run.status,0,map)
 }
}else{
 // Pixel drawing and font rasterization belong to atmosphere-check.mjs.
 const canvas={getContext:()=>ctx}
 const ctx=new Proxy({canvas},{get:(target,key)=>key in target?target[key]:()=>ctx})
 globalThis.document={createElement:()=>canvas}
 for(const lite of [true,false])await check(lite)
}

async function check(lite){
 const T=await import('three/webgpu')
 const {coop,arenaName}=await import('../public/arena.mjs')
 const {district}=await import('../public/district.mjs')
 const {buildDistrictStage}=await import('../public/district-render.mjs')
 const scene=new T.Scene(),textures=Array.from({length:32},()=>new T.Texture())
 const tick=buildDistrictStage(scene,{textures,coop,lite})
 const mark=scene.children.find(o=>o.isGroup&&o.children.some(c=>c.isInstancedMesh&&c.count===20))
 assert(mark,'missing task socket')
 const seen=new Set(),faces=[],matrix=new T.Matrix4()
 let triangles=0,draws=0
 for(const [site,[x,z,,,y]] of district(coop).points.entries()){
  const loc=new T.Vector3(x,y,z),active={play:true,loc,zone:{next:{...loc,r:2.6},ex:{site,phase:1,progress:50}}}
  tick(active,3,{position:loc})
  assert(mark.visible&&mark.position.x===x&&mark.position.z===z&&Math.abs(mark.position.y-y)<.05)
  const colors=mark.children.find(c=>c.isInstancedMesh).instanceColor.array
  assert.deepEqual(colors.slice(0,3),colors.slice(27,30))
  assert.notDeepEqual(colors.slice(0,3),colors.slice(30,33))
  for(const reason of [{phase:0},{site:-1},{phase:2},{lure:1}]){
   Object.assign(active.zone.ex,{phase:1,site,lure:0},reason)
   tick(active,4,{position:loc})
   assert(!mark.visible,'socket remained active')
  }
 }
 scene.updateMatrixWorld()
 for(const obj of scene.children){
  if(!obj.visible||!obj.isInstancedMesh)continue
  draws++
  triangles+=obj.count*(obj.geometry.index?.count||obj.geometry.attributes.position.count)/3
  for(let i=0;i<obj.count;i++){
   obj.getMatrixAt(i,matrix)
   assert(matrix.determinant()>1e-8&&matrix.elements.every(Number.isFinite),'invalid instance')
   if(obj.geometry.type!=='BoxGeometry')continue
   const m=matrix.elements.map(v=>+v.toFixed(4))
   const id=m.join(',')
   assert(!seen.has(id),'duplicate instance '+id)
   seen.add(id)
   if(!m[1]&&!m[2]&&!m[4]&&!m[6]&&!m[8]&&!m[9])faces.push([m[12],m[13],m[14],Math.abs(m[0]),Math.abs(m[5]),Math.abs(m[10])])
  }
 }
 assert(seen.size>7000)
 // Check exposed tops and upright planes. Small internal crossings of
 // cornice edges are acceptable, parallel superimposed boards are not.
 let largest=0
 for(let axis=0;axis<3;axis++){
  const u=(axis+1)%3,v=(axis+2)%3
  for(const sign of axis===1?[1]:[-1,1]){
   const planes=new Map()
   for(const a of faces){
    const key=(a[axis]+a[axis+3]*.5*sign).toFixed(4)
    if(!planes.has(key))planes.set(key,[])
    const plane=planes.get(key)
    for(const b of plane){
     const overlap=i=>Math.min(a[i]+a[i+3]*.5,b[i]+b[i+3]*.5)-Math.max(a[i]-a[i+3]*.5,b[i]-b[i+3]*.5)
     const width=overlap(u),height=overlap(v)
     if(width<=.015||height<=.015)continue
     const area=width*height
     if(area>.025)assert.fail('coplanar '+area+' m² on axis '+axis+' at '+a+' / '+b)
     largest=Math.max(largest,area)
    }
    plane.push(a)
   }
  }
 }
 console.log(arenaName,lite?'lite':'full',{instancedDraws:draws,instancedTriangles:triangles,boxes:seen.size,largest:+largest.toFixed(4)})
}
