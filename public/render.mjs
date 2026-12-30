import {readPref} from './player-settings.mjs'
import {district} from './district.mjs'
import {underArch} from './park-zones.mjs'
import {arenaName,train,school,campus,capacity,expedition,coop} from './arena.mjs'
import {trainViews} from './train.mjs'
import {visualBudget,presentationMeter,glTiming,scheduleCascades,foundryShadows,softwareDevice,shadowCoverage} from './performance.mjs'
import {Roll,StrideCamera,sightBreath} from './controls.mjs'
import {turntableDeck} from './stand.mjs'
import {pickupGuide,risers} from './insertion.mjs'
import {lampGlare} from './optics.mjs'
import {magnification,gunFor,attachments,part} from './loadout.mjs'
import {install,accessory,mounts} from './furniture.mjs'
import {actor,firstPerson,prepareMaterials} from './rig.mjs'
import {aidKit} from './aid-kit.mjs'
import {selectMelee,meleeId} from './melee.mjs'
import {levelWeapon} from './weapon-actions.mjs'
import {eyeRelief} from './sight-fit.mjs'
import {driftingDust,lightShafts,effects,vaporTrails} from './effects.mjs'
import {perspectiveDepthToViewZ,normalWorldGeometry,toneMapping,workingToColorSpace,colorSpaceToWorking} from 'three/tsl'
import {fxaa} from './vendor/FXAANode.js'
import * as T from 'three/webgpu'
import {compoundBow} from './bow.mjs'
import {cameraPosition,fwidth,texture,vec3,vec4,vec2,float,uniform,positionWorld,screenUV,uv,normalMap,smoothstep,mix,attribute,sin,fract,dot,length,clamp as sat,instanceIndex,time,positionLocal,cos,hash} from 'three/tsl'
import {GLTFLoader} from './vendor/GLTFLoader.js'
import {clone as cloneRig} from './vendor/SkeletonUtils.js'
import {CSMShadowNode} from './vendor/CSMShadowNode.js'
import {bloom} from './vendor/BloomNode.js'
import {build} from './foundry.mjs'
import {StaticMaps,mapBindings,outdoorProbe} from './map-bindings.mjs'
import {tread} from './acoustics.mjs'
import {contacts as worldContacts,guns,loot,lamps,clamp,dir,distance,rng,eyeHeight,eyePoint,leanLimit} from './world.mjs'
const V=(...a)=>new T.Vector3(...a),params=new URLSearchParams(location.search)
export let views
const foundryViews=[
 [27,7.8,88,-.37,.057],[-20,1.62,91,-.155,.075],[-35,2.1,21,.39,.15],[4,2.1,-28,-.34,.36],[-22,19.6,-37,.25,.26],[38,-2.41,41,0,0],[-30,3.32,11,-.34,.163],
 [113,2.1,22,.7854,.156],[-111,2.1,7,-1.077,.197],[-114,2,-28,-1.001,.264],[-81,1.81,6.7,-2.57,.107],
 [44.8,1.57,.25,4.0841,-.195]]
