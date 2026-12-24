// Inspect the device actually serving the canvas. A high-performance
// preference alone says nothing about whether the browser granted it.
export function softwareDevice(info,label=''){
 return info?.isFallbackAdapter===true||
  /swiftshader|llvmpipe|lavapipe|software (?:adapter|renderer|rasterizer)|microsoft basic render|\bwarp\b/i
   .test([label,info?.vendor,info?.architecture,info?.description].join(' '))
}

// Adapt to real presentation intervals, independent of simulation catch-up
// limits. A slow tab or a one-off shader compile must not lock in a downgrade.
export function visualBudget(ceiling,software=false){
 const initialPixels=software?335000:540000
 let pixels=initialPixels,pressure=0,fast=0,rescue=software,scale=software?Math.min(.45,ceiling):ceiling
 let trial=null,wait=0,failures=0,slow=0
 const ratio=(w,h)=>rescue?Math.min(scale,Math.sqrt(pixels/Math.max(1,w*h))):scale
 function reset(){pressure=fast=wait=failures=slow=0;trial=null}
 function update(fps,active,automatic,w=1280,h=720,steady30=false){
  if(!automatic&&!software){rescue=false;scale=ceiling;pixels=initialPixels;reset();return}
  if(software&&!rescue){rescue=true;scale=Math.min(.45,ceiling)}
  if(!active){reset();return}
  if(software){
   // Keep CPU rendering bounded even with a remembered manual Ultra preset.
   // Resolution helps fill cost, but cannot turn a rasterizer into a GPU.
   if(fps<22){
    pixels=Math.max(153600,Math.round(pixels*.76));scale=Math.max(.29,scale*.85);fast=0
   }else if(fps>51){
    if(++fast>=5){pixels=Math.min(initialPixels,Math.round(pixels*1.12));scale=Math.min(.45,ceiling,scale+.03);fast=0}
   }else fast=0
   return
  }
  // A failed upgrade is useful evidence. Restore the last stable workload
  // immediately and back off before retrying that same expensive transition.
  if(trial){
   if(fps<48){
    scale=trial.scale;rescue=trial.rescue;pixels=trial.pixels
    trial=null
    wait=8*2**Math.min(failures++,3)
    pressure=fast=0
    return
   }
   trial.left--
   if(trial.left===0){trial=null;failures=0}
  }
  if(wait)wait--
  // Probe one step when moderately slow. If presentation stays locked to
  // 30 Hz after the probe, repeated reallocations only blur the image.
  slow=fps<48?slow+1:0
  if(!rescue&&fps>=24&&fps<48&&(slow<2||steady30)){
   pressure=fast=0
   return
  }
  pressure=fps<24?pressure+1:0
  fast=!wait&&fps>=57?fast+(fps>84?2:1):0
  const current=ratio(w,h)
  if(pressure>=2||fps<13){
   rescue=true
   pixels=initialPixels
   scale=Math.max(.36,Math.min(.52,current*(fps<16?.62:.79)))
  }else if(fps<48){
   const next=current-(fps<32?.11:.055)
   scale=Math.max(rescue?.36:.52,next)
   if(rescue)pixels=Math.max(initialPixels,Math.min(pixels,next*next*w*h))
  }else if(fast>=5&&current<ceiling&&(!software||current*current*w*h<initialPixels-1)){
   // Recover from the resolution the GPU actually rendered. Advancing an
   // invisible scale behind the pixel cap used to cause a 7x jump on 4K.
   const next=Math.min(ceiling,current+(fps>84?.105:.04),current*1.22)
   trial={scale,rescue,pixels,left:3}
   if(rescue&&!software)pixels=Math.max(initialPixels,next*next*w*h)
   scale=ceiling-next<.01?ceiling:next
   if(rescue&&!software&&scale>=Math.min(.66,ceiling))rescue=false
   fast=0
  }
 }
 return {update,ratio,get rescue(){return rescue},get scale(){return scale}}
}

// Exclude one worst interval only for adaptation. Both the HUD and opt-in
// telemetry still count cold pipeline compilation, tab stalls and GC pauses.
export function sustainedRate(frames,elapsed,peak){
 if(frames<3||elapsed<=peak)return 0
 return (frames-1)/(elapsed-peak)
}

