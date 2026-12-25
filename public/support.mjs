// Shared item metadata. An action reserves time, never inventory. Spend the item
// only at completion, while the same transaction still owns the use timer.
export const armorUnit=25,armorCap=4*armorUnit,spawnArmor=2*armorUnit
// Old hand-placed sites and new procedural plates all use the same transaction.
export const isPlate=t=>t===3||t===14||t===17
export const suppliesKit=[
 {key:'med',type:'heal',t:4,title:['医疗包','Med kit'],stat:'hp',duration:4.8,value:58,limit:3,cap:100},
 {key:'wraps',type:'wrap',t:16,title:['急救绷带','Bandage'],stat:'hp',duration:2.24,value:24,limit:5,cap:100}
]
export const itemAction=key=>suppliesKit.find(a=>a.type===key)
export const useDisplay=itemAction
export const itemLabel=t=>suppliesKit.find(a=>a.t===t)
export function useStatus(p,item,counts=p){
 if(!item||!p.hp||p.drop)return 'invalid'
 if(p.load||p.heal||p.search||p.input?.fire)return 'busy'
 if(!counts[item.key])return 'missing'
 if(p[item.stat]>=item.cap)return 'reserve'
 return 'ok'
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
