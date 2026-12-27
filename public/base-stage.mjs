// One physical staging bay shared by every playlist. Only the actor, its current
// equipment and the inspection turntable are real-time. The 2.40:1 plate is an
// original Cycles bake (tools/base_hangar.py), photographed at boot height +91 cm.
import * as T from 'three/webgpu'
import {texture,uniform,vec3,vec4,vec2,float,uv,smoothstep,length,toneMapping} from 'three/tsl'
import {GLTFLoader} from './vendor/GLTFLoader.js'
import {clone as cloneRig} from './vendor/SkeletonUtils.js'
import {prepareMaterials,actor} from './rig.mjs'
import {retireRange,sharedDevice,trackSceneDraws} from './render.mjs'
import {meleeId,selectMelee} from './melee.mjs'
import {presentationMeter} from './performance.mjs'
import {normalizeLook} from './outfit.mjs'
import {compoundBow} from './bow.mjs'
import {readPref} from './player-settings.mjs'
import {StaticMaps} from './map-bindings.mjs'

const assetUrl=name=>'assets/'+name
const fromAsset=name=>typeof window.f07Asset==='function'?window.f07Asset(name):assetUrl(name)
const V=(...xyz)=>new T.Vector3(...xyz)
const tan=.28125
const gunFiles=['0','1','2','3','4','5','w6','w7','w8','w9','w10','w11']
const modelKeys=[0,1,2,3,10,11,17,18,19,23,24,27]
const bays=new WeakMap()

// Construct reflection cards in scene-linear radiance. A modest resolution is
// enough for brushed metal and the curved visor, and costs no additional fetch.
function lightCards(){
 const w=256,h=128,buf=new Uint16Array(w*h*4)
 const soft=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const f=T.DataUtils.toHalfFloat
 for(let j=0;j<h;j++){
  const phi=(j/(h-1)-.5)*Math.PI
  for(let i=0;i<w;i++){
   const th=(i/w-.5)*2*Math.PI,x=Math.cos(phi)*Math.cos(th),y=Math.sin(phi),z=Math.cos(phi)*Math.sin(th)
   const gx=x/Math.max(.001,Math.abs(z)),gy=y/Math.max(.001,Math.abs(z))
   const panel=(a,b,rx,ry)=>1-soft(.91,1.08,Math.max(Math.abs(gx-a)/rx,Math.abs(gy-b)/ry))
   const portal=z<0?panel(-.3,.153,.33,.294)*1.58:0
   const softbox=z>0?panel(-.82,.32,.28,.54)*1.26:0
   const edge=z<0?panel(.73,.29,.33,.046)*6.9:panel(1.49,.623,.043,.974)*3.2
   const strip=z>0?panel(.18,.41,.48,.039)*3.9:panel(.51,.71,.57,.025)*2.41
   const halo=.043+.073*soft(-.22,.19,y)
   const k=(i+w*j)*4
   buf[k]=f(.72*halo+portal*.59+softbox*.98+edge+strip*.68)
   buf[k+1]=f(.91*halo+portal*.82+softbox*.86+edge*.44+strip*.88)
   buf[k+2]=f(halo+portal*1.19+softbox*.72+edge*.085+strip)
   buf[k+3]=f(1)
  }
 }
 const env=new T.DataTexture(buf,w,h,T.RGBAFormat,T.HalfFloatType)
 env.mapping=T.EquirectangularReflectionMapping
 env.magFilter=T.LinearFilter;env.minFilter=T.LinearFilter
 env.needsUpdate=true
 return env
}

// Two depth slices of dust crossing the portal light. The sparse texture is
// generated once and never uploaded again. Sub-pixel grains share the existing
// composite pass; no per-mote geometry, light or event handler is required.
function bayDust(){
 const w=768,h=320,field=new Uint8Array(w*h*4)
 let seed=20107
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
 }
 for(let i=0;i<180;i++){
  const layer=i<147?0:1
  const x0=random()*w,y0=random()*h
  const radius=(layer?2.38:.73)*(1+random()*.76),amp=55+random()*190
  for(let y=Math.floor(y0-radius);y<=y0+radius;y++)for(let x=Math.floor(x0-radius);x<=x0+radius;x++){
   const f=Math.max(0,1-((x-x0)**2+(y-y0)**2)/(radius*radius))
   const k=4*(((y+h)%h)*w+(x+w)%w)+layer
   field[k]=Math.max(field[k],Math.round(amp*f*f))
  }
 }
 const map=new T.DataTexture(field,w,h,T.RGBAFormat,T.UnsignedByteType)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=map.minFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}

