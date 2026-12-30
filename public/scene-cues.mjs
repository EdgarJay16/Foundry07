// A late pick may be acknowledged in the same packet that starts combat.
// Correlate the specific card and stage, including pre-match draft time.
export function draftFeedback(){
 let pending,confirmed,until=0
 const key=m=>[m.round,m.seed,m.zone?.ex?.i,m.id].join('/')
 return {
  reset(){pending=confirmed=undefined;until=0},
  request(m,slot,now=performance.now()){
   const e=m.zone?.ex,card=e?.hands?.[m.id]?.[slot]
   if(!Number.isInteger(card)||e.phase!==0||e.cards[m.id]?.length!==e.i)return
   pending={key:key(m),card:card.toString(36),expires:now+1500}
  },
  accept(m,now=performance.now()){
   if(!pending)return false
   if(m.phase!=='play'||pending.key!==key(m)||now>pending.expires){pending=undefined;return false}
   const e=m.zone.ex,code=e.cards[m.id]?.[e.i]
   if(code===undefined)return false
   const match=code===pending.card&&e.phase<=1
   pending=undefined
   if(match){confirmed=key(m);until=now+1200}
   return match
  },
  visible(m,now=performance.now()){return now<until&&confirmed===key(m)}
 }
}

// Emit an edge from the local player's confirmed state, never the click
// or the camera target. A reconnect is silent.
export function sceneNotice(map,prev,m){
 if(!m||m.phase!=='play'||m.time<0||!m.zone)return
 const z=m.zone,e=z.ex,id=m.id
 const same=prev?.phase==='play'&&prev.round===m.round&&prev.id===id
 const last=same?prev.zone:undefined
 if(e){
  const before=last?.ex
  if(before?.i!==e.i||before.phase!==0)return
  if(e.phase===1)return map==='tide'?'fxStarbayChime':'fxStationClock'
  return
 }
 if(map!=='foundry'&&map!=='school')return
 if(map==='school'&&z.warning>=0&&((!same||prev.time<0)?m.time<1:last?.stage!==z.stage))return 'fxSchoolBell'
 if(!same)return
 if(z.closing&&!last?.closing)return 'fxRingBell'
 if(map==='foundry'&&m.players[id]?.drop?.stage===3&&[1,2].includes(prev.players[id]?.drop?.stage))return 'fxCanopy'
}

// Short, original mechanical cues. Both clients render the same mono PCM.
// Each impact excites independent damped modes, not a pitched sample loop.
export function sceneCues(rate){
 const bank=new Map(),hz=Math.PI*2
 function clip(id,duration,sculpt){
  const data=new Float32Array(Math.ceil(rate*duration))
  let seed=0x36af417
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1)
  function contact(at,level,modes){
   const start=Math.round(at*rate)
   for(const [f,amp,decay] of modes){
    const w=hz*f/rate,r=Math.exp(-1/(decay*rate)),c=2*Math.cos(w)*r
    const end=Math.min(data.length,start+Math.ceil(7*decay*rate))
    let a=0,b=Math.sin(w)*r*amp*level
    for(let i=start;i<end;i++){
     const x=c*b-r*r*a
     data[i]+=a
     a=b;b=x
    }
   }
  }
  function air(at,time,level,cutoff,high,attack){
   let low=0,dc=0
   const start=Math.round(at*rate),end=Math.min(data.length,start+Math.round(time*rate))
   const k=1-Math.exp(-hz*cutoff/rate),h=1-Math.exp(-hz*high/rate)
   for(let i=start;i<end;i++){
    const t=(i-start)/(end-start)
    low+=k*(noise()-low);dc+=h*(low-dc)
    data[i]+=(low-dc)*level*Math.min(1,t/attack)*(1-t)**2
   }
  }
  sculpt(contact,air)
  let peak=0
  for(let i=0;i<data.length;i++){
   data[i]*=Math.min(1,i/(rate*.0015),(data.length-1-i)/(rate*.035))
   peak=Math.max(peak,Math.abs(data[i]))
  }
  for(let i=0;i<data.length;i++)data[i]*=.73/peak
  bank.set(id,data)
 }
 clip('fxDraftLock',.39,(strike,air)=>{
  // Sliding inlay and two detents, followed by a small glass resonance.
  air(0,.095,1.3,3400,650,.48)
  strike(.021,.76,[[438,.55,.018],[1727,.32,.013],[3114,.17,.011]])
  strike(.085,1,[[309,.69,.028],[1037,.44,.085],[2083,.15,.047],[3410,.08,.02]])
  air(.081,.05,.95,5100,1600,.04)
 })
 clip('fxStationClock',.94,(strike,air)=>{
  // Escapement and a large station clock bell with slight beating.
  for(const t of [0,.168]){
   strike(t,.68,[[567,.71,.023],[1017,.27,.027],[2320,.31,.014]])
   air(t,.053,1.5,4500,720,.07)
  }
  strike(.32,1,[[386,.23,.205],[773,.57,.18],[778,.19,.207],[1101,.29,.116],[1734,.18,.084]])
  strike(.424,.13,[[773,.57,.19],[1101,.29,.102]])
 })
 clip('fxStarbayChime',.79,(strike,air)=>{
  // A token trips the spring on a midway prize bell.
  strike(0,.74,[[699,.72,.041],[2872,.22,.021],[3310,.18,.013]])
  air(.02,.184,.52,4100,1150,.58)
  for(const [t,a] of [[.105,.82],[.193,.54],[.248,.22]]){
   strike(t,a,[[1298,.57,.148],[1313,.28,.109],[1970,.25,.095],[3021,.21,.07]])
  }
 })
 clip('fxCanopy',.93,(strike,air)=>{
  // Opening rush, nylon snap and the small buckles taking the load.
  air(0,.9,3.1,815,164,.15)
  air(.08,.29,1.04,3900,700,.058)
  strike(.091,.66,[[109,.62,.081],[197,.47,.051],[412,.23,.034]])
  for(const t of [.146,.182,.237,.285,.391,.5]){
   air(t,.098,.62,4300,630,.14)
   strike(t,.26,[[650,.36,.022],[1610,.25,.041],[2960,.17,.014]])
  }
 })
 clip('fxSchoolBell',.92,(strike,air)=>{
  // Uneven repeated clapper contacts in a thin enamel shell.
  for(const [n,at] of [0,.073,.15,.221,.30,.371,.454].entries()){
   strike(at,n%2?.64:.89,[[948,.49,.142],[963,.18,.125],[1461,.32,.094],[2664,.16,.064]])
   air(at,.047,.51,4500,1300,.12)
  }
 })
 clip('fxRingBell',.68,(strike,air)=>{
  // Distinct paired warning strikes, shorter and lower than either map bell.
  for(const at of [0,.233]){
   strike(at,.9,[[538,.64,.087],[672,.25,.052],[1125,.21,.083],[2190,.13,.035]])
   air(at,.065,.6,3900,420,.07)
  }
 })
 return bank
}
