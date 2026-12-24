import {mapTitles,badges,goods,threshold,levelAt,cap,estimateReward} from './career-catalog.mjs'
import {dyes,piping,lenses} from './outfit.mjs'

const byId=id=>document.getElementById(id)
const escape=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const label=(cn,en)=>[cn,en]
const errors={
 name:label('账号使用 3–18 个汉字、字母、数字或下划线','Use 3–18 letters, Chinese characters, numbers or underscores'),
 weak:label('密码至少 10 个字符','Use a password of at least 10 characters'),
 taken:label('此账号已被使用','This name is taken'),
 expired:label('会话已过期，请重新登录','Session expired. Please sign in again.'),
 invalid:label('信息不匹配，请核对后再试','Details do not match. Check and retry.'),
 balance:label('铸币不足','Insufficient credits'),
 locked:label('尚未解锁','Not unlocked yet'),
 rate:label('操作频繁，稍后再试','Too many attempts. Try again later.'),
 stale:label('其他设备已修改外观，请刷新游戏后再编辑','Appearance changed on another device. Refresh before editing.'),
 unavailable:label('账号服务暂不可用，仍可使用游客模式','Profiles unavailable. Guest play is still available.')
}
const items=new Map(goods.map(g=>[g[0],g]))
const emblem=i=>'<svg class="cr-emblem" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="'+badges[i][3]+'"/></svg>'
const frame=f=>f?' style="--cr-ink:'+items.get(f)[5]+';--cr-bg:'+items.get(f)[6]+'"':''
const kd=(k,d)=>d?(k/d).toFixed(2):'—'
function swatch([id,,,price,d],badge){
 if(!d)return '<div class="cr-banner"'+frame(id)+'>'+emblem(badge)+'</div>'
 return '<svg viewBox="0 0 100 84" class="cr-jacket" aria-hidden="true" stroke="#0c141b" stroke-width="1.8">'+
 '<path fill="'+dyes[d[0]]+'" d="M2 82l6-33 27-13h30l27 13 6 33Z"/>'+
 '<path fill="'+dyes[d[2]]+'" d="M17 82l5-36 14-9 14 18 14-18 14 9 5 36Z"/>'+
 '<path fill="'+dyes[d[1]]+'" d="M28 26V14L37 4h26l9 10v12L61 45H39Z"/>'+
 '<path fill="'+lenses[d[3]]+'" d="M28 21h44l-7 12H35Z"/>'+
 '<path fill="'+dyes[d[0]]+'" d="M27 58h46v24H27zM20 50h9v32H20zM71 50h9v32h-9z"/>'+
 '<path fill="'+piping[d[4]]+'" d="M36 62h28v6H36Z"/><path fill="none" d="M21 56h8m42 0h8M29 74h42M29 78h42"/></svg>'
}
export function careerPanel(L,dresser,online){
 const noop={refresh(){},award(){},clear(){},complete(){}}
 if(!online||!window.isSecureContext||!byId('connection'))return noop
 const launch=document.createElement('button'),modal=document.createElement('dialog'),css=document.createElement('link')
 css.rel='stylesheet';css.href='/career.css';document.head.append(css)
 launch.id='careerOpen';modal.id='career';modal.setAttribute('aria-labelledby','careerTitle')
 byId('connection').after(launch);document.body.append(modal)
 let guestLook=dresser.saved
 function practice(){
  try{
   const q=JSON.parse(localStorage.f07practice)
   if(Number.isSafeInteger(q.xp)&&Number.isSafeInteger(q.coins)&&Array.isArray(q.recent))return q
  }catch{}
  return {xp:0,coins:0,recent:[]}
 }
 function complete(room,m){
  if(p||!room||!m.seed||m.players.filter(q=>!q.bot).length!==1)return
  const batch=practice(),id=[room,m.round,m.seed].join('-')
  if(batch.recent.includes(id))return
  const grant=estimateReward(!!(m.report?.damage||m.report?.items||m.report?.shots),false,m.winner===m.id)
  batch.xp+=grant.xp;batch.coins+=grant.coins
  batch.recent=[id,...batch.recent].slice(0,20)
  try{localStorage.f07practice=JSON.stringify(batch);award={...grant,local:true}}catch{}
 }
 let p=null,code='',tab='login',scope='human',busy=false,ready=false,award=null,generation=0
 const tabs=()=>p?[['career','战绩','Career'],['store','军需','Store'],['badges','头像','Badges'],['history','收支','Ledger'],['password','安全','Security']]:
 [['login','登录','Sign in'],['register','注册','Register'],['recover','找回账号','Recover']]
 function receipt(){
  if(document.body.dataset.page!=='end'||!p&&!award?.local)return
  let row=byId('careerReceipt')
  if(!row){
   row=document.createElement('small');row.id='careerReceipt'
   byId('menu')?.querySelector('.results')?.after(row)
  }
  row.textContent=award?award.xp?(award.local?L('本机练习　','Local practice　'):'')+'+'+award.xp+' XP   /   +'+award.coins+' '+L('铸币','credits'):L('本场未达奖励条件','No rewards this match'):L('正在核对战绩…','Checking results…')
 }
 function refresh(){
  launch.hidden=!['home','join'].includes(document.body.dataset.page)
  launch.innerHTML=p?emblem(p.badge)+'<span>'+L('生涯','Career')+'　Lv.'+levelAt(p.xp)+'</span>':L('登录 · 生涯','Sign in · Career')
  launch.setAttribute('style',p&&p.frame?'--cr-ink:'+items.get(p.frame)[5]+';--cr-bg:'+items.get(p.frame)[6]:'')
  receipt()
 }
 const call=async(op,data={})=>{
  const res=await fetch('/api/career',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data})})
  const body=await res.json()
  if(!res.ok||body.error)throw Error(body.error||'unavailable')
  return body
 }
 function apply(result){
  if(result.profile!==undefined){
   if(!p)guestLook=dresser.saved
   p=result.profile
   try{if(p)localStorage.f07career='1';else localStorage.removeItem('f07career')}catch{}
   dresser.useProfile(p?.look??guestLook,!!p)
  }
  if(result.code)code=result.code
  ready=true;refresh()
 }
 function message(error){return L(...(errors[error.message]||errors.unavailable))}
 async function reload(){
  const mark=++generation
  try{
   const profile=await call('profile')
   if(mark!==generation)return
   const changed=!!p!==!!profile.profile
   apply(profile)
   if(changed&&modal.open&&!code){tab=p?'career':'login';draw()}
  }catch{}
 }
 dresser.onCommit=async look=>{
  if(!p)return
  try{generation++;apply(await call('look',{look,before:p.look}))}
  catch(e){throw Error(message(e))}
 }
 const button=(op,title,extra='')=>'<button type="button" data-act="'+op+'" '+extra+'>'+title+'</button>'
 function fields(){
  const field=(name,title,type,auto,min,max)=>'<label>'+title+'<input type="'+type+'" name="'+name+'" autocomplete="'+auto+'" autocapitalize="none" spellcheck="false" required minlength="'+min+'" maxlength="'+max+'"></label>'
  const sign=tab==='login',reset=tab==='recover',edit=tab==='password'
  return '<form>'+(edit?'':field('name',L('账号','Username'),'text','username',3,18))+
   (reset?field('code',L('一次性恢复码','Recovery code'),'text','off',24,24):'')+
   (edit?field('old',L('当前密码','Current password'),'password','current-password',10,128):'')+
   field('pass',sign?L('密码','Password'):L('新密码 · 至少 10 个字符','New password · 10 or more characters'),'password',sign?'current-password':'new-password',10,128)+
   (tab==='register'?'<p>'+L('账号支持 3–18 个汉字、字母、数字或下划线。注册即保存当前外观。战绩与奖励存放在此游戏服务器。','Use 3–18 letters, Chinese characters, digits or underscores. This game server saves your current look, records and rewards.')+'</p>':'')+
   '<button class="cr-primary" type="submit">'+(edit?L('更新密码和恢复码','Change password and recovery code'):reset?L('重设密码','Reset password'):sign?L('登录','Sign in'):L('创建免费账号','Create free account'))+'</button></form>'+
   (edit?'<div class="cr-options">'+button('revoke',L('退出其他设备','Sign out other devices'))+button('logout',L('退出当前账号','Sign out'))+'</div>':'<p>'+L('游客可直接游玩。单人练习进度仅保留在本机，不能转入账号。','Guest practice stays on this device. Local progress cannot transfer to an account.')+'</p><small>'+L('本机练习','Local practice')+'　Lv.'+levelAt(practice().xp)+'　/　'+practice().xp+' XP　/　'+practice().coins+' '+L('练习币','practice credits')+'</small>')
 }
 function stats(){
  const labels=[L('战区','Arena'),L('胜场 / 场次','Wins / games'),L('胜率','Win %'),L('击杀','Kills'),L('死亡','Deaths'),'K/D']
  const total={games:0,wins:0,kills:0,deaths:0,pvpKills:0,pvpDeaths:0,aiDeaths:0}
  for(const a of p.stats)for(const k in total)total[k]+=a[k]
  const row=(title,s={})=>{
   const k=scope==='human'?s.pvpKills:scope==='bot'?s.kills-s.pvpKills:s.kills
   const d=scope==='human'?s.pvpDeaths:scope==='bot'?s.aiDeaths:s.deaths
   return '<tr>'+[title,(s.wins||0)+' / '+(s.games||0),s.games?Math.round(s.wins/s.games*100)+'%':'—',k||0,d||0,kd(k,d)].map(v=>'<td>'+v+'</td>').join('')+'</tr>'
  }
  return '<div class="cr-options">'+[['human','真人','PvP'],['bot','人机','Bots'],['all','全部','All']].map(([id,cn,en])=>button('scope',L(cn,en),'data-id="'+id+'" aria-pressed="'+(scope===id)+'"')).join('')+'</div>'+
   '<table><thead><tr>'+labels.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+
   row(L('生涯','Career'),total)+Object.entries(mapTitles).map(([id,title])=>row(L(...title),p.stats.find(a=>a.arena===id))).join('')+
   '</tbody></table><p>'+L('胜场与场次按整场累计。筛选仅影响击杀、死亡与 K/D，未阵亡时显示 —。环境死亡计入全部。','Wins and games count a full series. Filters affect eliminations, deaths and K/D only. No deaths shows —. Environmental deaths count under All.')+'</p>'
 }
 function inventory(){
  return '<div class="cr-grid">'+goods.map(item=>{
   const [id,cn,en,price,d]=item,owned=p.owned.includes(id)
   const worn=owned&&(d?p.look.startsWith(d):p.frame===id)
   return '<article '+(d?'data-preview="'+d+'" tabindex="0"':'')+'>'+swatch(item,p.badge)+'<strong>'+L(cn,en)+'</strong>'+
    button(owned?'equip':'buy',worn?L('已装备','Equipped'):owned?L('装备','Equip'):L('购买 ','Buy ')+price,'data-id="'+id+'" '+(worn||!owned&&p.coins<price?'disabled':''))+'</article>'
  }).join('')+'</div><p>'+L('悬停试穿配色。名片仅在局外显示。铸币通过游玩获得，装扮不影响属性。','Hover to try a preset. Frames appear outside matches. Earn credits by playing. Cosmetics only.')+'</p>'+
  (p.frame?button('clearFrame',L('卸下名片','Remove frame')):'')
 }
 function achievements(){
  return '<div class="cr-grid cr-badges">'+badges.map(([min,cn,en],i)=>{
   const locked=levelAt(p.xp)<min
   return '<article>'+emblem(i)+'<strong>'+L(cn,en)+'</strong>'+button('badge',locked?'Lv.'+min:p.badge===i?L('已装备','Equipped'):L('装备','Equip'),'data-id="'+i+'" '+(locked||p.badge===i?'disabled':''))+'</article>'
  }).join('')+'</div>'
 }
 function ledger(){
  return '<div class="cr-ledger">'+p.history.map(h=>{
   const item=items.get(h.label)
   const title=item?L(item[1],item[2]):L(...mapTitles[h.label])+' · '+(h.humans?L('多人','PvP'):L('人机','Bots'))
   return '<div><small>'+new Date(h.at).toLocaleDateString()+'</small><b>'+title+'</b><span>+'+h.xp+' XP</span><span>'+(h.coins>=0?'+':'')+h.coins+'</span></div>'
  }).join('')+'</div><p>'+L('最近八笔收支。至少两名真人参战（含游客）按全额结算，单人对战 AI 按 35% 结算。挂机和短时刷局不计奖励。','Last eight entries. Two active players (including guests) earn full rates. Solo vs AI earns 35%. Idle play and rapid farming earn nothing.')+'</p>'
 }
 function draw(note=''){
  modal.classList.toggle('cr-store',tab==='store')
  dresser.tryOn()
  const lv=p?levelAt(p.xp):0,next=lv===cap?0:threshold(lv+1),pct=next?(p?.xp-threshold(lv))/(next-threshold(lv))*100:100
  modal.innerHTML='<div class="cr-title"><h2 id="careerTitle">'+L('干员档案','Operator record')+'</h2>'+
   (code?'':button('close','×','aria-label="'+L('关闭','Close')+'"'))+'</div>'+
   (code?'<p>'+L('请立即保存一次性恢复码。关闭后不再显示。任何人获得它都可以重设你的密码。','Save this one-time recovery code now. It cannot be shown again. Anyone with it can reset your password.')+'</p><input class="cr-code" aria-label="Recovery code" readonly value="'+escape(code)+'">'+button('saved',L('已保存，查看生涯','Saved · Continue'),'class="cr-primary"'):
   (p?'<div class="cr-identity"'+frame(p.frame)+'>'+emblem(p.badge)+'<div><strong>'+escape(p.username)+'　·　Lv.'+lv+'</strong><small>'+p.xp+(next?' / '+next:'')+' XP</small><i style="--pct:'+pct+'%"></i></div><b>'+p.coins+' '+L('铸币','credits')+'</b></div>':'')+
   '<nav>'+tabs().map(([id,cn,en])=>button('tab',L(cn,en),'data-id="'+id+'" aria-pressed="'+(id===tab)+'"')).join('')+'</nav>'+
   (tab==='career'?stats():tab==='store'?inventory():tab==='badges'?achievements():tab==='history'?ledger():fields()))+
   '<output role="status"></output>'
  modal.querySelector('output').textContent=note
 }
 async function command(op,data={}){
  if(busy)return
  busy=true;generation++
  modal.setAttribute('aria-busy','true')
  const output=modal.querySelector('output')
  output.textContent=L('同步中…','Syncing…')
  try{
   const result=await call(op,data)
   apply(result)
   if(!p)tab='login'
   else if(!['store','badges','password'].includes(tab)||code)tab='career'
   draw(op==='revoke'?L('其他设备已退出','Other sessions signed out'):'')
  }catch(e){
   if(e.message==='expired'){apply({profile:null});tab='login';draw(message(e))}
   else output.textContent=message(e)
  }finally{busy=false;modal.removeAttribute('aria-busy')}
 }
 launch.onclick=()=>{
  tab=p?'career':'login';draw();modal.showModal()
  if(!ready)reload()
 }
 modal.oncancel=e=>{if(busy||code)e.preventDefault()}
 modal.onclose=()=>{dresser.tryOn();modal.replaceChildren()}
 function preview(e){
  const d=e.target.closest('[data-preview]')?.dataset.preview
  dresser.tryOn(d&&p?d+p.look.slice(5):null)
 }
 modal.onmouseover=modal.onfocusin=preview
 modal.onmouseleave=()=>dresser.tryOn()
 modal.onkeydown=e=>e.stopPropagation()
 modal.onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target))
  if(tab==='register')data.look=dresser.saved
  command(tab,data)
 }
 modal.onclick=e=>{
  if(busy)return
  const el=e.target.closest('button[data-act]')
  if(!el)return
  const {act,id}=el.dataset
  if(act==='close')return modal.close()
  if(act==='saved'){code='';draw();return}
  if(act==='scope'){scope=id;draw();return}
  if(act==='tab'){tab=id;draw();return}
  if(act==='buy'&&!el.hasAttribute('data-verify')){
   for(const btn of modal.querySelectorAll('[data-verify]')){btn.textContent=btn.dataset.verify;btn.removeAttribute('data-verify')}
   el.dataset.verify=el.textContent;el.textContent=L('确认 ','Confirm ')+items.get(id)[3];return
  }
  command(act,act==='badge'?{index:Number(id)}:id?{item:id}:{})
 }
 try{if(localStorage.f07career)reload()}catch{}
 return {refresh,complete,award(m){award=m;receipt();reload()},clear(){award=null}}
}
