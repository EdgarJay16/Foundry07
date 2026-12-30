// Use physical keys so IME mode and keyboard layout do not change the controls.
export const defaults=Object.freeze({sprint:'Shift',crouch:'KeyC',left:'KeyQ',right:'KeyE',scope:'KeyX',inspect:'KeyI',toggle:false,ctrl:true,shortCrouchVersion:1,tilt:.07})
export const bindings=['Shift','KeyC','KeyQ','KeyE','KeyZ','KeyX','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','KeyK','KeyL','KeyN']
export const actions=['sprint','crouch','left','right','scope','inspect']
export const label=code=>code.replace(/^Key/,'')
export function preferences(json){
 try{
  const v=JSON.parse(json)
  // Migrate old layouts without stealing a key already used for movement.
  if(v&&typeof v==='object'&&actions.slice(0,4).every(a=>bindings.includes(v[a]))){
   for(const a of ['scope','inspect'])if(!Object.hasOwn(v,a)){
    v[a]=[defaults[a],...bindings].find(k=>!actions.some(b=>v[b]===k))
   }
   if(!actions.every(a=>bindings.includes(v[a]))||new Set(actions.map(a=>v[a])).size!==actions.length)return {...defaults}
   return {...Object.fromEntries(actions.map(a=>[a,v[a]])),toggle:v.toggle===true,ctrl:v.shortCrouchVersion!==1||v.ctrl!==false,shortCrouchVersion:1,tilt:[0,.07,.15].includes(v.tilt)?v.tilt:.07}
  }
 }catch{}
 return {...defaults}
}
export const held=(keys,code)=>code==='Shift'?!!(keys.ShiftLeft||keys.ShiftRight):!!keys[code]
export function stance(keys,config,toggled,busy){
 const crouch=held(keys,config.crouch)||!!(config.ctrl&&(keys.ControlLeft||keys.ControlRight)),left=held(keys,config.left),right=held(keys,config.right)
 return {crouch,peek:Number(right)-Number(left),run:!busy&&!left&&!right&&!crouch&&(config.toggle?toggled:held(keys,config.sprint))}
}
export function reassigned(config,name,code){
 if(!actions.includes(name)||!bindings.includes(code))return config
 const duplicate=actions.find(a=>config[a]===code)
 const next={...config}
 if(duplicate)next[duplicate]=config[name]
 next[name]=code
 return next
}
export const gameKeys=['KeyW','KeyA','KeyS','KeyD','KeyB','KeyV','KeyF','KeyG','KeyR','KeyH','KeyJ','KeyM',...bindings.slice(1),...Array.from({length:9},(_,i)=>'Digit'+(i+1))]
export const modified=e=>!!(e.ctrlKey||e.altKey||e.metaKey)
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const maxPitch=1.46
export const shotPitch=(pitch,kick)=>Math.max(-1.51,Math.min(1.51,pitch+kick*.62))
export const readSensitivity=value=>{
 const n=Number(value)
 return value&&Number.isFinite(n)?Math.max(.01,Math.min(3,n)):1
}

// Pointer lock may report a single desktop-sized displacement, or a pair
// of opposite displacements, on recapture. Do not scale the threshold by
// screen resolution. Test for discontinuities in both counts and radians.
// Ordinary samples are integrated 1:1, without a smoothing queue.
export class LookFilter{
 constructor(){this.blocked=0;this.reset(0)}
 reset(now){
  this.locked=now;this.last=-Infinity;this.prevX=this.prevY=this.recent=0
 }
 accept(x,y,gain,now){
  if(!Number.isFinite(x+y+gain+now)||!(gain>0))return false
  const count=Math.hypot(x,y)
  if(!count)return false
  const turn=count*gain,dt=now-this.last
  const consistent=dt>=0&&dt<=18&&this.recent>0&&count<=this.recent*3.4&&
   this.prevX*x+this.prevY*y>.72*count*Math.hypot(this.prevX,this.prevY)
  const settling=now-this.locked<100
  if(count>=560||turn>.93||!consistent&&(
   settling&&(turn>.19||count>88)||
   dt>160&&(turn>.39||count>215)||
   turn>.51||count>300||
   dt<9&&count>Math.max(82,this.recent*7)&&turn>.16
  )){this.blocked++;return false}
  this.last=now;this.prevX=x;this.prevY=y
  this.recent=Math.max(count,dt<18?this.recent*.71:0)
  return true
 }
}

