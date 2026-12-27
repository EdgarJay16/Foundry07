// Original classroom finishes and printed work. All raster content is
// generated locally; neither a font file nor an image is fetched from a CDN.
import * as T from 'three/webgpu'
import {cameraPosition,positionWorld,vec3,smoothstep,float,fract,texture,uv} from 'three/tsl'
import {societies,departments} from './campus.mjs'
const pi=Math.PI,tau=2*pi
export function random(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
const byte=x=>Math.max(0,Math.min(255,Math.round(x)))
function data(pixels,w,h,level,repeat=true){
 const t=new T.DataTexture(pixels,w,h,T.RGBAFormat)
 t.wrapS=t.wrapT=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
 t.anisotropy=[2,4,8,12][level]||4;t.needsUpdate=true
 return t
}
function surface(kind,level){
 const stone=kind==='stone',oak=kind==='oak',N=level===0?256:512
 const rng=random(stone?1305:oak?3091:8117)
 const albedo=new Uint8Array(N*N*4),normal=new Uint8Array(albedo.length),orm=new Uint8Array(albedo.length),relief=new Float32Array(N*N)
 const warp=new Float32Array(N)
 for(let j=0;j<N;j++){
  const a=tau*j/N
  warp[j]=Math.sin(3*a)*.68+Math.sin(8*a)*.27+.075*Math.sin(27*a)
 }
 const fiber=new Float32Array(N),fleck=new Float32Array(N*N)
 if(oak){
  // Periodic axial fibres. Neighbouring bands have different widths and
  // densities and split around the pin knots of the veneer.
  for(let j=0;j<N;j++)fiber[j]=rng()-.5
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const ix=(i+.5)/N*25,jx=Math.floor(ix),w=ix-jx
   const k=j*25
   const value=h=>Math.sin((k+h)*260.1)*.73+Math.sin((k+h)*138.3)*.24
   fleck[j*N+i]=value(jx)*(1-w)+value((jx+1)%25)*w
  }
 }
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const u=i/N,v=j/N,k=i+j*N,l=k*4,r=rng()-.5
  const broad=warp[i]*warp[(j*3)%N],fine=warp[(i*11)%N]*warp[(j*7)%N]
  let c=236+4*broad+3*fine+r*10,t=0,h=r*.038,R=196
  if(oak){
   const dx=(u-.322)*5.4,dz=(v-.327)*19
   const knot=Math.exp(-(dx*dx+dz*dz))
   const drift=.0018*warp[i]+.0015*warp[(i*2)%N]*warp[(j*3)%N]-.047*dz*knot
   const f=v+drift+1,s=Math.floor(f*N)%N
   const flame=warp[s]*.61+warp[(s*2)%N]*.39
   const split=Math.sin(tau*13*f+flame*2.34+warp[i]*.36)
   const grain=(.5+.5*split)**5,thin=warp[(s*9)%N],pore=fiber[s]+fleck[s*N+i]*.7
   const seam=Math.max(0,-pore-.61)
   c=237-9*grain+4*thin-6*flame+12*pore-39*seam+10*r-32*knot
   h=.011*grain+.034*pore-.089*seam+r*.037;R=136+14*grain+r*23+44*seam;t=grain*6+knot*7
  }else if(stone){
   const U=u*4%1,V=v*4%1,d=Math.min(U,1-U,V,1-V)
   const seam=Math.max(0,1-d/.0128)
   // Ground glass and washed marble chips in a honed terrazzo binder.
   const slab=warp[Math.floor(u*4)*N/4]*warp[Math.floor(v*4)*N/4]
   const wear=warp[(i+2*j)%N]*.44+warp[(3*i+2*j)%N]*.17
   c=225+7*broad+6*fine+18*r+5*slab+5*wear-68*seam
   h+=.02*broad-.37*seam
   R=114+r*24+77*seam+22*wear+13*slab
   t=slab*8-5*wear
  }else{
   c+=2*warp[(j*4)%N]+6*warp[i]*warp[j]-(r>.46?32:0)+2*r
   h+=r*.14-fine*.019;R=190+40*r
  }
  albedo.set([byte(c+t*.2),byte(c-t*.44),byte(c-t),255],l)
  orm.set([255,byte(R),0,255],l)
  relief[k]=h
 }
 if(stone)for(let n=0;n<6100;n++){
  const x=rng()*N,y=rng()*N,r=(.55+rng()**3*2.15)*N/512
  const chip=129+126*rng(),warm=rng()-.4
  for(let j=Math.floor(y-r);j<=y+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++){
   if((i-x)**2+1.8*(j-y)**2>r*r*(.64+.6*rng()))continue
   const k=(i+N)%N+N*((j+N)%N)
   albedo.set([byte(chip+warm*27),byte(chip+warm*14),byte(chip-warm*6),255],k*4)
   relief[k]+=.028;orm[k*4+1]=byte(102+40*warm)
  }
 }
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const k=i+j*N
  const x=relief[(i+N-1)%N+j*N]-relief[(i+1)%N+j*N]
  const y=relief[i+((j+N-1)%N)*N]-relief[i+((j+1)%N)*N]
  const d=127/Math.sqrt(1+x*x+y*y)
  normal.set([byte(128+x*d),byte(128+y*d),byte(128+d),255],k*4)
 }
 const map=data(albedo,N,N,level)
 map.colorSpace=T.SRGBColorSpace
 const mat=new T.MeshStandardNodeMaterial({map,vertexColors:true,roughness:1,metalness:oak?.032:stone?.025:.074,
  normalMap:data(normal,N,N,level),roughnessMap:data(orm,N,N,level)})
 mat.normalScale.setScalar(oak?.68:stone?.82:.53)
 return mat
}
// A separate UV set gives each storey its own ambient-contact field.
// Project chair feet, low cabinets and broad penumbras under table tops.
function contactField(plan,level){
 const k=[9,12,15,17][level]||12,W=52*k,H=22*k
 const p=new Uint8Array(W*H*4*4);p.fill(255)
 for(const b of plan.parts){
  const y=b.y-b.h/2,F=Math.round(y/4)
  if(F<0||F>3||Math.abs(y-F*4)>.012||b.kind==='floor'||b.tag==='glass')continue
  const stamp=(x,z,w,d,blur,strength)=>{
   const X=(x+26)*k,Z=(z+11)*k,l=X-w*k/2,r=X+w*k/2,n=Z-d*k/2,s=Z+d*k/2
   const R=blur*k
   for(let j=Math.max(0,Math.floor(n-R));j<Math.min(H,s+R);j++){
    const a=Math.max(0,n-j,j-s)
    for(let i=Math.max(0,Math.floor(l-R));i<Math.min(W,r+R);i++){
     const t=Math.max(0,l-i,i-r),u=Math.max(0,1-(t*t+a*a)/(R*R)),idx=4*(i+(j+F*H)*W)
     p[idx]=p[idx+1]=p[idx+2]=Math.round(p[idx]*(1-strength*u*u))
    }
   }
  }
  const legs=['officeDesk','officeChair','paletteTable','stillLife','stool','easel'].includes(b.kind)
  stamp(b.x+.055,b.z-.112,b.w,b.d,.58,b.tag==='wall'?.44:legs?.22:.27)
  if(b.kind==='desks'){
   for(const s of [-1,1])for(const t of [-1,1]){
    stamp(b.x-.276+.215*t,b.z+s*.627,.045,.045,.134,.61)
    for(const a of [-1,1])stamp(b.x+.301+.174*t,b.z+.355*s+.181*a,.033,.033,.121,.57)
   }
  }else if(legs){
   if(b.kind==='officeChair'||b.kind==='stool')stamp(b.x,b.z,.34,.33,.212,.4)
   else for(const s of [-1,1])for(const u of [-1,1]){
    stamp(b.x+s*(b.w/2-.078),b.z+u*(b.d/2-.078),.08,.08,.174,.64)
   }
  }else stamp(b.x,b.z,b.w,b.d,.169,.56)
 }
 // Indirect sky falls off into deep classrooms and into the lower
 // galleries. Leave the directional sun and its cascades independent.
 for(let f=0;f<4;f++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const x=i/k-26,z=j/k-11
  const w=Math.max(0,(Math.abs(z)-1)*.1)
  const lantern=Math.max(0,1-((z+5.8)/6)**2-Math.max(0,Math.abs(x)-6)**2/12)
  const across=z>1?3.33:4
  const dx=x-across*Math.round(x/across),dz=z>1?Math.min(Math.abs(z-3.1),Math.abs(z-5.67),Math.abs(z-8.57)):Math.min(Math.abs(z+1.423),Math.abs(z+9.46))
  const pools=Math.max(0,1-.211*dx*dx-.316*dz*dz)**2
  const sky=.50+.42*Math.sqrt(w)+lantern*(.123+.036*f)+.134*pools
  const off=4*(i+(j+f*H)*W)
  p[off]=byte(p[off]*Math.min(1,sky))
 }
 const t=data(p,W,H*4,level,false);t.channel=1
 return t
}

