// Shared item metadata. An action reserves time, never inventory. Spend the item
// only at completion, while the same transaction still owns the use timer.
export const armorUnit=25,armorCap=4*armorUnit,spawnArmor=2*armorUnit
// Ground id 14 is the legacy single insert. Keep old authored sites valid.
export const isPlate=t=>t===3||t===14||t===17
export const suppliesKit=[
 {key:'med',type:'heal',t:4,title:['医疗包','Med kit'],stat:'hp',duration:4,value:58,limit:3,cap:100},
 {key:'wraps',type:'wrap',t:16,title:['急救绷带','Bandage'],stat:'hp',duration:2,value:24,limit:5,cap:100},
 {key:'plates',type:'plate',t:3,title:['小护甲板','Light plate'],stat:'armor',duration:2,value:armorUnit,limit:4,cap:armorCap},
 {key:'heavyPlates',type:'heavyPlate',t:17,title:['大护甲板','Heavy plate'],stat:'armor',duration:6,value:armorCap,limit:2,cap:armorCap}
]
export const itemAction=key=>suppliesKit.find(a=>a.type===key)
export const useDisplay=itemAction
export const itemLabel=t=>suppliesKit.find(a=>a.t===(t===14?3:t))
export function usePose(actor,since=0){
 const duration=actor.heal>0?itemAction(actor.use)?.duration||0:0
 actor.useDuration=duration
 actor.useProgress=duration?Math.min(1,Math.max(0,1-(actor.heal-since)/duration)):0
}
export function useStatus(p,item,counts=p){
 if(!item||!p.hp||p.drop)return 'invalid'
 if(p.load||p.heal||p.search||p.input?.fire)return 'busy'
 if(!(counts[item.key]>0))return 'missing'
 if(p[item.stat]>=item.cap)return 'reserve'
 return 'ok'
}
// Prefer a short interruptible action in contact. Save the full carrier
// for a protected six-second window or when the pouch cannot cover the gap.
export function recovery(p,t,safe){
 const missing=armorCap-p.armor
 const hurt=p.hp<88,urgent=p.hp<=40
 const recent=t-p.underFire<2.3
 const contact=p.memory?.until>t
 const exposed=contact&&!safe
 const brief=recent||exposed
 // Never commit to a long treatment after losing a pursuer around a corner.
 // A bot must break contact before spending six seconds on the full carrier.
 const pressure=exposed&&t-(p.lostAt??-99)<1.26
 if(pressure&&p.hp>25)return null
 const medical=p.wraps&&(brief||p.hp>=68||!p.med)?'wrap':p.med?'heal':null
 if(urgent&&medical)return medical==='heal'&&exposed?null:medical
 if(p.hp<60&&!brief&&p.med)return 'heal'
 if(p.weapon!==3&&missing>0&&t-p.underFire>.65){
  if(p.plates&&(brief||missing<=armorUnit*Math.min(2,p.plates))&&missing>=12)return 'plate'
  if(!brief&&p.heavyPlates&&missing>=2*armorUnit&&(!contact||t-(p.lostAt??-99)>2.65))return 'heavyPlate'
  if(p.plates&&missing>=12)return 'plate'
 }
 return hurt&&medical&&(!exposed||medical==='wrap')?medical:null
}
export function beginUse(p,item){
 const status=useStatus(p,item)
 if(status!=='ok')return status
 p.use=item.type;p.heal=item.duration
 p.sight=0;p.ads=false
 return status
}
export function interrupt(p){p.use='';p.heal=0}
export function advanceUse(p,dt){
 if(!(p.heal>0))return
 const a=itemAction(p.use)
 if(!a||!p.hp||!p[a.key]||p[a.stat]>=a.cap)return interrupt(p)
 if((p.heal-=dt)>1e-7)return
 p[a.key]--;p[a.stat]=Math.min(a.cap,p[a.stat]+a.value)
 interrupt(p)
}
