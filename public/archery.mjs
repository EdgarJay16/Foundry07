// Simulation timestamps (30 Hz), shared by the room, practice and prediction.
// Only button edges travel upstream. Neither elapsed time nor strength is trusted.
// Animation and sound use the exact threshold. The referee can first
// observe it on the following whole tick. Keep the steady window intact.
export const fullDrawThreshold=23+.15*30
export const bowId=12,fullDraw=Math.ceil(fullDrawThreshold),minimumDraw=fullDraw,steadyUntil=fullDraw+29,drawLimit=steadyUntil+36
// Clockwise screen angle. The sight axis, held bow and remote pose level
// together in the last fifth of the pull, with or without magnification.
export function bowCant(ticks=0,ads=0){
 const t=Math.max(0,Math.min(1,(ticks/fullDraw-.8)*5))
 return (18+14*ads)*(1-t*t*(3-2*t))*Math.PI/180
}
export const nockTime=.46
export const tension=ticks=>Math.min(1,Math.max(0,ticks||0)/fullDrawThreshold)
export const fatigue=ticks=>Math.min(1,Math.max(0,(ticks||0)-steadyUntil)/(drawLimit-steadyUntil))
export const arrowSpread=ticks=>(1-tension(ticks))**2*.021+fatigue(ticks)*.0028

export function bowStep(actor,input,canDraw){
 const held=actor.drawTicks||0
 // A neutral sample is a let-down, never a shot (focus loss, inventory,
 // climb, cancel or network timeout). A loose edge must follow a real pull.
 if(!canDraw||!input.fire&&!input.loose||input.fire&&input.loose){
  actor.drawTicks=0
  return 0
 }
 if(input.loose){
  actor.drawTicks=0
  if(input.seq!=null&&input.seq===actor.drawSeq)return 0
  actor.drawSeq=input.seq
  return held>=minimumDraw?held:0
 }
 // The server calls this once per simulation tick. A retained held input
 // continues through ordinary inter-packet jitter up to its input timeout.
 actor.drawTicks=Math.min(drawLimit,held+1)
 return 0
}

export function arrowProfile(g,ticks){
 const q=tension(ticks)
 if(q===1)return g
 return {...g,arrowSpeed:g.arrowSpeed*(.34+.66*q),damage:g.damage*(.28+.72*q)}
}