// Individual charts let a placed book, keyboard or brush pot occlude
// the actual desktop below it. No transparent layers or extra draw calls.
export function deskOcclusion(level,mat){
 const pitch=level?112:72,cols=16,rows=10,S=pitch*cols
 const field=new Uint8Array(S*rows*pitch*4);field.fill(255)
 const t=data(field,S,rows*pitch,level,false)
 t.channel=1
 mat.aoMap=t;mat.aoMapIntensity=1.12
 let current=0
 return (x,z,w,d)=>{
  const i=++current
  if(i>=rows*cols)throw Error('Too many campus contact charts')
  const a=i%cols*pitch+4,b=Math.floor(i/cols)*pitch+4,u=(pitch-8)/w,v=(pitch-8)/d
  return {
   sx:u/S,sz:v/t.image.height,offsetU:(a+(w/2-x)*u)/S,offsetV:(b+(d/2-z)*v)/t.image.height,
   stamp(X,Z,W,D,angle=0,blur=.045,strength=.72,round=false){
    const c=Math.cos(angle),s=Math.sin(angle),r=.5*Math.hypot(W,D)+blur
    const cx=a+(X-x+w*.5)*u,cz=b+(Z-z+d*.5)*v
    for(let j=Math.max(b,Math.floor(cz-r*v));j<Math.min(b+pitch-8,cz+r*v);j++){
     for(let k=Math.max(a,Math.floor(cx-r*u));k<Math.min(a+pitch-8,cx+r*u);k++){
      const dx=(k+.5-cx)/u,dz=(j+.5-cz)/v
      const ex=Math.max(0,Math.abs(dx*c-dz*s)-W/2),ez=Math.max(0,Math.abs(dx*s+dz*c)-D/2)
      const dist=round?Math.max(0,Math.hypot(dx,dz)-W*.5):Math.hypot(ex,ez)
      const q=Math.max(0,1-dist/blur)
      const n=4*(k+j*S)
      field[n]=byte(field[n]*(1-strength*q*q))
     }
    }
   }
  }
 }
}

