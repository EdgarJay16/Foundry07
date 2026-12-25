import * as T from 'three/webgpu'

// One roll of overprinted ripstop. Low-contrast inks stay neutral enough
// for all eight garment dyes. Printed UVs follow the original bind mesh.
let weave
export function fieldWeave(){
 if(weave)return weave
 let seed=0x6c8301
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
 const n=384,size=n*n,albedo=new Uint8ClampedArray(size*4)
 const islands=new Float32Array(size),ink=new Float32Array(size),rips=new Float32Array(size)
 // Periodic fields, each with its own grid. Short horizontal strokes
 // break through the edges of wider fields below them.
 function grain(dst,w,h,amount){
  const values=Float32Array.from({length:w*h},random)
  const knots=new Uint16Array(n),next=new Uint16Array(n),blend=new Float32Array(n)
  for(let x=0;x<n;x++){
   const k=x*w/n,i=k|0,t=k-i
   knots[x]=i;next[x]=(i+1)%w;blend[x]=t*t*(3-2*t)
  }
  for(let y=0;y<n;y++){
   const k=y*h/n,i=k|0,t=k-i,b=t*t*(3-2*t),p=i*w,q=((i+1)%h)*w
   for(let x=0;x<n;x++){
    const a=knots[x],c=next[x],f=blend[x]
    const l=values[p+a]+(values[p+c]-values[p+a])*f
    const r=values[q+a]+(values[q+c]-values[q+a])*f
    dst[y*n+x]+=amount*(l+(r-l)*b)
   }
  }
 }
 grain(islands,6,9,1);grain(islands,12,18,.53);grain(islands,27,34,.31);grain(islands,49,63,.17)
 grain(ink,4,6,1);grain(ink,10,14,.59);grain(ink,18,36,.36);grain(ink,40,64,.18)
 grain(rips,18,37,.74);grain(rips,35,76,.55);grain(rips,63,145,.34)
 const limit=x=>x<0?0:x>1?1:x
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,j=i*4
  const noise=random(),scratch=rips[i]+noise*.17
  const khaki=limit((islands[i]+scratch*.18-.24)*14)
  const shadow=limit((ink[i]-scratch*.21-.27)*15)
  const charcoal=limit((islands[i]*-.73+ink[i]*.41+scratch*.22-.46)*14)
  const slash=limit((Math.abs(scratch)-.81)*16)
  const delta=(x%6===0||y%6===0?3:0)+noise*6+((x+y)&1?2:-2)
  const dry=224+delta+12*khaki-33*shadow-29*charcoal+(scratch>0?19:-26)*slash
  albedo[j]=dry+9*khaki-4*shadow+2*charcoal
  albedo[j+1]=dry+2*khaki+3*shadow-2*charcoal
  albedo[j+2]=dry-5*khaki-5*shadow-6*charcoal
  albedo[j+3]=255
 }
 const map=new T.DataTexture(new Uint8Array(albedo.buffer),n,n)
 map.name='Printed ripstop'
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.colorSpace=T.SRGBColorSpace
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true
 weave=map
 return map
}