export function readBob(value){
 return value!=null&&value!==''&&Number.isFinite(+value)?Math.max(0,Math.min(1,+value)):.35
}
// Presentation only. Never feed this motion back to aim, prediction or shots.
// A damped landing follows the actual descent, not the jump key or the apex.
export class StrideCamera{
 constructor(){this.clear()}
 clear(){
  this.id=null;this.fall=this.lift=this.roll=this.weight=this.time=this.impact=0
 }
 step(id,p,phase,pace,ads,amount,dt){
  if(this.id!==id||dt>.18||p.drop||p.climb||!amount){
   this.clear()
   if(!p.drop&&!p.climb&&amount)this.id=id
   return this
  }
  const planted=!p.vy
  if(!planted)this.fall=Math.max(this.fall,-p.vy)
  else if(this.fall){
   this.impact=Math.min(1,Math.max(0,(this.fall-2.6)/5))
   this.time=this.fall=0
  }
  this.time+=dt
  const travel=planted?Math.min(1,pace)*(1-.46*(p.crouch||0)):0
  const follow=1-Math.exp(-dt*(travel>this.weight?19:26))
  this.weight+=(travel-this.weight)*follow
  const pulse=this.time*11.2
  const settle=this.impact*pulse*Math.exp(1-pulse)
  const scale=amount*(1-ads)**2
  const tilt=-Math.sin(phase)*.008*this.weight*(1-.72*Math.abs(p.peek||0))
  const pushOff=Math.min(1,Math.max(0,((p.vy||0)-2.1)/3.2))
  const offset=-Math.cos(phase*2)*.016*this.weight-.041*settle-.016*pushOff
  const k=1-Math.exp(-dt*33)
  this.lift+=(offset*scale-this.lift)*k
  this.roll+=(tilt*scale-this.roll)*k
  if(ads>=.98)this.roll=this.lift=0
  return this
 }
}

// A small inhale/exhale orbit, scaled in screen space for every optic. The
// render pass projects the unchanged ballistic ray through the moving lens.
export function sightBreath(seconds,ads,amount,verticalFov,crouch=0,stamina=100){
 const phase=seconds*1.56
 const strength=Math.min(1,amount/.35)*ads*ads*(1-.28*crouch)*(1+.32*(1-stamina/100))
 const angular=strength*Math.tan(verticalFov*Math.PI/360)
 return {pitch:angular*.006*(Math.sin(phase)+.14*Math.sin(2*phase+.46)),
  yaw:angular*.0034*Math.sin(phase+.83)}
}

// Camera roll is presentation only. Collision still constrains the eye
// immediately, even when the player turns from open space into a wall.
export class Roll{
 constructor(){this.clear()}
 clear(){this.id=-1;this.angle=0}
 step(id,peek,amount,dt){
  if(this.id!==id||amount===0){this.angle=0;this.id=id}
  const target=-Math.max(-1,Math.min(1,peek||0))*amount
  this.angle+=(target-this.angle)*(1-Math.exp(-dt*22))
  return this.angle
 }
}

