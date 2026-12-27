import * as T from 'three/webgpu'

const tau=2*Math.PI
// The floor and radius are server supplied, including for dropped cargo.
function perimeter(){
 const p=[],rgb=[],index=[]
 function strip(a,b,r0,r1,c0,c1,steps=1){
  for(let i=0;i<=steps;i++){
   const t=a+(b-a)*i/steps,u=Math.cos(t),v=Math.sin(t),j=p.length/3
   p.push(u*r0,0,v*r0,u*r1,0,v*r1)
   rgb.push(c0,c0,c0,c1,c1,c1)
   if(i)index.push(j-2,j,j-1,j-1,j,j+1)
  }
 }
 strip(0,tau,.953,.991,.04,.58,144)
 strip(0,tau,.991,1,1.83,1.83,144)
 for(let i=0;i<48;i++){
  const a=tau*i/48
  strip(a-.007,a+.007,i%3?.938:.905,.956,.77,1)
  if(!(i%6))strip(a-.19,a+.19,.88,.889,1,1,9)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(index);g.computeVertexNormals()
 return g
}
export function beacon(scene,coop){
 const entry=coop?0x5ef5df:0xffb53d
 const lit=new T.MeshBasicMaterial({color:entry,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
 lit.forceSinglePass=true
 const field=lit.clone()
 field.vertexColors=true
 const ring=new T.Mesh(perimeter(),field)
 const column=new T.CylinderGeometry(.04,.115,1.8,9,1,true)
 const beam=new T.Mesh(column,lit)
 const shape=new T.Shape()
 shape.moveTo(-.67,.25);shape.lineTo(0,-.33);shape.lineTo(.67,.25)
 shape.lineTo(.67,.03);shape.lineTo(0,-.59);shape.lineTo(-.67,.03);shape.closePath()
 const crown=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.083,bevelEnabled:false}),lit)
 const team=coop?Array.from({length:4},()=>new T.Mesh(new T.OctahedronGeometry(.095),new T.MeshBasicMaterial({color:0x59fada}))):[]
 scene.add(beam,ring,crown,...team)
 return ({play,zone,players,id,loc},t)=>{
  const target=zone?.ex&&zone.next
  ring.visible=beam.visible=crown.visible=!!(play&&target&&zone.ex.phase!==2)
  for(let j=0;j<team.length;j++){
   const m=team[j],p=players?.[j]
   m.visible=!!(play&&p?.hp&&j!==id)
   if(m.visible){
    const carries=j===zone?.ex?.owner
    m.position.set(p.x,p.y+2.22-.34*(p.crouch||0),p.z)
    m.scale.setScalar(carries?1.55:1);m.material.color.set(carries?0xffbd56:0x59fada)
   }
  }
  if(!ring.visible)return
  const {x,y,z,r}=target
  const elite=zone.ex.elite>=0
  const dist=loc?Math.hypot(loc.x-x,loc.z-z):70
  lit.color.set(elite?0xff6550:zone.ex.site<0?0xffc366:entry)
  field.color.copy(lit.color)
  field.opacity=.66+.08*Math.sin(t*2)
  // Fade the overhead marker at close range. Nothing reaches eye height.
  lit.opacity=.91*Math.min(1,Math.max(0,(dist-2.1)/7))
  ring.position.set(x,y+.026,z);ring.scale.setScalar(elite?.94:r)
  beam.visible=!elite
  beam.position.set(x,y+1.03,z)
  crown.position.set(x,y+2.58+.09*Math.sin(t*2),z)
  if(loc)crown.rotation.y=Math.atan2(loc.x-x,loc.z-z)
 }
}
