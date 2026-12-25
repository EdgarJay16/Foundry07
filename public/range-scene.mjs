import * as T from 'three/webgpu'
import {texture,normalWorldGeometry,positionWorld,vec2,vec3,smoothstep,fract,fwidth} from 'three/tsl'
import {installDeck,line,paper,sideWall,endWall} from './range.mjs'
import {armorCap} from './loadout.mjs'

const ink='#152432',ivory='#f3f0dc',orange='#ffae36'
function sign(w,h,paint){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d')
 c.fillStyle=ink;c.fillRect(0,0,w,h)
 c.textAlign='center';c.textBaseline='middle'
 paint(c)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshBasicMaterial({map,side:T.DoubleSide})
}
function board(c){
 c.fillStyle=ivory;c.fillRect(10,10,1004,1004)
 c.strokeStyle='#a5aa9d';c.lineWidth=2
 for(let i=32;i<1024;i+=32){
  c.beginPath();c.moveTo(i,12);c.lineTo(i,1012);c.moveTo(12,i);c.lineTo(1012,i);c.stroke()
 }
 c.strokeStyle=ink;c.lineWidth=5
 for(let i=1;i<=6;i++){
  c.beginPath();c.arc(512,512,i*70,0,Math.PI*2);c.stroke()
 }
 c.fillStyle=ink;c.fillRect(14,14,996,62)
 c.font='bold 35px monospace';c.fillStyle=ivory;c.fillText('10 M     /     GROUPING     /     10 CM',512,46)
 c.fillStyle='#ea5e29';c.beginPath();c.arc(512,512,32,0,Math.PI*2);c.fill()
 for(const s of [-1,1]){
  c.fillStyle=ink;c.fillRect(512+60*s,509,390*s,6);c.fillRect(509,512+60*s,6,366*s)
 }
}

// One paint pass across the deck, wear strips and baffles. Orient the
// existing foundry steel set in metres instead of stretching one tile over
// a 56 m instance. Per-instance colours still identify the painted markings.
function deckFinish(textures,lite){
 const mat=new T.MeshStandardNodeMaterial({roughness:.79,metalness:.13})
 if(!textures)return mat
 const p=positionWorld.sub(vec3(line.x,line.y,line.z)),n=normalWorldGeometry.abs()
 const along=p.x.mul(n.y.add(n.z)).add(p.z.mul(n.x))
 const cross=p.y.mul(n.y.oneMinus()).add(p.z.mul(n.y))
 const coord=vec2(along.mul(.234),cross.mul(.223))
 const steel=texture(textures[7],coord).rgb
 const edge=p.x.abs().negate().add(sideWall).min(p.z.add(20).abs().negate().add(endWall))
 const contact=edge.mul(n.y).add(p.y)
 const shade=smoothstep(.007,.62,contact).mul(.26).add(.74)
 // Integrate strip coverage over one screen pixel, instead of depth
 // fighting thin solid strips that vanish and reappear farther downrange.
 const paint=(at,spacing,width)=>{
  const dist=fract(at.div(spacing).add(.5)).sub(.5).abs().mul(spacing)
  const pixel=fwidth(at).max(.001),radius=pixel.mul(.5)
  const area=dist.add(radius).min(width).sub(dist.sub(radius).max(-width))
  return area.max(0).div(pixel).mul(smoothstep(spacing*.3,spacing*.65,pixel).oneMinus())
 }
 const deck=smoothstep(.001,.003,p.y.abs()).oneMinus().mul(n.y)
 const seamX=paint(p.x,2,.011).mul(deck)
 const markZ=paint(p.z,5,.027).mul(deck)
 const lines=markZ.mul(1.19).add(1).sub(seamX.mul(.52))
 mat.colorNode=steel.mul(.76).add(.584).mul(shade).mul(lines)
 if(lite)return mat
 // Let panel seams fade to a pixel instead of flickering downrange.
 const row=p.y.mul(.8)
 const footprint=fwidth(row).max(.0027)
 const joint=fract(row.add(.5)).sub(.5).abs()
 const seam=smoothstep(.0003,footprint.mul(1.24),joint).oneMinus()
  .mul(smoothstep(.004,.022,footprint).oneMinus()).mul(n.y.oneMinus())
 const grime=texture(textures[7],vec2(along.mul(.341).add(deck.mul(cross).mul(.091)),cross.mul(.047).sub(deck.mul(along).mul(.096)))).r
 const orm=texture(textures[9],coord)
 mat.colorNode=mat.colorNode.mul(grime.mul(.39).add(.794)).mul(seam.mul(.28).oneMinus())
 mat.roughnessNode=orm.g.mul(.54).add(.45).sub(n.y.mul(.107)).clamp(.42,.9)
 mat.metalnessNode=orm.b.mul(.23).add(.068)
 return mat
}

