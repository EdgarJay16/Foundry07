// Shared item metadata. An action reserves time, never inventory. Spend the item
// only at completion, while the same transaction still owns the use timer.
export const suppliesKit=[
 {key:'med',type:'heal',t:4,title:['医疗包','Med kit'],stat:'hp',duration:4.8,value:58,limit:3,cap:100},
 {key:'plates',type:'plate',t:14,title:['备用插板','Spare plate'],stat:'armor',duration:2,value:35,limit:3,cap:75},
 {key:'wraps',type:'wrap',t:16,title:['急救绷带','Bandage'],stat:'hp',duration:2.24,value:24,limit:5,cap:100},
 {key:'repairs',type:'repair',t:17,title:['护甲修复包','Armor kit'],stat:'armor',duration:2,value:75,limit:1,cap:75}
]
export const itemAction=key=>suppliesKit.find(a=>a.type===key)
// A ground plate stays in the world until the timed use succeeds.
export const groundPlate={type:'fieldPlate',title:['就地装甲','Fitting armor'],duration:2}
export const useDisplay=key=>key===groundPlate.type?groundPlate:itemAction(key)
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
 p.use=item.type;p.heal=item.duration;p.plating=item.stat==='armor'
 p.sight=0;p.ads=false
 return status
}
export function interrupt(p){p.plateSite=null;p.use='';p.heal=0;p.plating=false}
export function advanceUse(p,dt){
 if(!(p.heal>0))return
 const a=itemAction(p.use)
 if(!a||!p.hp||!p[a.key]||p[a.stat]>=a.cap)return interrupt(p)
 if((p.heal-=dt)>1e-7)return
 p[a.key]--;p[a.stat]=Math.min(a.cap,p[a.stat]+a.value)
 interrupt(p)
}