window.setView=v=>params.set('view',v)
const loadTexture=new StaticMaps(),loadMesh=new GLTFLoader()
const qualities=[[.68,768,1,0],[.84,1024,1,1],[1,1536,2,2],[1,2048,3,3]]
// On a CPU rasterizer keep albedo, vertex dyes, the baked AO and real
// light directions. Eliminate the metallic BRDF and normal-map samplers
// before any instance is cloned or compiled. Real GPUs retain full PBR.
function diffuseFallback(roots){
 const cache=new Map()
 for(const root of roots)root.traverse(o=>{
  const m=o.material
  if(!o.isMesh||!m?.isMeshStandardMaterial||m.transparent)return
  if(!cache.has(m)){
   const lite=new T.MeshLambertNodeMaterial()
   for(const k of ['name','map','aoMap','aoMapIntensity','alphaMap','alphaTest','vertexColors','flatShading','side','depthWrite','polygonOffset','polygonOffsetUnits','polygonOffsetFactor','colorNode','emissiveNode']){
    if(m[k]!=null)lite[k]=m[k]
   }
   lite.color.copy(m.color)
   lite.emissive.copy(m.emissive)
   lite.emissiveIntensity=m.emissiveIntensity
   cache.set(m,lite)
  }
  o.material=cache.get(m)
 })
}
// One graphics device per canvas. Scenes may be evicted independently of
// decoded weapons and textures. No event listeners are added on scene hits.
const sessions=new WeakMap()
async function openDevice(canvas){
 let gpu=false
 if(!params.has('gl'))try{
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
  gpu=!!adapter&&!adapter.isFallbackAdapter&&!softwareDevice(adapter.info)
 }catch{}
 let renderer=new T.WebGPURenderer({canvas,forceWebGL:!gpu,antialias:false,powerPreference:'high-performance',trackTimestamp:gpu})
 await renderer.init()
 gpu=!!renderer.backend.isWebGPUBackend
 let software=false
 try{
  const gl=renderer.backend.gl,ext=gl?.getExtension('WEBGL_debug_renderer_info')
  const label=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)
  software=softwareDevice(renderer.backend.device?.adapterInfo||renderer.backend.adapter?.info,label)
 }catch{}
 const pool={renderer,gpu,software,assets:new Map(),shared:new WeakSet(),stages:new Map(),
  glTimer:!gpu&&!renderer.backend.trackTimestamp?glTiming(renderer.backend.gl):null}
 addEventListener('resize',()=>pool.current?.resize())
 return pool
}
export async function sharedDevice(canvas){
 if(!sessions.has(canvas)){
  const ready=openDevice(canvas).catch(error=>{sessions.delete(canvas);throw error})
  sessions.set(canvas,ready)
 }
 return sessions.get(canvas)
}
// Sky and shadow passes are not children of the scene. Their materials
// retain geometry through dispose listeners until the pass is retired.
// Keep the bookkeeping per scene so evicting one map cannot evict its peers.
export function trackSceneDraws(renderer,scene){
 const resources=new Set(),views=new Set()
 const previous=scene.onBeforeRender
 scene.onBeforeRender=function(device,root,camera,target){
  views.add(camera)
  if(this.overrideMaterial?.isShadowPassMaterial){
   resources.add(this.overrideMaterial)
   resources.add(device.getRenderTarget())
  }
  previous.call(this,device,root,camera,target)
 }
 return ()=>{
  scene.onBeforeRender=previous
  // Bundled Three keeps a render list per scene/camera pair. Finishing
  // an empty list drops the last view's references to old vertex arrays.
  for(const camera of views){
   const list=renderer._renderLists?.get?.(scene,camera)
   const sky=list?.opaque?.find(item=>item.material?.name==='Background.material')
   if(sky)resources.add(sky.material)
   if(list?.begin&&list.finish){list.begin();list.finish()}
  }
  for(const item of resources)item?.dispose()
  resources.clear();views.clear()
 }
}
// A range has private targets and a simulation tied to one session. Retire
// it before another map starts or the base reactivates. Never overwrite a
// live range with the same key: its targets and GPU buffers are not reusable.
export function retireRange(pool){
 for(const [key,stage] of pool.stages){
  if(!key.startsWith('range:'))continue
  pool.stages.delete(key)
  if(pool.current===stage)pool.current=null
  stage.dispose()
 }
}
export async function createRenderer(canvas,report,practice=null){
 const pool=await sharedDevice(canvas)
 const {renderer,gpu,software,stages}=pool
 retireRange(pool)
 const level=software?0:clamp(Math.round(+(readPref('level')??(gpu?2:0)))||0,0,3)
 const key=(practice?'range':arenaName)+':'+level
 views=expedition?district(coop).views:train?trainViews:school?campus.campusViews:foundryViews
 const limit=software||navigator.deviceMemory<=4?1:gpu&&navigator.deviceMemory>=8?3:2
 let stage=stages.get(key)
 if(stage&&!practice){
  stages.delete(key)
  stage.auto=readPref('auto')!=='0'
  renderer.shadowMap.enabled=!stage.stats.lite
  stage.resize()
  stage.clearShots()
  report(.94)
 }else{
  stage=await buildStage(pool,level,report,practice)
  // Building yields to asset decoding and shader compilation. Close an older
  // range if a second request completed while this one was being prepared.
  retireRange(pool)
 }
 stages.set(key,stage)
 pool.current=stage
 for(const [k,old] of stages){
  if(old!==stage&&stages.size>limit){
   stages.delete(k)
   old.dispose()
  }
 }
 stage.stats.resident=stages.size
 stage.stats.assets=pool.assets.size
 return stage
}
async function buildStage(pool,level,report,practice){
 const {renderer,gpu,software,glTimer}=pool
 const rand=rng(749)
 let adapt=readPref('auto')!=='0'
 const quality=qualities[level],budget=visualBudget(quality[0],software)
 // The range has a solid deck and tall baffles. The ground texture,
 // reflection camera and lamp pool below it cannot be seen from the deck.
 const yardVisible=!expedition&&!school&&!train&&practice?.horizon==null
 const lite=level===0||(!gpu&&level===1&&adapt)||budget.rescue
 renderer.shadowMap.enabled=!lite
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.NoToneMapping
 renderer.toneMappingExposure=1.07
 // Three tracks the sky sphere by scene. Reuse an emptied scene when an
 // old stage leaves the cache so those internal buffers stay bounded too.
 // A very wide near plane beside the deck wall can clip through its
 // inside face while leaning. Keep its corners within the head capsule.
 const scene=pool.spareScene||new T.Scene(),cam=new T.PerspectiveCamera(68,1,practice?.near??.105,440),mirror=cam.clone(),arms=new T.Scene(),eye=new T.PerspectiveCamera(57,1,.015,4)
 pool.spareScene=null
 const releaseScene=trackSceneDraws(renderer,scene),releaseArms=trackSceneDraws(renderer,arms)
 const graded=new T.RenderTarget(1,1,{depthBuffer:false})
 const weaponRT=new T.RenderTarget(1,1,{type:T.HalfFloatType})
 const rt=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthTexture:!lite&&level>=2?new T.DepthTexture(1,1):null}),wetRT=new T.RenderTarget(1,1,{type:T.HalfFloatType})
 const step=uniform(vec2(.001,.001)),clock=uniform(0),blur=uniform(0),edge=uniform(0),reflect=uniform(0)
 const velocity=uniform(new T.Vector2()),shaftUV=uniform(new T.Vector2()),skyMask=uniform(0),hasGun=uniform(0)
 const mirrorVP=uniform(new T.Matrix4()),ambientGain=uniform(1)
 let targetsDirty=true,disposed=false
 let previousView,oldA=0,oldB=0,shadowFov=0,shadowAspect=0,reflectReady=false,reflectYaw=0,reflectPitch=0
 let scale=budget.ratio(innerWidth,innerHeight)
 function size(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
  scale=budget.ratio(w,h)
  const output=budget.rescue?Math.min(1,scale*1.4):1
  renderer.setSize(Math.max(1,Math.round(w*output)),Math.max(1,Math.round(h*output)),false)
  rt.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)))
  if(yardVisible&&!lite)wetRT.setSize(Math.max(1,Math.round(w*.38)),Math.max(1,Math.round(h*.38)))
  reflectReady=false;reflect.value=0
  graded.setSize(rt.width,rt.height);weaponRT.setSize(rt.width,rt.height);targetsDirty=true
  step.value.set(1/rt.width,1/rt.height)
  cam.aspect=eye.aspect=mirror.aspect=w/h;for(let c of [cam,eye,mirror])c.updateProjectionMatrix()
 }
 let pendingSize=false
 size()
 report(.12)
 let names=[school?'campus-day.jpg':expedition?(coop?'starbay.jpg':'estuary.jpg'):'sky.jpg','vapor.png','halo.png',yardVisible?'yard.png':'halo.png',...[0,1,2,4,5,6].map(i=>['c'+i+'.png','n'+i+'.png','m'+i+'.png']).flat(),'pane.png','front.png']
 if(lite&&document.documentElement.hasAttribute('data-compact-textures'))
  names=names.map(x=>/^(?:yard|pane|[cnm][012456])\.png$/.test(x)?'compact/'+x:x)
 else if(location.protocol!=='file:'&&typeof f07Asset==='undefined')
  names=names.map(x=>/^(?:yard|m0)\.png$/.test(x)?'stream/'+x:
   /^(?:pane|[cnm][012456])\.png$/.test(x)?'stream/'+x.replace('.png','.jpg'):x)
 const rigs=[0,1,2,3,'crew','sleeves','cargo','0-far','1-far','2-far',4,5,'4-far','5-far',6,'6-far',7,'w6','w7','w8','w6-far','w7-far','w8-far','w9','w10','w9-far','w10-far','w11','w11-far']
 // Keep stable slots for rigs and effects. Campus uses its own interiors,
 // rail cars use only the steel set and a distant concrete albedo.
 const omit=expedition?new Set([3,10,11,12,22]):school?new Set([3,4,5,6,8,9,10,11,12,22]):train?new Set([3,5,6,10,11,12,22,...(lite?[8]:[])]):new Set()
 let done=0
 async function fetchAsset(loader,file){
  let value
  try{value=await loader.loadAsync('assets/'+file)}
  catch{
   // A stale cache or partial content update still has the lossless master.
   if(file.startsWith('stream/')||file.startsWith('compact/'))file=file.split('/')[1].replace('.jpg','.png')
   value=await loader.loadAsync('assets/'+file+'?retry')
  }
  if(loader===loadTexture){pool.shared.add(value);return value}
  // The parser pins the binary glTF container as well as the decoded
  // attributes. Only the scene and animation clips are used after import.
  return {scene:value.scene,animations:value.animations}
 }
 async function asset(loader,file){
  if(!pool.assets.has(file)){
   const task=fetchAsset(loader,file).catch(error=>{pool.assets.delete(file);throw error})
   pool.assets.set(file,task)
  }
  const value=await pool.assets.get(file)
  report(.12+.285*(++done/(names.length+rigs.length-omit.size)))
  return value
 }
 // Bound transient compressed data, decoder scratch buffers and GPU uploads.
 // Keep original order even when two GLBs finish in the same event turn.
 async function loadBatch(source,files,slots){
  const results=new Array(files.length)
  let cursor=0
  const pending=new Map()
  await Promise.all(Array.from({length:slots},async()=>{
   while(cursor<files.length){
    const i=cursor++
    if(source===loadTexture&&omit.has(i))continue
    const name=files[i]
    if(!pending.has(name))pending.set(name,asset(source,name))
    else done++
    results[i]=await pending.get(name)
   }
  }))
  return results
 }
 const [textures,templatesGLB]=await Promise.all([loadBatch(loadTexture,names,lite?4:5),loadBatch(loadMesh,rigs.map(name=>name+'.glb'),lite?3:5)])
 if(!pool.prepared){
  prepareMaterials(templatesGLB,textures)
  if(software)diffuseFallback(templatesGLB.map(model=>model.scene))
  for(const model of templatesGLB)model.scene.traverse(o=>{
   if(o.geometry)pool.shared.add(o.geometry)
   if(o.material){
    pool.shared.add(o.material)
    for(const t of Object.values(o.material))if(t?.isTexture)pool.shared.add(t)
   }
  })
  pool.prepared=true
 }
 // A material retains all of its live draws, including the scene's lights.
 // Keep the decoded geometry and maps shared, but scope the draws to a
 // stage. Instances of the same gun still share one set of PBR materials.
 const wardrobe=new Map()
 function material(m){
  if(!wardrobe.has(m))wardrobe.set(m,m.clone())
  return wardrobe.get(m)
 }
 const models=templatesGLB.map(asset=>{
  const scene=cloneRig(asset.scene)
  // Tailored operators borrow skin attributes from their rest mesh. Three
  // frees these attributes on geometry disposal, so scope that one copy to
  // the stage instead of invalidating operators in a still-resident scene.
  scene.traverse(o=>{
   if(o.isSkinnedMesh)o.geometry=o.geometry.clone()
   if(o.material)o.material=Array.isArray(o.material)?o.material.map(material):material(o.material)
  })
  return {scene,animations:asset.animations}
 })
 let [sky,vapor,halo,yard]=textures
 // Reuse the same wetness field as the ground pass for the footstep mixer.
 let wet
 if(yardVisible){
 yard.anisotropy=software?1:[2,4,8,12][level]
 const sample=document.createElement('canvas')
 sample.width=1200;sample.height=800
 const ctx=sample.getContext('2d')
 ctx.drawImage(yard.image,0,0,1200,800)
 wet=ctx.getImageData(0,0,1200,800).data
 }
 function footing(p){
  return tread(p,worldContacts,train,school,practice,wet,arenaName)
 }
 for(let i=4;i<textures.length;i++){
  let a=textures[i];if(!a)continue
  a.wrapS=a.wrapT=T.RepeatWrapping;a.anisotropy=software?1:[2,4,8,12][level]
  if(i!==22&&(i-4)%3===0)a.colorSpace=T.SRGBColorSpace
 }
 sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.SRGBColorSpace
 scene.background=sky
 scene.environment=arms.environment=software?null:school?sky:outdoorProbe(renderer,sky)
 scene.environmentIntensity=school?.63:train?.8:.66;arms.environmentIntensity=.97
 scene.backgroundIntensity=1.03;scene.fog=new T.FogExp2(school?0xc7dfea:0xbec5c5,school?.004:train?.0057:.0061)
 let sun=new T.DirectionalLight(school?0xffedc9:0xffdbac,school?3.42:3.22)
 const sunDirection=(school?V(-.47,.42,1):train?V(-123,68,-88):expedition?(coop?V(-86,14,-117):V(-31,96,-27)):V(-65,36,-143)).normalize()
 sun.position.copy(sunDirection).multiplyScalar(160);sun.castShadow=!lite;sun.shadow.mapSize.setScalar(quality[1])
 sun.shadow.bias=-.00027;sun.shadow.normalBias=.054;sun.shadow.radius=2.1
 const csm=lite?null:new CSMShadowNode(sun,{cascades:quality[2],maxFar:school?56:train?79:expedition?96:131,mode:'practical'})
 if(csm){csm.fade=level>=2;sun.shadow.shadowNode=csm}
 const skyFill=new T.HemisphereLight(0xc1ddfb,0xb5a496,(school?1.48:1.17)+(software?1.28:0))
 if(expedition){
  // After-sunset fill on the midway, high diffuse skylight through the
  // frosted roof at the terminal. The roof's structural ribs cast the key.
  scene.fog.color.set(coop?0x786988:0x7b8d9b);scene.fog.density=coop?.00635:.00555
  sun.color.set(coop?0xffa768:0xffebbc);sun.intensity=coop?2.44:2.96
  skyFill.color.set(coop?0x9ebdff:0xc4defd)
  skyFill.groundColor.set(coop?0xa87684:0xa39684)
  skyFill.intensity= (coop?1.62:1.41)+(software?1.11:0)
  scene.backgroundIntensity=coop?.92:1
  scene.environmentIntensity=coop?.82:.68
 }
 const skyBase=skyFill.intensity
 scene.add(sun,sun.target,skyFill)
 const key=new T.DirectionalLight(0xffe0b0,2.85);key.position.set(-2,3,-4)
 const rim=new T.DirectionalLight(0xc0dcff,1.42);rim.position.set(3,1,1)
 arms.add(key,rim,new T.HemisphereLight(0xddeeff,0x998876,software?2.61:1.22))
 const lampPool=Array.from({length:!yardVisible||lite?0:quality[3]+1},(_,i)=>{
  const l=new T.PointLight(0xff9c40,72,13,2);scene.add(l);return l
 })
 // A fixture retains its light until a challenger is meaningfully closer.
 // A slot fades to black before moving, so it cannot light the wrong room.
 const luminaires=[]
 function updateLampLights(at,dt,frame){
  if(frame%4===1){
   const nearby=lamps.map(k=>[Math.hypot(at.x-k.x-(k.pole?.85:0),at.y-k.h,at.z-k.z),k])
   const fill=nearby.slice()
   for(const slot of luminaires){
    const source=slot.spot?nearby:fill
    let best=Infinity,match=-1
    for(let j=0;j<source.length;j++){
     let [d,k]=source[j]
     if((at.y<-.55)!==(k.y<0))d+=19
     const rank=d-(slot.current===k?1.8:0)
     if(rank<best){match=j;best=rank}
    }
    let [d,k]=source[match]
    slot.next=best<22?k:null
    slot.target=(slot.spot?k.y<0?9:74:k.y<0?20:82)*clamp((slot.spot?19-d:20-d)/8,0,1)
    if(!slot.spot)fill.splice(match,1)
   }
  }
  for(const slot of luminaires){
   const {light:l,spot}=slot
   if(slot.next!==slot.current&&l.intensity<.9){
    const k=slot.current=slot.next
    if(k){
     l.position.set(k.x+(k.pole?.85:0),k.h-(spot?.28:.48),k.z)
     l.color.set(k.cyan?spot?0x87ffdd:0x51ffdb:spot?0xffad5d:0xffa44a)
     if(spot){l.target.position.copy(l.position);l.target.position.y-=7;l.shadow.needsUpdate=true}
    }
   }
   const stable=slot.current&&slot.next===slot.current
   l.intensity+=((stable?slot.target:0)-l.intensity)*(1-Math.exp(-dt*(stable?12:32)))
   if(spot&&frame%5===1&&l.intensity>1)l.shadow.needsUpdate=true
  }
 }
 let poolLight
 if(yardVisible&&!lite&&level>=2){
  poolLight=new T.SpotLight(0xffb15b,90,16,.88,.74,2)
  poolLight.castShadow=true;poolLight.shadow.mapSize.setScalar(level===3?768:384)
  poolLight.shadow.camera.near=.12;poolLight.shadow.camera.far=16;poolLight.shadow.normalBias=.028
  poolLight.shadow.bias=-.001;poolLight.shadow.autoUpdate=false
  scene.add(poolLight,poolLight.target)
 }
 for(const l of [...lampPool,...(poolLight?[poolLight]:[])]){
  l.intensity=0
  luminaires.push({light:l,spot:l===poolLight,current:null,next:null,target:0})
 }
 const ringXZ=uniform(V(0,0,-10)),h=positionWorld.y
 function foundryMaterials(){
  function pbr(i){
   let j=4+i*3
   let m=new T.MeshStandardNodeMaterial({vertexColors:true,map:textures[j],normalMap:textures[j+1],roughnessMap:textures[j+2],metalnessMap:textures[j+2],aoMap:textures[j+2],roughness:1,metalness:.89})
   m.normalScale.setScalar(i===0?.53:.68)
   return m
  }
  let floor=pbr(0),M={floor,metal:pbr(1),concrete:pbr(0),brick:pbr(2),shell:pbr(0),glass:pbr(1),bulb:new T.MeshBasicNodeMaterial({vertexColors:true})}
  M.window=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.51,roughness:.29})
  const pane=texture(textures[22])
  const furnace=texture(textures[7],positionWorld.xy.mul(.051)).r
  const power=sin(dot(positionWorld.xz,vec2(.68,.59))).mul(.21).add(.89)
  M.window.emissiveNode=vec3(2.31,1.04,.29).mul(power).mul(pane.g).mul(furnace.add(.23)).add(pane.b.mul(.52))
  M.window.colorNode=vec3(.18,.137,.088).mul(pane.r)
  M.window.roughnessNode=pane.r.mul(.44).add(.123)
  M.shell.side=T.DoubleSide;M.shell.roughnessNode=float(.83);M.shell.metalnessNode=float(.01);M.glass.roughness=.18;M.glass.metalness=1.25
  const atlas=texture(yard,vec2(positionWorld.x.div(300).add(.5),float(.5).sub(positionWorld.z.div(200))))
  const ns=texture(textures[5]),surf=texture(textures[6]),stone=texture(textures[4])
  // Filter subpixel ridges before thresholding. The specular lobe must
  // widen as a pixel covers more ground, especially at grazing angles.
  const footprint=length(fwidth(positionWorld.xz))
  const rangeFade=smoothstep(10,72,length(positionWorld.sub(cameraPosition)))
  const distanceFade=rangeFade.max(smoothstep(.023,.22,footprint))
  const film=atlas.a.add(surf.a.sub(.5).mul(mix(.32,.08,distanceFade)))
  const softness=fwidth(film).mul(.98).add(.057).add(distanceFade.mul(.095)).min(.255)
  const puddle=smoothstep(float(.534).sub(softness),float(.534).add(softness),film)
  let rainGrid=positionWorld.xz.div(1.7),radial=fract(rainGrid).sub(.5)
  const cycle=fract(clock.mul(.64).add(fract(sin(dot(rainGrid.floor(),vec2(37.2,16.7))).mul(4738))))
  const crest=length(radial).sub(cycle.mul(.43))
  let ripple=sin(crest.mul(154)).mul(smoothstep(.015,.083,crest.abs()).oneMinus()).mul(cycle.oneMinus()).mul(.009)
  const fineStone=texture(textures[4],positionWorld.xz.mul(vec2(.652,-.652)).add(.27))
  const aggregate=mix(fineStone.r.mul(1.08).add(.748),float(1),distanceFade)
  // The outer damp band darkens porous concrete without mirroring the
  // sky. Only standing water gets a smooth normal and a planar reflection.
  const damp=smoothstep(.32,.565,film)
  const contact=smoothstep(.03,.48,atlas.r)
  const binder=mix(stone.rgb.mul(aggregate),vec3(.77,.407,.051).mul(aggregate),atlas.b)
  floor.colorNode=binder.mul(atlas.r).mul(float(1).sub(damp.mul(.145)).sub(puddle.mul(.185)))
  floor.aoNode=surf.r.mul(contact.mul(.65).add(.35))
  floor.normalNode=normalMap(ns,vec2(mix(.48,.058,puddle).mul(distanceFade.mul(.82).oneMinus())))
  const porous=surf.g.add(fineStone.r.sub(.22).mul(.195)).sub(damp.mul(.12)).clamp(.37,.95)
  floor.roughnessNode=mix(porous,distanceFade.mul(.19).add(.198),puddle.mul(contact))
  // Project the plane into the exact frustum that generated the cached reflection,
  // so a pan between reflection frames does not drag the previous frame across the yard.
  const clip=mirrorVP.mul(vec4(positionWorld,1))
  const coord=clip.xy.div(clip.w.max(.001)).mul(vec2(.5,-.5)).add(.5)
  const margin=coord.min(coord.oneMinus())
  const visibility=smoothstep(.004,.047,margin.x.min(margin.y))
  const reflection=texture(wetRT.texture,coord.add(ns.xy.sub(.5).mul(.027).add(radial.mul(ripple)).mul(distanceFade.oneMinus())))
  floor.emissiveNode=vec3(1,.371,.107).mul(atlas.g.mul(.344)).mul(aggregate).mul(stone.r.mul(1.78).add(.59)).mul(puddle.mul(.31).oneMinus()).add(lite?vec3(0):reflection.rgb.min(vec3(3.6,2.88,2.2)).mul(puddle).mul(visibility).mul(distanceFade.mul(.75).oneMinus()).mul(reflect).mul(smoothstep(12,25,cameraPosition.y).oneMinus()).mul(atlas.r))
  // Make large steel sheets vary in world space across repeated UVs.
  const n=normalWorldGeometry.abs(),p=positionWorld.mul(.064)
  let pat=texture(textures[4],p.zy).r.mul(n.x).add(texture(textures[4],p.xy).r.mul(n.z)).add(texture(textures[4],p.xz).r.mul(n.y))
  M.concrete.colorNode=texture(textures[4]).rgb.mul(pat.add(.75))
  const runoff=texture(textures[7],vec2(uv().x.mul(.62),uv().y.mul(.084))).r
  M.shell.colorNode=texture(textures[4]).rgb.mul(pat.mul(1.64).add(.46)).mul(runoff.mul(.78).add(.59))
  // Continuous world offsets disrupt repeating corrosion across adjacent
  // panels and tall cylindrical stacks. All PBR channels share derivatives.
  const along=positionWorld.x.mul(.93).add(positionWorld.z.mul(.84))
  const steelUV=uv().add(vec2(
   sin(along.mul(.48).add(h.mul(.61))).mul(.067).add(cos(h.mul(.84).sub(along.mul(.22))).mul(.048)),
   sin(along.mul(.67).add(h.mul(.18))).mul(.193).add(cos(along.mul(.27).sub(h.mul(.5))).mul(.107))))
  const steel=texture(textures[7],steelUV),steelNormal=texture(textures[8],steelUV),orm=texture(textures[9],steelUV)
  const grain=texture(textures[7],vec2(positionWorld.x.add(positionWorld.z).mul(.21),positionWorld.y.mul(.11))).r
  // Large-scale rain tracks break up long spans without introducing a
  // second copy of the panel UV seams. Rain darkens and smooths the base.
  const trackUV=vec2(positionWorld.x.add(positionWorld.z).mul(.36),positionWorld.y.mul(.039))
  const runoffMask=smoothstep(.14,.43,texture(textures[7],trackUV).r).mul(n.y.oneMinus())
  const splatter=smoothstep(.07,1.14,positionWorld.y).oneMinus().mul(smoothstep(-.4,0,positionWorld.y))
  const tarnish=runoffMask.mul(.13).add(splatter.mul(.235))
  // Exposed oxide is a rough dielectric. Wet painted steel beneath it
  // stays cooler and catches a wider highlight down the rain tracks.
  const oxide=smoothstep(.042,.27,steel.r.sub(steel.b)).mul(orm.b.oneMinus())
  const baseSteel=steel.rgb.mul(pat.mul(.89).add(.8)).mul(grain.mul(.43).add(.915))
  M.metal.colorNode=baseSteel.mul(tarnish.oneMinus()).mul(mix(vec3(1),vec3(1.19,.94,.79),oxide))
  const micro=fwidth(steelNormal.xyz).length().mul(.14).min(.16)
  M.metal.normalNode=normalMap(steelNormal,vec2(rangeFade.mul(.33).oneMinus().mul(.57)))
  M.metal.roughnessNode=orm.g.max(.38).add(micro).add(oxide.mul(.19)).add(rangeFade.mul(.108)).sub(tarnish.mul(.25)).clamp(.33,.95)
  M.metal.metalnessNode=orm.b.mul(.77).mul(oxide.mul(.87).oneMinus())
  if(lite){
   M.metal.colorNode=texture(textures[7]).rgb.mul(grain.mul(.43).add(.88))
   M.metal.roughnessNode=texture(textures[9]).g.max(.42)
   M.metal.metalnessNode=texture(textures[9]).b.mul(.72)
   M.metal.normalNode=null
   M.concrete.colorNode=texture(textures[4]).rgb
  }
  // A thin contact edge on horizontal surfaces marks the exact playable
  // radius at every elevation, including the gallery, ramps and skybridge.
  const radialError=length(positionWorld.xz.sub(ringXZ.xy)).sub(ringXZ.z)
  const lip=smoothstep(.026,.172,radialError.abs()).oneMinus().mul(.74)
  const falloff=smoothstep(0,.65,radialError.abs()).oneMinus().mul(.23)
  const surfaceGlow=vec3(1.17,.28,.053).mul(lip.add(falloff))
   .mul(smoothstep(.61,.92,normalWorldGeometry.y))
   .mul(smoothstep(15,54,length(positionWorld.sub(cameraPosition))).oneMinus())
  M.metal.emissiveNode=M.concrete.emissiveNode=surfaceGlow
  floor.emissiveNode=floor.emissiveNode.add(surfaceGlow.mul(.55))
  M.glass.roughness=.31;M.glass.metalness=.9
  return M
 }
 report(.41);await new Promise(r=>requestAnimationFrame(r))
 const updateCampus=school?(await import('./campus-render.mjs')).buildCampus(scene,{level:lite?0:level,cam}):null
 const updateTrain=train?(await import('./train-render.mjs')).buildTrain(scene,{level:lite?0:level,textures}):null
 const updateDistrict=expedition?(await import('./district-render.mjs')).buildDistrictStage(scene,{textures,coop,lite}):null
 const geo=expedition||school||train?{smoke:[],surfaces:[]}:build(scene,foundryMaterials(),lite,quality[1],practice?.horizon)
 if(!expedition&&!school&&!train)scene.add(lampGlare(geo.glows,halo))
 const sunGlow=new T.Sprite(new T.SpriteMaterial({map:halo,color:school?0xfff5d4:0xffd598,blending:T.AdditiveBlending,depthWrite:false,fog:false}))
 sunGlow.material.color.multiplyScalar(expedition?(coop?1.24:.89):school?1.92:2.7);sunGlow.scale.set(145,145,1);scene.add(sunGlow)
 const disc=new T.Mesh(new T.SphereGeometry(3.75,32,18),new T.MeshBasicMaterial({color:0xffe9ad,fog:false}))
 disc.material.color.multiplyScalar(expedition?3.2:7);scene.add(disc)
 if(expedition&&!coop)disc.visible=sunGlow.visible=false
 vaporTrails(scene,updateDistrict?.steam||geo.smoke,vapor,clock,lite,rand)
 const center=uniform(V())
 const dust=lite||train?null:driftingDust(renderer,scene,center,clock,school?384:level*540+512)
 const debris=effects(scene,arms,textures)
 const range=practice?(await import('./range-scene.mjs')).buildRange(scene,practice,{textures,lite}):null
 if(yardVisible&&!lite)lightShafts(scene,lamps,vapor)
 let boundary=new T.Mesh(new T.CylinderGeometry(1,1,55,144,1,true),new T.MeshBasicNodeMaterial({color:0xff7038,side:T.DoubleSide,depthWrite:false,transparent:true}))
 // Keep the front readable at foot level and let the distant skyline
 // show through. Project the advected plumes on two oblique world axes
 // to keep the turbulence at metre scale as the final circle collapses.
 const fronts=textures[23]
 fronts.anisotropy=1
 const coarse=texture(fronts,vec2(dot(positionWorld.xz,vec2(.033,.021)).add(clock.mul(.017)),h.mul(.036).sub(clock.mul(.026))))
 const eddy=texture(fronts,vec2(dot(positionWorld.xz,vec2(-.063,.084)).sub(clock.mul(.024)),h.mul(.092).sub(clock.mul(.067))).add(coarse.gb.mul(.137)))
 const density=coarse.r.mul(.59).add(eddy.g.mul(.41))
 const crestHeight=h.add(density.sub(.5).mul(13))
 const groundBand=smoothstep(0,.58,h.abs()).oneMinus()
 const nearFront=smoothstep(38,125,length(positionWorld.sub(cameraPosition))).oneMinus()
 const curtain=smoothstep(3,37,crestHeight).oneMinus().mul(nearFront.mul(.8).add(.2))
 boundary.material.colorNode=mix(vec3(.45,.087,.032),vec3(1.28,.31,.063),density.add(groundBand.mul(.36)).min(1))
 boundary.material.opacityNode=curtain.mul(density.mul(.28).add(.071)).add(smoothstep(.7,7.6,crestHeight).oneMinus().mul(.072)).add(groundBand.mul(.46))
 scene.add(boundary)
 let playerModels=[0,1,2,3,10,11,17,18,19,23,24,27].map(i=>models[i].scene).concat(compoundBow())
 if(software)diffuseFallback([scene])
 for(let o of playerModels)arms.add(o)
 const remoteGuns=[7,8,9,3,12,13,20,21,22,25,26,28].map(i=>models[i].scene).concat(compoundBow(true))
 // The deck hands out weapons from its rack. No ground pickups, dropped
 // bags or attachment prompts can appear there.
 const templates=[]
 if(!practice){
  const cargo=k=>models[6].scene.getObjectByName(k)
  templates.push(null,null,cargo('Ammo'),cargo('Plate'),cargo('Aid'),cargo('Ruck'))
  templates[14]=cargo('Plate')
  for(let [i,k] of ['F07_Wrap','F07_Repair'].entries())templates[16+i]=models[16].scene.getObjectByName(k)
  for(const a of attachments)templates[a.id]=accessory(models[15].scene,a)
  templates.length=28
  for(let t=0;t<templates.length;t++)if(gunFor(t)>=0){
   // Train templates receive the same mounts as the opponent models below.
   const source=remoteGuns[gunFor(t)]
   templates[t]=train?source:source.clone()
  }
 }
 // Independent inspection meshes share buffers and never change the live gun.
 function specimen(model,id,skin=0){
  const obj=model.clone(),frame=new T.Group()
  const mesh=id===3?selectMelee(obj,skin):obj
  mesh.removeFromParent()
  if(id===3){mesh.position.set(0,0,0);mesh.quaternion.identity()}
  const box=new T.Box3().setFromObject(mesh),center=box.getCenter(V())
  mesh.position.sub(center)
  const scale=(id===3?.97:1.14)/box.getSize(V()).length()
  frame.scale.setScalar(scale);frame.add(mesh);return frame
 }
 const specimens=playerModels.map((model,id)=>specimen(model,id))
 const blades=[specimens[3]]
 const turntable=new T.Group();arms.add(turntable)
 const transmission=install(playerModels,models[14].scene,textures)
 install(remoteGuns,models[15].scene)
 const actorHull=new T.Sphere(V(),2.4),playerFrustum=new T.Frustum(),projView=new T.Matrix4()
 const supplies=aidKit(models[5])
 const opponents=Array.from({length:practice?.players?.length??capacity},(_,i)=>actor(scene,models[4],remoteGuns,i,textures[13],!train&&!school,supplies))
 const guide=pickupGuide(),chute=risers(arms,textures)
 const armsRig=firstPerson(arms,models[5],playerModels,supplies)
 const deck=turntableDeck(arms,textures)
 const portrait=actor(arms,models[4],playerModels,1)
 const studio=new T.DirectionalLight(0xffe1ba,0);studio.position.set(-2,3,3);arms.add(studio)
 const fill=new T.DirectionalLight(0xffce8e,2.1);fill.position.set(3,2,-2)
 arms.add(fill)
 function prototype(t){
  const group=new T.Group(),mesh=templates[t].clone()
  if(gunFor(t)>=0)mesh.rotation.set(0,Math.PI/2,Math.PI/2)
  if(part(t)){
   mesh.scale.setScalar(1.32)
   mesh.rotation.y=Math.PI*.5
  }
  mesh.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
  // The pivot is the trigger for carried weapons. Rest the actual mesh on
  // its authored pickup anchor, irrespective of barrel length or yaw.
  const box=new T.Box3().setFromObject(mesh,true),middle=box.getCenter(V())
  mesh.position.sub(V(middle.x,box.min.y-.002,middle.z))
  group.add(mesh)
  group.userData.width=box.max.x-box.min.x
  group.userData.depth=box.max.z-box.min.z
  // Small luminous tag attached to equipment. The distance prompt takes over at arm's reach.
  const label=new T.Mesh(new T.PlaneGeometry(.082,.024),new T.MeshBasicMaterial({map:textures[19],color:t<2?0xefba61:0xe4e6cf,side:T.DoubleSide}))
  label.material.color.multiplyScalar(1.5)
  label.position.set(t<2?.042:0,new T.Box3().setFromObject(mesh).max.y+.001,t<2?.014:0)
  label.rotation.x=-Math.PI*.5
  if(!part(t)&&gunFor(t)<0&&t!==5)group.add(label)
  return group
 }
 // Only active loot belongs to the scene graph. One shared template per item
 // holds its geometry, materials, bounding box alignment and label.
 const library=templates.map((_,t)=>prototype(t))
 const free=templates.map(()=>[]),active=new Map(),packs=[]
 const spin=loot.map(()=>rand()*.81-.39)
 const rack=train?new WeakMap():null
 function fitRackWeapon(group,bits){
  const model=group.children[0]
  let entry=rack.get(group)
  if(!entry){
   entry={fit:mounts(model),scale:model.scale.clone()}
   rack.set(group,entry)
  }
  if(entry.bits===bits)return
  entry.fit(bits);entry.bits=bits
  // Refit a pooled weapon only when its actual attachments change. Hidden
  // sights and suppressors must not offset the receiver or lift it off the mat.
  group.position.set(0,0,0);group.rotation.y=0
  model.position.set(0,0,0);model.scale.copy(entry.scale)
  group.updateMatrixWorld(true)
  const bounds=new T.Box3(),partBox=new T.Box3()
  model.traverseVisible(o=>{
   if(!o.isMesh)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   bounds.union(partBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld))
  })
  if(bounds.isEmpty())return
  const fit=Math.min(1,1.326/(bounds.max.x-bounds.min.x))
  group.userData.width=fit*(bounds.max.x-bounds.min.x)
  group.userData.depth=fit*(bounds.max.z-bounds.min.z)
  model.scale.multiplyScalar(fit)
  bounds.getCenter(model.position)
  model.position.y=bounds.min.y
  model.position.multiplyScalar(-fit);model.position.y+=.002
 }
 // One instanced pass grounds pickups, including on the shadowless path.
 // A rounded footprint uses actual local mesh bounds and pickup rotation.
 const imprint=new T.MeshBasicNodeMaterial({color:0x080c13,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const corner=uv().sub(.5).mul(2).abs().sub(.24).max(0)
 imprint.opacityNode=smoothstep(.06,.76,length(corner)).oneMinus().mul(.51)
 const contacts=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),imprint,loot.length+64)
 contacts.frustumCulled=false;contacts.visible=false;scene.add(contacts)
 const stamp=new T.Object3D()
 function mark(g){
  if(contacts.count>=contacts.instanceMatrix.count)return
  const {width,depth}=g.userData
  stamp.position.copy(g.position);stamp.position.y+=.003
  stamp.rotation.y=g.rotation.y
  stamp.scale.set(width*1.24+.091,1,depth*1.24+.091);stamp.updateMatrix()
  contacts.setMatrixAt(contacts.count++,stamp.matrix)
 }
 let previousLayout,scanAt=-1,lastItems='',scanX=Infinity,scanY=Infinity,scanZ=Infinity
 function updateItems(play,at,items,drops,t,layout=loot){
  if(!play&&active.size===0&&packs.length===0)return
  if(previousLayout!==layout){
   for(const [j,obj] of active){
    scene.remove(obj);free[previousLayout[j].t].push(obj)
    obj.traverse(o=>{o.matrixAutoUpdate=true;o.matrixWorldAutoUpdate=true})
   }
   active.clear();previousLayout=layout;scanAt=-1
  }
  if(t<scanAt&&items===lastItems&&Math.abs(at.x-scanX)+Math.abs(at.y-scanY)+Math.abs(at.z-scanZ)<1.2)return
  scanAt=t+.14;scanX=at.x;scanY=at.y;scanZ=at.z;lastItems=items
  for(let i=0;i<loot.length;i++){
   const {x,y,z,t}=layout[i],d=(x-at.x)**2+(y-at.y)**2+(z-at.z)**2
   const current=active.get(i),limit=(budget.rescue?12:lite?16:gunFor(t)>=0?23:19)+(current?2:0)
   if(play&&items?.[i]==='1'&&d<limit*limit&&(!school||Math.abs(at.y-y)<3.55||Math.abs(at.z+6)<4&&Math.abs(at.x)<9)){
    if(current)continue
    const g=free[t].pop()||library[t].clone()
    const fitted=train&&gunFor(t)>=0
    if(fitted)fitRackWeapon(g,layout[i].kit||0)
    g.position.set(x,y,z);g.rotation.y=fitted?(z>0?Math.PI:0):spin[i];g.updateMatrixWorld(true)
    g.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false})
    active.set(i,g);scene.add(g)
   }else if(current){
    scene.remove(current);active.delete(i);free[t].push(current)
    current.traverse(o=>{o.matrixAutoUpdate=true;o.matrixWorldAutoUpdate=true})
   }
  }
  while(packs.length<(drops?.length||0)){
   const bag=library[5].clone();scene.add(bag);packs.push(bag)
  }
  packs.forEach((g,j)=>{
   const p=drops?.[j]
   g.visible=!!(play&&p&&items[loot.length+j]==='1'&&distance(at,p)<32)
   if(g.visible)g.position.set(p.x,p.y,p.z)
  })
  contacts.count=0
  for(const g of active.values())mark(g)
  for(const g of packs)if(g.visible)mark(g)
  contacts.visible=contacts.count>0
  if(contacts.visible)contacts.instanceMatrix.needsUpdate=true
 }
 const flash=new T.PointLight(0xff9b39,0,2);arms.add(flash)
 let wasPlaying=false
 function muzzle(i,bits=0){
  debris.muzzle(i)
  armsRig.shot(i)
  if(i!==3&&i!==12){flash.position.set(.155,.005,-.71);flash.intensity=bits&32?.059:.53}
 }
 function shot(m,local){
  range?.shot(m)
  debris.onShot(m,local)
  if(m.event!=='arrowImpact')opponents[m.id]?.onShot(m)
  if(m.body)opponents[m.victim]?.onImpact(m)
  for(const h of m.extra||[])if(h.body)opponents[h.victim]?.onImpact({...h,from:m.from,i:m.i,serial:m.serial})
  debris.transient(m,local)
 }
 // HDR composite. Filter before ACES output and preserve centre sharpness while aiming.
 const input=texture(rt.texture),xy=uv(),delta=xy.sub(.5),dist=length(delta)
 const offset=step.mul(delta).mul(float(.94).add(blur.mul(dist.mul(12))))
 let c=input.sample(xy),lo=input.sample(xy.sub(offset).sub(velocity)),hi=input.sample(xy.add(offset).add(velocity))
 let rgb=vec3(mix(c.r,lo.r,.19),c.g,mix(c.b,hi.b,.19))
 rgb=mix(rgb,lo.rgb.add(hi.rgb).mul(.5),blur.mul(smoothstep(.19,.56,dist)).mul(.8))
 if(!lite&&level>=2){
  const depth=texture(rt.depthTexture),rayDepth=depth.sample(xy).r
  const viewDistance=d=>perspectiveDepthToViewZ(d,float(cam.near),float(cam.far)).negate()
  let z=viewDistance(rayDepth),occ=float(0)
  // Reject depth discontinuities so silhouettes do not get a black border.
  const taps=level===3?10:8,shafts=level===3?16:12
  for(let i=0;i<taps;i++){
   let a=i*2.39996,rad=step.mul((i*10/taps+2)*1.3)
   let delta=z.sub(viewDistance(depth.sample(xy.add(rad.mul(vec2(Math.sin(a),Math.cos(a))))).r))
   occ=occ.add(smoothstep(.015,.22,delta).mul(smoothstep(.24,1.25,delta).oneMinus()))
  }
  rgb=rgb.mul(occ.mul(.44/taps).oneMinus())
  let glow=float(0),sunVec=shaftUV.sub(xy)
  const jitter=fract(dot(xy.div(step),vec2(.06711056,.00583715)).fract().mul(52.982))
  for(let j=0;j<shafts;j++){
   const co=xy.add(sunVec.mul(jitter.add(j).mul(.496/shafts)))
   glow=glow.add(smoothstep(.99943,.99983,depth.sample(co).r).mul((shafts-j)*2/(shafts*(shafts+1))))
  }
  rgb=rgb.add(vec3(.156,.073,.027).mul(glow).mul(skyMask).mul(smoothstep(.02,.7,length(sunVec)).oneMinus()))
 }
 const handColor=texture(weaponRT.texture,xy)
 const glare=lite?null:bloom(input,.185,.37,1.04)
 if(glare)rgb=rgb.add(glare.rgb.mul(vec3(1,.938,.89)))
 // +15% linear scene exposure before viewmodel compositing. Preserve HUD whites.
 rgb=rgb.mul(1.15).mul(handColor.a.mul(hasGun).oneMinus()).add(handColor.rgb.mul(hasGun))
 const luma=dot(rgb,vec3(.2126,.7152,.0722))
 let cold=vec3(.009,.017,.029).mul(float(1).sub(smoothstep(.025,.34,luma)))
 const noise=fract(sin(dot(xy,vec2(1771.27,367.75)).add(clock)).mul(43758)).sub(.5)
 rgb=rgb.mul(ambientGain).mul(vec3(1.014,.999,.996)).add(cold).mul(float(1).sub(dist.mul(dist).mul(.73))).add(noise.mul(.00285))
 const post=new T.NodeMaterial()
 // Fold the damage perimeter into the existing HDR pass. This avoids a
 // separate full-viewport CSS radial-gradient layer on first damage.
 const damageGlow=smoothstep(.22,.74,dist).mul(edge)
 const tone=toneMapping(T.ACESFilmicToneMapping,float(1.07),rgb.mul(damageGlow.mul(.33).oneMinus()).add(vec3(.38,.006,.001).mul(damageGlow)))
 post.fragmentNode=workingToColorSpace(vec4(tone.rgb,1),T.SRGBColorSpace)
 const quad=new T.QuadMesh(post),aaMat=new T.NodeMaterial()
 aaMat.fragmentNode=colorSpaceToWorking(fxaa(texture(graded.texture)),T.SRGBColorSpace)
 const aa=new T.QuadMesh(aaMat)
 // Single pass fallback: linear HDR composition, damage and ACES. No
 // secondary world draw, bloom pyramids, depth taps or full-size FXAA.
 const fastMat=new T.NodeMaterial()
 // Independent samples keep the fallback free of the HDR bloom graph.
 const worldSample=texture(rt.texture,uv()),armSample=texture(weaponRT.texture,uv())
 const raw=worldSample.rgb.mul(1.15).mul(armSample.a.mul(hasGun).oneMinus()).add(armSample.rgb.mul(hasGun)).mul(ambientGain)
 fastMat.fragmentNode=vec4(toneMapping(T.ACESFilmicToneMapping,float(1.07),raw.mul(damageGlow.mul(.33).oneMinus()).add(vec3(.38,.006,.001).mul(damageGlow))).rgb,1)
 const fast=new T.QuadMesh(fastMat)
 let frame=0,stats={gpu,software,school,train,arenaName,ms:0,fps:0,calls:0,triangles:0,scale,lite,rescue:budget.rescue}
 const sample=presentationMeter()
 const shadowOrigin=V(),shadowView=new T.Quaternion(),cullOrigin=V()
 let lastRelief
 const scheduleFoundry=foundryShadows()
 const look=(o,yaw,pitch)=>o.rotation.set(pitch,-yaw,0,'YXZ')
 const sunNDC=new T.Vector3(),boreRay=new T.Vector3(),sightHUD=document.getElementById('cross'),impactHUD=document.getElementById('hit')
 let sightX=0,sightY=0
 // Project the deterministic ballistic centre with the actual lens and lean.
 // Offset only the viewmodel projection, never the world or the listener.
 function centerSight(bore,ads){
  let x=0,y=0
  if(bore){
   const c=Math.cos(bore.pitch)
   boreRay.set(c*Math.sin(bore.yaw),Math.sin(bore.pitch),-c*Math.cos(bore.yaw))
   boreRay.transformDirection(cam.matrixWorldInverse)
   const depth=Math.max(.01,-boreRay.z)
   x=boreRay.x*cam.projectionMatrix.elements[0]/depth
   y=boreRay.y*cam.projectionMatrix.elements[5]/depth
  }
  if(Math.abs(x)<.000001)x=0
  if(Math.abs(y)<.000001)y=0
  const px=Math.round(x*innerWidth*50)/100,py=Math.round(-y*innerHeight*50)/100
  if(px!==sightX||py!==sightY){
   sightX=px;sightY=py
   const offset=px+'px '+py+'px'
   if(sightHUD)sightHUD.style.translate=offset
   if(impactHUD)impactHUD.style.translate=offset
  }
  const matrix=eye.projectionMatrix
  if(matrix.elements[8]!==-x*ads||matrix.elements[9]!==-y*ads){
   matrix.elements[8]=-x*ads;matrix.elements[9]=-y*ads
   eye.projectionMatrixInverse.copy(matrix).invert()
  }
 }
 let initialized=false
 const bank=new Roll(),stride=new StrideCamera()
 let stampPending=false,mirrorTime=-1,busy=false
 // Every arena can be evicted, even on the high-memory path when a
 // practice session displaces a cached map. Retire only its own listeners.
 const scope=software?null:mapBindings(renderer,textures,scene.environment)
 function draw(state,dt,t){
  if(disposed)return
  if(scope)return scope.draw(drawFrame,state,dt,t)
  return drawFrame(state,dt,t)
 }
 function drawFrame(state,dt,t){
  // Resizing the drawing buffer clears the current presentation. Coalesce
  // resize events and quality changes before drawing, never after the blit.
  const measuring=state.play&&!state.results&&!state.replay
  const rate=sample(t,measuring,document.hidden)
  if(rate){
   stats.steady30=rate.steady30;stats.frame95=rate.frame95;stats.frame99=rate.frame99
   if(measuring)busy=adapt&&rate.sustained<(busy?112:94)
   else busy=false
   budget.update(rate.sustained,measuring||software,adapt,innerWidth,innerHeight,rate.steady30)
  }
  if(pendingSize||stats.rescue!==budget.rescue||rate&&Math.abs(budget.ratio(innerWidth,innerHeight)-scale)>.01){
   size();pendingSize=false;stats.rescue=budget.rescue;stats.scale=scale
  }
  clock.value=t;frame++
  let {loc,yaw,pitch,ads,weapon,kick,sway,pace,play,players,id,items,zone,hurt}=state
  if(!play){
   let [x,y,z,a,b]=views[Number(params.get('view')||0)]||views[0]
   bank.clear();stride.clear();yaw=a;pitch=b
   if(previousView!==undefined||oldA!==a||oldB!==b)reflectReady=false
   cam.position.set(x,y,z);look(cam,a,b);cam.fov=params.get('view')==='11'?68:59
  }else if(state.replay){
   bank.clear();stride.clear();cam.position.set(loc.x,loc.y,loc.z);look(cam,yaw,pitch);cam.fov=61
  }else{
   loc.peek=leanLimit(loc,yaw,loc.peek||0)
   const at=eyePoint(loc,yaw)
   stride.step(id,loc,sway,pace,ads,state.reduced||state.spectating?0:state.bob,dt)
   cam.position.set(at.x,at.y+stride.lift,at.z)
   cam.fov=68-ads*(68-68/magnification(weapon,state.bits))
   if(ads>0&&state.bore&&state.bob&&!state.reduced&&!loc.drop&&!loc.climb){
    const breath=sightBreath(t,ads,state.bob,cam.fov,loc.crouch,loc.stamina)
    look(cam,yaw+breath.yaw,pitch+breath.pitch)
   }else look(cam,yaw,pitch)
   cam.rotation.z=bank.step(id,loc.peek,state.tilt??.07,dt)+stride.roll
  }
  cam.updateProjectionMatrix()
  const moved=play&&(Math.abs(yaw-reflectYaw)>.083||Math.abs(pitch-reflectPitch)>.074||Math.abs(cam.fov-mirror.fov)>2.5)
  const cadence=play?(moved?[1,.074,.049,.032][level]:[1,.19,.12,.071][level])*(busy?1.22:1):.8
  const updateMirror=yardVisible&&cam.position.y<25&&!lite&&!budget.rescue&&(initialized||state.prime)&&cam.position.y>.3&&(!reflectReady||play&&previousView!==id||t-mirrorTime>=cadence)
  if(csm?.camera){
   // During pre-warm the reflection camera can initialize the CSM node
   // first. Keep cascade bounds attached to the actual player's frustum.
   const coverage=school||train?cam.fov:shadowCoverage(cam.fov,ads,play&&!state.replay,shadowFov)
   const changed=csm.camera!==cam||Math.abs(coverage-shadowFov)>(school||train?.15:.001)||cam.aspect!==shadowAspect
   if(changed){
    const actual=cam.fov
    csm.camera=cam;cam.fov=coverage
    try{csm.updateFrustums();shadowFov=coverage;shadowAspect=cam.aspect}
    finally{cam.fov=actual;cam.updateProjectionMatrix()}
   }
   const cut=changed||previousView!==id||cam.position.distanceToSquared(shadowOrigin)>1||Math.abs(shadowView.dot(cam.quaternion))<.996
   if(school||train)scheduleCascades(csm.lights,budget.rescue,frame,cut)
   else scheduleFoundry(csm.lights,t,cut,budget.rescue,updateMirror,busy)
   shadowOrigin.copy(cam.position);shadowView.copy(cam.quaternion)
  }
  sunGlow.position.copy(cam.position).addScaledVector(sunDirection,330);disc.position.copy(sunGlow.position)
  cam.updateMatrixWorld()
  transmission.value=eyeRelief(eye,weapon,state.bits,play&&!loc.drop&&!state.replay?ads:0)
  centerSight(play&&!state.replay?state.bore:null,ads)
  updateCampus?.(cam)
  updateDistrict?.(state,t,cam)
  updateTrain?.(cam,t,budget.rescue,play)
  const sunCoord=sunNDC.copy(sunGlow.position).project(cam)
  shaftUV.value.set(sunCoord.x*.5+.5,.5-sunCoord.y*.5)
  skyMask.value=sunGlow.visible&&sunCoord.z<1?clamp((1.2-Math.max(Math.abs(sunCoord.x),Math.abs(sunCoord.y)))*5,0,1)*(expedition?.33:1):0
  if(play&&previousView!==id){oldA=yaw;oldB=pitch;reflectReady=false}
  previousView=play?id:undefined
  const pan=Math.atan2(Math.sin(yaw-oldA),Math.cos(yaw-oldA))
  const streak=play&&!state.reduced&&!state.replay?clamp((Math.hypot(pan,pitch-oldB)-.009)*.012,0,.00073)*(1-.82*ads):0
  velocity.value.set(clamp(pan*.031,-streak,streak),clamp((oldB-pitch)*.038,-streak,streak))
  oldA=yaw||0;oldB=pitch||0
  center.value.copy(cam.position);dust?.();blur.value=play?ads*.6:0;edge.value=hurt||0
  // Static LOD bands have metres of hysteresis. Avoid rechecking hundreds
  // of cells for pure view rotation or centimetres of camera bob.
  if(geo.cull&&(lastRelief!==budget.rescue||cullOrigin.distanceToSquared(cam.position)>.09)){
   geo.cull(cam.position,budget.rescue)
   lastRelief=budget.rescue;cullOrigin.copy(cam.position)
  }
  const at=cam.position
  const blend=1-Math.exp(-dt*4.1),underground=clamp(-at.y/1.57,0,1)
  // Keep district lighting independent from the foundry hall's footprint.
  const indoor=expedition?(coop?underArch(at.x,at.y,at.z):1):train?clamp((3.35-at.y)*1.5,0,1):Math.min(clamp((62-Math.abs(at.x))/6,0,1),clamp((27-Math.abs(at.z))/6,0,1),clamp((17-at.y)/3,0,1))
  ambientGain.value+=((expedition?1+.069*indoor:school?1.08:1+.105*indoor+.075*underground)-ambientGain.value)*blend
  skyFill.intensity+=((expedition?skyBase+.16*indoor:school?1.48:train?1.34+.33*indoor:1.17+.18*indoor-.54*underground)-skyFill.intensity)*blend
  if(yardVisible&&!lite)updateLampLights(at,dt,frame)
  range?.update()
  if(!practice)updateItems(play,at,items,state.drops,t,state.layout)
  // Also skip IK outside the view on the shadowless path.
  const trimActors=play&&(lite||busy||budget.rescue||!!loc.drop)
  if(trimActors)playerFrustum.setFromProjectionMatrix(projView.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),cam.coordinateSystem)
  for(let j=0;j<opponents.length;j++){
   const q=players?.[j]
   if(trimActors&&q?.id===j&&(q.drop||lite||Math.hypot(q.x-at.x,q.z-at.z)>54)){
    actorHull.center.set(q.x,q.y+(q.drop?2.9:.88),q.z)
    actorHull.radius=q.drop?5.4:2.4
    if(!playerFrustum.intersectsSphere(actorHull)){
     opponents[j].update(state,dt,t,true);continue
    }
   }
   opponents[j].update(state,dt,t)
  }
  const inspect=state.inspect
  turntable.visible=!!inspect
  if(inspect){
   const skin=meleeId(state.previewMelee??state.melee)
   const current=inspect.id===3?(blades[skin]??=specimen(playerModels[3],3,skin)):specimens[inspect.id],reset=turntable.children[0]!==current
   if(reset){turntable.clear();turntable.add(current)}
   const yaw=-1.24+inspect.az+(state.reduced||inspect.drag?0:.052*Math.sin(t*.76))
   const target=new T.Quaternion().setFromEuler(new T.Euler(inspect.elev+.095,yaw,inspect.id===3?-.93:.092,'ZXY'))
   turntable.quaternion.slerp(target,reset?1:1-Math.exp(-dt*21))
   const depth=Math.max(1.07,2.03/cam.aspect)
   turntable.position.set(depth*.216*cam.aspect,.035,-depth)
  }
  const showroom=!play&&state.frontend&&!params.has('clean')&&(!!state.fitting||cam.aspect>1.16)
  const drift=state.reduced?0:Math.sin(t*.208)*.058
  const presenter={look:state.look,x:cam.aspect*.226,y:-1.434,z:-1.159,hp:1,id:1,pitch:-.091+drift*.71,yaw:-2.136+drift,ads:false,weapon:0,bits:2,load:0,pace:0,travel:0,vy:0}
  if(state.fitting)Object.assign(presenter,state.fitting(cam.aspect))
  if(Number.isInteger(state.previewMelee))Object.assign(presenter,{weapon:3,melee:meleeId(state.previewMelee),bits:0,fitting:false})
  deck(state.fitting,presenter)
  portrait.update({players:[presenter],play:showroom,id:0,loc:{x:0,y:0,z:0},portrait:true},dt,t)
  studio.intensity=inspect?5.6:state.fitting?2.4:showroom?1.1:0
  fill.intensity=inspect?3.9:showroom?2.65:0
  key.position.set(-2,3,-4)
  if(!play)key.intensity=inspect?4.6:showroom?4.06:3.1
  if(play){
   key.position.copy(sun.position).normalize().applyQuaternion(cam.quaternion.clone().invert())
   key.intensity+=((3.06-1.76*indoor)*(1-.86*underground)-key.intensity)*blend
   rim.intensity+=(1.48-.76*underground-rim.intensity)*blend
  }else rim.intensity=1.57
  boundary.visible=!!(play&&zone?.r&&!train&&!school&&!expedition)
  if(boundary.visible)ringXZ.value.set(zone.x,zone.z,zone.r)
  else ringXZ.value.z=-10
  if(boundary.visible){boundary.scale.set(zone.r,1,zone.r);boundary.position.set(zone.x,19,zone.z)}
  if(wasPlaying&&!play)debris.clear()
  wasPlaying=play
  let hand=playerModels[weapon]
  const armed=play&&!loc.drop&&!state.replay,canopy=chute(state,eye,t)
  guide(state,cam,t)
  for(let o of playerModels)o.visible=armed&&o===hand
  levelWeapon(hand,weapon,state.bits,ads,state.bowRoll)
  armsRig.update(state,dt,t,hand)
  // Ejection and muzzle light use the final wrist pose, including sprint exit.
  debris.draw(dt,hand,weapon,ads,state.bits||0,state.reload,state.impulse?.age,state.rounds)
  if(flash.intensity>.001)flash.position.copy(debris.tip)
  flash.intensity*=Math.exp(-dt*68)
  if(cam.position.y<.25||cam.position.y>=25){reflectReady=false;reflect.value=0}
  // The planar target uses a different depth format. Warm impact
  // geometry on that path too, before its first live shot.
  if(state.prime)debris.prime(true)
  else glTimer?.begin(frame,stats)
  // WebGPU frees backing textures on resize. Both composites still bind
  // the hands sampler at zero opacity, including the third person replay.
  // Initialise skipped passes before sampling on the first frame at each size.
  if(targetsDirty&&yardVisible&&!lite){
   renderer.setRenderTarget(wetRT);renderer.clear()
  }
  if(updateMirror){
   mirrorTime=t
   mirror.position.copy(cam.position);mirror.position.y*=-1;mirror.rotation.copy(cam.rotation);mirror.rotation.x*=-1;mirror.rotation.z*=-1;mirror.fov=cam.fov;mirror.updateProjectionMatrix()
   mirror.updateMatrixWorld()
   mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
   reflectYaw=yaw||0;reflectPitch=pitch||0;reflectReady=true
   geo.maskGround(true)
   try{renderer.setRenderTarget(wetRT);renderer.render(scene,mirror)}
   finally{geo.maskGround(false)}
   reflect.value=.236
  }
  renderer.setRenderTarget(rt);renderer.render(scene,cam);initialized=true
  hasGun.value=armed||canopy||showroom||inspect?1:0
  if(armed||canopy||showroom||inspect||targetsDirty){
   renderer.setRenderTarget(weaponRT);renderer.setClearColor(0x000000,0)
   if(armed||canopy||showroom||inspect)renderer.render(arms,eye)
   else renderer.clear()
  }
  targetsDirty=false
  if(state.prime){
   debris.prime(false);renderer.setRenderTarget(null);return
  }
  if(lite||budget.rescue){renderer.setRenderTarget(null);fast.render(renderer)}
  else{renderer.setRenderTarget(graded);quad.render(renderer);renderer.setRenderTarget(null);aa.render(renderer)}
  glTimer?.end()
  if(rate){
   stats.fps=rate.fps;stats.calls=renderer.info.render.drawCalls;stats.triangles=renderer.info.render.triangles
  }
  if(gpu&&!stampPending&&frame%24===0&&renderer.backend.trackTimestamp){
   // Low has no dust dispatch, so it never allocates a compute query pool.
   // A missing optional pass must not invalidate the render timing sample.
   const pools=renderer.backend.timestampQueryPool
   if(pools?.render){
    stampPending=true
    const cost=dust&&pools.compute?renderer.resolveTimestampsAsync('compute').catch(()=>0):0
    Promise.all([renderer.resolveTimestampsAsync('render'),cost])
     .then(([ms,compute])=>{stats.ms=ms||0;stats.compute=compute||0})
     .catch(()=>{stats.ms=stats.compute=0}).finally(()=>{stampPending=false})
   }
  }
 }
 try{
  report(.72)
  if(gpu||(!school&&!train&&!software)){
   // Prime the two HDR passes before accepting input. The menu's normal frame
   // does not include skinned actors in sunlight, sleeves, gear or firing FX.
   await new Promise(resolve=>requestAnimationFrame(resolve))
   const loc=practice?.player??{id:0,x:0,y:0,z:school?0:train?40:82,hp:100,yaw:0,pitch:0,pace:0,travel:0,crouch:0,vy:0,weapon:1,load:0,bits:0}
   const players=practice?.players??[loc,{...loc,id:1,z:school?-5:train?34:77,yaw:2.3,weapon:4}]
   draw({prime:true,play:true,loc,id:0,players,items:practice?.items??'1'.repeat(loot.length),drops:[],
    yaw:0,pitch:0,ads:0,weapon:loc.weapon,bits:0,loading:0,pace:0,kick:0,sway:0,zone:practice?.zone??{x:0,z:0,r:185}},1/60,0)
   if(yardVisible){
    // The wing, line segments and first-person risers use independent
    // pipelines. Submit them before acknowledging the room's ready gate.
    await new Promise(resolve=>requestAnimationFrame(resolve))
    // Stay inside the wet-ground pass too. Its depth format needs a
    // separate set of pipelines when several canopies open in view.
    const skydiver={...loc,y:18,weapon:3,drop:{stage:3,vx:0,vz:-3,ground:0}}
    const flight=[skydiver]
    for(let id=1;id<capacity;id++)flight.push({...skydiver,id,x:loc.x+(id-6)*6,z:loc.z-31,y:13})
    draw({prime:true,play:true,loc:skydiver,id:0,players:flight,items:'',drops:[],
     yaw:0,pitch:-.31,ads:0,weapon:3,bits:0,loading:0,pace:0,kick:0,sway:0,zone:{x:0,z:0,r:185}},1/60,.01)
    report(.79)
    // Prime the opposite side of the hall and each pickup material while the
    // loader is up. Reuse the actual pool rather than temporary preview meshes.
    report(.82)
    await new Promise(resolve=>requestAnimationFrame(resolve))
    const here={...loc,x:-32.91,z:23.39}
    const layout=loot.slice()
    let n=0
    library.forEach((item,t)=>{
     layout[n]={x:here.x+(n%6-2.5)*.81,y:0,z:here.z-5-Math.floor(n/6)*1.2,t}
     n++
    })
    // WebGL compiles on first use. Upload each operator's own colour/index
    // buffers here as well, before any of them can appear around a corner.
    const nearby=[here]
    for(let id=1;id<capacity;id++)nearby.push({...here,id,x:here.x+id-3,z:15,weapon:id%2,yaw:2.3})
    // Warming sunlight alone misses the local shadow pipeline used when a
    // player runs under a lamp. Keep the live fixture selector untouched.
    const source=poolLight?.position.clone(),target=poolLight?.target.position.clone()
    if(poolLight){
     poolLight.position.set(here.x,8,15)
     poolLight.target.position.set(here.x,0,15)
     poolLight.shadow.needsUpdate=true
    }
    reflectReady=false
    draw({prime:true,play:true,loc:here,id:0,players:nearby,layout,items:'1'.repeat(n).padEnd(loot.length,'0'),drops:[],
     yaw:.19,pitch:-.09,ads:0,weapon:3,bits:0,loading:0,pace:0,kick:0,sway:0,zone:{x:0,z:0,r:185}},1/60,.02)
    if(poolLight){
     poolLight.position.copy(source);poolLight.target.position.copy(target)
     poolLight.shadow.needsUpdate=true
    }
   }
   report(.88)
   await new Promise(resolve=>requestAnimationFrame(resolve))
  }
 }catch(error){
  // A failed first submission never reaches stages.set(). Release its
  // draws here, including any temporary atlas bindings already installed.
  try{renderer.setRenderTarget(null)}finally{dispose()}
  throw error
 }
 const projected=V()
 const projectPoint=point=>projected.fromArray(point).project(cam)
 function dispose(){
  if(disposed)return
  disposed=true
  scope?.dispose()
  releaseScene();releaseArms()
  const owned=new Set(wardrobe.values())
  wardrobe.clear()
  // BloomNode in the bundled version releases its mip targets but leaves
  // the high-pass, composite and five separable shaders attached.
  if(glare){
   glare._highPassFilterMaterial?.dispose()
   glare._compositeMaterial?.dispose()
   for(const m of glare._separableBlurMaterials||[])m.dispose()
  }
  dust?.dispose?.()

  const take=o=>{if(o?.dispose&&!pool.shared.has(o))owned.add(o)}
  for(const root of [scene,arms,...library,...free.flat()])root?.traverse(o=>{
   if(!o.isSprite)take(o.geometry)
   take(o.skeleton)
   if(o.isInstancedMesh||o.isLight)take(o)
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m||pool.shared.has(m)||owned.has(m))continue
    take(m)
    for(const t of Object.values(m))if(t?.isTexture&&!t.isRenderTargetTexture)take(t)
   }
  })
  if(csm?.lights.every(l=>l.parent))csm.dispose()
  for(const item of [rt,wetRT,graded,weaponRT,post,aaMat,fastMat,glare,...owned])item?.dispose()
  scene.clear();arms.clear()
  scene.background=scene.environment=scene.fog=arms.environment=null
  pool.spareScene=scene
 }
 return {draw,shot,muzzle,footing,stats,cam,renderer,level,projectPoint,
  dispose,resize(){pendingSize=true;reflectReady=false;previousView=undefined},
  clearShots(){range?.clear();debris.clear()},
  get auto(){return software||adapt},set auto(v){adapt=v}}
}
