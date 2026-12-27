import {weaponTitle} from './weapon-title.mjs'
import * as T from 'three/webgpu'
import {guns,loot,trace,clamp} from './world.mjs'
import {part,gunFor} from './loadout.mjs'

export function pickupGuide(){
 const mark=document.createElement('div')
 mark.id='firstGun';mark.hidden=true
 mark.innerHTML='<i></i><span></span>'
 document.getElementById('hud').appendChild(mark)
 const screen=new T.Vector3()
 let choice,next=-1,cache,list,kind
 return (state,cam,t)=>{
  const at=cam.position
  const mode=state.needsGun?'gun':state.showParts?'part':''
  const selected=state.layout?.[state.selected]
  const same=selected&&(mode==='gun'?gunFor(selected.t)>=0:part(selected.t))
  if(!mode||state.loc?.drop||same){mark.hidden=true;choice=null;next=-1;return}
  if(cache!==state.layout||kind!==mode){
   cache=state.layout;kind=mode
   list=(cache||loot).flatMap((o,i)=>(mode==='gun'?gunFor(o.t)>=0:part(o.t))?[{...o,i}]:[])
   mark.classList.toggle('isPart',mode==='part')
   next=-1
  }
  if(next<t){
   next=t+.065
   const prior=choice
   let cost=Infinity
   choice=null
   for(const l of list){
    const x=l.x-at.x,y=l.y+.125-at.y,z=l.z-at.z,d=Math.hypot(x,y,z)
    if(d>(mode==='gun'?16:11)||d<1.1||state.items[l.i]!=='1'||Math.abs(l.y-state.loc.y)>2.3)continue
    screen.set(l.x,l.y+.21,l.z).project(cam)
    if(screen.z>=1||screen.z<0||Math.abs(screen.x)>.91||Math.abs(screen.y)>.85)continue
    const mod=part(l.t)
    const fit=mod?.allow.includes(state.weapon)&&!(state.bits&mod.bit)
    const rank=d*.14-(fit?.61:0)+Math.hypot(screen.x,screen.y)*1.4-(l===prior?.41:0)
    if(rank>cost||trace(at.x,at.y,at.z,x/d,y/d,z/d,d)<d-.15)continue
    choice=l;cost=rank
    const name=mod?state.locale(...mod.name):weaponTitle(state.locale,gunFor(l.t))
    mark.lastElementChild.textContent=name+'   '+Math.round(Math.hypot(x,z))+' m'
   }
  }
  if(!choice){mark.hidden=true;return}
  screen.set(choice.x,choice.y+.23,choice.z).project(cam)
  mark.hidden=screen.z>=1||screen.z<0||Math.abs(screen.x)>.93||Math.abs(screen.y)>.9
  if(!mark.hidden)mark.style.transform='translate('+Math.round(innerWidth*(screen.x+.999)*.5)+'px,'+Math.round(innerHeight*(1-screen.y)*.5)+'px) translate(-50%,-100%)'
 }
}

export function risers(scene,textures){
 const rig=new T.Group(),cloth=new T.MeshStandardMaterial({map:textures[13],normalMap:textures[14],roughness:.88,color:0x665a42})
 const hardware=new T.MeshStandardMaterial({map:textures[19],normalMap:textures[20],metalness:.8,roughness:.31,color:0xb9b6a7})
 const seam=cloth.clone(),pull=cloth.clone()
 seam.color.setHex(0xac956f);pull.color.setHex(0xda6824)
 rig.visible=false;scene.add(rig)
 const profile=new T.Shape()
 profile.moveTo(-.013,0);profile.absarc(-.013,.002,.002,-Math.PI/2,-Math.PI*1.5,true)
 profile.lineTo(.013,.004);profile.absarc(.013,.002,.002,Math.PI/2,-Math.PI/2,true);profile.closePath()
 const strap=new T.ExtrudeGeometry(profile,{depth:.44,bevelEnabled:false,curveSegments:3})
 strap.rotateX(-Math.PI/2);strap.translate(0,-.38,0)
 const uv=strap.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*21,uv.getY(i)*12)
 const loop=new T.TorusGeometry(.016,.0027,8,24),hook=new T.TorusGeometry(.011,.0018,7,16)
 const cord=new T.CylinderGeometry(.00135,.00155,.72,7)
 const bindings=new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,.048,0),new T.Vector3(.012,.016,.003),new T.Vector3(.009,-.03,0),new T.Vector3(.027,-.095,.004)]),9,.0023,6)
 for(let side of [-1,1]){
  const g=new T.Group();rig.add(g)
  function add(geo,m,x,y,z,angle=0){
   const mesh=new T.Mesh(geo,m)
   mesh.position.set(x,y,z);mesh.rotation.z=angle;g.add(mesh);return mesh
  }
  add(strap,cloth,0,0,0)
  for(let sign of [-1,1]){
   const stitch=add(strap,seam,.011*sign,0,.0005)
   stitch.scale.x=.037
   add(cord,cloth,.045*sign,.43,-.004,-.113*sign)
  }
  add(loop,hardware,0,.066,0).scale.y=1.14
  add(hook,hardware,0,.088,0)
  const tie=add(strap,pull,0,.026,.0017);tie.scale.set(1.05,.037,1.1)
  const lanyard=add(bindings,pull,0,0,.003);lanyard.scale.x=-side
  g.position.z=-.39
 }
 return (state,eye,t)=>{
  rig.visible=state.loc?.drop?.stage===3
  if(!rig.visible)return false
  const drift=clamp((state.loc.drop.vx*Math.cos(state.yaw)+state.loc.drop.vz*Math.sin(state.yaw))/7.8,-1,1)
  rig.children.forEach((g,i)=>{
   const s=i?1:-1
   g.position.x=s*eye.aspect*.18+Math.sin(t*2.31+i)*.003
   g.position.y=.008*Math.cos(t*2.8+i)
   g.rotation.set(.088,-s*.24,s*.129+.051*drift)
  })
  return true
 }
}