const W=3072,H=3072
export const prints={}
function tile(key,x,y,w,h){
 const b=5
 prints[key]={x,y,w,h,u:(x+b)/W,v:1-(y+h-b)/H,du:(w-2*b)/W,dv:(h-2*b)/H}
}
for(let i=0;i<9;i++)tile('class'+i,i%6*512,2304+256*Math.floor(i/6),512,256)
for(let i=0;i<3;i++)tile('studio'+i,1536+i*512,2560,512,256)
for(let i=0;i<8;i++)tile('dept'+i,i*384,2816,384,256)
for(let i=0;i<24;i++)tile('name'+i,i%8*384,Math.floor(i/8)*104,384,104)
for(let i=0;i<3;i++)tile('chalk'+i,1024*i,312,1024,416)
for(let i=0;i<8;i++)tile('painting'+i,384*i,728,384,456)
for(let [j,id] of ['clock','plan','notebook','calendar','monitor','values','exit','palette'].entries())tile(id,j*384,1184,384,360)
for(let i=0;i<3;i++)tile('poster'+i,i*768,1544,768,504)
for(let i=0;i<4;i++)tile('floor'+i,2304+i%2*384,1544+Math.floor(i/2)*252,384,252)
for(let i=0;i<8;i++)tile('cover'+i,192*i,2048,192,256)
tile('keys',1536,2048,744,256)
tile('sleep',2280,2048,396,256)
tile('exam',2676,2048,396,256)
const fonts='"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
function pen(c,color,width,pts,close=false){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath()
 for(let [j,p] of pts.entries())j?c.lineTo(...p):c.moveTo(...p)
 if(close)c.closePath()
 c.stroke()
}
function ellipse(c,x,y,w,h,color,a=0){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,a,0,tau);c.fill()
}
function type(c,text,x,y,size,color,weight=600,font=fonts,align='left'){
 c.fillStyle=color;c.font=weight+' '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillText(text,x,y)
}
function wash(c,x,y,w,h,stops){
 const a=c.createLinearGradient(x,y,x,y+h)
 stops.forEach((s,i)=>a.addColorStop(i/(stops.length-1),s))
 c.fillStyle=a;c.fillRect(x,y,w,h)
}
function grain(c,w,h,random,n,alpha=.22){
 c.save()
 for(let j=0;j<n;j++){
  c.globalAlpha=alpha*random()
  c.fillStyle=j%2?'#fff1d3':'#221e18'
  c.fillRect(random()*w,random()*h,.6+random()*2.4,.5+random()*1.5)
 }
 c.restore()
}
function chalkboard(c,id,rand){
 wash(c,0,0,1024,416,['#24433e','#204942','#1e3f3f'])
 c.save()
 for(let j=0;j<440;j++){
  c.globalAlpha=.009+rand()*.031
  ellipse(c,rand()*1024,rand()*416,44+rand()*92,1+rand()*17,j%4?'#dbebe2':'#071410',-.6+rand()*.75)
 }
 c.restore()
 const ivory='#dee3dd',gold='#e9d998',chalk='"KaiTi", "STKaiti", '+fonts
 const rows=[
  ['函数的单调性','f(x) = x³ − 3x','f′(x) = 3(x² − 1)','令  f′(x) = 0，得 x = ±1','极大值  f(−1) = 2','极小值  f(1) = −2'],
  ['简谐运动','x = A sin(ωt + φ)','T = 2π / ω','v = Aω cos(ωt + φ)','加速度  a = −ω²x','回复力  F = −kx'],
  ['抛物线的切线','y = x²','y′ = 2x','过点 P (1, 1) 的切线','y − 1 = 2(x − 1)','即  y = 2x − 1']
 ][id]
 for(let j=0;j<rows.length;j++){
  c.save();c.translate(49+rand()*6,53+j*57);c.rotate(-.012-rand()*.013)
  type(c,rows[j],0,0,j?31:39,j===0?gold:ivory,400,chalk)
  c.restore()
 }
 pen(c,gold,2.5,[[44,86],[169,81],[341,79]])
 pen(c,'#bcdfd7aa',2,[[511,38],[514,360]])
 const O=[773,221]
 pen(c,ivory,2.4,[[566,221],[976,221],[960,213]])
 pen(c,ivory,2.4,[[773,348],[773,48],[765,64]])
 type(c,id===1?'t':'x',974,244,22,ivory)
 type(c,id===1?'x':'y',789,49,22,ivory)
 const pts=[]
 for(let j=-184;j<=184;j+=2){
  const x=j/(id===1?43:86),v=id===0?x*x*x-3*x:id===1?Math.sin(x):x*x
  pts.push([O[0]+j,O[1]-(id===1?93:id===0?45:34)*v])
 }
 pen(c,gold,3.6,pts)
 c.setLineDash([6,6])
 if(!id)for(let s of [-1,1]){
  pen(c,'#c6dedb',2,[[773+s*86,221],[773+s*86,221+90*s],[773,221+90*s]])
  type(c,s<0?'−1':'1',761+86*s,245,19,ivory)
 }
 if(id===1)for(const y of [128,314])pen(c,ivory,2,[[570,y],[963,y]])
 c.setLineDash([])
 if(id===2)pen(c,'#e4aaa4',3,[[670,336],[956,110]])
 grain(c,1024,416,rand,15500,.29)
}
function landscape(c,r,w=384,h=456,cold=false){
 const mist=cold?['#84a6b5','#dce3cf','#bed1be','#3d6c72']:['#628fa5','#efdbb5','#f2c492','#798789']
 wash(c,0,0,w,h,mist)
 ellipse(c,w*.71,h*.23,h*.082,h*.082,cold?'#f8f7db':'#ffe4ad')
 const palette=cold?['#acc0b3','#859d93','#637e76','#476564','#344b4c']:['#baa69b','#9e938e','#767b7b','#486969','#2d4847']
 for(let j=0;j<5;j++){
  const p=[]
  for(let x=0;x<=w;x+=3){
   const u=x/w,v=.35+j*.081+.08*Math.cos(10*u+j*2)+.054*Math.sin(17*u+5*j)+.018*Math.sin(u*54+5*j)+.009*r()
   p.push([x,v*h])
  }
  c.fillStyle=palette[j];c.beginPath();c.moveTo(0,h*.817)
  for(const q of p)c.lineTo(...q)
  c.lineTo(w,h*.817);c.fill()
  for(let [x,y] of p){
   pen(c,j%2?'#f2f5da2c':'#42596033',r()*4+1,[[x,y],[x+13*r(),y+r()*h*.092]])
   if(j>=2&&r()>.5){
    const height=h*(.015+r()*.048)
    for(let i=0;i<6;i++)ellipse(c,x,y-height+i*height/6,height*.03+i*.038*height,height*.12,palette[j])
   }
  }
 }
 wash(c,0,h*.795,w,h*.205,[cold?'#8dafa4':'#a6a598','#36545a'])
 for(let j=0;j<230;j++)ellipse(c,r()*w,h*(.788+.214*r()),3+r()*h*.1,.25+r()*.87,j%2?'#ffedc8a8':'#274f5078')
 for(let j=0;j<43;j++){
  const x=(r()-.22)*w*.42,y=h*(.825+.12*r())
  ellipse(c,x,y,3+r()*w*.081,2+r()*h*.029,j%2?'#203d38':'#465748',.18)
 }
 grain(c,w,h,r,8400,.13)
}
function stillLife(c,r,variant){
 const mono=variant===6,floral=variant===3
 if(mono)c.filter='grayscale(1)'
 wash(c,0,0,384,456,floral?['#6e6a4c','#ddd2a6']:['#524840','#867961','#51443b'])
 wash(c,0,292,384,164,['#b39f7f','#dbc392','#856e61'])
 for(let j=0;j<420;j++){
  const x=r()*384,y=r()*456
  pen(c,r()<.5?'#26161229':'#e8c49e19',2+r()*13,[[x,y],[x+8+r()*31,y-19+r()*42]])
 }
 ellipse(c,204,325,139,19,'#37292588',.04)
 const shade=c.createLinearGradient(93,0,244,0)
 for(const [f,v] of [[0,'#5f6862'],[.25,'#d2d2af'],[.46,'#b6b99a'],[.78,'#566762'],[1,'#36494c']])shade.addColorStop(f,v)
 c.beginPath();c.moveTo(130,107);c.bezierCurveTo(162,174,88,163,91,237);c.bezierCurveTo(92,282,116,302,121,316)
 c.quadraticCurveTo(164,330,207,316);c.bezierCurveTo(222,274,292,205,199,159);c.quadraticCurveTo(188,141,203,107)
 c.closePath();c.fillStyle=shade;c.fill()
 ellipse(c,166,109,40,10,'#c2bc9d');ellipse(c,166,109,36,6,'#5a5848')
 c.save();c.globalAlpha=.5
 for(let j=0;j<15;j++)ellipse(c,125+r()*20,182+r()*60,r()*3+1,r()*18,'#ede8c2',.38)
 c.restore()
 if(floral)for(let j=0;j<23;j++){
  const x=91+r()*171,y=31+r()*62
  pen(c,'#313d25',2,[[163+r()*15,106],[x,y]])
  for(let k=0;k<6;k++)ellipse(c,x+Math.cos(k)*8,y+Math.sin(k)*8,12,6,['#eddaba','#a34e31','#d3a547','#718252'][j%4],k)
  ellipse(c,x,y,6,6,'#6f4c21')
 }
 for(let [x,y,size,hues] of [[268,312,43,['#ddd18a','#c28624','#573621']],[83,347,46,['#e69654','#ae3924','#471f19']],[224,369,34,['#e1d484','#90933e','#373b20']]]){
  ellipse(c,x+23,y+size-1,size*1.22,size*.22,'#39272177')
  const g=c.createRadialGradient(x-size*.28,y-size*.48,size*.06,x,y,size)
  hues.forEach((v,i)=>g.addColorStop(i/2,v))
  ellipse(c,x,y,size,size*.89,g);ellipse(c,x-size*.32,y-size*.47,6,3,'#f6dcad',-.48)
  pen(c,'#40281e',4,[[x,y-size*.71],[x-7,y-size*1.09]])
 }
 c.filter='none'
 grain(c,384,456,r,9600,.2)
}
// Orthographic graphite study of the actual plaster cast. A small CPU
// depth buffer gives the profile and three-quarter study matching features.
function sketch(c,r,profile,cast){
 const W=384,H=456,angle=profile?1.61:-.27,A=Math.cos(angle),B=Math.sin(angle)
 const ztest=new Float32Array(W*H),tone=new Float32Array(W*H)
 ztest.fill(-1)
 for(const g of cast){
  const {position:p,normal:n,tone:t}=g.attributes
  const verts=[]
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),u=n.getX(i),v=n.getZ(i)
   const diffuse=(u*A+v*B)*.23+n.getY(i)*.63+(u*B-v*A)*.73
   const k=clamp01((.56+.43*diffuse)*t.getX(i))
   verts.push([191+439*(x*B-z*A),417-p.getY(i)*433,x*A+z*B,k])
  }
  const index=g.index.array
  for(let i=0;i<index.length;i+=3){
   const a=verts[index[i]],b=verts[index[i+1]],d=verts[index[i+2]]
   const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-a[0],v=d[1]-a[1]
   const det=x*v-y*u
   if(Math.abs(det)<.001)continue
   const l=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),e=Math.min(W,Math.ceil(Math.max(a[0],b[0],d[0])))
   const f=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),h=Math.min(H,Math.ceil(Math.max(a[1],b[1],d[1])))
   for(let j=f;j<h;j++)for(let k=l;k<e;k++){
    const U=k+.5-a[0],V=j+.5-a[1],b0=(U*v-V*u)/det,b1=(V*x-U*y)/det,b2=1-b0-b1
    if(b0<0||b1<0||b2<0)continue
    const at=j*W+k,z=a[2]*b2+b[2]*b0+d[2]*b1
    if(z<ztest[at])continue
    ztest[at]=z;tone[at]=a[3]*b2+b[3]*b0+d[3]*b1
   }
  }
 }
 const paper=document.createElement('canvas')
 paper.width=W;paper.height=H
 const ctx=paper.getContext('2d'),img=ctx.createImageData(W,H)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,z=ztest[i]
  const pencil=.5+.5*Math.sin(1.47*x+.84*y+.009*y*Math.sin(.047*x)+.9*r())
  const cross=.5+.5*Math.sin(.86*x-1.06*y+Math.sin(.023*y)+1.12*r())
  let shade=0
  if(z>-.9){
   const side=Math.max(Math.abs(z-ztest[i-1]),Math.abs(z-ztest[i+W]))
   const dark=clamp01((1-tone[i])*1.16)
   shade=dark*(118+68*pencil**4+65*cross**3*dark)+Math.min(59,side*1854)
  }else{
   const soft=Math.max(0,1-((x-114)/147)**2-((y-181)/228)**2)
   shade=(.33+pencil**4)*62*soft
   if(ztest[i-1]>-.9||ztest[i+W]>-.9)shade+=62
  }
  const k=237-shade+(r()-.5)*(z>-.9?32:14)
  img.data.set([byte(k),byte(k-3),byte(k-10+shade*.096),255],i*4)
 }
 ctx.putImageData(img,0,0)
 c.drawImage(paper,0,0)
 pen(c,'#887d71',1.4,[[94,372],[92,403],[280,403],[285,372]])
 for(let k=0;k<21;k++)pen(c,'#5953474a',1,[[102+r()*11,379+k],[248+r()*27,379+k]])
 for(let j=0;j<130;j++){
  const x=33+r()*86,y=67+r()*237
  pen(c,'#48434627',.9,[[x,y],[x+r()*27,y-29]])
 }
}
const clamp01=x=>Math.min(1,Math.max(0,x))
function wheel(c){
 for(let i=0;i<12;i++)for(let j=0;j<5;j++){
  c.fillStyle='hsl('+30*i+',65%,'+(27+j*12)+'%)'
  c.beginPath();c.arc(192,180,42+23*j,i*pi/6,(i+1)*pi/6);c.arc(192,180,23+23*j,(i+1)*pi/6,i*pi/6,true);c.closePath();c.fill()
 }
}
function clock(c){
 ellipse(c,192,180,181,181,'#e8e6d9')
 for(let i=0;i<60;i++){
  const a=i*pi/30,pt=r=>[192+Math.sin(a)*r,180-Math.cos(a)*r]
  pen(c,'#28312c',i%5?1.4:4,[pt(156),pt(i%5?151:143)])
  if(i%5===0)type(c,(i||60)/5,...pt(124),29,'#253c41',600,'Arial','center')
 }
 for(const [a,h,t,ink] of [[-1.04,77,11,'#1e292d'],[1.09,116,6,'#1e292d'],[2.8,132,2,'#992923']])pen(c,ink,t,[[192,180],[192+Math.sin(a)*h,180-Math.cos(a)*h]])
 ellipse(c,192,180,10,10,'#7e3b29')
}
const hex=n=>'#'+n.toString(16).padStart(6,'0')
// Screen-printed club posters. Keep type outside the illustrated area and
// the floor plan readable even when the atlas is downsampled.
function societyPrint(c,i,r){
 const [title,theme,note,primary,secondary]=societies[i],ink=hex(primary),spot=hex(secondary),ivory='#f5ecd3'
 const stroke=(w,pts,color=ivory)=>pen(c,color,w,pts)
 const circle=(x,y,d,color=ivory)=>ellipse(c,x,y,d,d,color)
 function fill(color,...pts){
  c.beginPath();for(let [j,p] of pts.entries())j?c.lineTo(...p):c.moveTo(...p)
  c.closePath();c.fillStyle=color;c.fill()
 }
 c.lineJoin=c.lineCap='round'
 c.save();c.beginPath();c.rect(7,7,235,242);c.clip()
 if(i===0){
  for(let k=0;k<5;k++)stroke(3,[[-30,132+32*k],[239,67+32*k]],spot)
  circle(164,57,17)
  stroke(26,[[146,83],[112,121]])
  stroke(17,[[44,143],[89,159],[110,123],[165,122],[159,174]])
  stroke(12,[[201,73],[180,105],[137,80],[89,76],[71,105]])
  stroke(9,[[196,81],[216,46]],spot)
  stroke(9,[[161,174],[172,181]])
 }else if(i===1){
  circle(159,80,60,spot)
  for(const d of [-1,1]){
   fill(ivory,[119+d*6,203],[119+d*90,176],[119+d*90,76],[119+d*6,111])
   for(let j=0;j<5;j++)stroke(3,[[119+d*16,121+j*13],[119+d*77,99+j*13]],ink)
   stroke(4,[[119,216],[119+d*102,186],[119+d*102,97]],spot)
  }
 }else if(i===2){
  for(let j=0;j<69;j++)circle(245*r(),260*r(),r()*1.65)
  c.translate(119,121);c.rotate(-.45);ellipse(c,0,0,133,29,ivory)
  ellipse(c,0,0,112,21,ink);circle(0,0,72,spot)
  for(let j=0;j<3;j++)stroke(4,[[-50+j*9,-31-10*j],[50-j*9,-31-10*j]],ink)
  c.beginPath();c.ellipse(0,0,121,24,0,.17,pi-.17);c.strokeStyle=ivory;c.lineWidth=10;c.stroke()
 }else if(i===3){
  for(let j=-11;j<=11;j++){const h=12+r()*54;stroke(8,[[121+j*13,121+h],[121+j*13,121-h]],spot)}
  circle(121,121,93,ink)
  stroke(12,[[73,119],[73,133],[88,158],[107,168],[135,168],[154,158],[169,133],[169,119]])
  stroke(10,[[121,171],[121,208]]);stroke(9,[[85,208],[157,208]])
  stroke(66,[[121,76],[121,117]])
  for(let j=0;j<5;j++)stroke(4,[[91,72+12*j],[127,72+12*j]],ink)
 }else if(i===4){
  for(let j=0;j<10;j++){stroke(1,[[j*25,0],[j*25,260]],'#48708b');stroke(1,[[0,j*25],[242,j*25]],'#48708b')}
  stroke(8,[[-8,209],[163,209],[225,169]])
  stroke(7,[[118,119],[129,57],[174,57]],spot)
  circle(182,57,10,spot)
  fill(spot,[39,139],[69,101],[162,101],[198,133],[198,166],[39,166])
  for(let x of [94,141]){circle(x,109,24,ivory);circle(x,109,15,ink);circle(x+3,103,5)}
  for(let x of [69,170]){circle(x,168,34,ink);circle(x,168,26);circle(x,168,15,ink);circle(x,168,5,spot)}
 }else if(i===5){
  fill(ivory,[27,188],[27,81],[63,81],[77,58],[138,58],[156,81],[211,81],[211,188])
  stroke(46,[[33,135],[206,135]],spot)
  circle(120,134,49,ink);circle(120,134,39);circle(120,134,30,ink);circle(110,123,9,spot)
  stroke(8,[[167,96],[192,96]],ink)
 }else if(i===6){
  circle(87,93,51,spot)
  fill(ink,[-8,192],[74,144],[151,45],[222,132],[251,118],[251,223],[-8,223])
  fill(ivory,[-9,206],[86,134],[151,45],[222,131],[241,123],[251,145],[218,148],[183,118],[171,127],[135,100],[105,137])
  for(let j=0;j<3;j++)stroke(3,[[28,211+j*9],[141,142+j*12],[173,153+j*13],[234,140+j*21]],spot)
 }else if(i===7){
  for(let j=0;j<5;j++){c.beginPath();c.moveTo(0,84+j*18);c.bezierCurveTo(77,158+j*18,134,2+j*18,255,71+j*18);c.strokeStyle=spot;c.lineWidth=3;c.stroke()}
  stroke(10,[[78,191],[78,90],[184,49],[184,149]])
  stroke(17,[[78,100],[184,59]])
  for(const [x,y] of [[56,194],[161,151]])ellipse(c,x,y,29,19,ivory,-.35)
 }else{
  circle(170,105,62,spot)
  fill(ivory,[108,45],[108,158],[29,158])
  fill(ivory,[120,19],[120,158],[180,158])
  fill(ivory,[12,168],[213,168],[193,190],[42,190])
  for(let j=0;j<6;j++)stroke(8,[[j*53-44,213],[j*53-20,202],[j*53+9,213]],spot)
 }
 c.restore()
 stroke(2,[[253,29],[253,227]])
 type(c,'高三'+(i+1)+'班',278,51,23,ivory)
 type(c,title,276,107,49,ivory,800)
 type(c,theme,278,168,27,ivory)
 type(c,note,278,205,18,ivory,400)
 grain(c,512,256,r,2000,.23)
}
function printAtlas(level,plan,cast){
 const canvas=document.createElement('canvas'),f=level===0?2/3:1
 canvas.width=W*f;canvas.height=Math.round(H*f)
 const c=canvas.getContext('2d',{alpha:false}),r=random(4124)
 c.scale(canvas.width/W,canvas.height/H)
 function draw(id,bg,fn){
  const {x,y,w,h}=prints[id]
  c.save();c.translate(x,y);c.fillStyle=bg;c.fillRect(0,0,w,h)
  c.beginPath();c.rect(0,0,w,h);c.clip();fn(w,h);c.restore()
 }
 for(let [j,room] of plan.rooms.entries())draw('name'+j,room.kind==='studio'?'#904b31':room.kind==='office'?'#536555':'#18445b',(w,h)=>{
  c.fillStyle='#f0c263';c.fillRect(14,13,7,h-26)
  type(c,room.name,w/2+4,h/2+1,room.name.length>5?42:48,'#fffff6',700,fonts,'center')
 })
 for(let j=0;j<4;j++){
  draw('name'+(20+j),'#254751',()=>type(c,j%2?'东楼梯  →':'←  西楼梯',192,51,47,'#f7faf4',600,fonts,'center'))
  draw('floor'+j,['#306c71','#597f8d','#aa6644','#906945'][j],()=>{
   type(c,j+1,110,126,184,'#faf6e8',700,'Arial','center')
   type(c,'F',234,99,87,'#f6e3bf',700,'Arial','center')
   type(c,j===3?'美术教室':'高三年级',255,173,33,'#fff7e9',700,fonts,'center')
  })
 }
 for(let j=0;j<3;j++)draw('chalk'+j,'#254136',()=>chalkboard(c,j,r))
 for(let j=0;j<8;j++)draw('painting'+j,'#ddd6c4',()=>{
  if(j===0||j===5)sketch(c,r,j===5,cast)
  else if(j===1||j===4)landscape(c,r,384,456,j===4)
  else if(j===7){c.translate(0,44);wheel(c)}
  else stillLife(c,r,j)
 })
 draw('clock','#f2ead2',()=>clock(c))
 draw('plan','#e3ece7',()=>{
  type(c,'教学楼层平面图',24,47,34,'#234650')
  for(let j=0;j<5;j++){
   c.fillStyle=['#dab075','#80a9a2','#80a9a2','#80a9a2','#dab075'][j];c.fillRect(24+j*68,194,63,85)
   c.fillStyle='#a3babc';c.fillRect(24+j*68,93,63,j===2?16:52)
  }
  pen(c,'#337443',6,[[28,125],[28,168],[340,168],[340,124]])
  type(c,'西楼梯',22,314,22,'#27464c');type(c,'东楼梯',289,314,22,'#27464c')
 })
 draw('notebook','#efe8d9',()=>{
  c.fillStyle='#497780';c.fillRect(17,18,350,39)
  type(c,'学习笔记',31,37,21,'#f1f5ee')
  for(let j=0;j<14;j++)pen(c,'#899ba7',1,[[22,77+j*19],[360,77+j*19]])
  for(const [i,v] of ['f(x) = x³ − 3x','f′(x) = 3x² − 3','f(1) = −2','f(−1) = 2'].entries())type(c,v,37,96+i*38,18,'#344366',400,'Georgia')
  pen(c,'#43648b',2,[[210,260],[210,135],[210,205],[344,205]])
  pen(c,'#664f48',2,Array.from({length:100},(_,j)=>[220+j,202+37*Math.sin(j*.071)]))
 })
 draw('calendar','#eee7d5',()=>{
  type(c,'九月',32,37,33,'#943d31')
  for(const [j,v] of Array.from('一二三四五六日').entries())type(c,v,32+j*53,92,21,'#385b5b')
  for(let j=0;j<30;j++)type(c,j+1,32+(j%7)*53,135+Math.floor(j/7)*42,23,j%7>=5?'#8c4537':'#425555',500,'Arial')
 })
 draw('monitor','#11273a',()=>{
  wash(c,0,0,384,360,['#1f3952','#345471','#153648'])
  type(c,'教务管理',23,42,26,'#d8e8e8')
  c.fillStyle='#bacad2';c.fillRect(19,78,346,232)
  for(let j=0;j<6;j++){
   c.fillStyle=j%2?'#b7c7cd':'#c8d1cc';c.fillRect(22,108+j*33,340,31)
   c.fillStyle='#476579';c.fillRect(114,116+j*33,70+r()*127,13)
   type(c,['语文','数学','英语','物理','化学','生物'][j],36,123+j*33,14,'#1f3952')
  }
 })
 draw('exam','#a0b5c7',(w,h)=>{
  c.fillStyle='#3c5368';c.fillRect(0,0,w,34)
  type(c,'课程安排',23,21,16,'#e0e6ec')
  for(let j=0;j<5;j++)for(let k=0;k<6;k++){
   const x=22+j*71,y=46+k*31
   c.fillStyle=['#abd1b1','#a7b3d2','#d8cab2','#d2d4cf'][(j+k)%4]
   c.fillRect(x,y,67,28)
   type(c,['数学','语文','物理','英语','化学','体育'][(j+k*5)%6],x+14,y+16,14,'#203653')
  }
 })
 draw('sleep','#111e29',(w,h)=>{
  wash(c,0,0,w,h,['#151d25','#24313b','#11161d'])
  pen(c,'#30404c',31,[[87,0],[-42,238]])
  pen(c,'#263646',11,[[127,0],[-2,238]])
 })
 draw('keys','#13191f',()=>{
  for(let j=0;j<6;j++)for(let i=0;i<20;i++){
   const x=11+i*36,y=11+j*39
   if(j===5&&i>3&&i<10)continue
   const w=j===5&&i===3?248:31
   c.fillStyle='#46535b';c.fillRect(x,y,w,34)
   c.fillStyle='#263037';c.fillRect(x+2,y+3,w-4,29)
   c.fillStyle='#aab1ae';c.fillRect(x+6,y+9,7,3)
  }
 })
 for(let j=0;j<8;j++)draw('cover'+j,'#f1e8d5',(w,h)=>{
  const col=['#843f39','#375572','#be9247','#396e66','#b4693c','#5a5977','#458073','#b59f78'][j]
  c.fillStyle=col;c.fillRect(0,0,w,j%3?108:h)
  c.fillStyle='#20222333';c.fillRect(2,0,9,h)
  c.fillStyle='#efeadd88';c.fillRect(13,0,2,h)
  type(c,['语文','物理','历史','英语','化学','数学','地理','笔记'][j],25,48,34,'#fff6dd')
  pen(c,'#fcf2d9',1.4,[[24,79],[163,79]])
  type(c,j===7?'课堂笔记':'高三年级',25,91,11,'#faecd8')
  const mark=j%3?col:'#f1d8a3'
  if(j%2){
   for(let k=0;k<6;k++)pen(c,mark,1.6,Array.from({length:69},(_,s)=>[30+2*s,158+Math.sin(.093*s+.29*k)*25+k*5]))
  }else{
   for(let k=0;k<9;k++)pen(c,mark,1.5,[[31,192+k*3],[69,145+k*3],[95,168+k*3],[123,124+k*3],[168,191+k*3]])
  }
  c.fillStyle=mark;c.fillRect(24,232,148,3)
  grain(c,w,h,r,910,.21)
 })
 draw('values','#f4f0e4',()=>wheel(c))
 draw('exit','#356952',()=>{
  type(c,'安全出口',192,167,61,'#ecffe0',700,fonts,'center')
  type(c,'EXIT',192,246,53,'#ecffe0',700,'Arial','center')
 })
 draw('palette','#a57647',()=>{
  for(let j=0;j<10;j++){
   const a=tau*j/10,C=['#e7e3c4','#cf4137','#dfab39','#3f875b','#35549a','#912f41','#1e2f41','#99582e','#a97855','#586027'][j]
   for(let k=0;k<18;k++)ellipse(c,192+Math.cos(a)*131+r()*21,168+Math.sin(a)*119+r()*21,r()*21,3+r()*13,C,r()*pi)
  }
 })
 draw('poster0','#7c9197',()=>landscape(c,r,768,504))
 draw('poster1','#f0ead9',()=>{
  type(c,'每周课程表',384,59,42,'#304d5a',700,fonts,'center')
  for(let i=0;i<5;i++){
   type(c,'星期'+'一二三四五'[i],145+i*134,127,25,'#48706c',600,fonts,'center')
   for(let j=0;j<6;j++)type(c,['语文','数学','英语','物理','化学','体育'][(i+j)%6],145+i*134,179+50*j,23,'#293b46',400,fonts,'center')
  }
  for(let j=0;j<=7;j++)pen(c,'#839d9c',2,[[39,100+j*50],[729,100+j*50]])
  for(let i=0;i<=5;i++)pen(c,'#839d9c',2,[[80+i*134,100],[80+i*134,450]])
 })
 draw('poster2','#dbdece',()=>{
  type(c,'明度与色相',44,56,38,'#374849')
  for(let i=0;i<12;i++)for(let j=0;j<7;j++){
   c.fillStyle='hsl('+i*30+',50%,'+(20+j*10)+'%)';c.fillRect(44+i*57,134+j*45,54,42)
  }
 })
 const press=random(3721)
 societies.forEach((s,i)=>draw('class'+i,hex(s[3]),()=>societyPrint(c,i,press)))
 departments.forEach(([title,subject,a,b],i)=>draw('dept'+i,'#eae3ce',()=>{
  const accent=['#914738','#236368','#4c6444','#925525'][i>>1]
  c.fillStyle=accent;c.fillRect(0,0,384,76)
  type(c,title,27,43,32,'#fcf6df',800)
  type(c,(i>>1)+1+' F',350,43,26,'#fcf6df',600,fonts,'right')
  type(c,subject,29,108,26,accent)
  for(const [j,text] of [a,b].entries()){
   const y=157+47*j
   pen(c,'#c5bdab',1,[[27,y+23],[355,y+23]])
   ellipse(c,36,y,5,5,accent);type(c,text,53,y,23,'#263941')
  }
  grain(c,384,256,press,950)
 }))
 ;['光影素描','静物色彩','石膏写生'].forEach((title,i)=>draw('studio'+i,'#eae3ce',()=>{
  const colors=[['#353834','#867e71','#b5a990'],['#2f4960','#648895','#a6b9be'],['#b64525','#483850','#ea9949']][i]
  for(let k=0;k<3;k++){
   const x=51+54*k
   c.fillStyle=colors[k];c.fillRect(x,70-k*18,49,134+k*6)
   ellipse(c,x+26,128,22,22,'#eadfbf')
  }
  type(c,'高三美术组',253,77,24,colors[0])
  type(c,title,250,139,50,colors[0],800)
  type(c,'第四层  /  第'+(i+1)+'画室',254,192,21,colors[1])
  grain(c,512,256,press,1300)
 }))
 const t=new T.CanvasTexture(canvas)
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=[2,4,8,12][level]||4
 return t
}
function leaves(level){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=384
 const c=canvas.getContext('2d'),r=random(72531)
 function branch(x,y,length,a,n){
  const X=x+length*Math.cos(a),Y=y+length*Math.sin(a)
  pen(c,'#827762',n*.65+.33,[[x,y],[X,Y]])
  if(n)for(const s of [-1,1])branch(X,Y,length*(.58+r()*.224),a+s*(.24+r()*.63),n-1)
  else for(let j=0;j<9;j++){
   const A=a+r()*3.3-1.65,x1=X+Math.cos(A)*r()*22,y1=Y+Math.sin(A)*r()*23
   ellipse(c,x1,y1,5+9*r(),3+r()*3,['#faf9c7','#adb597','#dfecbd','#c6d299'][j%4],A)
  }
 }
 for(let j=0;j<9;j++)branch(192,196,40+r()*22,j*tau/9,5)
 const t=new T.CanvasTexture(canvas)
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=level>1?4:2
 return new T.MeshBasicNodeMaterial({map:t,vertexColors:true,alphaTest:.32,side:T.DoubleSide})
}
// Project a reflected viewing ray onto the two window banks and suspended
// fittings. The polished surface sees broad streaks only near those openings.
// This avoids a second scene pass on all four floors and during stair turns.
function bouncedLight(stone){
 const pos=positionWorld,eye=cameraPosition.sub(pos),h=eye.y.max(.32)
 const side=pos.z.sign(),reach=float(10.87).sub(pos.z.abs())
 const t=reach.div(eye.z.negate().mul(side).max(.18)),y=t.mul(h)
 const opening=smoothstep(.66,1.31,y).mul(smoothstep(2.53,3.48,y).oneMinus())
 const X=pos.x.sub(eye.x.mul(t))
 const panes=fract(X.div(1.5)).sub(.5).abs()
 const mullion=smoothstep(.316,.50,panes).mul(.42).oneMinus()
 const edges=smoothstep(24.8,25.9,X.abs()).oneMinus()
 const zone=smoothstep(4.2,9.7,pos.z.abs()).mul(smoothstep(.08,1.3,reach))
 const local=fract(pos.y.add(.12).div(4)).mul(4).sub(.12).abs()
 const contact=texture(stone.aoMap,uv(1)).r
 const polish=texture(stone.roughnessMap).g.mul(.95).oneMinus()
 const window=opening.mul(zone).mul(edges).mul(mullion)
 const lamp=pos.xz.sub(eye.xz.mul(float(3.34).div(h)))
 const band=fract(lamp.x.add(2).div(4)).sub(.5).abs()
 const light=smoothstep(.112,.28,band).oneMinus().mul(smoothstep(.17,.68,lamp.y.add(1.423).abs()).oneMinus())
 const corridor=smoothstep(.37,1.63,pos.z.add(1.36).abs()).oneMinus()
 const fade=contact.mul(polish).mul(smoothstep(.02,.12,local).oneMinus()).mul(smoothstep(.01,.26,eye.y))
 stone.emissiveNode=vec3(.36,.49,.58).mul(window).add(vec3(.52,.49,.358).mul(light.mul(corridor))).mul(fade)
}
export function campusMaterials(level,plan,cast){
 const stone=surface('stone',level)
 stone.aoMap=contactField(plan,level);stone.aoMapIntensity=1.08
 if(level>0)bouncedLight(stone)
 const paint=surface('paint',level),oak=surface('oak',level)
 const lamp=new T.MeshBasicNodeMaterial({vertexColors:true})
 const art=new T.MeshStandardNodeMaterial({map:printAtlas(level,plan,cast),vertexColors:true,roughness:.72})
 const glass=new T.MeshStandardNodeMaterial({vertexColors:true,transparent:true,opacity:.124,depthWrite:false,roughness:.21,metalness:.42,side:T.DoubleSide})
 return {paint,oak,stone,glass,art,lamp,foliage:leaves(level)}
}
