// Original mono Foley. The browser and the offline sound bank render the
// same takes. Every random stream is local and repeatable, including drops.
export const combatKeys=['fxStamp','fxWetStrike','fxWound','fxCord','fxFlex']
export const combatTakes=3
export function combatPCM(key,take,hz){
 const group=combatKeys.indexOf(key)
 if(group<0||take<0||take>=combatTakes)throw RangeError('Unknown combat sound')
 let seed=0x5f74d12b^(group+1)*6732^(take+1)*133975
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const duration=[.612,.263,.318,.745,.386][group]
 const data=new Float32Array(Math.round(hz*duration))
 const tau=2*Math.PI,rate=[.982,1.014,1][take]
 // Compact damped modes. A change in tension bends the resonance at
 // contact, before it settles. All pitch bounds are well below Nyquist.
 function mode(at,ms,level,start,end=start,fall=15){
  const i0=Math.round(hz*at/1000),decay=Math.exp(-1000/(ms*hz)),bend=Math.exp(-1000/(fall*hz))
  const base=tau*rate*end/hz
  let pitch=tau*rate*(start-end)/hz,phase=0
  for(let i=i0;i<data.length&&level>.00001;i++){
   data[i]+=level*Math.sin(phase)
   phase+=base+pitch;pitch*=bend;level*=decay
  }
 }
 // A broad band of torn material or the rub between two cables. Sweep
 // the high and low poles together without changing the playback speed.
 function grain(at,ms,level,low,high,attack=1){
  const i0=Math.round(hz*at/1000),a=1-Math.exp(-tau*low/hz),b=1-Math.exp(-tau*high/hz)
  const decay=Math.exp(-1000/(ms*hz)),rise=Math.exp(-1000/(attack*hz))
  let f=0,s=0,soft=1
  for(let i=i0;i<data.length&&level>.00001;i++){
   const x=2*rnd()-1
   f+=b*(x-f);s+=a*(x-s)
   data[i]+=level*(f-s)*(1-soft)
   level*=decay;soft*=rise
  }
 }
 if(group===0){
  // Hardened die hitting a plate: short clamp, heavy press, bright
  // inharmonic ring. A quiet spring return breaks the tail only once.
  grain(0,5,1.24,710,12600,.3)
  mode(0,13,.47,560,278,6)
  const strike=16+take
  mode(strike,67,.72,184,69,10)
  mode(strike,21,.32,370,137,7)
  grain(strike,15,1.33,220,8700,.28)
  for(const [pitch,loss,gain] of [[798,52,.17],[1596,67,.128],[2145,103,.22],[3263,72,.18],[4826,34,.118],[6319,21,.08]]){
   mode(strike+rnd(),loss,gain,pitch*(.992+.016*rnd()))
  }
  grain(strike+23,9,.61,1300,8100,.28)
  mode(strike+23,43,.14,2462)
  const lift=112+14*rnd()
  grain(lift,12,.42,610,7900,.21)
  mode(lift,38,.128,1289);mode(lift,48,.1,3611)
 }else if(group===1||group===2){
  // Wet membrane rupture: hollow compression, a short scatter of fluid,
  // then a softer slap. Incoming hits have a deeper, muffled contact.
  const own=group===2,weight=own?.81:1
  mode(0,own?60:36,.62,weight*241,weight*89,9)
  mode(3,18,.32,weight*473,weight*151,6)
  grain(0,7,.57,410,own?5300:10400,.2)
  grain(2,40,1.32,92,own?1120:1700,.7)
  const tear=21+6*rnd()
  grain(tear,16,1.37,430,own?3900:6900,.5)
  mode(tear,14,.27,485,162,4)
  for(let n=0;n<29;n++){
   const at=tear+6+rnd()**1.24*155,intensity=.5*Math.exp(-at/116)
   const pitch=(315+rnd()*956)*weight
   mode(at,1.5+3.5*rnd(),intensity,pitch,pitch*(1.45+rnd()),2.7)
   grain(at,4,intensity*1.25,640,own?4160:7550,.16)
  }
  const slap=65+rnd()*13
  grain(slap,16,.63,170,own?1630:3540,.52)
  mode(slap,21,.138,327,105,5)
  if(own)mode(24,51,.27,121,61,24)
 }else if(group===3){
  // Dry fibers under rising tension. Excite a moving resonance with
  // friction noise rather than playing a sustained pitched tone.
  const envRate=1-Math.exp(-tau*2100/hz),decay=Math.exp(-tau*97/hz)
  let slow=0,old=0,older=0
  for(let i=0;i<data.length;i++){
   const u=i/data.length,shape=u*(2-u),pulse=8*u+13*u*u
   const freq=rate*(348+520*shape+19*Math.sin(53*u))
   const v=2*rnd()-1
   slow+=envRate*(v-slow)
   const room=2*decay*Math.cos(tau*freq/hz)*old-decay*decay*older+slow*.012
   older=old;old=room
   data[i]=room*(.19+.81*shape)*(.7+.15*Math.sin(68*u)+.33*Math.exp(-12*(pulse%1)))
  }
  for(let n=0;n<12;n++){
   const u=(n+rnd()*.6)/12
   grain(32+636*u,8,.16+u*.17,620,4300,.8)
   mode(32+636*u,9,.054+u*.058,492+427*u,515+444*u)
  }
 }else{
  // Elastic snap and the slower return of the limbs, with a detuned
  // second strand. The existing flight tail continues past this take.
  grain(0,9,.86,1100,11500,.18)
  grain(8,30,.68,260,3700,1.4)
  mode(0,36,.39,1257,446,10)
  mode(2,56,.34,635,229,14)
  mode(3,69,.29,422,151,17)
  mode(6,58,.24,427,154,16)
  mode(13,41,.25,232,93,16)
  const kick=27+4*rnd()
  grain(kick,7,.48,850,5300,.5)
  mode(kick,23,.14,540,325,7)
  grain(66,18,.24,130,1800,1.7)
 }
 let slow=0,peak=0
 const lp=1-Math.exp(-tau*33/hz)
 for(let i=0;i<data.length;i++){
  slow+=lp*(data[i]-slow)
  const edge=Math.min(1,i/(hz*.00048),(data.length-i-1)/(hz*.016))
  data[i]=Math.tanh((data[i]-slow)*1.16)*edge
  peak=Math.max(peak,Math.abs(data[i]))
 }
 const gain=(group===0?.82:.715)/peak
 for(let i=0;i<data.length;i++)data[i]*=gain
 return data
}
