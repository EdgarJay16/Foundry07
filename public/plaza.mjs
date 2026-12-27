// A single ground surface per district. Bake contact shadows, markings and
// bounced fixture light into two modest canvases at entry. The shader keeps
// the roughness and aggregate at metre scale independently of the atlas.
import * as T from 'three/webgpu'
import {parkPaving,seal} from './park-paving.mjs'
import {float,vec2,positionWorld,texture,mix,normalMap,smoothstep,fwidth,length} from 'three/tsl'

export function plaza(scene,{coop,width:W,depth:D,points,blocks,textures,lite,random}){
 const tau=2*Math.PI
 function plate(size){
  const c=document.createElement('canvas')
  c.width=size;c.height=Math.round(size*D/W)
  const ctx=c.getContext('2d',{alpha:false}),res=size/(2*W)
  ctx.scale(res,res);ctx.translate(W,D)
  ctx.fillStyle='#000';ctx.fillRect(-W,-D,W*2,D*2)
  return ctx
 }
 const g=plate(lite?1024:2048),light=plate(512)
 const chalk='#dfdfc5',paint='#e3a14c'
 function box(x,z,w,d,col){
  g.fillStyle=col;g.fillRect(x-w/2,z-d/2,w,d)
 }
 function circle(x,z,r,width,col,start=0,end=tau){
  g.beginPath();g.arc(x,z,r,start,end);g.strokeStyle=col;g.lineWidth=width;g.stroke()
 }
 function pool(x,z,w,h,rgb){
  light.save()
  light.globalCompositeOperation='lighter'
  light.translate(x,z);light.scale(w,h)
  const wash=light.createRadialGradient(0,0,0,0,0,1)
  for(const [p,o] of [[0,.92],[.26,.63],[.56,.24],[1,0]])wash.addColorStop(p,'rgba('+rgb+','+o+')')
  light.fillStyle=wash;light.fillRect(-1,-1,2,2);light.restore()
 }
 const amber='255,129,50',mint='56,169,180'
 if(coop){
  box(0,0,W*2,D*2,'#57585c')
  for(let x=-W;x<W;x+=4)for(let z=-D;z<D;z+=4){
   const value=154+Math.floor(random()*23)
   box(x+2,z+2,3.95,3.95,'rgb('+value+','+(value+2)+','+(value-2)+')')
  }
  // Drain runs interrupt the concrete. At distance these filter into
  // a dark flush line, not thousands of receding coplanar bars.
  for(const s of [-1,1]){
   for(const side of [-1,1]){
    box(27*s+side*.23,0,.083,D*2,'#ceb383')
    box(0,23*s+side*.3,W*2,.084,'#cfccc3')
   }
   box(s*27,0,.32,D*2,'#373c40')
   for(let i=-D;i<D;i+=.18)box(s*27,i,.32,.073,'#839394')
   for(let i=-10;i<=10;i++)box(i*6,s*23,3.35,.16,paint)
   for(let i=-9;i<=9;i+=2){
    box(7*s,i*6,.14,7,paint)
    box(54*s,i*6,.19,3.2,chalk)
   }
   for(let j=-1;j<=1;j+=2){
    box(13*s,17.76*j,10,.22,paint)
    for(let i=-4;i<=4;i++){
     g.save();g.translate(13*s+i,17.38*j);g.rotate(-s*j*.61)
     box(0,0,.49,.76,paint);g.restore()
    }
    pool(s*13,j*18,6,4,amber)
    pool(s*23,j*7,5,7,mint)
   }
  }
 }else{
  // Staggered pavers, bands of coloured terrazzo and inlaid brass.
  box(0,0,W*2,D*2,'#4d4657')
  for(let i=-D;i<D;i++)for(let j=-W-2;j<W;j+=2){
   const v=153+Math.floor(random()*24)
   box(j+1+(i&1),i+.5,1.95,.95,'rgb('+(v+11)+','+(v+2)+','+(v+4)+')')
  }
  parkPaving(g,W,D,box,circle,random)
 }
 for(const [i,[x,z]] of points.entries()){
  g.save();g.translate(x,z)
  g.globalAlpha=.8
  if(coop){
   circle(0,0,5.7,.17,chalk)
   for(let k=0;k<28;k++)circle(0,0,6,.36,k%2?paint:'#313a40',k*tau/28,(k+1)*tau/28)
   box(0,0,2.82,1.84,'#34535b')
   g.font='900 1.43px Arial';g.textAlign='center';g.fillStyle=chalk;g.fillText('0'+(i+1),0,.5)
  }else{
   seal(i,g,circle)
  }
  g.restore()
  for(let j=0;j<24;j++){
   const a=tau*j/24
   circle(x,z,coop?6.46:5.05,.23,chalk,a-.021,a+.021)
  }
 }
 // Penumbra follows the true collider outlines, including on low settings.
 for(const {x,z,w,d,lo,h,tag} of blocks){
  if(lo>.05||tag==='step')continue
  for(let j=10;j>=0;j--){
   const n=.009*j*j*Math.min(1,h*.46)+.035
   box(x,z,w+2*n,d+2*n,'rgba(12,16,23,'+(.127-j*.011)+')')
  }
  if(!coop&&['stall','cargo','relay'].includes(tag)){
   for(const s of [-1,1]){
    pool(x,z+s*(d/2+.51),w*.73,4.27,amber)
    pool(x+s*(w/2+.45),z,4.3,d*.62,s<0?'211,80,77':mint)
   }
  }
  if(!coop&&tag==='mast')pool(x,z,4.35,4.35,amber)
 }
 if(!coop)for(const {x,z,tag} of blocks){
  if(tag!=='pavilion')continue
  for(const j of [-1,0,1])pool(x+4*j,z,3.2,2.37,x<0&&z>0?mint:amber)
 }
 const make=ctx=>{
  const m=new T.CanvasTexture(ctx.canvas)
  m.colorSpace=T.SRGBColorSpace;m.anisotropy=lite?2:6
  return m
 }
 const slab=new T.MeshStandardNodeMaterial({map:make(g),emissiveMap:make(light)})
 const uv=positionWorld.xz.mul(vec2(.248,-.248))
 const scuff=texture(textures[4],uv.mul(.19)).r
 const stone=texture(textures[4],uv),orm=texture(textures[6],uv)
 const fixture=texture(slab.emissiveMap).rgb
 const fade=smoothstep(.022,.19,length(fwidth(positionWorld.xz)))
 let wet=smoothstep(.29,.67,orm.g.oneMinus().mul(.64).add(scuff.mul(.85)))
 let rough=orm.g.clamp(.44,.79),joint=float(0)
 if(!coop){
  // Separate asphalt, glazed tiles, polished stone and brick with physical
  // roughness. Keep the axis promenade and compass clear of quadrant seams.
  const x=positionWorld.x,z=positionWorld.z
  const block=smoothstep(4.03,4.4,x.abs().min(z.abs())).mul(smoothstep(13.5,14.2,length(positionWorld.xz)))
  const east=smoothstep(-1,1,x),south=smoothstep(-1,1,z)
  const rubber=block.mul(east.oneMinus()).mul(south)
  const glaze=block.mul(east).mul(south.mul(.35).oneMinus())
  rough=rough.add(rubber.mul(.16)).sub(glaze.mul(.105))
  wet=wet.mul(float(1).sub(rubber.mul(.68))).add(glaze.mul(.091)).min(1)
  if(!lite){
   // Fine joints below the atlas texel scale. Match the orientation and
   // offsets of the tiles in park-paving. Suppress grazing-angle shimmer.
   const X=x.abs(),Z=z.abs()
   const grout=(a,b,w,d)=>{
    const cell=vec2(a.div(w),b.div(d)).fract().sub(.5).abs().mul(vec2(w,d))
    const dist=cell.x.min(cell.y)
    const filter=length(fwidth(positionWorld.xz)).mul(.45)
    return smoothstep(.003,filter.add(.014),dist).oneMinus()
   }
   const fired=grout(X.sub(4),Z.sub(4),1.4,.7)
   const marble=grout(X,Z,2,2)
   const mint=grout(X.add(Z).sub(60),Z.sub(X).add(6),2.80014,2.80014)
   const north=mix(fired,marble,east)
   joint=mix(north,east.mul(mint),south).mul(block).mul(fade.oneMinus())
   wet=wet.mul(joint.mul(.87).oneMinus())
   rough=rough.add(joint.mul(.16)).min(.94)
  }
 }
 const pattern=texture(slab.map).rgb
 slab.colorNode=pattern.mul(joint.mul(.38).oneMinus()).mul(stone.rgb.mul(2.7).add(.36)).mul(scuff.add(.84)).mul(wet.mul(.19).oneMinus())
 slab.aoNode=smoothstep(.001,.18,pattern.r).mul(.39).add(.61)
 slab.roughnessNode=mix(rough,fade.mul(.21).add(coop?.224:.25),wet)
 if(!lite)slab.normalNode=normalMap(texture(textures[5],uv),vec2(mix(.43,.095,wet).mul(fade.mul(.86).oneMinus())))
 slab.emissiveNode=fixture.mul(stone.r.add(.063)).mul(wet.add(.65)).mul(coop?1:2.15)
 if(!coop)slab.emissiveNode=slab.emissiveNode.add(pattern.mul(stone.r).mul(.42))
 const plane=new T.Mesh(new T.PlaneGeometry(W*2,D*2),slab)
 plane.rotation.x=-Math.PI/2;plane.receiveShadow=!lite;scene.add(plane)
}
