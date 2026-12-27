import {guns} from './world.mjs'
import {capacity,attachments,reloadTime,armorCap,recoilScale,sightSway} from './loadout.mjs'
import {handling} from './recoil.mjs'
import {meleeIcon,bowIcon} from './fittings.mjs'
import {meleeTitle} from './career-catalog.mjs'
import {hotkeys,rack} from './range.mjs'

export function rangeUI(range,L,{lock,leave,settings,changed,weaponLabel}){
 const root=document.createElement('div'),p=range.player
 const title=i=>i===3&&p.melee?meleeTitle(L,p.melee):guns[i].name
 const label=i=>i===3&&p.melee?L('近战','Melee'):weaponLabel(i)
 root.id='practice'
 document.body.dataset.range='1'
 const art=window.f07Asset?.('rack.png')||'assets/rack.png'
 root.style.setProperty('--rack','url("'+art+'")')
 const button=(cmd,label)=>'<button type="button" data-cmd="'+cmd+'">'+label+'</button>'
 const options={moving:L('移动靶','Motion'),armored:L('护甲 ','Armor ')+armorCap,endless:L('无限弹匣','No reload')}
 const metrics=[L('命中 / 开火','Hits / shots'),L('命中率','Accuracy'),L('爆头','Heads'),L('击倒','Downs'),L('伤害','Damage')]
 root.innerHTML=
  '<section class="rangeReport"><div><strong>07</strong>'+L('单人靶场','PRACTICE')+'<b></b></div><dl>'+
  metrics.map(k=>'<div><dt>'+k+'</dt><dd></dd></div>').join('')+'</dl></section>'+
  '<div class="rangeActions">'+button('settings',L('设置　F1','Settings　F1'))+button('leave',L('退出靶场　↗','Exit range　↗'))+'</div>'+
  '<section class="rangeSetup"><div class="rangeType"></div><div class="rangeMods"></div><small class="rangeRecoil"></small>'+
  '<h3>'+L('训练选项','Practice options')+'</h3><div class="rangeOpts">'+
  Object.entries(options).map(([key,label])=>button(key,label)).join('')+'</div>'+
  button('reset',L('回到起点 · 清空本枪记录　F','Restart this weapon　F'))+'</section>'+
  '<div class="rangeStart">'+button('start',L('点击试射　→','Start shooting　→'))+
  '<small>'+L('左键射击　右键瞄准　Tab 切换配件','Fire LMB　Aim RMB　Tab for loadout')+'</small></div>'+
  '<div class="rangeHint">'+L('滚轮 / 数字键 换枪　　R 换弹　　F 重置　　Tab 选枪与配件','Wheel / digits Switch　 R Reload　 F Reset　 Tab Loadout')+'</div>'+
  '<div class="rangeAmmo"><span></span><b></b><small></small></div>'+
  '<div class="rangeRack" role="group" aria-label="'+L('选择武器','Choose weapon')+'">'+
  rack.map((i,n)=>'<button data-gun="'+i+'" title="'+label(i)+'"><kbd>'+('1234567890-=]'[n])+'</kbd>'+(i===12?bowIcon():i===3&&p.melee?meleeIcon(p.melee):'<i style="--row:'+i+'"></i>')+'<b>'+title(i)+'</b></button>').join('')+'</div>'
 document.body.append(root)
 const get=q=>root.querySelector(q)
 const hintDefault=get('.rangeHint').textContent
 const gunName=get('.rangeReport b'),values=root.querySelectorAll('dd'),mods=get('.rangeMods')
 const ammo=get('.rangeAmmo'),count=get('.rangeAmmo b'),reserve=get('.rangeAmmo small'),status=get('.rangeAmmo span')
 let active='',previous=null,drawn=null
 function update(locked){
  if(previous!==locked){previous=locked;root.classList.toggle('firing',locked)}
  const i=p.weapon,s=range.scores[i],bits=p.bits
  // A frame can arrive much faster than the 30 Hz range simulation.
  // Avoid DOM writes and recoil/score formatting on identical snapshots.
  const tenth=Math.ceil(p.load*10)
  if(drawn&&drawn.i===i&&drawn.bits===bits&&drawn.opts===(+range.endless+2*range.moving+4*range.armored)&&
   drawn.ammo===p.mags[i]&&drawn.shots===s.shots&&drawn.damage===s.damage&&drawn.hits===s.hits&&drawn.heads===s.heads&&drawn.kills===s.kills&&drawn.melee===p.melee&&drawn.time===p.load)return
  drawn={i,bits,opts:+range.endless+2*range.moving+4*range.armored,ammo:p.mags[i],shots:s.shots,damage:s.damage,hits:s.hits,heads:s.heads,kills:s.kills,melee:p.melee,time:p.load}
  const key=[i,bits,p.melee,range.endless,range.moving,range.armored].join('/')
  if(active!==key){
   active=key;gunName.textContent=title(i)
   get('.rangeHint').textContent=i===12?L('40 支箭 · 不可补充　　40 米抬高约 1 米　　F 重置　　Tab 瞄具','40 arrows · No refills　 Aim 1 m high at 40 m　 F Reset　 Tab Optics'):hintDefault
   get('[data-cmd="endless"]').disabled=i===12
   for(const el of root.querySelectorAll('[data-gun]'))el.setAttribute('aria-pressed',+el.dataset.gun===i)
   for(const name of Object.keys(options))get('[data-cmd="'+name+'"]').setAttribute('aria-pressed',range[name])
   get('.rangeType').textContent=title(i)+'  /  '+label(i)
   const {vertical,horizontal}=recoilScale(bits)
   get('.rangeRecoil').textContent=i===12?L('箭矢有下坠 · 不可补给 · F 重置','Arrow drop · No refills · F to reset'):i===3?'':L('垂直后坐 ','Vertical recoil ')+Math.round(vertical*100)+'% · '+L('水平后坐 ','Horizontal recoil ')+Math.round(horizontal*100)+'%'
   const compatible=attachments.filter(a=>a.allow.includes(i)).sort((a,b)=>a.slot-b.slot)
   const hint=a=>L(...a.hint)+(a.slot===0&&handling[i].ironYaw?
    L(' · 瞄具横摆系数 ',' · sight sway factor ')+Math.round(sightSway(a.bit)*100)+'%':'')
   mods.innerHTML=compatible.map(a=>'<button data-mod="'+a.id+'" aria-pressed="'+!!(bits&a.bit)+'" title="'+hint(a)+'">'+L(...a.name)+'</button>').join('')||
    '<small>'+L('无可用配件','No compatible parts')+'</small>'
  }
  const score=[s.hits+' / '+s.shots,s.shots?Math.round(100*s.hits/s.shots)+'%':'—',s.heads,s.kills,s.damage]
  values.forEach((el,n)=>{if(el.textContent!==String(score[n]))el.textContent=score[n]})
  const remaining=i===3||range.endless&&i!==12?'∞':String(p.mags[i])
  if(count.textContent!==remaining)count.textContent=remaining
  const info=i===12?'/ 40':i===3?'':'/ '+capacity(p)+(range.endless?'':'  ·  ∞')
  if(reserve.textContent!==info)reserve.textContent=info
  const caption=p.load?L('换弹中 ','Reload ')+(tenth/10).toFixed(1)+' s':title(i)
  if(status.textContent!==caption)status.textContent=caption
  ammo.classList.toggle('isLoading',!!p.load)
  if(p.load)ammo.style.setProperty('--progress',String(1-p.load/reloadTime(i,bits)))
 }
 function select(i){
  if(range.select(i))changed(false)
 }
 function reset(){
  range.reset();changed(true)
 }
 root.addEventListener('click',e=>{
  const el=e.target.closest('button')
  if(!el)return
  const cmd=el.dataset.cmd
  if(cmd==='leave')return leave()
  if(cmd==='settings')return settings()
  if(cmd==='start')return lock()
  if(cmd==='reset')reset()
  else if(el.dataset.gun!==undefined)select(+el.dataset.gun)
  else if(el.dataset.mod!==undefined){if(range.mount(+el.dataset.mod))changed(false)}
  else if(cmd in options){range.setOption(cmd);if(cmd==='endless')changed(false)}
  update(false)
 })
 update(false)
 return {
  update,
  cycle(delta){select(rack[(rack.indexOf(p.weapon)+Math.sign(delta)+rack.length)%rack.length])},
  key(e,locked){
   const code=e.code,n=hotkeys.indexOf(code)
   if(n<0&&!['Tab','KeyB','KeyF','KeyR','KeyG','KeyH','KeyJ','KeyM','KeyV'].includes(code))return false
   e.preventDefault()
   if(e.repeat)return true
   if(n>=0)select(rack[n])
   if(code==='Tab'||code==='KeyB')locked?document.exitPointerLock():lock()
   if(code==='KeyF')reset()
   if(code==='KeyR'&&locked)range.reload()
   return true
  }
 }
}
