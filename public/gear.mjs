import {weaponTitle} from './weapon-title.mjs'
import {reloadTime,part,slots,magazine,has,magnification,recoilScale,sightRate,sightSway,attachments,mountPlan,quickSlots} from './loadout.mjs'
import {guns} from './world.mjs'
import {handling} from './recoil.mjs'

export function comparison(L,weapon,bits,a,remove=false){
 const other=attachments.find(o=>o.slot===a.slot&&(bits&o.bit))
 if(!a.allow.includes(weapon))return L('适配武器　','Compatible　')+a.allow.map(i=>weaponTitle(L,i)).join(' / ')
 if(!remove&&other===a)return L('同款配件已装配','Already installed')
 const after=(bits&~slots[a.slot])|(remove?0:a.bit)
 const changes=[
  [['容量','Mag'],v=>magazine(weapon,v),''],
  [['倍率','Zoom'],v=>+magnification(weapon,v).toFixed(2),'×'],
  [['垂直后坐','Vertical recoil'],v=>Math.round(recoilScale(v).vertical*100),'%'],
  [['水平后坐','Horizontal recoil'],v=>Math.round(recoilScale(v).horizontal*100),'%'],
  [['瞄具横摆系数','Sight sway factor'],v=>handling[weapon].ironYaw?Math.round(sightSway(v)*100):100,'%'],
  [['开镜','ADS'],v=>Math.round(1000/sightRate(weapon,v)),' ms'],
  [['换弹','Reload'],v=>+reloadTime(weapon,v).toFixed(2),' s'],
  [['瞄准散布','ADS spread'],v=>v&2?79:v&64?87:100,'%'],
  [['移动散布','Moving spread'],v=>v&16?80:100,'%'],
  [['枪声','Report'],v=>v&32?L('抑制','Quiet'):L('标准','Normal'),'']
 ]
 const deltas=[]
 for(const [name,score,unit] of changes){
  const left=score(bits),right=score(after)
  if(left!==right)deltas.push(L(...name)+' '+left+unit+' → '+right+unit)
 }
 const prefix=remove?L('拆下 ','Remove ')+L(...a.name):other?L(...other.name)+' → '+L(...a.name):L(...a.name)
 return prefix+'　'+deltas.join('　')
}

export function gestures(panel,L,context,select,dispatch,fieldFit,preview=()=>{}){
 let drag=0,armed=null,timer,lastPick,field
 const say=s=>{const el=panel.querySelector('.gearAdvice');if(el)el.textContent=s}
 const inspect=node=>{
  const row=node?.closest('[data-part],[data-field-part],[data-act="remove"]')
  if(!row){preview();return say('')}
  const {s,i}=context(),id=Number(row.dataset.part||row.dataset.fieldPart||row.dataset.index)
  if(!part(id))return
  preview(part(id),!!row.dataset.act)
  say(comparison(L,i,s.mods[i],part(id),!!row.dataset.act))
 }
 function reset(){
  if(armed){armed.textContent=armed.dataset.title;armed.classList.remove('armed');armed=null}
  clearTimeout(timer)
  drag=0;field=null;panel.classList.remove('dragging','acquiring')
  for(let el of panel.querySelectorAll('.available,.hovering'))el.classList.remove('available','hovering')
 }
 function destination(el){
  const {s,i}=context(),a=part(drag)
  if(!a||!el)return -1
  const target=el.closest('[data-mount],[data-act="select"]')
  if(!target)return -1
  const id=target.dataset.mount!=null?i:Number(target.dataset.index)
  if(target.dataset.mount!=null&&+target.dataset.mount!==a.slot)return -1
  if(field&&!mountPlan(s,id,a.id).draft)return -1
  return has(s,id)&&a.allow.includes(id)&&!(s.mods[id]&a.bit)?id:-1
 }
 panel.addEventListener('focusin',e=>inspect(e.target))
 panel.addEventListener('pointerover',e=>{if(!drag)inspect(e.target)})
 panel.addEventListener('pointerleave',()=>{if(!drag)inspect(null)})
 panel.addEventListener('dragstart',e=>{
  const item=e.target.closest('[data-part],[data-field-part]')
  if(!item&&e.target.closest('.offerRow'))return
  if(!item)return e.preventDefault()
  reset();field=item.dataset.fieldPart?item:null;drag=+(item.dataset.part||item.dataset.fieldPart)
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(drag))
  panel.classList.add('dragging')
  if(field&&!field.dataset.fitOnly)panel.classList.add('acquiring')
  for(const el of panel.querySelectorAll('[data-mount],[data-act="select"]'))el.classList.toggle('available',destination(el)>=0)
  say(field&&!field.dataset.fitOnly?L('拖至补给栏收纳，拖至高亮处直接装配','Store in Supplies or drop on a highlighted mount'):L('拖到高亮武器或对应槽位','Drop on a highlighted weapon or slot'))
 })
 panel.addEventListener('dragover',e=>{
  if(!drag)return
  const id=destination(e.target),target=e.target.closest('.available')
  if(field&&id<0&&e.target.closest('.bagBody section:nth-child(2)')&&!field.dataset.fitOnly){
   e.preventDefault();e.dataTransfer.dropEffect='move'
   say(L('松开收进背包','Release to store in pack'))
  }
  for(const el of panel.querySelectorAll('.hovering'))if(el!==target)el.classList.remove('hovering')
  if(id<0)return
  e.preventDefault();e.dataTransfer.dropEffect='move'
  target?.classList.add('hovering')
  const {s}=context()
  say(comparison(L,id,s.mods[id],part(drag)))
 })
 panel.addEventListener('drop',e=>{
  if(!drag)return
  e.preventDefault()
  const i=destination(e.target),t=drag,offer=field
  reset();inspect(null)
  if(offer){
   if(i>=0)fieldFit(offer,i)
   else if(e.target.closest('.bagBody section:nth-child(2)')&&!offer.dataset.fitOnly)fieldFit(offer)
   return
  }
  if(i>=0&&context().s.bag.includes(t)){select(i);dispatch('fit',t)}
 })
 panel.addEventListener('dragend',()=>{reset();inspect(null)})
 panel.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
  const {s,i}=context(),keys=quickSlots(s),all=keys.filter(id=>id!==3&&has(s,id))
  if(!all.length)return
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
   e.preventDefault()
   const n=all[(all.indexOf(i)+(e.code==='ArrowRight'?1:-1)+all.length)%all.length]
   select(n);panel.querySelector('[data-act="select"][data-index="'+n+'"]')?.focus()
  }
  if(/^Digit[1-3]$/.test(e.code)&&all.includes(keys[+e.code[5]-1]))select(keys[+e.code[5]-1])
  if(e.code==='Enter'&&e.target.dataset.act==='select'){e.preventDefault();dispatch('equip',+e.target.dataset.index)}
 })
 return {
  reset,
  selectWeapon(n){
   reset()
   if(lastPick?.i===n&&performance.now()-lastPick.at<350){
    lastPick=null;dispatch('equip',n);return
   }
   lastPick={i:n,at:performance.now()};select(n)
  },
  confirm(button){
   if(armed===button){reset();return true}
   reset();armed=button
   button.dataset.title=button.textContent
   button.classList.add('armed');button.textContent=L('确认放下','Confirm')
   timer=setTimeout(reset,2100)
   return false
  }
 }
}
