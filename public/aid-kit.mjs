// Hand-scale equipment. Profiles are in millimetres. Build each static item
// as one indexed mesh per stage, reusing the operators' woven material maps.
import * as T from 'three/webgpu'

const black=0x232628,coal=0x32383c,ash=0x777a74,web=0x51534c
const flax=0xc5b48e,ice=0xe2dfd0,red=0xb54027,yellow=0xffad37
function batch(){
 const points=[],uv=[],colors=[],index=[]
 const ink=new T.Color()
 function vertex(x,y,z,tint,k=1){
  ink.setHex(tint)
  points.push(x*.001,y*.001,z*.001)
  uv.push((x*.91+z*.56)*.0099,(y*.9-z*.432)*.0099)
  colors.push(ink.r*k,ink.g*k,ink.b*k)
  return points.length/3-1
 }
 function join(a,b,n){
  for(let j=0;j<n;j++){
   const k=(j+1)%n
   index.push(a+j,a+k,b+j,b+j,a+k,b+k)
  }
 }
 // Rounded edges around a convex, counterclockwise outline in the XY plane.
 function shell(path,z,depth,r,tint,x=0,y=0){
  const n=path.length
  const rx=Math.max(...path.map(([u])=>Math.abs(u))),ry=Math.max(...path.map(([,v])=>Math.abs(v)))
  const rim=[[-depth/2,r,.57],[-depth/2+.29*r,.31*r,.79],[-depth/2+r,0,.85],
   [depth/2-r,0,.94],[depth/2-.29*r,.31*r,1.21],[depth/2,r,1]]
  const start=points.length/3
  for(const [i,[h,inset,shade]] of rim.entries()){
   for(const [u,v] of path)vertex(x+u*(1-inset/rx),y+v*(1-inset/ry),z+h,tint,shade)
   if(i)join(start+(i-1)*n,start+i*n,n)
  }
  const front=start+(rim.length-1)*n
  for(let i=1;i<n-1;i++)index.push(start,start+i+1,start+i,front,front+i,front+i+1)
 }
 function tab(x,y,z,w,h,d,r,tint){
  const u=w*.5,v=h*.5
  shell([[-u+r,-v],[u-r,-v],[u,-v+r],[u,v-r],[u-r,v],[-u+r,v],[-u,v-r],[-u,-v+r]],z,d,
   Math.min(r*.48,d*.44),tint,x,y)
 }
 // Axial moulding around +Y. A closed profile can include the visible core.
 function roll(profile,n=40){
  const start=points.length/3
  for(const [i,[y,r,tint]] of profile.entries()){
   for(let j=0;j<n;j++){
    const a=j*Math.PI*2/n
    const radius=r+.19*Math.cos(a*5+y*.15)+.11*Math.sin(3*a)
    vertex(radius*Math.cos(a),y+.18*Math.cos(a*3),-radius*Math.sin(a),tint,.96+.035*Math.cos(a*17))
   }
   if(i)join(start+(i-1)*n,start+i*n,n)
  }
 }
 function seal(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
 return {shell,tab,roll,seal}
}
function plate(heavy){
 const {tab,shell,seal}=batch()
 const x=heavy?116:96,y=heavy?139:112,d=heavy?24:18,h=d*.5
 const shape=(u,v)=>[[-u+14,-v],[u-14,-v],[u-5,-v+3],[u,-v+13],[u,v-59],[u-4,v-48],
  [u-34,v-5],[u-41,v],[-u+41,v],[-u+34,v-5],[-u+4,v-48],[-u,v-59],[-u,-v+13],[-u+5,-v+3]]
 shell(shape(x,y),0,d,4.5,black)
 shell(shape(x-4,y-5),h,3.6,1.45,heavy?0x45494a:0x535947)
 shell(shape(x-10,y-11),h+1.9,2,.86,heavy?coal:0x41493e)
 // Folded retrieval tab, bartacks and wear-indicator strips.
 tab(0,y-12,h+3,45,44,4,2,web)
 tab(0,y+6,h+4,37,6,5,1.5,black)
 for(const k of [-1,1]){
  tab(0,y-17+5*k,h+5.4,36,2.1,1.47,.6,flax)
  tab((x-17)*k,-17,h+3,8,113,3,2,black)
  tab((x-17)*k,-17,h+5,4,109,2,.74,ash)
  for(let j=0;j<14;j++)tab((x-31)*k,-74+j*8,h+3.18,1.27,4.3,.89,.31,web)
 }
 const accent=heavy?yellow:flax
 tab(0,y-64,h+3,102,30,3,3,black)
 for(let j=0;j<(heavy?4:2);j++)tab((j-(heavy?1.5:.5))*20,y-64,h+5,13,16,2,1.2,accent)
 // Raised reinforcement ribs and the central direction chevron.
 for(let j=0;j<4;j++)tab(0,-y+28+j*11,h+2.6,110,5.9,4,2.1,web)
 shell([[-22,-9],[0,2],[0,10],[-22,-1]],h+3.4,1.8,.5,ash)
 shell([[0,2],[22,-9],[22,-1],[0,10]],h+3.4,1.8,.5,ash)
 tab(0,-14,h+3.4,44,2,1.8,.52,web)
 // The fabric carrier also faces the spectator camera before insertion.
 tab(0,-3,-h-.4,x*1.73,65,2,1.4,coal)
 for(const s of [-1,1])tab(0,s*20-3,-h-1.62,x*1.64,4,1,.43,web)
 for(let j=0;j<(heavy?2:1);j++)tab((j-(heavy?.5:0))*23,-3,-h-1.63,17,22,1,.43,accent)
 return seal()
}
function pouch(){
 const {tab,seal}=batch()
 tab(0,0,0,128,83,31,11,0x63291e)
 tab(0,0,12,121,78,13,6,red)
 tab(0,0,18,114,67,5,5,0x972f1d)
 for(const s of [-1,1]){
  tab(49*s,0,20,9,72,4,2,0x64261b)
  for(let j=0;j<12;j++)tab(49*s,-31+j*5.5,22.4,1.1,3.5,1,.32,flax)
  tab(0,30*s,21,87,3,2,.94,red)
 }
 tab(-14,0,21,32,9,1.7,.6,ice)
 tab(-14,0,21,9,32,1.6,.6,ice)
 for(let j=0;j<5;j++)tab(19,13-j*6,21,24-j%2*8,2,1.2,.56,flax)
 tab(0,40,5,92,8,18,2.2,black)
 for(let i=0;i<23;i++)tab(-42+i*3.78,43,13,2.7,5.2,4,.96,ash)
 tab(-32,44,9,16,8,9,2,coal)
 tab(-44,45,13,26,8,5,2,yellow)
 return seal()
}
function rollBand(){
 const {roll,seal}=batch()
 roll([[-28,13,flax],[-28,22,ice],[-27,25,0xe9dcba],[-28,25.7,flax],[-28,28,ice],
  [-27,30,flax],[-25,31,ice],[-22,31,0xcebe9e],[-19,31,ice],[18,31,ice],[21,31,0xcebe9e],[25,31,ice],
  [27,30,flax],[28,28,ice],[28,25.4,flax],[27,25,ice],[28,22,flax],[28,13,flax],[27,11,web],[-27,11,web],[-28,13,flax]])
 return seal()
}
function dressing(){
 const {roll,seal}=batch()
 const edge=0xb7a989
 roll([[-37,49,web],[-37,64,edge],[-36,66,ice],[-26,66,ice],[-25,66,edge],[-22,66,edge],[-21,66,ice],
  [-7,66,ice],[-5,66,edge],[-5,67,ice],[11,67,ice],[11,66,edge],[22,66,ice],[23,66,red],[26,66,red],
  [27,66,ice],[36,66,ice],[37,64,edge],[37,49,web],[-37,49,web]])
 return seal()
}
export function aidKit(sleeves){
 let cloth
 sleeves.scene.traverse(o=>{if(o.isMesh&&(!cloth||o.material.name==='FieldWeave'))cloth=o.material})
 const material=cloth.clone()
 material.name='F07_FirstAid'
 material.color.setRGB(1.33,1.33,1.33);material.vertexColors=true
 const template=new T.Group()
 template.name='F07_Supplies'
 for(const [name,g] of [['plate',plate(false)],['heavyPlate',plate(true)],['heal',pouch()],['wrap',rollBand()],['dressing',dressing()]]){
  const mesh=new T.Mesh(g,material)
  mesh.name='F07_'+name
  mesh.visible=false
  template.add(mesh)
 }
 return template
}