// Use the same monotonic presentation clock for both the sample window
// and its readiness. The simulation advances by at most 100 ms per frame
// and cannot be used to gate adaptation at 2–4 FPS.
export function presentationMeter(){
 let last,playing,elapsed=0,frames=0,peak=0,at30=0,windows=0
 // Reuse a bounded sample buffer; sort once per reporting window, never per frame.
 const sampleMs=new Float32Array(512)
 function clear(){elapsed=frames=peak=at30=0}
 return function sample(t,play,hidden){
  const dt=t-last
  last=hidden?undefined:t
  if(hidden||playing!==play||!(dt>0&&dt<4)){
   playing=play;windows=0;clear();return
  }
  sampleMs[frames%sampleMs.length]=dt*1000
  elapsed+=dt;frames++;peak=Math.max(peak,dt)
  if(Math.abs(dt-1/30)<.0022)at30++
  if(elapsed<1||frames<3)return
  const fps=Math.round(frames/elapsed)
  windows=play&&fps>=29&&fps<=31&&at30>=frames*.9?windows+1:0
  const sample=sampleMs.subarray(0,Math.min(sampleMs.length,frames)).sort()
  const percentile=p=>Math.round(10*sample[Math.ceil(sample.length*p)-1])/10
  const result={fps,sustained:sustainedRate(frames,elapsed,peak),steady30:windows>=3,
   frame95:percentile(.95),frame99:percentile(.99)}
  clear()
  return result
 }
}

// Keep existing shadow textures alive. Reallocating a depth attachment while
// WebGPU still has commands referring to it invalidates the whole world pass.
// Refresh the near split continuously, distant splits on alternating frames.
export function scheduleCascades(lights,rescue,frame,cut){
 for(let i=0;i<lights.length;i++){
  const shadow=lights[i].shadow
  shadow.autoUpdate=!rescue||i===0
  if(!shadow.autoUpdate&&(cut||(frame+i)%2===0))shadow.needsUpdate=true
 }
}

// Keep the closest shadow in sync with the player. Spread distant atlas
// updates over different frames. The full map is refreshed on camera cuts,
// zoom changes and after a tab resumes. Never resize a live depth attachment.
// Keep one enclosing light volume through the aim animation. Refit once
// at full magnification, and immediately enclose the wider view on release.
export function shadowCoverage(fov,ads,playing,previous){
 if(!playing)return fov
 if(ads<.985||fov>66)return 68
 if(previous>=fov&&previous-fov<1.25)return previous
 return Math.min(68,fov+.12)
}
export function foundryShadows(){
 const last=[-Infinity,-Infinity,-Infinity]
 let next=1
 return (lights,t,cut,rescue,reflection,busy=false)=>{
  if(!lights.length)return
  lights[0].shadow.autoUpdate=true
  const full=cut||t<last[0]||t-last[0]>.12
  last[0]=t
  let refresh=-1
  for(let j=1;j<lights.length;j++){
   const i=1+(next+j-2)%(lights.length-1)
   const interval=(i===1?.021:.039)*(rescue?1.7:busy?1.45:1)
   const age=t-last[i]
   const due=age>=interval&&(!reflection||age>=interval*1.6)
   const s=lights[i].shadow
   s.autoUpdate=false
   if(full||!Number.isFinite(last[i])||(due&&refresh<0)){
    s.needsUpdate=true
    last[i]=t;refresh=i
   }
  }
  if(refresh>0)next=refresh===lights.length-1?1:refresh+1
 }
}

// Sample the whole WebGL2 frame, including the weapon and final composite.
// A single asynchronous query avoids waiting for the GPU on slow drivers.
export function glTiming(gl){
 let ext,query,busy=false,started=false
 try{
  ext=gl?.getExtension('EXT_disjoint_timer_query_webgl2')
  if(!ext||!(query=gl.createQuery()))return null
 }catch{return null}
 function disable(){
  try{gl.deleteQuery(query)}catch{}
  query=null
 }
 return {
  begin(frame,stats){
   if(!query||frame%5)return
   try{
    if(busy){
     if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))return
     busy=false
     stats.ms=gl.getParameter(ext.GPU_DISJOINT_EXT)?0:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
    }
    if(frame%30||gl.isContextLost()||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    started=true
   }catch{disable()}
  },
  end(){
   if(!started)return
   started=false
   try{gl.endQuery(ext.TIME_ELAPSED_EXT);busy=true}catch{disable()}
  }
 }
}
