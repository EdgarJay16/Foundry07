import * as T from 'three/webgpu'
import {rng} from './world.mjs'

// Seeded fir silhouettes at the far side of the midway. Crossed foliage
// cards keep all the uneven branch tips without submitting individual twigs.
export function timberline(scene,width,depth,lite){
 const random=rng(229501)
 const c=document.createElement('canvas')
 c.width=1024;c.height=512
 const g=c.getContext('2d')
 function brush(a,b,x,y,w,color){
  g.strokeStyle=color;g.lineWidth=w;g.beginPath()
  g.moveTo(a,b);g.lineTo(x,y);g.stroke()
 }
 for(let tile=0;tile<4;tile++){
  const mid=tile*256+128
  const curve=(random()-.5)*17
  g.save();g.beginPath();g.rect(tile*256+6,0,244,512);g.clip()
  for(let j=0;j<89;j++){
   const f=j/88,y=450-f*440,x=mid+f*f*curve
   brush(mid,507,x,y,1.65+7*(1-f),'#192637')
   const w=(3+103*(1-f)**.82)*(.42+random()*.8)
   const side=j%2?1:-1
   const end=y+w*(.05+random()*.37)
   const tint=['#254553','#2c4658','#22313e','#263544'][j%4]
   brush(x,y,x+w*side,end,2.8,tint)
   for(let k=0;k<21;k++){
    const t=k/21,a=x+w*t*side,b=y+(end-y)*t
    const spread=(8+25*random())*(1-.57*t)*(1-f*.83)
    brush(a,b,a+side*spread*.44,b+spread,2.2+random()*3,tint)
    brush(a,b,a+side*spread*.62,b-spread*.46,2.2,tint)
   }
  }
  g.restore()
 }
 const leaf=new T.CanvasTexture(c);leaf.colorSpace=T.SRGBColorSpace
 const geometry=new T.BufferGeometry(),p=[],uv=[],idx=[],color=[]
 for(let j=0;j<(lite?212:465);j++){
  const a=j*2.39996,r=87+random()*14,h=5+random()**1.4*11,x=r*Math.cos(a),z=r*Math.sin(a)
  if(Math.abs(x)<width+2&&Math.abs(z)<depth+2)continue
  const tint=.32+random()*.6
  for(const angle of [a-.53,a+.53]){
   const l=p.length/3
   for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
    const offset=(u-.5)*h*.61
    p.push(x+offset*Math.sin(angle),-.46+v*h,z-offset*Math.cos(angle))
    uv.push(((j%4)+u)/4,v)
    const shade=tint*(v?.74:.25)
    color.push(shade,shade,shade)
   }
   idx.push(l,l+1,l+2,l,l+2,l+3)
  }
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
 geometry.setIndex(idx);geometry.computeVertexNormals()
 scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map:leaf,side:T.DoubleSide,vertexColors:true,alphaTest:.34})))
}