// Request only game keys and the shortcuts that interrupt play. Keep F11,
// system navigation and the browser's built-in long-Esc exit available.
export const shieldKeys=Object.freeze([...gameKeys,'Escape','Tab','Space','F1','F5','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
const shieldSet=new Set(shieldKeys)
export function protection(notify,L,stop=()=>{}){
 const keyboard=navigator.keyboard
 const available=!!(document.fullscreenEnabled&&keyboard?.lock&&keyboard.unlock)
 let opted=false,entering=false,focused=document.hasFocus(),request=0,session=0
 let phase='off',inMatch=false,hold=0,problem=''
 const owned=()=>document.fullscreenElement===document.documentElement
 const enabled=()=>opted&&owned()&&phase==='on'
 function refresh(){
  const on=enabled()
  const message=!available?L('此浏览器不支持键盘锁。可继续使用普通操作。','Keyboard lock unavailable. Standard controls still work.'):
   problem|| (entering||phase==='pending'?L('请在浏览器中允许键盘保护…','Allow keyboard lock in the browser…'):
   on?L('保护已开启 · 轻按 Esc 返回，长按 2 秒退出全屏。','Protection on · Tap Esc to go back. Hold 2 s to exit fullscreen.'):
   opted?L('已暂停，返回游戏窗口后恢复。','Paused until the game regains focus.'):
   L('点击开启后进入全屏，保护 Esc、Tab 和游戏组合键。','Enter fullscreen to protect Esc, Tab and game shortcuts.'))
  for(const id of ['safeScreen','quickShield']){
   const b=document.getElementById(id)
   if(!b)continue
   b.textContent=!available?L('保护不可用','Unavailable'):
    entering?L('正在进入…','Entering…'):
    opted?L('关闭键位保护','Turn protection off'):L('开启键位保护','Protect keys')
   b.disabled=!available||entering
   b.title=message
   b.dataset.state=on?'on':phase
   b.setAttribute('aria-pressed',String(on))
  }
  const hint=document.getElementById('shieldHint')
  if(hint){hint.textContent=message;hint.dataset.state=on?'on':phase}
 }
 function cancelHold(){clearTimeout(hold);hold=0}
 function drop(){
  cancelHold();request++
  if(phase==='on'||phase==='pending'){try{keyboard.unlock()}catch{}}
  phase='off'
 }
 function sync(){
  // Keyboard lock belongs to the explicitly selected fullscreen session.
  // Pointer lock is separate and may come and go with a dialog or backpack.
  if(!opted||!owned()||!focused||!document.hasFocus()||document.hidden){
   drop();refresh();return
  }
  if(phase!=='off'){refresh();return}
  const token=++request
  phase='pending';refresh()
  const refused=()=>{
   if(token!==request)return
   opted=false;phase='off'
   problem=L('未获得键盘权限，请允许后重试。当前为普通全屏。','Keyboard permission denied. Fullscreen only. Allow access and retry.')
   refresh();notify(problem)
  }
  try{
   keyboard.lock(shieldKeys).then(()=>{
    if(token!==request)return
    phase='on';refresh()
   },refused)
  }catch{refused()}
 }
 function release(){
  const exit=opted||entering
  session++;opted=entering=false;problem=''
  drop();refresh()
  if(exit&&owned()){
   if(document.pointerLockElement)document.exitPointerLock()
   try{return document.exitFullscreen().catch(()=>{})}catch{}
  }
 }
 async function toggle(){
  if(!available||entering)return
  if(opted)return release()
  const current=++session
  entering=true;problem='';refresh()
  try{
   if(!owned())await document.documentElement.requestFullscreen()
   if(current!==session){
    if(!opted&&!entering&&owned())await document.exitFullscreen()
    return
   }
   if(!owned())throw Error('Fullscreen cancelled')
   opted=true;entering=false;focused=document.hasFocus();sync()
  }catch{
   if(current!==session)return
   entering=false;opted=false;drop()
   problem=L('无法进入全屏。请点击按钮重试。','Fullscreen unavailable. Click to retry.')
   refresh();notify(problem)
  }
 }
 const confirmExit=e=>{e.preventDefault();e.returnValue=true;stop()}
 function duringMatch(play){
  if(inMatch===play)return
  inMatch=play
  if(play)window.addEventListener('beforeunload',confirmExit)
  else window.removeEventListener('beforeunload',confirmExit)
 }
 function shortcut(e){
  if(!enabled())return false
  const c=e.code
  if(c==='Escape'){
   e.preventDefault()
   // A held key may repeat after opening a dialog. Never toggle twice.
   if(!e.repeat&&!hold)hold=setTimeout(()=>{if(enabled())release()},2000)
   return true
  }
  if(c==='F5'||modified(e)&&shieldSet.has(c)){
   // Keep selection, editing and clipboard shortcuts in text fields.
   if(e.target?.matches?.('input,textarea,[contenteditable=true]')&&
    (e.ctrlKey||e.metaKey)&&!e.altKey&&['KeyA','KeyC','KeyX','KeyV','KeyZ','KeyY','ArrowLeft','ArrowRight'].includes(c))return false
   e.preventDefault()
   return true
  }
  return false
 }
 window.addEventListener('keyup',e=>{if(e.code==='Escape')cancelHold()},true)
 document.addEventListener('fullscreenchange',()=>{
  if(!owned()){opted=false;problem='';drop()}
  sync()
 })
 document.addEventListener('visibilitychange',()=>{focused=document.hasFocus();sync()})
 window.addEventListener('blur',()=>{focused=false;sync()})
 window.addEventListener('focus',()=>{focused=document.hasFocus();sync()})
 window.addEventListener('pagehide',()=>{session++;opted=entering=focused=false;drop();refresh()})
 window.addEventListener('pageshow',()=>{focused=document.hasFocus();sync()})
 return {duringMatch,refresh,toggle,release,shortcut,enabled}
}

export function setupBindings(d,L,get,save,guard,diagnostics){
 const fields=d.querySelector('#controls')
 const draw=()=>{
  const c=get()
  fields.innerHTML='<div class="keyGrid">'+actions.map((a,i)=>'<label>'+L(['冲刺','蹲伏','左探身','右探身','按键瞄准','检视武器'][i],['Sprint','Crouch','Lean left','Lean right','Hold to aim','Inspect weapon'][i])+
   '<select data-key="'+a+'">'+bindings.map(k=>'<option value="'+k+'" '+(c[a]===k?'selected':'')+'>'+label(k)+'</option>').join('')+'</select></label>').join('')+
   '<label>'+L('冲刺方式','Sprint mode')+'<select id="sprintMode"><option value="hold">'+L('按住','Hold')+'</option><option value="tap" '+(c.toggle?'selected':'')+'>'+L('切换','Toggle')+'</option></select></label>'+
   '<label>'+L('Ctrl 按住短蹲','Hold Ctrl to crouch')+'<select id="quickCtrl"><option value="off">'+L('关闭','Off')+'</option><option value="on" '+(c.ctrl?'selected':'')+'>'+L('按住启用','Enabled')+'</option></select></label>'+
   '<label>'+L('探身倾角','Camera tilt')+'<select id="tilt">'+[0,.07,.15].map((v,i)=>'<option value="'+v+'" '+(c.tilt===v?'selected':'')+'>'+L(['关闭','轻微','标准'][i],['Off','Low','Normal'][i])+'</option>').join('')+'</select></label></div>'+
   '<div class="keyTools"><button type="button" id="resetKeys">'+L('还原操作','Reset controls')+'</button><button type="button" id="safeScreen"></button></div>'+
   '<small id="shieldHint" role="status"></small>'+
   '<small>'+L('Ctrl 或蹲伏键可配合左右探身。建议开启键位保护，避免 Ctrl + W 被浏览器用于关闭页面。','Hold Ctrl or your crouch key to crouch and lean. Enable keyboard lock to protect against Ctrl + W closing the tab.')+'</small>'+
   '<small>'+L('重复选键会互换。系统保留键仍由浏览器或系统处理。','Duplicate keys swap. System shortcuts may still take priority.')+'</small>'+
   (diagnostics?'<small id="inputStats">'+diagnostics+'</small>':'')
  fields.querySelector('#resetKeys').onclick=()=>{save({...defaults});draw()}
  fields.querySelector('#safeScreen').onclick=guard.toggle
  guard.refresh()
 }
 fields.onchange=e=>{
  const el=e.target
  if(el.dataset.key){
   save(reassigned(get(),el.dataset.key,el.value));draw()
   fields.querySelector('[data-key="'+el.dataset.key+'"]').focus()
  }else if(el.id==='sprintMode')save({...get(),toggle:el.value==='tap'})
  else if(el.id==='quickCtrl')save({...get(),ctrl:el.value==='on'})
  else if(el.id==='tilt')save({...get(),tilt:Number(el.value)})
 }
 draw()
}
