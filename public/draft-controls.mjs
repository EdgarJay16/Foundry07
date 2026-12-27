// Gun-column intent applies to one hand and survives reconnection. Only an authoritative
// snapshot can confirm a swap or an installed card, including on reconnect.
let key='',gun=-1,pendingUntil=0,syncUntil=0
export function draftModel(m,now=performance.now()){
 const e=m.zone.ex,tag=[m.round,m.seed,e.i,m.id].join('/')
 if(tag!==key){key=tag;pendingUntil=syncUntil=0}
 const sent=e.intents?.[m.id]??-1
 if(sent===gun||now>=syncUntil){gun=sent;syncUntil=0}
 const swapped=e.rerolls?.[m.id]??-1
 if(swapped>=0)pendingUntil=0
 return {gun,swapped,waiting:pendingUntil>now}
}
export function draftAction(m,type,slot,send,now=performance.now()){
 const e=m?.zone?.ex
 if(m?.phase!=='play'||e?.phase!==0||e.cards[m.id].length!==e.i)return
 const {swapped,waiting}=draftModel(m,now)
 if(type==='reroll'&&slot==null)slot=gun<0?1:gun
 if(waiting||!Number.isInteger(slot)||slot<0||slot>2)return
 if(type==='gun'){
  gun=gun===slot?-1:slot;syncUntil=now+1800
  send({type:'draft',stage:e.i,intent:gun});return
 }
 if(type==='reroll'&&swapped<0){
  pendingUntil=now+2400
  send({type:'draft',stage:e.i,reroll:slot})
 }
 if(type==='pick')send({type:'draft',stage:e.i,pick:slot,gunSlot:gun<0?slot:gun,seenReroll:swapped})
}
