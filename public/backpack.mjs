import {weaponTitle} from './weapon-title.mjs'
import {fieldList,vicinity,preview} from './scavenge.mjs'
import {build,perks,family} from './augments.mjs'
import {arenaName,expedition} from './arena.mjs'
import {meleeTitle} from './career-catalog.mjs'
import {weaponView,meleeIcon} from './fittings.mjs'
import {gestures} from './gear.mjs'
import {supplyIcon} from './wheel.mjs'
import {suppliesKit} from './support.mjs'
import {guns} from './world.mjs'
import {atlasRow,bagCap,attachments,gunSlots,has,mask,magazine,slots,part,primaries,recoilScale,magnification,quickSlots} from './loadout.mjs'
export function backpack(L,send,lock,resetInput){
 const panel=document.createElement('dialog')
 panel.id='backpack'
 const sheet=window.f07Asset?.('rack.png')||'assets/rack.png'
 panel.style.setProperty('--kit-sheet','url("'+sheet+'")')
 panel.style.setProperty('--fit-sheet','url("'+(window.f07Asset?.('fittings.png')||'assets/fittings.png')+'")')
 panel.style.setProperty('--kit-rows',guns.length-1+attachments.length)
 panel.setAttribute('aria-labelledby','bagTitle')
 document.body.append(panel)
 let priority=-1,filter=0,selected=-1,state,player,key='',lastAction=0
 const ui=gestures(panel,L,()=>({s:state,i:selected}),n=>{selected=n;draw(state,player)},dispatch,receive,reflect)
 function reflect(part,remove=false){
  const frame=panel.querySelector('.assembly')
  if(!frame||!state)return
  const bits=mask(state,selected)
  const next=part?.allow.includes(selected)?(bits&~slots[part.slot])|(remove?0:part.bit):bits
  if(next!==+frame.dataset.kit)frame.outerHTML=weaponView(L,selected,bits,part,remove)
 }
 const title=a=>L(...a.name)
 const action=(label,cmd,index,extra='',disabled=false)=>'<button data-act="'+cmd+'" data-index="'+index+'" '+(disabled?'disabled':'')+' class="'+extra+'">'+label+'</button>'
 function close(restore=false){
  if(!panel.open)return
  cancelGun();ui.reset();panel.close();resetInput()
  if(restore)lock()
 }
 function open(s,p,prior=-1){
  if(panel.open)return close(true)
  if(!p?.hp||p.drop)return
  selected=p.weapon===3?quickSlots(s).find(i=>has(s,i))??3:p.weapon
  priority=prior;filter=0;key='';resetInput()
  // Mark the inventory visible before releasing capture. A synchronous
  // pointerlockchange must not also put the pause menu under the pack.
  panel.showModal()
  if(document.pointerLockElement)document.exitPointerLock()
  draw(s,p)
 }
 function draw(s,p){
  if(!panel.open)return
  if(!p?.hp||p.drop)return close()
  s={...s,weapon:p.weapon};state=s;player=p
  if(!has(s,selected)||selected===3)selected=p.weapon===3?gunSlots.find(g=>g!==3&&has(s,g))??3:p.weapon
  const i=selected,bits=mask(s,i),keys=quickSlots(s),owned=keys.filter(g=>has(s,g)&&g!==3)
  const near=expedition?[]:vicinity(p,s,priority)
  const stamp=[s.zone?.ex?.cards?.[p.id],filter,near.map(q=>q.i+'-'+(q.l.rev||0)),s.owned,s.rack,s.mods,s.bag,s.mags,s.ammo,...suppliesKit.map(a=>s[a.key]),!!p.heal,!!p.load,p.weapon,p.melee,p.hp,p.armor,i].join('|')
  // A refreshed snapshot must not replace the element holding pointer capture.
  if(gunDrag){
   if(gunDrag.signature===gunSignature(s,gunDrag.i))return
   cancelGun()
  }
  if(stamp===key)return
  ui.reset();key=stamp
  const shelf=panel.querySelector('.lootScroll')?.scrollTop||0
  const offsets=[...panel.querySelectorAll('.bagBody section')].map(n=>n.scrollTop)
  const left=panel.querySelector('.bagList')?.scrollTop||0
  const hint=panel.querySelector('output')?.textContent||''
  let head='<div class="bagHead"><div><small>'+L(...{tide:['星湾游乐园','STARBAY PARK'],relay:['星港总站','STARPORT CENTRAL'],foundry:['铸造厂 07','FOUNDRY 07'],school:['白桦教学楼','BIRCH ACADEMY'],train:['海峡特快','STRAIT EXPRESS']}[arenaName])+L('　 /　个人装备','　 /　 PERSONAL KIT')+'</small><h2 id="bagTitle">'+L('战术背包','Field pack')+'</h2></div>'+action('Esc　'+L('返回','Return'),'close',0)+'</div>'
  const weapons=owned.map(g=>action('<div><kbd>'+(keys.indexOf(g)+1)+'</kbd>　'+weaponTitle(L,g)+'<small>'+(p.weapon===g?L('手持','ACTIVE'):'')+'</small></div>'+preview(g)+'<span>'+s.mags[g]+(g===12?L(' 支箭',' arrows'):' / '+s.ammo[g])+'</span>','select',g,i===g?'selected':'')).join('')
  const mounts=slots.map((slot,k)=>{
   const a=attachments.find(a=>bits&a.bit&slot)
   const label=L(...[['瞄具','Optic'],['枪口','Muzzle'],['弹匣','Magazine'],['下挂','Underbarrel']][k])
   if(!attachments.some(a=>a.slot===k&&a.allow.includes(i)))return '<div class="fixedFit"><small>'+label+'</small><span>'+L('固定结构','Fixed')+'</span></div>'
   return '<div data-mount="'+k+'"><small>'+label+'</small>'+(a?action(preview(atlasRow(a.id))+'<span>'+title(a)+'　×</span>','remove',a.id):'<span>'+L('未装配','Empty')+'</span>')+'</div>'
  }).join('')
  const mods=[...new Set(s.bag)].sort((a,b)=>a-b).map(t=>{
   let a=part(t),same=bits&a.bit,allowed=a.allow.includes(i),n=s.bag.filter(k=>k===t).length
   return '<div class="bagItem" draggable="true" data-part="'+t+'"><div class="partName">'+preview(atlasRow(t))+'<div><b>'+title(a)+(n>1?' ×'+n:'')+'</b><small>'+L(...a.hint)+'</small></div></div>'+
    action(!allowed?L('不兼容','N/A'):same?L('已装配','Fitted'):bits&slots[a.slot]?L('替换','Swap'):L('装配','Fit'),'fit',t,'fit',same||!allowed)+
    (expedition?'':action(L('丢弃','Drop'),'part',t,'discard'))+'</div>'
  }).join('')
  const stat=(label,n)=>'<span>'+label+' <b>'+n+'</b></span>'
  const {vertical,horizontal}=recoilScale(bits)
 const spec=i===12?[
  stat(L('箭袋容量','Quiver'),guns[i].mag),stat(L('倍率','Zoom'),magnification(i,bits)+'×'),
  stat(L('箭速','Speed'),guns[i].arrowSpeed+' m/s'),stat(L('箭矢','Arrows'),L('不可补充','Fixed supply'))
 ].join(''):[
  stat(L('弹容量','Capacity'),magazine(i,bits)),stat(L('倍率','Zoom'),magnification(i,bits)+'×'),
  stat(L('垂直后坐','Vertical recoil'),Math.round(vertical*100)+'%'),
  stat(L('水平后坐','Horizontal recoil'),Math.round(horizontal*100)+'%')
 ].join('')
  const supply=(a,j)=>{
   const n=s[a.key]||0,busy=p.heal||p.load||s.search,full=p[a.stat]>=a.cap
   const title=!n?L('未携带','Empty'):full?L('已满','Full'):a.stat==='armor'?L('打甲','Equip'):L('使用','Use')
   return '<div class="bagItem doseItem '+(n?'stock':'')+'"><span class="supplyIcon">'+supplyIcon(j)+'</span><div><b>'+L(...a.title)+'　'+n+'/'+a.limit+'</b><small>+'+a.value+'　 /　'+a.duration+' s</small></div>'+action(title,'use'+a.type,0,'fit',!n||full||busy)+(expedition?'':action(L('丢弃','Drop'),a.type,0,'discard',!n||busy))+'</div>'
  }
  const main=i===3?'<section><h3>'+L('武器','WEAPONS')+'　0 / 2</h3><div class="bagRack">'+action('<div><kbd>4</kbd>　'+(p.melee?meleeTitle(L,p.melee):weaponTitle(L,3))+'</div>'+(p.melee?meleeIcon(p.melee):preview(3)),'select',3,'selected')+'</div>'+weaponView(L,3,0,null,false,p.melee)+'<p>'+(expedition?L('下一轮备战时选择装备。','Draft a kit next round.'):L('靠近地面的武器，按 F 拾取。','Press F to take a weapon nearby.'))+'</p></section>':'<section><h3>'+L('武器','WEAPONS')+'　'+owned.filter(g=>primaries.includes(g)).length+' / 2</h3><div class="bagRack">'+weapons+'</div>'+weaponView(L,i,bits)+'<div class="bagStats">'+spec+'</div>'+
   (attachments.some(a=>a.allow.includes(i))?'<div class="mounts">'+mounts+'</div>':'<p>'+L('左轮采用固定机械瞄具，不能安装配件。','The revolver has fixed sights and takes no attachments.')+'</p>')+
   '<div class="weaponTools">'+action(L('切换到手持','Equip'),'equip',i,'',p.weapon===i)+ (expedition?'':action(L('丢一匣备弹','Drop ammo'),'ammo',i,'',!s.ammo[i])+action(L('放下武器','Drop gun'),'weapon',i,'discard',i===3))+'</div><div class="gearAdvice" aria-live="polite"></div></section>'
  const right='<section><h3>'+L('补给','SUPPLIES')+'</h3>'+suppliesKit.map(supply).join('')+
   '<h3>'+L('配件','ATTACHMENTS')+'　'+s.bag.length+' / '+bagCap+'</h3><div class="bagList">'+(mods||'<p>'+L('无备用配件','No spare parts')+'</p>')+'</div></section>'
  const deck=s.zone?.ex?.cards?.[p.id]||''
  const orders=expedition?'<section class="fieldOrders"><h3>'+L('强化','AUGMENTS')+'</h3>'+
   (build(deck,L).map(({name,tint,n,bonus})=>'<article style="--tone:'+tint+'"><b>'+name+'　× '+n+'</b>'+
    Array.from(deck,c=>parseInt(c,36)).filter(id=>family(id)[2]===tint).map(id=>'<p>'+L(perks[id][0],perks[id][1])+'<small>'+L(perks[id][2],perks[id][3])+'</small></p>').join('')+
    bonus.map(t=>'<em>◆　'+t+'</em>').join('')+'</article>').join('')||'<small>—</small>')+'</section>':fieldList(L,s,near,i,filter)
  panel.innerHTML=head+'<div class="bagBody">'+orders+right+main+'</div><div class="bagFoot"><output aria-live="polite"></output><small>'+L('对局进行中','Match live')+'</small></div>'
  panel.querySelectorAll('.bagBody section').forEach((n,i)=>n.scrollTop=offsets[i]||0)
  panel.querySelector('.bagList').scrollTop=left
  if(!expedition)panel.querySelector('.lootScroll').scrollTop=shelf
  panel.querySelector('output').textContent=hint
 }
 function message(result){
  const text={changed:L('已被拿走或超出拾取范围','Taken or out of reach'),missing:L('未携带','Not carried'),ok:L('装备已更新','Kit updated'),busy:L('操作中，请稍候','Busy, try again'),full:L('空间不足','No space'),reserve:L('容量已满或补给不足','At capacity or missing supplies'),incompatible:L('该武器不兼容','Incompatible weapon')}[result]||L('物品已变更','Item changed')
  if(panel.open)panel.querySelector('output').textContent=text
  return text
 }
 panel.oncancel=e=>{e.preventDefault();close(true)}
 let dragging,gunDrag,skipClick=false
 const gunSignature=(s,i)=>[s.round,has(s,i),s.mods[i],s.mags[i],s.ammo[i],...s.rack||[]].join('/')
 function cancelGun(){
  const drag=gunDrag
  if(!drag)return
  gunDrag=null
  drag.hint?.remove()
  panel.classList.remove('gun-out','gun-drag')
  if(drag.card.hasPointerCapture(drag.id))drag.card.releasePointerCapture(drag.id)
  if(drag.hint){skipClick=true;setTimeout(()=>skipClick=false,0)}
 }
 function discardArea(e){
  const x=e.clientX,y=e.clientY,b=panel.getBoundingClientRect()
  if(x<0||y<0||x>=innerWidth||y>=innerHeight)return false
  return x<b.left||x>b.right||y<b.top||y>b.bottom||!!document.elementFromPoint(x,y)?.closest('.vicinity')
 }
 panel.addEventListener('pointerdown',e=>{
  const card=e.target.closest('.bagRack [data-act="select"]')
  if(expedition||!card||e.button!==0||!e.isPrimary||gunDrag||!state)return
  const i=+card.dataset.index
  if(i===3||!has(state,i))return
  gunDrag={x:e.clientX,y:e.clientY,i,id:e.pointerId,card,signature:gunSignature(state,i)}
  card.setPointerCapture(e.pointerId)
 })
 panel.addEventListener('pointermove',e=>{
  const d=gunDrag
  if(!d||d.id!==e.pointerId)return
  if(!d.hint){
   if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return
   d.hint=document.createElement('div');d.hint.className='dropGunHint'
   panel.append(d.hint);panel.classList.add('gun-drag')
  }
  const active=discardArea(e),i=d.i
  panel.classList.toggle('gun-out',active)
  const parts=attachments.filter(a=>a.bit&state.mods[i]).length
  d.hint.textContent=weaponTitle(L,i)+'  ·  '+(state.mags[i]+state.ammo[i])+(i===12?L(' 支箭',' arrows'):L(' 发',' rounds'))+'  ·  '+parts+L(' 件配件',' mods')+'   '+(active?L('松开放下','Release to drop'):L('拖至附近或面板外','Drag outside or to Nearby'))
  d.hint.style.left=Math.max(10,Math.min(innerWidth-d.hint.offsetWidth-10,e.clientX+15))+'px'
  d.hint.style.top=Math.max(10,Math.min(innerHeight-d.hint.offsetHeight-10,e.clientY+14))+'px'
 })
 panel.addEventListener('pointerup',e=>{
  const d=gunDrag
  if(!d||d.id!==e.pointerId)return
  const drop=d.hint&&discardArea(e)&&panel.open&&player.hp>0&&gunSignature(state,d.i)===d.signature
  cancelGun()
  if(drop)send({type:'discard',kind:'weapon',i:d.i,round:state.round,expected:[state.mods[d.i],state.mags[d.i],state.ammo[d.i]]})
 })
 for(const name of ['pointercancel','lostpointercapture'])panel.addEventListener(name,e=>{if(gunDrag?.id===e.pointerId)cancelGun()})
 window.addEventListener('blur',cancelGun)
 panel.addEventListener('click',e=>{if(skipClick){e.preventDefault();e.stopImmediatePropagation()}},true)
 function receive(el,mount){
  if(!el||el.disabled||!panel.contains(el))return
  const d=el.dataset
  if(d.swap&&!ui.confirm(el.querySelector('em')))return
  const a=part(+d.fieldPart)
  if(d.fitOnly&&mount===undefined){
   panel.querySelector('output').textContent=L('背包已满，拖到高亮的空槽位直接装配','Pack full. Drag to an available slot.')
   return
  }
  const replacing=a&&mount!==undefined?state.mods[mount]&slots[a.slot]:undefined
  send({type:'loot',i:+d.loot,key:d.key,rev:+d.rev,round:state.round,mount,replacing,swap:d.swap==null?undefined:+d.swap})
  if(mount!==undefined){selected=mount;draw(state,player)}
 }
 panel.addEventListener('dragstart',e=>{
  const row=e.target.closest('.offerRow:enabled')
  if(!row||row.dataset.fieldPart)return
  dragging=row;panel.classList.add('acquiring')
  e.dataTransfer.setData('text/plain',row.textContent)
  e.dataTransfer.effectAllowed='move'
 })
 panel.addEventListener('dragover',e=>{
  if(dragging&&e.target.closest('.bagBody section:not(.vicinity)')){e.preventDefault();e.dataTransfer.dropEffect='move'}
 })
 const endDrag=()=>{dragging=null;panel.classList.remove('acquiring')}
 panel.addEventListener('drop',e=>{
  if(!dragging)return
  e.preventDefault()
  if(e.target.closest('.bagBody section:not(.vicinity)'))receive(dragging)
  endDrag()
 })
 panel.addEventListener('dragend',endDrag)
 panel.onclick=e=>{
  const el=e.target.closest('button')
  if(!el||el.disabled)return
  if(el.dataset.filter!=null){filter=+el.dataset.filter;draw(state,player);return}
  if(el.dataset.loot!=null)return receive(el)
  const c=el.dataset.act,n=Number(el.dataset.index)
  if(c==='close')return close(true)
  if(c==='select')return ui.selectWeapon(n)
  if(c==='weapon'&&!ui.confirm(el))return
  dispatch(c,n)
 }
 function dispatch(c,n){
  if(performance.now()-lastAction<135)return
  lastAction=performance.now()
  if(c==='equip'){if(player.weapon!==n)send({type:'weapon',i:n});close(true)}
  else if(c.startsWith('use')){send({type:c.slice(3)});close(true)}
  else if(c==='fit'||c==='remove')send({type:'fit',i:selected,t:n,remove:c==='remove'})
  else if(!expedition)send({type:'discard',kind:c,i:n})
 }
 return {open,draw,close,message,get visible(){return panel.open}}
}
