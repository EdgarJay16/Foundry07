import {fullDrawThreshold} from './archery.mjs'

// Dry cable friction, roller chatter and the two stops. These short mono
// buffers are made once at the output rate, never in the input/render loop.
export function bowSamples(context,bank){
 const sr=context.sampleRate,tau=Math.PI*2
 let seed=0xc67b3e
 function build(key,seconds,sample){
  const n=Math.ceil(sr*seconds),clip=context.createBuffer(1,n,sr),data=clip.getChannelData(0)
  let slow=0,mid=0,last=0,peak=.001
  for(let i=0;i<n;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const noise=seed/2147483648-1
   slow+=.046*(noise-slow)
   mid+=.39*(noise-mid)
   const v=sample(i/sr,i/n,mid-slow,noise-last,slow)
   last=noise
   data[i]=v*Math.min(1,i/(sr*.0015),(n-i-1)/(sr*.018))
   peak=Math.max(peak,Math.abs(data[i]))
  }
  const gain=.78/peak
  for(let i=0;i<n;i++)data[i]*=gain
  bank.set(key,clip)
 }
 const ring=(t,hz,loss)=>t<0?0:Math.sin(t*tau*hz)*Math.exp(-t*loss)
 build('bowDraw',fullDrawThreshold/30,(t,x,rub,edge,body)=>{
  // Two contact points pass over the eccentric. Fewer teeth are heard
  // near the stop as the cam unloads into the anchor.
  const pull=Math.sin(Math.PI*x),roll=16*x+4*x*x-7*x*x*x
  const tick=Math.exp(-16*(roll%1))
  const chatter=.68+.32*Math.cos(34*t+5*Math.sin(9*t))
  const hiss=(.4*body+.11*rub+.016*edge)*chatter+.36*tick*(rub+.18*edge)
  return (.25+.75*pull)*hiss+ring(t,407,64)*.168+ring(t-.034,860,105)*.052
 })
 build('bowAnchor',.124,(t,x,rub,edge)=>
  .35*ring(t,565,104)+.15*ring(t,2611,133)+.22*ring(t-.009,238,38)
  +(.46*rub+.17*edge)*Math.exp(-115*t)+.2*rub*Math.exp(-150*Math.abs(t-.01)))
 build('bowTension',.268,(t,x,rub,edge,body)=>
  (.12*rub+.025*edge+.6*body)*Math.sin(Math.PI*x)**2*(.7+.3*Math.sin(79*t+1.6*Math.sin(31*t))))
 build('bowSlack',.214,(t,x,rub,edge,body)=>
  (.26*rub+.056*edge+.71*body)*Math.sin(Math.PI*x)**2+.08*ring(t-.081,276,24)+.12*ring(t-.121,493,77))
 build('bowNock',.105,(t,x,rub,edge)=>
  .18*ring(t,1230,128)+.29*ring(t-.006,618,92)+(.64*rub+.13*edge)*Math.exp(-105*t))
}