export function buildRange(scene,range,{textures,lite=false}={}){
 const yard=new T.Group()
 yard.name='Practice deck';yard.position.set(line.x,line.y,line.z)
 scene.add(yard)
 const parts=[],steel=0x394953,edge=0x202d35,amber=0xf4a331,paint=0xe3e0d0
 const slab=(x,y,z,w,h,d,color,angle=0)=>parts.push({x,y,z,w,h,d,color,angle})
 const face=(x,y,z,w,h,material)=>{
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material)
  mesh.position.set(x,y,z);yard.add(mesh)
  return mesh
 }
 for(const b of installDeck()){
  const color=b.tag==='deck'?0x737b7d:b.tag==='baffle'?steel:edge
  slab(b.x-line.x,b.y-line.y,b.z-line.z,b.w,b.h,b.d,color)
 }
 // The firing line, stance marks and ends of each five-metre stripe.
 for(let i=-7;i<=7;i++){
  slab(i*2,.008,0,.075,.005,.62,paint)
 }
 for(let i=-5;i<=45;i+=5){
  if(i===0)slab(0,.005,0,29,.005,.19,amber)
  for(const s of [-1,1])slab(13.8*s,.01,-i,1.4,.006,.13,amber)
 }
 // A leaned eye can be only 15.8 cm from the actual baffle. Stamp the
 // flanges and edging within 3 cm of its face, leaving the near plane
 // behind the inside lip even at 32:9. Raised ribs previously reached
 // 17–43 cm into the playable volume and covered the whole image.
 for(const s of [-1,1]){
  slab(s*1.1,.009,0,.045,.006,4.4,paint)
  for(let i=-6;i<=47;i+=2){
   slab((sideWall-.005)*s,2.5,-i,.014,5.12,.105,edge)
   if(i%10===0)slab((sideWall-.012)*s,3.5,-i,.02,2.15,.19,amber)
  }
  for(let i=-14;i<=14;i+=2)slab(i,2.5,-20+(endWall-.005)*s,.1,5.12,.014,edge)
  for(const y of [.4,4.7]){
   slab((sideWall-.012)*s,y,-20,.02,.2,55,edge)
   slab(0,y,-20+(endWall-.012)*s,29,.2,.02,edge)
  }
  slab((sideWall-.015)*s,1.36,-20,.026,.12,55,amber)
  slab(0,1.36,-20+(endWall-.015)*s,29,.12,.026,amber)
 }
 for(let i=-22;i<=22;i++){
  if(Math.abs(i)<4)continue
  slab(i*.54,.012,.41,.26,.005,.46,amber,-.41)
 }
 const title=sign(2048,256,c=>{
  c.fillStyle=orange;c.fillRect(0,0,2048,12);c.fillRect(0,244,2048,12)
  c.fillStyle=ivory;c.font='900 150px Arial';c.fillText('07    /    FIRING RANGE',1024,132)
 })
 // The rear wall is clear of range markers. The previous far-wall sign
 // sat directly underneath the distant target's range and health bar.
 face(0,3.42,-20+endWall-.028,10.4,1.3,title).rotation.y=Math.PI
 face(paper.x,paper.y,-paper.distance+.003,paper.size,paper.size,sign(1024,1024,board))
 // The target face holds a full belt of impacts, independent of the pooled
 // short-lived effects used on ordinary walls. One marker per pellet.
 const dots=new T.InstancedMesh(new T.CircleGeometry(.031,14),new T.MeshBasicMaterial({color:0x321519}),160)
 dots.name='Paper impacts';dots.count=0;dots.frustumCulled=false;yard.add(dots)
 const matrix=new T.Matrix4()
 let next=0
 function mark(hit){
  if(hit.tag!=='paper'||hit.normal[2]!==1)return
  dots.setMatrixAt(next,matrix.makeTranslation(hit.to[0]-line.x,hit.to[1]-line.y,-paper.distance+.008))
  next=(next+1)%dots.instanceMatrix.count
  dots.count=Math.min(dots.count+1,dots.instanceMatrix.count);dots.instanceMatrix.needsUpdate=true
 }
 const labels=range.targets.map(q=>{
  const w=.83+.049*q.distance,h=w*.32
  const label=face(0,2.08+h*.52,-q.distance,w,h,sign(512,164,c=>{
   c.fillStyle=orange;c.fillRect(0,0,16,164)
   c.font='bold 104px monospace';c.fillStyle=ivory
   c.fillText((q.span?'↔ ':'')+String(q.distance).padStart(2,'0')+' M',260,81)
  }))
  const gauge=color=>{
   const bar=face(0,0,.006,w,.038,new T.MeshBasicMaterial({color}))
   label.add(bar);return bar
  }
  const health=gauge(0xffb333),shield=gauge(0x68d5fa)
  const length=(q.span||0)*2+1.2
  slab(q.offset,.016,-q.distance,length,.016,.78,edge)
  slab(q.offset,.032,-q.distance+.35,length,.012,.052,q.span?0x67c6d6:amber)
  return ()=>{
   label.position.x=q.x-line.x
   label.visible=!!q.hp
   health.scale.x=q.hp/100;health.position.set((health.scale.x-1)*w/2,-h/2,.006)
   shield.visible=q.armor>0;shield.scale.x=q.armor/armorCap;shield.position.set((shield.scale.x-1)*w/2,-h/2+.046,.006)
  }
 })
 const panels=new T.InstancedMesh(new T.BoxGeometry(),deckFinish(textures,lite),parts.length)
 const transform=new T.Object3D()
 parts.forEach(({x,y,z,w,h,d,color,angle},i)=>{
  transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.y=angle
  transform.updateMatrix()
  panels.setMatrixAt(i,transform.matrix);panels.setColorAt(i,new T.Color(color))
 })
 panels.castShadow=panels.receiveShadow=true
 yard.add(panels)
 return {
  update(){for(const sync of labels)sync()},
  shot(m){mark(m);m.extra?.forEach(mark)},
  clear(){next=dots.count=0}
 }
}
