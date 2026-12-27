import {arenaName} from './arena.mjs'
import {levelAt,estimateReward,goods,meleeSkins,normalizeNickname} from './career-catalog.mjs'
import {careerLayout,icon,emblem,frame,escape} from './career-layout.mjs'
import {settingsSync} from './settings-sync.mjs'
import {socialUI} from './career-social.mjs'
import {meleeViewer} from './melee-viewer.mjs'

const byId=id=>document.getElementById(id)
const errors={
 name:['账号使用 3–18 个汉字、字母、数字或下划线','Use 3–18 letters, Chinese characters, digits or underscores'],
 nickname:['角色名使用 2–14 个汉字、字母、数字或下划线','Use 2–14 letters, Chinese characters, digits or underscores'],
 weak:['密码至少 10 个字符','Use a password of at least 10 characters'],
 taken:['此账号已注册','This account is taken'],
 name_taken:['角色名已被使用，换一个试试','Name taken. Try a different one.'],
 expired:['登录已过期，请重新登录','Session expired. Please sign in again.'],
 invalid:['信息不匹配，请核对后再试','Details do not match. Check and retry.'],
 balance:['铸币不足','Insufficient credits'],
 locked:['尚未解锁','Not unlocked yet'],
 rate:['操作频繁，稍后再试','Too many attempts. Try again later.'],
 stale:['其他设备已修改外观，请刷新后再编辑','Appearance changed on another device. Refresh before editing.'],
 stale_name:['角色名已在其他设备修改，请核对后再提交','Name changed on another device. Review before submitting.'],
 unavailable:['服务暂不可用，请稍后再试','Service unavailable. Please try again later.'],
 set_name:['请先设置角色名','Set an operator name first'],
 no_friend:['没有找到玩家，请输入完整角色名或 #好友编号','Player not found. Enter the exact public name or #friend ID.'],
 self:['不能添加自己','You cannot add yourself'],
 already_friend:['你们已经是好友','Already friends'],
 pending_in:['对方已发来申请，请查看申请列表','Check your incoming requests.'],
 pending_out:['已发送，等待对方回应','Already sent. Waiting for a response.'],
 quiet:['今天暂时无法再次发送申请','Cannot send another request today.'],
 quiet_invite:['请稍候再邀请这位好友','Wait before inviting this friend again.'],
 friend_full:['好友列表已满','Friend list full'],
 inbox_full:['待处理申请已满，请稍后再试','Request limit reached. Please try later.'],
 stale_friend:['好友关系已变化，请检查列表','Friend status changed. Check the list.'],
 late:['邀请已过期或小队已变更','Invitation expired or party changed'],
 leader:['仅队长可操作','Leader only'],
 offline:['好友已离线','Your friend is offline'],
 occupied:['已有玩家在房间或其他小队中','Someone is already in a room or party'],
 party_full:['小队席位已满，请先撤回待确认的邀请','Party full. Cancel pending invitations first.']
}
const catalog=new Map([...goods,...meleeSkins].map(g=>[g[0],g]))
const defaultApi={
 refresh(){},mount(){},award(){},clear(){},complete(){},open(){},canCreate:()=>true,canStart:()=>true,
 problem:()=>false,nickname:'',profile:null,melee:0,previewMelee:null,previewInspect:null
}
export function careerPanel(L,dresser,online,hooks={}){
 if(!online||!window.isSecureContext||!byId('connection')&&!byId('careerTools'))return defaultApi
 const launch=document.createElement('button'),friends=document.createElement('button'),wallet=document.createElement('button')
 const modal=document.createElement('dialog'),css=document.createElement('link')
 const loading=byId('loading')
 // Native dialogs sit above every loading layer. A guest may be editing
 // their party when the host starts, with no local click to close it.
 const gate=new MutationObserver(()=>{
  if(modal.open&&!loading.hidden&&document.body.dataset.page==='lobby')modal.close()
 })
 css.rel='stylesheet';css.href='/career.css';document.head.append(css)
 launch.id='careerOpen';friends.id='socialOpen';modal.id='career'
 wallet.id='careerWallet';wallet.type='button';wallet.hidden=true
 wallet.setAttribute('aria-haspopup','dialog')
 wallet.innerHTML=icon('wallet')+'<b aria-live="polite" aria-atomic="true"></b><span></span>'
 modal.setAttribute('aria-labelledby','careerTitle')
 const tools=byId('careerTools')
 if(tools)tools.append(wallet,friends,launch)
 else byId('connection').after(wallet,friends,launch)
 document.body.append(modal)
 let guestLook=dresser.saved,guestName='',signed=false
 let p=null,code='',tab='login',scope='human',busy=false,ready=false,award=null,generation=0,selected=0,held=false
 let after='career',pendingProfile=false,restoring=false
 const digits=new Intl.NumberFormat('en-US')
 // Tabs share only an invalidation. Never take a balance from a peer,
 // a local practice save or an optimistic deduction for a signed-in wallet.
 let credits
 try{credits=new BroadcastChannel('f07:wallet')}catch{}
 credits?.addEventListener('message',e=>{if(p||e.data==='auth')reload()})
 window.addEventListener('storage',e=>{if(!p&&e.key==='f07practice')balance()})
 const layout=careerLayout(L)
 const viewer=meleeViewer(modal,L)
 const notify=t=>hooks.notify?.(t)
 function practice(){
  try{
   const q=JSON.parse(localStorage.f07practice)
   if(Number.isSafeInteger(q.xp)&&Number.isSafeInteger(q.coins)&&q.coins>=0&&Array.isArray(q.recent))return q
  }catch{}
  return {xp:0,coins:0,recent:[]}
 }
 function complete(room,m){
  if(p||!room||!m.seed||m.players.filter(q=>!q.bot).length!==1)return
  const batch=practice(),id=[room,m.round,m.seed].join('-')
  if(batch.recent.includes(id))return
  const row=m.standings?.find(s=>s.id===m.id)
  const grant=estimateReward(!!(m.report?.damage||m.report?.items||m.report?.shots||m.report?.late),false,arenaName==='tide'?row?.place===1:m.winner===m.id,
   {arena:arenaName,kills:row?.kills,survival:row?.survival,late:m.report?.late,target:m.zone?.duel?.forfeit==null?m.zone?.duel?.target:1})
  batch.xp+=grant.xp;batch.coins+=grant.coins
  batch.recent=[id,...batch.recent].slice(0,20)
  try{localStorage.f07practice=JSON.stringify(batch);award={...grant,local:true}}catch{}
 }
 function receipt(){
  if(document.body.dataset.page!=='end'||!p&&!award?.local)return
  let row=byId('careerReceipt')
  if(!row){
   row=document.createElement('small');row.id='careerReceipt'
   byId('menu')?.querySelector('.results')?.after(row)
  }
  row.textContent=award?award.xp?(award.local?L('本机练习　','Local practice　'):'')+'+'+award.xp+' XP   /   +'+award.coins+' '+L('铸币','credits'):
   L('本场未达奖励条件','No rewards this match'):L('正在核对战绩…','Checking results…')
 }
 const call=async(op,data={},signal)=>{
  const res=await fetch('/api/career',{method:'POST',cache:'no-store',credentials:'same-origin',keepalive:op==='settings',
   signal:signal||AbortSignal.timeout(op==='settings'?5000:16000),headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data})})
  const body=await res.json()
  if(!res.ok||body.error)throw Error(body.error||'unavailable')
  return body
 }
 const prefs=settingsSync(call,switched=>hooks.preferences?.(switched),reload,()=>credits?.postMessage('preferences'),settingsStatus)
 function settingsStatus(){
  const note=byId('prefStatus'),state=prefs.state()
  if(!note||!state||note.dataset.state===state)return
  note.dataset.state=state
  note.textContent=state==='saved'?L('已同步到账号','Saved to account'):
   state==='retry'?L('暂未同步，将自动重试','Not synced yet. Retrying automatically'):
   L('正在同步设置…','Syncing settings…')
 }
 const message=e=>L(...(errors[e.message]||errors.unavailable))
 const social=socialUI(L,layout,{root:modal,launch:friends,profile:()=>p,call,message,notify,
  open,active:()=>modal.open&&tab==='social'&&!code,renew:reload,join:hooks.joinParty})
 function identity(){
  const field=byId('name')
  if(!field)return
  if(p?.nickname){
   if(!field.readOnly&&!signed)guestName=field.value
   field.value=p.nickname
   field.readOnly=true
   field.title=L('在干员档案中改名','Rename from your operator profile')
   field.dataset.account='true'
   field.onclick=()=>open('rename')
   signed=true
  }else if(field.dataset.account){
   field.value=guestName
   field.readOnly=false
   field.onclick=null
   field.title=''
   delete field.dataset.account
   signed=false
  }
 }
 function balance(){
  wallet.hidden=!['home','join'].includes(document.body.dataset.page)
  const pending=restoring&&!ready
  const source=p?'account':pending?'pending':'practice'
  const total=p?p.coins:pending?null:practice().coins
  const label=p||pending?L('铸币','Credits'):L('练习币','Practice')
  const text=total===null?'—':digits.format(total)
  const hint=p?L('查看收支','View ledger'):pending?L('同步中','Syncing'):
   L('仅限本机练习。登录后可赚取铸币','Local practice only. Sign in to earn credits')
  wallet.title=wallet.ariaLabel=label+' '+text+' · '+hint
  wallet.querySelector('span').textContent=label
  const amount=wallet.querySelector('b')
  if(amount.textContent!==text){
   const changed=p&&wallet.dataset.source==='account'
   amount.textContent=text
   if(changed&&!wallet.hidden&&!modal.open&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    amount.animate([{color:'#fff',translate:'0 -3px'},{translate:'0 0'}],{duration:320,easing:'ease-out'})
   }
  }
  wallet.dataset.source=source
 }
 function refresh(){
  if(document.body.dataset.page==='play'&&modal.open)modal.close()
  balance()
  launch.hidden=!['home','join'].includes(document.body.dataset.page)
  launch.title=launch.ariaLabel=p?L('干员档案','Operator record'):L('登录或注册账号','Sign in or register')
  launch.innerHTML=p?`${emblem(p.badge)}<b>${escape(p.nickname||L('未命名','Unnamed'))}</b><span>Lv.${levelAt(p.xp)}</span>`:
   icon('account')+`<span>${L('登录','Sign in')}</span>`
  const style=frame(p?.frame)
  if(style)launch.setAttribute('style',style.slice(8,-1))
  else launch.removeAttribute('style')
  identity()
  receipt()
  social.refresh()
  if(document.body.dataset.page==='play')social.sync()
 }
 function mount(){
  identity()
  const meleeButton=byId('meleeOpen')
  if(meleeButton){meleeButton.hidden=false;meleeButton.onclick=()=>open('melee')}
  social.sync()
  if(p&&!p.nickname&&!modal.open&&!code&&['home','join'].includes(document.body.dataset.page)&&!sessionStorage.f07)open('rename')
 }
 function apply(result){
  if(result.profile!==undefined){
   if(!p)guestLook=dresser.saved
   p=result.profile
   prefs.select(p)
   dresser.useProfile(p?.look??guestLook,!!p)
   social.sync()
  }
  if(result.code)code=result.code
  ready=true;refresh()
 }
 let retry
 async function reload(){
  clearTimeout(retry)
  if(busy){pendingProfile=true;return}
  const mark=++generation
  try{
   const fresh=await call('profile',{},ready?undefined:AbortSignal.timeout(4500))
   if(mark!==generation)return
   const changed=p?.tag!==fresh.profile?.tag
   const renamed=p?.revision!==fresh.profile?.revision
   const paid=p?.coins!==fresh.profile?.coins
   apply(fresh)
   if(changed&&code){code='';tab=p?'career':'login'}
   if(modal.open&&!code&&changed){tab=p?(p.nickname?'career':'rename'):'login';draw()}
   else if(modal.open&&!code&&renamed&&tab==='rename')draw(L(...errors.stale_name))
   else if(modal.open&&!code&&paid&&['history','career','store','melee'].includes(tab))draw()
   else if(!modal.open&&p&&!p.nickname&&['home','join'].includes(document.body.dataset.page)&&!sessionStorage.f07)open('rename')
  }catch{
   if(mark===generation&&!ready){
    restoring=false
    balance()
    retry=setTimeout(reload,30000)
   }
  }
 }
 dresser.onCommit=async look=>{
  if(!p)return
  try{generation++;apply(await call('look',{look,before:p.look}))}
  catch(e){throw Error(message(e))}
 }
 function draw(note=''){
  const title=code?'saved':tab
  modal.dataset.tab=title
  modal.classList.toggle('cr-store',!code&&['store','melee'].includes(tab))
  dresser.tryOn()
  const content=(tab==='social'&&!code?social.content(p):layout.content({p,tab,code,scope,selected,held,practice:practice()}))+
   '<output role="status" aria-live="polite"></output>'
  viewer.show(content,title==='melee'?selected:null,held)
  modal.querySelector('output').textContent=note
  modal.scrollTop=0
  if(modal.open&&['login','register','rename','recover'].includes(tab)&&!code)modal.querySelector('input')?.focus({preventScroll:true})
 }
 function open(destination='career'){
  after=['social','melee'].includes(destination)?destination:'career'
  tab=p?(p.nickname?destination:'rename'):destination==='melee'?'melee':'login'
  selected=p?.melee??0
  held=false
  draw()
  if(!modal.open)modal.showModal()
  if(loading&&document.body.dataset.page==='lobby'){
   if(!loading.hidden)modal.close()
   else gate.observe(loading,{attributes:true,attributeFilter:['hidden']})
  }
  social.refresh()
  if(!ready)reload()
 }
 async function command(op,data={}){
  if(busy)return
  busy=true;generation++
  modal.setAttribute('aria-busy','true')
  const output=modal.querySelector('output')
  output.textContent=L('同步中…','Syncing…')
  try{
   if(op==='logout')await prefs.flush()
   const result=await call(op,data)
   apply(result)
   if(['login','register','logout','recover','password'].includes(op))credits?.postMessage('auth')
   if(op==='buy'||op==='rename')credits?.postMessage('refresh')
   if(!p)tab='login'
   else if(!p.nickname)tab='rename'
   else if(['login','register','recover','rename'].includes(op))tab=after
   else if(!['store','melee','badges','password'].includes(tab)||code)tab='career'
   draw(op==='revoke'?L('其他设备已退出','Other sessions signed out'):
    op==='buy'?L('已加入收藏，选择装备即可使用','Purchased. Equip to use.'):
    op==='rename'?L('角色名已保存','Name saved'):'')
  }catch(e){
   if(e.message==='expired'){apply({profile:null});tab='login';draw(message(e))}
   else if(e.message==='stale_name'){pendingProfile=true;output.textContent=message(e)}
   else output.textContent=message(e)
  }finally{
   busy=false;modal.removeAttribute('aria-busy')
   if(pendingProfile){pendingProfile=false;reload()}
  }
 }
 launch.onclick=()=>open()
 wallet.onclick=()=>{open('history');if(p)reload()}
 modal.oncancel=e=>{if(busy||code||p&&!p.nickname)e.preventDefault()}
 modal.onclose=()=>{gate.disconnect();dresser.tryOn();viewer.clear();modal.replaceChildren();social.refresh()}
 function preview(e){
  const d=e.target.closest('[data-preview]')?.dataset.preview
  dresser.tryOn(d&&p?d+p.look.slice(5):null)
 }
 modal.onmouseover=modal.onfocusin=preview
 modal.onmouseleave=()=>dresser.tryOn()
 modal.onkeydown=e=>e.stopPropagation()
 modal.onsubmit=e=>{
  e.preventDefault()
  if(busy)return
  const form=e.target.dataset.form,data=Object.fromEntries(new FormData(e.target))
  if(form==='add')return social.submit('friendAdd',data)
  if(form==='rename'){
   const nickname=normalizeNickname(data.nickname)
   if(!nickname||p.nickname===nickname){
    modal.querySelector('output').textContent=nickname?L('请输入不同的角色名','Choose a different name'):L(...errors.nickname);return
   }
   // Bind the charge to the version shown when the user opened this form.
   // A free first-name form in another tab must never become a paid action.
   return command('rename',{nickname,before:Number(e.target.dataset.revision)})
  }
  if(tab==='register')data.look=dresser.saved
  command(tab,data)
 }
 async function copy(text,el){
  try{await navigator.clipboard.writeText(text)}
  catch{
   const source=modal.querySelector('.cr-code')
   if(source){source.select();source.focus()}
   modal.querySelector('output').textContent=source?L('已选中，请手动复制','Selected. Copy manually.'):text
   return
  }
  if(el.isConnected)modal.querySelector('output').textContent=L('已复制','Copied')
 }
 modal.onclick=e=>{
  if(busy)return
  const el=e.target.closest('button[data-act]')
  if(!el)return
  const {act,id}=el.dataset
  if(act==='close')return modal.close()
  if(act==='copyCode')return copy(code,el)
  if(act==='copyTag')return copy('#'+p.tag,el)
  if(act==='reveal'){
   const input=el.previousElementSibling
   input.type=input.type==='password'?'text':'password'
   el.setAttribute('aria-pressed',input.type==='text')
   return
  }
  if(act==='saved'){code='';draw();return}
  if(act==='scope'){scope=id;draw();return}
  if(act==='tab'){tab=id;selected=p?.melee??0;draw();return}
  if(act==='naming'){tab='rename';after='career';draw();return}
  if(act==='cancelName'){tab='career';draw();return}
  if(act==='signin'){tab='login';draw();return}
  if(act==='selectMelee'){selected=Number(id);draw();return}
  if(act==='meleePose'){held=!held;draw();return}
  if(tab==='social'&&social.actOn(el))return
  if(act==='buy'&&!el.hasAttribute('data-verify')){
   for(const other of modal.querySelectorAll('[data-verify]')){other.textContent=other.dataset.verify;other.removeAttribute('data-verify')}
   el.dataset.verify=el.textContent;el.textContent=L('确认购买 ','Confirm ')+catalog.get(id)[3];return
  }
  command(act,act==='badge'?{index:Number(id)}:id?{item:id}:{})
 }
 // A valid HttpOnly cookie can outlive both a tab and a game server restart.
 // Never treat an old local profile flag as proof of identity.
 restoring=true
 const initial=reload()
 window.addEventListener('online',()=>{if(!ready||p)reload()})
 window.addEventListener('pageshow',event=>{if(event.persisted)reload()})
 return {initial,settingsStatus,refresh,mount,complete,open,award(m){award=m;receipt();reload();credits?.postMessage('refresh')},clear(){award=null},
  get nickname(){return p?.nickname||''},get profile(){return p},get melee(){return p?.melee??0},
  get previewMelee(){return modal.open&&tab==='melee'&&!code?selected:null},
  get previewInspect(){return viewer.pose()},
  get heldPreview(){return held},
  canCreate(map){
   if(p&&!p.nickname){open('rename');return false}
   return social.canCreate(map)
  },
  canStart:social.canStart,problem:social.problem}
}
