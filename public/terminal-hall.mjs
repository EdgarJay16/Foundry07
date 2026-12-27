import * as T from 'three/webgpu'

// Folded-glass train shed. All three spans spring from the same cornice.
// The opaque frit lets the directional light in through the glazing, while
// the ribs and interior balconies occlude it in the regular shadow pass.
export function hall(scene,{box,link,tank,instance,V,steel,concrete,glow,drum,cube,lite,bulbs,signs}){
 const ink=0x193343,slate=0x344e59,bronze=0xa66d36,gold=0xe6a755,ivory=0xe2d9c1
 const tau=Math.PI*2,up=V(0,1,0)
 const girder=(a,b,d,c)=>link(a,b,d,c,steel,cube)
 const p=[],u=[],indices=[],colors=[]
 function quad(a,b,z,end,c,fade){
  const n=p.length/3
  for(const [q,point] of [a,b].entries())for(const [r,Z] of [z,end].entries()){
   p.push(point[0],point[1],Z);u.push(q,r)
   const col=new T.Color(c).multiplyScalar(fade*(r?.94:1.04))
   colors.push(col.r,col.g,col.b)
  }
  indices.push(n,n+1,n+3,n,n+3,n+2)
 }
 // One procedural pane, shared by over a thousand pieces of glass. The
 // rectangular net filters to a smooth tint at distance via mipmapping.
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256
 const g=canvas.getContext('2d')
 g.fillStyle='#edf4ff';g.fillRect(0,0,128,256)
 for(let i=0;i<8;i++)for(let j=0;j<18;j++){
  const opacity=.012+.04*Math.abs(Math.sin(i*231+j*89.17))
  g.fillStyle='rgba(21,54,83,'+opacity+')';g.fillRect(i*16,j*14,16,14)
 }
 for(const [w,c] of [[9,'#304b623a'],[2,'#2b4354']]){
  g.strokeStyle=c;g.lineWidth=w;g.strokeRect(0,0,128,256)
 }
 g.fillStyle='#3e5667'
 for(let j=1;j<=3;j++)g.fillRect(0,64*j-1,128,2)
 g.fillRect(63,0,2,256)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=lite?2:4
 const spans=[[-88,-54,3.21],[-54,-30,5.23],[-30,30,12.4],[30,54,5.23],[54,88,3.21]]
 for(const [left,right,rise] of spans){
  const centre=(left+right)*.5,radius=(right-left)*.5
  const n=radius>23?26:12
  function at(k,z,offset=0){
   const a=Math.PI*k/n
   return [centre-(radius+offset)*Math.cos(a),16.6+(rise+offset)*Math.sin(a),z]
  }
  for(let j=0;j<=12;j++){
   const z=(j-6)*11.33
   for(let k=0;k<n;k++){
    const a=at(k,z),b=at(k+1,z)
    if(j<12){
     const daylight=.71+.31*Math.sin((k+.5)*Math.PI/n)
     const streak=radius<19?((k+1)%5<2):((k+2)%8<3)
     const tone=streak?0x66818c:(k<n/2?0xffe3b8:0xcde9fb)
     quad(a,b,z,z+11.33,tone,daylight*(streak?.63:radius>20?1.76:.88))
    }
    if(lite&&j%2)continue
    girder(a,b,.27,ink)
    if(radius>20){
     girder(at(k,z,-1.09),at(k+1,z,-1.09),.186,slate)
     girder(at(k,z,k%2?-1.09:0),at(k+1,z,k%2?0:-1.09),.11,bronze)
    }
   }
   if(j===0||j===12){
    // End glazing closes against the gable. The warm stone wall behind
    // it seals the entire roof, even with the camera against the edge.
    const Z=Math.sign(z)*67.52
    for(let k=0;k<n;k++){
     const a=at(k,Z),b=at(k+1,Z),x=(a[0]+b[0])*.5
     const h=Math.max(.09,Math.max(a[1],b[1])-16.6)
     box(x,16.6+h/2,Z,Math.abs(a[0]-b[0])-.03,h,.08,0x62818a,glow)
     box(a[0],16.6+h/2,Z-.118*Math.sign(z),.091,h,.144,ink)
     for(let r=2;r<h;r+=2)box(x,16.6+r,Z-.08*Math.sign(z),Math.abs(b[0]-a[0]),.13,.16,ink)
    }
   }
  }
  for(let k=0;k<n;k+=2){
   const [x,y]=at(k,0)
   box(x,y-.12,0,.14,.2,135.34,ink)
   if(k%4===0)box(x,y-.235,0,.046,.034,135.34,gold)
  }
 }
 const skin=new T.BufferGeometry()
 for(const [key,data,dim] of [['position',p,3],['uv',u,2],['color',colors,3]])skin.setAttribute(key,new T.Float32BufferAttribute(data,dim))
 skin.setIndex(indices);skin.computeVertexNormals()
 scene.add(new T.Mesh(skin,new T.MeshBasicMaterial({map,side:T.DoubleSide,vertexColors:true})))
 // Every freestanding column ends in a crosshead carrying the glazed
 // roof. Deep tie rods pass well above both the bridge and the dial.
 for(const s of [-1,1]){
  for(const [x,z] of [[10,13],[12,44]]){
   box(0,16.69,z*s,60,.52,.6,ink)
   box(0,16.38,z*s,60,.096,.61,bronze)
   for(const d of [-1,1]){
    girder([x*d,16.81,z*s],[0,19.62,z*s],.32,slate)
    girder([x*d,16.81,z*s],[30*d,18.55,z*s],.32,slate)
    for(const j of [0,1]){
     const X=d*(x+8*j)
     const Y=16.62+12.4*Math.sqrt(1-(X/30)**2)
     link([X,16.66,z*s],[X,Y,z*s],.166,bronze)
    }
    for(const side of [-1,1])girder([x*d,14.36,z*s],[x*d+side*2.32,16.48,z*s],.24,bronze)
   }
  }
  for(const t of [-1,1])for(const [x,z] of [[43,18],[49,41.5]]){
   const X=x*t,Z=z*s
   box(42*t,16.69,Z,24,.52,.59,ink)
   link([X,16.66,Z],[X,16.62+5.23*Math.sqrt(1-((x-42)/12)**2),Z],.24,bronze)
   for(const d of [-1,1])girder([X,14.36,Z],[X+d*2.32,16.48,Z],.29,bronze)
  }
 }
 for(const s of [-1,1]){
  // High window ribbons trace the curve of the great hall.
  for(const x of [30,54,87]){
   box(s*x,16.35,0,.94,.66,135.36,ink)
   box(s*x,16.02,0,.97,.11,135.4,bronze)
   box(s*x,15.91,0,.56,.11,135.4,0xffbd51,glow)
   for(let i=-5;i<=5;i++){
    const z=i*11.33
    const X=s*x
    girder([X,16.05,z],[X-s*2.12,18.9,z],.24,bronze)
    if(x!==30)continue
    // A pendant over each platform and a smaller lamp over the aisle.
    for(const j of [-1,1]){
     const X=s*(30+j*6),y=j>0?10.6:13.6
     link([X,y,z],[X,j>0?21.14:24.04,z],.076,ink)
     box(X,y,z,3.6,.29,.83,slate)
     box(X,y-.19,z,3.36,.107,.65,0xffdfa4,glow)
     bulbs.push([X,y-.28,z,0x9d5a23,4.3])
    }
   }
  }
  for(let i=-4;i<=4;i++){
   const x=i*9.66
   box(x,10.46,s*67.61,9.55,8.1,.19,0x628598,glow)
   box(x,10.46,s*67.41,.21,8.1,.23,ink)
   box(x,10.46,s*67.36,9.55,.22,.21,ink)
   box(x,14.69,s*67.44,9.65,.46,.69,bronze)
  }
  // Destination band under the clock and the mirrored gables.
  box(0,13.54,66.88*s,16,4,1,ink)
  signs.face(s>0?14:13,0,13.54,s*66.36,15.6,3.74,0,-s)
 }
 // Four dials suspended over the clock rose. The hands show 08:17,
 // a few minutes before the first delayed departure on the boards.
 tank(0,23.47,0,.48,11.36,bronze)
 for(const s of [-1,1])for(const j of [-1,1]){
  girder([s*2.84,15.96,j*2.84],[s*4.71,28.96,j*4.71],.121,ink)
  girder([s*2.94,15.96,j*2.94],[0,17.73,0],.319,bronze)
 }
 tank(0,17,0,2.24,2.23,ink)
 for(const h of [16.05,16.35,17.9])tank(0,h,0,2.74,.24,gold)
 box(0,12.52,0,5.99,6.55,5.99,ink)
 for(const h of [9.23,15.81]){
  box(0,h,0,6.44,.34,6.44,bronze)
  box(0,h-.17,0,6.6,.092,6.6,gold)
 }
 for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const point=(x,y,d)=>[x*nz+nx*d,12.52+y,-x*nx+nz*d]
  const dial=(a,r,d)=>point(Math.sin(a)*r,Math.cos(a)*r,d)
  const spin=new T.Quaternion().setFromUnitVectors(up,V(nx,0,nz))
  for(const [d,r,c,m] of [[3.02,5.92,bronze,steel],[3.19,5.67,gold,steel],[3.31,5.48,ink,steel],[3.42,5.22,0xd3be88,glow],[3.67,.33,ink,steel]]){
   instance(drum,m,...point(0,0,d),r,.155,r,c,spin)
  }
  for(let i=0;i<60;i++){
   if(lite&&i%5)continue
   const a=i*tau/60
   girder(dial(a,i%5?2.28:1.93,3.552),dial(a,2.45,3.552),i%5?.044:.154,ink)
  }
  const min=tau*17/60,hour=tau*(8+17/60)/12
  girder(dial(hour,-.21,3.58),dial(hour,1.69,3.58),.19,ink)
  girder(dial(min,-.34,3.64),dial(min,2.23,3.64),.126,ink)
  girder(dial(2.23,-.46,3.71),dial(2.23,2.04,3.71),.048,0xb5381e)
  for(const a of [-1,1]){
   box(...point(a*2.82,0,3.065),.17,6.19,.17,bronze)
   for(const s of [-1,1])girder(point(1.79*a,2.88*s,3.17),point(2.69*a,1.97*s,3.17),.112,gold)
  }
  signs.face(23,nx*3.114,8.23,nz*3.114,6.04,1.42,nx,nz)
 }
 box(0,8.23,0,6.19,1.63,6.19,ink)
 box(0,7.36,0,6.26,.16,6.26,gold)
 box(0,7.23,0,5.91,.13,5.91,ink)
 for(const s of [-1,1]){
  box(s*2.57,7.12,0,.136,.12,5.31,0xeeb777,glow)
  box(0,7.12,s*2.57,5.04,.12,.136,0xeeb777,glow)
  for(const t of [-1,1])bulbs.push([s*2.42,7.06,t*2.42,0x74380e,2.87])
 }
 for(const [h,r,c] of [[7.11,4.72,bronze],[6.97,4.39,ink],[6.85,3.51,bronze],[6.72,2.91,ink]])tank(0,h,0,r,.13,c)
 for(let j=0;j<16;j++){
  const a=tau*j/16,x=Math.sin(a),z=Math.cos(a)
  girder([x*.59,6.54,z*.59],[x*2.58,7.1,z*2.58],.08,gold)
 }
 instance(drum,glow,0,6.54,0,1.29,.13,1.29,0xc29b76)
}