// The foot silhouette is composed in world space so turning the avatar also
// turns the two toe shadows. Never project a baked silhouette on top of a rifle.
function grounding(scene){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=192
 const g=canvas.getContext('2d')
 const grad=g.createRadialGradient(96,96,0,96,96,96)
 for(const [f,a] of [[0,.98],[.23,.94],[.49,.72],[.69,.34],[.84,.10],[1,0]])grad.addColorStop(f,'rgba(0,0,0,'+a+')')
 g.fillStyle=grad;g.fillRect(0,0,192,192)
 const tex=new T.CanvasTexture(canvas)
 const geom=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
 const pads=new T.Group(),shade=new T.Group()
 scene.add(pads,shade)
 const mats=[]
 function add(parent,x,z,w,l,alpha,angle=0){
  const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:alpha})
  mats.push(mat)
  const b=new T.Mesh(geom,mat)
  b.position.set(x,.001,z);b.scale.set(w,1,l);b.rotation.y=angle;parent.add(b)
  return b
 }
 const feet=[]
 for(const k of [-1,1]){
  const sole=add(pads,0,0,.242,.494,.97)
  const soft=add(pads,0,0,.453,.628,.56)
  feet.push({k,sole,soft})
 }
 add(shade,0,0,1.22,.971,.55)
 add(shade,.243,.193,1.58,.81,.28,-.67)
 add(shade,.684,.454,2.618,.946,.24,-.67)
 return {
  set(position,visible){
   pads.visible=shade.visible=visible
   if(!visible)return
   pads.position.copy(position);shade.position.copy(position)
   pads.rotation.y=-position.yaw
   const wide=position.readyPose&&!position.fitting
   for(const {k,sole,soft} of feet){
    sole.position.set(k*(wide?.196:.18),.001,k*(wide?.108:.049)-.055)
    sole.rotation.y=-k*(wide?.154:.117)
    soft.position.copy(sole.position)
   }
  },
  dispose(){mats.forEach(m=>m.dispose());tex.dispose();geom.dispose()}
 }
}

export async function createBaseStage(canvas,report=()=>{}){
 let pending=bays.get(canvas)
 if(!pending){
  pending=build(canvas,report).catch(e=>{bays.delete(canvas);throw e})
  bays.set(canvas,pending)
 }
 const stage=await pending
 stage.activate()
 report(.97)
 return stage
}

