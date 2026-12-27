import * as T from 'three/webgpu'

// A flush, non-blocking socket marks the actual interaction surface. The
// overhead beacon recedes in close view. These segments take over there.
export function taskPad(scene,coop,lite){
 const tau=Math.PI*2
 const shell=document.createElement('canvas');shell.width=shell.height=lite?256:512
 const g=shell.getContext('2d')
 g.scale(shell.width/512,shell.height/512);g.translate(256,256)
 const metal=g.createLinearGradient(-149,-209,146,209)
 for(const [p,c] of [[0,'#65727c'],[.32,'#a8b5b7'],[.5,'#576373'],[.91,'#99a797'],[1,'#87959d']])metal.addColorStop(p,c)
 g.fillStyle=metal;g.fillRect(-256,-256,512,512)
 function ring(r,w,c,a=0,b=tau){
  g.beginPath();g.arc(0,0,r,a,b);g.lineWidth=w;g.strokeStyle=c;g.stroke()
 }
 const night='#1b242c'
 for(const [r,w] of [[251,11],[231,6],[188,12],[144,28],[113,13],[60,5]])ring(r,w,night)
 for(let k=0;k<36;k++){
  g.save();g.rotate(k*tau/36)
  g.fillStyle=night;g.fillRect(-2.5,-222,5,25)
  if(k%3===0){
   g.fillStyle=night;g.fillRect(-7,-181,14,14)
   g.fillStyle=metal;g.fillRect(-3,-178,6,6)
  }
  if(k%2===0)ring(212,18,coop?'#d58425':'#205368',.026,.16)
  g.restore()
 }
 for(let k=0;k<12;k++){
  g.save();g.rotate(k*tau/12)
  g.fillStyle='#26353f';g.fillRect(-.85,-246,1.7,89)
  g.fillStyle='#c2c9c8';g.fillRect(.85,-246,1.3,89)
  g.translate(0,-175)
  for(const [r,color] of [[10,'#172731'],[7,'#5d7073'],[4,'#1a232a']]){
   g.beginPath()
   for(let i=0;i<6;i++)g.lineTo(Math.cos(i*tau/6)*r,Math.sin(i*tau/6)*r)
   g.fillStyle=color;g.fill()
  }
  g.restore()
 }
 // Machining grooves, abrasion around the outer rim and the lock seats.
 for(let k=0;k<850;k++){
  const r=156+Math.abs(Math.sin(k*5.5531))*93
  ring(r,k%7===0?1.6:.76,k%2?'#282a303b':'#e8feef30',k*1.39,k*1.39+.12*(k%11+1)/12)
 }
 g.beginPath();g.arc(0,0,100,0,tau);g.fillStyle=night;g.fill()
 g.fillStyle='#d8e6de'
 if(coop){
  g.beginPath()
  for(const [x,y] of [[6,-81],[-53,11],[-13,11],[-28,79],[51,-25],[11,-25],[34,-81]])g.lineTo(x,y)
  g.fill()
 }else{
  g.strokeStyle='#eab35e';g.lineWidth=8;g.strokeRect(-62,-44,124,88)
  g.beginPath();g.moveTo(-62,-44);g.lineTo(0,12);g.lineTo(62,-44);g.stroke()
 }
 const map=new T.CanvasTexture(shell)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=lite?2:4
 const mark=new T.Group()
 const surface=new T.BufferGeometry(),positions=[],indices=[],uv=[],colors=[]
 const n=lite?28:56
 const profile=[[.84,-.039,.33],[.84,-.021,.47],[.81,-.003,.64],[.776,.003,1.2],[.74,0,1],[.622,0,1],[.606,-.006,.63],[.594,-.006,.61],[.577,0,1.1],[.496,0,1],[.489,-.003,.66],[.411,-.003,.66],[.401,0,1],[.357,0,1.2],[.34,-.011,.58],[.307,-.011,1],[0,-.011,1]]
 for(const [j,[r,y,tint]] of profile.entries())for(let k=0;k<n;k++){
  const x=Math.cos(k*tau/n)*r,z=Math.sin(k*tau/n)*r
  positions.push(x,y,z);colors.push(tint,tint,tint)
  uv.push(.5+x/1.68,.5-z/1.68)
  if(!j)continue
  const a=(j-1)*n+k,b=(j-1)*n+(k+1)%n
  indices.push(a,a+n,b)
  if(r)indices.push(b,a+n,b+n)
 }
 for(const [name,data,components] of [['position',positions,3],['color',colors,3],['uv',uv,2]])surface.setAttribute(name,new T.Float32BufferAttribute(data,components))
 surface.setIndex(indices);surface.computeVertexNormals()
 const plate=new T.Mesh(surface,new T.MeshStandardMaterial({map,vertexColors:true,metalness:.34,roughness:.45}))
 mark.add(plate)
 const step=new T.RingGeometry(.425,.478,4,1,0,tau/20-.042)
 step.rotateX(-Math.PI*.5)
 const stock=new T.MeshBasicMaterial()
 const light=new T.Color(coop?0x126860:0x9d5417),filled=new T.Color(coop?0x45efd3:0xffc654).multiplyScalar(2)
 const segments=new T.InstancedMesh(step,stock,20),layout=new T.Matrix4()
 for(let i=0;i<20;i++){
  segments.setMatrixAt(i,layout.makeRotationY(-i*tau/20))
  segments.setColorAt(i,light)
 }
 segments.position.y=.002;mark.add(segments)
 mark.visible=false;scene.add(mark)
 let shown=0
 return ({play,zone},t)=>{
  const e=zone?.ex,p=zone?.next
  mark.visible=!!(play&&p&&e?.phase===1&&e.site>=0&&!e.lure)
  if(!mark.visible)return
  mark.position.set(p.x,p.y+.034,p.z)
  stock.color.setScalar(1.16+.32*Math.sin(t*3.2))
  const earned=(e.progress||0)/5
  if(earned!==shown){
   shown=earned
   for(let i=0;i<20;i++)segments.setColorAt(i,i<earned?filled:light)
   segments.instanceColor.needsUpdate=true
  }
 }
}
