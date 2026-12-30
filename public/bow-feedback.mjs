import {bowCant,fullDraw,steadyUntil,tension} from './archery.mjs'

// The string unloads immediately. The bow and both wrists take a moment
// to roll back after a shot or let-down. Share that angle with the reticle.
export function bowRoll(ticks,ads,previous,dt){
 const target=bowCant(ticks,ads)
 if(previous==null||target<=previous)return target
 return target+(previous-target)*Math.exp(-12*dt)
}

// This meter belongs to the local first-person view. Don't trigger another
// ready cue on a one-tick correction at the edge of the steady window.
export function bowFeedback(meter,play){
 let stop,anchored=false,strained=false,previous=0,mode='',number=-1
 if(meter)meter.innerHTML='<i></i><b></b><i></i><small></small>'
 function clear(slack=false){
  stop?.();stop=null
  if(slack&&previous)play('bowSlack',.31)
  anchored=strained=false;previous=0
  if(meter&&!meter.hidden)meter.hidden=true
 }
 function update(ticks,spectating=false,optic=0){
  if(!(ticks>0)){if(previous)clear();return}
  const q=ticks<fullDraw?Math.min(.99,tension(ticks)):1
  if(!spectating){
   if(!previous)stop=play('bowDraw',.34,null,false,0,1)
   if(!anchored&&ticks>=fullDraw){
    stop?.();stop=null
    anchored=true
    play('bowAnchor',.31)
   }
   if(!strained&&ticks>steadyUntil){
    strained=true
    play('bowTension',.23)
   }
  }
  previous=ticks
  if(!meter)return
  if(meter.hidden)meter.hidden=false
  if(meter.dataset.optic!==String(optic))meter.dataset.optic=optic
  const next=q<.18?'low':ticks<fullDraw?'draw':ticks<=steadyUntil?'ready':'tired'
  if(mode!==next)meter.dataset.phase=mode=next
  const n=Math.floor(q*100)
  if(number!==n){
   number=n
   meter.style.setProperty('--tension',q.toFixed(3))
   meter.lastElementChild.textContent=n+'%'
  }
 }
 return {update,clear}
}
