import {weaponTitle} from './weapon-title.mjs'
// Vicinity model. Rows bind an immutable world index, transaction revision and
// content key. Sorting or filtering a panel cannot redirect a pending request.
import {entries,supplies,options} from './arsenal.mjs'
import {guns} from './world.mjs'
import {part,gunFor,atlasRow,primaries,firearms,slotFull,isSidearm,quickSlots,has,mountPlan,magazine} from './loadout.mjs'
import {itemLabel,suppliesKit} from './support.mjs'
import {bowIcon} from './fittings.mjs'
import {supplyIcon} from './wheel.mjs'

export const preview=i=>i===12?bowIcon():'<i class="preview" style="--row:'+(i>12?i-1:i)+'" aria-hidden="true"></i>'
const supplyMark=a=>'<span class="supplyIcon">'+supplyIcon(suppliesKit.indexOf(a))+'</span>'
const ammoIcon='<svg viewBox="0 0 36 32" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 28V11l3-7 3 7v17zm9 0V11l3-7 3 7v17zm9 0V11l3-7 3 7v17zM6 24h6m3 0h6m3 0h6"/></svg>'
// Keep the order shown to the player through a short G-key selection, even
// if the reticle moves. A recycled death pack must never inherit focus.
const lootKey=k=>k.i+':'+(k.l.pack??'')
export class PickupFocus{
 clear(){this.until=0;this.order=null;this.visible=null}
 arrange(rows,unarmed,pitch,now){
  if(unarmed&&pitch>-.56){
   const first=rows.findIndex(k=>k.add?.gun>=0&&k.l.t!==5&&k.d<2.5)
   if(first>0)rows.unshift(...rows.splice(first,1))
  }
  if(!this.order)return rows
  if(now>=this.until||!rows.some(k=>k.add&&lootKey(k)===this.order[0])){
   this.order=null;return rows
  }
  const priority=k=>k.add?(this.order.indexOf(lootKey(k))+1||1000):2000
  return rows.sort((a,b)=>priority(a)-priority(b))
 }
 show(rows){this.visible=rows.filter(k=>k.add).map(lootKey)}
 cycle(rows,now){
  if(!this.visible||this.visible.length<2)return
  const next=rows.find(k=>k.add&&lootKey(k)===this.visible[1])
  if(!next)return
  this.order=this.visible=[...this.visible.slice(1),this.visible[0]]
  this.until=now+2600
  return next
 }
}
export function vicinity(p,s,prior){
 return options(p,s,s.items,s.drops,prior,undefined,true).sort((a,b)=>Number(b.i===prior)-Number(a.i===prior)||a.d-b.d||a.i-b.i)
}
export function fieldList(L,s,near,selected,filter){
 const primary=primaries.includes(selected)?selected:primaries.find(i=>has(s,i))
 const tabs=[L('全部','All'),L('武器','Arms'),L('配件','Parts'),L('补给','Kit')]
 const filters=tabs.map((t,j)=>'<button data-filter="'+j+'" aria-pressed="'+(j===filter)+'">'+t+'</button>').join('')
 let rows=0
 const list=near.map(({i,l,add,d})=>{
  const packed=l.t===5,rev=l.rev||0
  const dataset=' data-loot="'+i+'" data-rev="'+rev+'" '
  const contents=packed?entries(l.contents):[{key:'',gun:gunFor(l.t),part:part(l.t)?.id,supply:itemLabel(l.t)}]
  const html=contents.map(r=>{
   const gun=r.gun,mod=part(r.part),aid=r.supply
   const tab=gun>=0||r.ammo>=0?1:mod?2:3
   if(filter&&filter!==tab)return ''
   const take=packed?supplies(s,l,r.key):add
   const rack=isSidearm(gun)?quickSlots(s)[2]:primary
   const swap=!take&&firearms.includes(gun)&&slotFull(s,gun)&&!has(s,gun)
   const direct=mod&&firearms.some(i=>has(s,i)&&mountPlan(s,i,mod.id).draft)
   const able=take||swap||direct
   let label,icon,detail='',cls='kit'
   if(gun>=0){
    const g=guns[gun]
    cls='weapon';icon=preview(gun);label=weaponTitle(L,gun)+(!packed&&l.kit?L(' · 满配',' · Fully fitted'):'')
    if(g.arrowSpeed)detail=(packed?l.contents.rounds[gun]||0:g.mag)+L(' 支箭 · 不可补充',' arrows · No refills')
    else detail=packed?(l.contents.rounds[gun]||0)+L(' 发 · 需换弹',' rds · reload'):has(s,gun)?L('相同武器 · 回收弹药','Duplicate · ammo'):g.damage+(g.pellets?' × '+g.pellets:'')+L(' 伤害 · ',' DMG · ')+magazine(gun,l.kit)+L(' 发',' rds')
   }else if(mod){
    cls='part';label=L(...mod.name);icon=preview(atlasRow(mod.id))
    const can=mod.allow.includes(selected)&&mountPlan(s,selected,mod.id).draft
    const auto=take?.mounted?.find(m=>m.t===mod.id)
    detail=auto?L('自动装配 · ','Auto-fit · ')+weaponTitle(L,auto.i):can?L('适配 ','Fits ')+weaponTitle(L,selected)+L(' · 拖放装配',' · drag to fit'):L(...mod.hint)
    if(auto||can)cls+=' matched'
   }else if(aid){
    label=L(...aid.title)
    icon=supplyMark(aid)
    detail='+'+aid.value+' · '+aid.duration+' s · '+(s[aid.key]||0)+'/'+aid.limit
   }else{
    label=(r.ammo>=0?weaponTitle(L,r.ammo)+' ':'')+L('弹药','Ammo')
    icon=ammoIcon;detail=r.ammo>=0&&!has(s,r.ammo)?L('需要对应枪械','Gun required'):L('补充备弹','Reserve rounds')
   }
   rows++
   const action=swap?L('换下 ','Swap ')+weaponTitle(L,rack):take?.mounted?.length?L('拾取并装配','Take + fit'):take?L('拾取','Take'):direct?L('拖放装配','Drag to fit'):L('不可取','Unavailable')
   return '<button class="offerRow '+cls+'" '+dataset+'data-key="'+r.key+'" '+(able?'draggable="true"':'disabled')+
    (mod?' data-field-part="'+mod.id+'"'+(!take&&direct?' data-fit-only="1"':''):'')+
    (swap?' data-swap="'+rack+'"':'')+'><span class="lootArt">'+icon+'</span><span class="lootDesc"><b>'+label+(r.n?' ×'+r.n:'')+'</b><small>'+detail+'</small></span><em>'+action+'</em></button>'
  }).join('')
  if(!html)return ''
  const title=packed?L('战利品包','Field pack'):L('地面','Ground')
  return '<div class="lootSource"><span>'+title+'　'+d.toFixed(1)+' m</span>'+(packed&&add&&!filter?'<button '+dataset+'data-key="">'+L('快速收取','Collect')+'</button>':'')+'</div>'+html
 }).join('')
 const idle=near.length?L('附近没有此类物资','No matching items'):L('附近没有可拾取物资','Nothing in reach')
 return '<section class="vicinity"><h3>'+L('附近物资','VICINITY')+'　'+rows+'</h3><div class="lootFilters">'+filters+'</div><div class="lootScroll">'+(list||'<div class="lootEmpty"><b>◇</b>'+idle+'<small>'+L('小地图上金色为枪械，蓝色为配件。','Gold marks guns, blue marks attachments.')+'</small></div>')+'</div></section>'
}