async function build(canvas,report){
 const pool=await sharedDevice(canvas)
 const {renderer,gpu,software}=pool,scene=new T.Scene()
 const releaseScene=trackSceneDraws(renderer,scene)
 const cam=new T.PerspectiveCamera(2*Math.atan(tan)*180/Math.PI,1,.02,24)
 const gltf=new GLTFLoader(),images=new StaticMaps()
 const raw=gpu?2:0
 const quality=()=>software?0:Math.max(0,Math.min(3,Math.round(+(readPref('level')??raw))||0))
 let adapt=readPref('auto')!=='0',level=quality()
 const lite=software||level===0||(!gpu&&level===1&&adapt)
 const measured=presentationMeter()
 const stats={gpu,software,base:true,lite,ms:0,fps:0,scale:1,triangles:0,calls:0,rescue:software,assets:0,resident:0}
 const own=new Set()
 let ended=false,suspended=false,pendingSize=true,loading=0,paintTime=0,dirty=true
 report(.08)
 const files=['base-hangar.jpg','crew.glb','0.glb','3.glb']
 const compact=lite&&document.documentElement.hasAttribute('data-compact-textures')
 const stream=location.protocol!=='file:'&&typeof window.f07Asset!=='function'
 for(const j of [4,5,6])for(const c of ['c','n','m']){
  const k=c+j+'.png'
  files.push(compact?'compact/'+k:stream?'stream/'+k.replace('.png','.jpg'):k)
 }
 async function load(file){
  if(!pool.assets.has(file)){
   const loader=file.endsWith('.glb')?gltf:images
   const task=loader.loadAsync(fromAsset(file)).catch(e=>{
    if(!/^(stream|compact)\//.test(file))throw e
    return load(file.split('/')[1].replace('.jpg','.png'))
   }).then(a=>{
    if(a.isTexture)pool.shared.add(a)
    else a.scene.traverse(o=>{
     if(o.geometry)pool.shared.add(o.geometry)
     if(o.material)pool.shared.add(o.material)
    })
    // Drop GLTFParser and its binary container, as in the level loader.
    return a.isTexture?a:{scene:a.scene,animations:a.animations}
   }).catch(e=>{pool.assets.delete(file);throw e})
   pool.assets.set(file,task)
  }
  return pool.assets.get(file)
 }
 const found=[]
 let cursor=0
 await Promise.all(Array.from({length:software?3:5},async()=>{
  while(cursor<files.length){
   const i=cursor++
   found[i]=await load(files[i])
   report(.08+.66*(++loading/files.length))
  }
 }))
 const [plate,crew,rifle,blade]=found
 const textures=[]
 for(let j=4;j<files.length;j++){
  const tex=textures[j+9]=found[j]
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=software?1:[2,4,8,12][level]
  if((j-4)%3===0)tex.colorSpace=T.SRGBColorSpace
  tex.needsUpdate=true
 }
 plate.colorSpace=T.SRGBColorSpace;plate.flipY=false
 plate.needsUpdate=true
 // Prepare isolated materials. First entry into a level still needs untouched
 // GLTF templates. On a cache hit the level has already shaded its templates.
 const dummy={scene:new T.Group()}
 function equip(raw,index){
  const scene=cloneRig(raw.scene),materials=new Map()
  scene.traverse(o=>{
   if(!o.isMesh)return
   if(o.isSkinnedMesh){
    o.geometry=o.geometry.clone()
    own.add(o.geometry)
   }
   if(!materials.has(o.material)){
    const mat=o.material.clone()
    materials.set(o.material,mat)
    own.add(mat)
   }
   o.material=materials.get(o.material)
  })
  const result={scene,animations:raw.animations}
  if(!pool.prepared){
   const list=Array(index+1).fill(dummy)
   list[index]=result
   prepareMaterials(list,textures)
  }
  scene.traverse(o=>{
   if(!o.isMesh)return
   o.castShadow=o.receiveShadow=true
  })
  for(const mat of materials.values()){
   if(mat.name==='Quartz'){
    mat.roughness=.135;mat.envMapIntensity=1.68
   }
  }
  return result
 }
 const loaderModels=new Map()
 const playerModels=[equip(rifle,0).scene,,,equip(blade,3).scene]
 loaderModels.set(0,playerModels[0]);loaderModels.set(3,playerModels[3])
 const portrait=actor(scene,equip(crew,4),playerModels,1)
 portrait.root.traverse(o=>{
  if(o.isSkinnedMesh){own.add(o.geometry);own.add(o.skeleton)}
 })
 const contact=grounding(scene)
 const table=new T.Group()
 table.visible=false;scene.add(table)
 const specimens=new Map(),downloads=new Map(),failures=new Map()
 // Preserve the instructions written by the active locale. The gallery
 // can replace its slider when the player changes weapon or language.
 const exhibit=document.getElementById('exhibit')
 let notice
 function loadingHint(id){
  if(!exhibit||id==null&&!notice)return
  const hint=exhibit.querySelector('.spin span')
  if(!hint||id==null){
   if(notice?.element===hint)hint.textContent=notice.rest
   exhibit.removeAttribute('aria-busy')
   delete exhibit.dataset.retry
   notice=null
   return
  }
  if(notice?.element!==hint){
   notice={element:hint,rest:hint.textContent}
   hint.setAttribute('role','status')
  }
  const failed=failures.has(id),en=document.documentElement.lang==='en'
  const label=failed?(en?'Connection interrupted · Retrying':'连接中断　/　正在重试'):(en?'Loading weapon…':'正在载入武器…')
  if(hint.textContent!==label){
   hint.textContent=label
   exhibit.setAttribute('aria-busy','true')
   if(failed)exhibit.dataset.retry='true'
   else delete exhibit.dataset.retry
  }
 }
 function specimen(id,skin=0){
  const key=id===3?`blade-${skin}`:id
  if(specimens.has(key))return specimens.get(key)
  if(id===12&&!loaderModels.has(id)){
   const bow=compoundBow()
   bow.traverse(o=>{
    if(!o.isMesh)return
    own.add(o.geometry);own.add(o.material)
    if(o.material.map)own.add(o.material.map)
   })
   loaderModels.set(id,bow)
  }
  if(!loaderModels.has(id)){
   if(!downloads.has(id)&&gunFiles[id]&&performance.now()>=(failures.get(id)??0)){
    failures.delete(id)
    downloads.set(id,load(gunFiles[id]+'.glb').then(raw=>{
     if(!ended){loaderModels.set(id,equip(raw,modelKeys[id]).scene);dirty=true}
     downloads.delete(id)
    }).catch(()=>{
     downloads.delete(id)
     if(!ended)failures.set(id,performance.now()+7000)
    }))
   }
   return
  }
  const raw=loaderModels.get(id).clone(),holder=new T.Group()
  const model=id===3?selectMelee(raw,skin):raw
  if(id===3){
   model.removeFromParent()
   model.position.set(0,0,0)
   model.quaternion.identity()
  }
  // Include only authored visible pieces, excluding alternate skins and
  // hidden bolt-open geometry, when centering an inspection.
  const bounds=new T.Box3()
  model.updateMatrixWorld(true)
  model.traverseVisible(o=>{
   if(!o.isMesh)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
  })
  model.position.sub(bounds.getCenter(V()))
  const extent=Math.max(.1,bounds.getSize(V()).length())
  holder.scale.setScalar((id===3?.89:1.05)/extent)
  holder.add(model)
  specimens.set(key,holder)
  return holder
 }
 report(.78)
 const env=software?null:lightCards()
 if(env){scene.environment=env;scene.environmentIntensity=.95;own.add(env)}
 scene.add(new T.HemisphereLight(0xdfedff,0xbda080,software?1.87:.73))
 const light=(tint,strength,pos)=>{
  const l=new T.DirectionalLight(tint,strength)
  l.position.set(...pos)
  scene.add(l,l.target)
  return l
 }
 const key=light(0xffead2,3.75,[-2.91,3.72,2.89])
 const edge=light(0x83c6ff,6.91,[-1.75,1.46,-2.47])
 const warm=light(0xffb268,4.74,[3.88,.98,-2.18])
 const fill=light(0x9ec7f8,1.41,[4,1,2.9])
 key.shadow.mapSize.setScalar(level>=2?1536:768)
 Object.assign(key.shadow.camera,{left:-1.21,right:1.21,bottom:-1.36,top:1.36,near:.12,far:12})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.bias=-.00013;key.shadow.normalBias=.008;key.shadow.radius=2.1
 const keyPos=key.position.clone()
 // The deck spans only the operator's feet. Receive the actor's self shadow
 // without ever sampling the map light probes or compiling the map renderer.
 const rt=new T.RenderTarget(1,1,{type:T.HalfFloatType,samples:gpu&&!lite?4:0})
 const crop=uniform(vec2(1,1)),gain=uniform(1),reveal=uniform(1),waterline=uniform(.89),air=uniform(vec2(0,0))
 const coord=uv(),sceneUV=coord.sub(.5).mul(crop).add(.5)
 const stage=texture(plate,sceneUV)
 const layer=texture(rt.texture,coord)
 // Reflection smears into the already rough concrete near the foot plane.
 const behind=coord.y.sub(waterline)
 const ripple=coord.y.mul(216).sin().mul(.00097).add(coord.y.mul(571).sin().mul(.00062))
 const reflUV=vec2(coord.x.add(ripple),waterline.mul(2).sub(coord.y))
 const echo=texture(rt.texture,reflUV).rgb.mul(.5)
  .add(texture(rt.texture,reflUV.add(vec2(.0023,.01))).rgb.mul(.25))
  .add(texture(rt.texture,reflUV.sub(vec2(.0017,.013))).rgb.mul(.25))
 const deck=echo.mul(vec3(.127,.145,.167)).mul(smoothstep(.001,.019,behind)).mul(smoothstep(.02,.15,behind).oneMinus()).mul(reveal)
 // Resolve premultiplied edges in linear space before applying the curve.
 const hero=toneMapping(T.ACESFilmicToneMapping,float(1.047),layer.rgb.div(layer.a.max(.0001))).rgb.mul(layer.a)
 const vignette=smoothstep(.1,.82,length(coord.sub(.5))).mul(.47).oneMinus()
 let dim=stage.rgb.mul(gain).mul(vignette)
 if(!software){
  const field=bayDust()
  own.add(field)
  const fine=texture(field,sceneUV.add(air)).r.mul(.104)
  const near=texture(field,sceneUV.sub(air.mul(vec2(1.21,2.07)))).g.mul(.028)
  const lit=smoothstep(.003,.16,stage.b).mul(smoothstep(.57,.93,sceneUV.y).oneMinus())
  dim=dim.add(fine.add(near).mul(vec3(.84,.91,1)).mul(lit).mul(reveal))
 }
 const post=new T.NodeMaterial()
 post.fragmentNode=vec4(dim.add(deck).mul(layer.a.oneMinus()).add(hero),1)
 const quad=new T.QuadMesh(post)
 own.add(post);own.add(rt)
 const canvasSize=new T.Vector2()
 let depth=4.16,lateral=.04
 function size(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
  cam.aspect=w/h
  cam.updateProjectionMatrix()
  // Leave the header and launch controls free. The rifle is clear of the
  // zone selector on 4:3 displays while the shoulders stay centred at 16:9.
  depth=Math.max(4.16,.045+.879/(2*tan*(.5-Math.min(.198,75/h))))
  lateral=.04+Math.max(0,Math.min(.097,(1.649-cam.aspect)*.305))
  waterline.value=.5+.91/(2*tan*depth)
  crop.value.set(Math.min(1,cam.aspect/2.4),Math.min(1,2.4/cam.aspect))
  const density=software?.47:Math.min(1.25,devicePixelRatio||1)
  const cap=software?480:level===0?864:level===1?1080:level===2?1350:1620
  const scale=Math.min(density,cap/h,(cap*2.5)/w)
  const W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale))
  renderer.getSize(canvasSize)
  if(W!==canvasSize.x||H!==canvasSize.y)renderer.setSize(W,H,false)
  rt.setSize(W,H)
  stats.scale=scale
  pendingSize=false
 }
 const empty=()=>{}
 function suspend(){
  if(ended||suspended)return
  suspended=true;loadingHint(null)
  // Release the full-resolution multisample attachments before a match.
  // Texture identity, shader graph, avatar meshes and the device stay alive.
  rt.setSize(1,1)
  pendingSize=true
  if(pool.current===api)pool.current=null
 }
 function activate(){
  if(ended)return
  retireRange(pool)
  suspended=false
  pool.current=api
  level=quality()
  renderer.shadowMap.enabled=key.castShadow=!software&&level>0
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.NoToneMapping
  renderer.toneMappingExposure=1.07
  stats.lite=level===0||software
  stats.resident=pool.stages.size
  stats.assets=pool.assets.size
  pendingSize=dirty=true
  paintTime=0
  measured(0,false,true)
 }
 let lastLook,lastInspect,lastMelee,wasHolding,wasFitting,stamp=false,nextFrame=0
 const oldClear=new T.Color()
 const turn=new T.Quaternion(),rotation=new T.Euler(0,0,0,'ZXY')
 const mounts=[-1.337,-1.337,-.684,-.976].map(y=>new T.Quaternion().setFromEuler(new T.Euler(.104,y,-.946,'ZXY')))
 const orbit=new T.Euler(0,0,0,'YXZ')
 let studioZoom=1,studioYaw=0,studioPitch=0
 function draw(state={},dt=1/60,t=performance.now()*.001){
  if(ended||suspended||pool.current!==api||document.hidden)return
  const {look,inspect,fitting,previewMelee,melee,reduced}=state
  const holding=Number.isInteger(previewMelee)||previewMelee===true
  const pose=holding&&(state.previewInspect||inspect)
  const frame=pose?.frame
  const skin=meleeId(Number.isInteger(previewMelee)?previewMelee:melee)
  const changed=look!==lastLook||lastInspect!==inspect?.id||lastMelee!==skin||holding!==wasHolding||!!fitting!==wasFitting
  // Keep camera drags responsive, but avoid drawing 240 identical heavy
  // idle frames per second on high-refresh displays. Preserve fractional
  // frame debt so a 60 Hz target does not accidentally become 30 Hz.
  const moving=frame&&(Math.abs(studioZoom-pose.zoom)+Math.abs(studioPitch-pose.elev)+Math.abs(studioYaw-pose.az)>.0008)
  const period=software?1/12:inspect?.drag||pose?.drag?0:
   frame&&!moving?(reduced?.28:level===0?1/30:1/60):fitting||inspect||frame?1/90:reduced?.28:level===0?1/45:1/60
  if(!changed&&!dirty&&!pendingSize&&paintTime&&t+.0006<nextFrame&&nextFrame-t<=period)return
  nextFrame=t+period+Math.min(0,Math.max(-period*.5,nextFrame-t))
  dt=paintTime?Math.max(0,Math.min(.08,t-paintTime)):dt
  paintTime=t;lastLook=look;lastInspect=inspect?.id;lastMelee=skin;wasHolding=holding;wasFitting=!!fitting
  if(pendingSize)size()
  dirty=false
  const now=reduced?0:t,drift=Math.sin(now*.373)*.037
  if(frame){
   const smooth=changed||reduced?1:1-Math.exp(-dt*19)
   studioZoom+=(pose.zoom-studioZoom)*smooth
   const delta=studioYaw-pose.az
   studioYaw=pose.az+(pose.drag?0:Math.atan2(Math.sin(delta),Math.cos(delta))*(1-smooth))
   studioPitch+=(pose.elev-studioPitch)*(pose.drag?1:smooth)
  }
  const display=inspect&&specimen(inspect.id,skin)
  // A model that has not finished streaming must not flicker back to
  // a different weapon, or to an operator from the home view.
  loadingHint(inspect&&!display?inspect.id:null)
  table.visible=!!display
  if(display){
   const reset=table.children[0]!==display
   if(reset){table.clear();table.add(display)}
   if(frame){
    // Fit the whole bounds, including the hammer head, inside the actual
    // unobscured region. Rotate about the camera axes rather than the hilt.
    const depth=2.48,span=2*depth*tan
    table.position.set(span*frame.x*cam.aspect,span*frame.y,-depth)
    table.quaternion.setFromEuler(orbit.set(studioPitch,studioYaw,0)).multiply(mounts[skin])
    table.scale.setScalar(span*frame.scale*studioZoom)
   }else{
    table.scale.setScalar(1)
    turn.setFromEuler(rotation.set(inspect.elev+.081,-1.244+inspect.az+(reduced||inspect.drag?0:.051*Math.sin(now*.76)),inspect.id===3?-.93:.067,'ZXY'))
    table.quaternion.slerp(turn,reset||reduced?1:1-Math.exp(-dt*19))
    if(reset&&!reduced&&!inspect.drag)table.rotateY(-.184)
    const depth=Math.max(2.19,4.18/cam.aspect)
    table.position.set(depth*.154*cam.aspect*tan*2,.044,-depth)
   }
  }
  const q={x:(holding?.155:lateral)*2*tan*depth*cam.aspect,y:-.91,z:-depth,yaw:-2.431+drift,pitch:-.058+.019*Math.cos(now*.5),readyPose:true,
   hp:100,id:1,look,weapon:holding?3:0,melee:skin,bits:0,load:0,pace:0,travel:0,vy:0}
  if(frame&&!inspect){
   const d=Math.min(22,4.04/(frame.scale*studioZoom))
   const close=Math.min(1,Math.max(0,(studioZoom-1)*1.45))
   q.yaw-=studioYaw
   // Keep the near hand in frame on the far side of the orbit as well.
   const x=skin===1?.045:.146,s=Math.sin(q.yaw),c=Math.cos(q.yaw)
   const slope=frame.x*2*tan*cam.aspect
   q.x=slope*d-.54*close*((c*x+s*.45)+slope*(s*x-c*.45))
   q.y=frame.y*2*tan*d-.91-.295*close-.34*studioPitch
   q.z=-d
  }
  if(fitting){
   const fit=fitting(cam.aspect),factor=Math.tan(Math.PI*57/360)/tan
   Object.assign(q,fit)
   q.yaw+=Math.atan2(q.x,-q.z*factor)-Math.atan2(q.x,-q.z)
   q.z*=factor
   if(holding)q.fitting=false
  }
  if(reduced)dt=0
  portrait.update({players:[q],play:!inspect,id:0,loc:{x:0,y:0,z:0},portrait:true},dt,now)
  contact.set(q,!inspect)
  const target=key.target.position
  if(display)target.copy(table.position)
  else target.set(q.x,q.y+.966,q.z)
  for(const light of [edge,warm,fill]){
   light.position.sub(light.target.position).add(target)
   light.target.position.copy(target)
  }
  key.position.copy(keyPos).add(target)
  key.intensity=display?5.17:3.75
  fill.intensity=display?2.53:frame?2.94:1.41
  reveal.value=inspect||fitting?0:1
  gain.value=inspect?.228:fitting?.433:.908
  air.value.set(now*.011+.007*Math.sin(now*.713),now*.017+.011*Math.cos(now*.61))
  const alpha=renderer.getClearAlpha()
  renderer.getClearColor(oldClear)
  renderer.setClearColor(0,0);renderer.setRenderTarget(rt)
  renderer.render(scene,cam)
  const calls=renderer.info.render.drawCalls,triangles=renderer.info.render.triangles
  renderer.setRenderTarget(null)
  quad.render(renderer)
  renderer.setClearColor(oldClear,alpha)
  stats.calls=calls;stats.triangles=triangles
  const rate=measured(t,false,document.hidden)
  if(rate){stats.fps=rate.fps;stats.assets=pool.assets.size}
  if(gpu&&renderer.backend.trackTimestamp&&renderer.backend.timestampQueryPool?.render&&!stamp){
   stamp=true
   renderer.resolveTimestampsAsync('render').then(ms=>{stats.ms=ms||0}).catch(()=>{}).finally(()=>{stamp=false})
  }
 }
 function dispose(){
  if(ended)return
  ended=true;loadingHint(null)
  if(pool.current===api)pool.current=null
  bays.delete(canvas)
  releaseScene();contact.dispose();key.shadow.dispose()
  for(const item of own)item.dispose()
  own.clear();scene.clear();specimens.clear();downloads.clear();loaderModels.clear();failures.clear()
 }
 const api={activate,suspend,dispose,draw,resize(){pendingSize=true},stats,renderer,cam,shot:empty,muzzle:empty,clearShots:empty,
  projectPoint:empty,footing:()=>'stone',get level(){return level},
  get auto(){return software||adapt},set auto(v){adapt=!!v}}
 // Finish the first GPU submission while the loading view still owns the
 // canvas. This also primes the shadow pass, IBL convolution and composite.
 // The cached stage takes this path once; returning from a match only resizes.
 if(!document.hidden){
  report(.83)
  activate()
  try{
   draw({look:normalizeLook(localStorage.f07look)},1/60,performance.now()*.001)
   report(.92)
   const queue=renderer.backend.device?.queue
   if(gpu&&queue?.onSubmittedWorkDone)await queue.onSubmittedWorkDone()
  }catch(error){
   dispose()
   throw error
  }
 }
 return api
}
