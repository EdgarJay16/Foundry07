import {readPref,putPref} from './player-settings.mjs'
import {hitDisplay,incomingDisplay,strikeDelayMs} from './hit-marker.mjs'
import {LastMoment,actionOverlay} from './finale.mjs'
import {settingsView} from './preferences.mjs'
import {lobbyHome,bindMaps,ruleButton,sectorText,maps,selectedArena,commitArena} from './operations.mjs'
import {drawExpedition} from './mission-display.mjs'
import {draftAction} from './draft-controls.mjs'
import {expedition,coop,school,train,arenaName,roomSize as capacity,arenaPath,mapForCode,levelOf,outsideZone,floorGuide} from './arena.mjs'
import {meleeTitle} from './career-catalog.mjs'
import {duelTarget,victory,launchAction} from './operations.mjs'
import {parseFriend,joinInfo,friendSocket,hostSignal,stopPeers,roomLink,linkTarget} from './friends.mjs'
import {WeaponRecoil,movementSpread} from './recoil.mjs'
import {arrowSpread,bowId,drawLimit,fullDraw,tension} from './archery.mjs'
import {bowFeedback,bowRoll} from './bow-feedback.mjs'
import {sceneNotice,draftFeedback} from './scene-cues.mjs'
import {LookFilter,readSensitivity,readBob,wrap,maxPitch,stance,held,preferences,protection,setupBindings,gameKeys,label,modified} from './controls.mjs'
import {customize} from './customize.mjs'
import {careerPanel} from './career.mjs'
import {lootFor} from './distribution.mjs'
import {briefing} from './briefing.mjs'
import {advance,predicted} from './deploy.mjs'
import {quickWheel} from './wheel.mjs'
import {useDisplay,itemLabel,suppliesKit,isPlate,usePose} from './support.mjs'
import {MotionBuffer,footfall,LinkMeter,inputPacket} from './network.mjs'
import {instruments} from './instruments.mjs'
import {createRenderer} from './render.mjs'
import {createBaseStage} from './base-stage.mjs'
import {switchWorld} from './world.mjs'
import {guns,loot,clamp,mix,distance,blocks,towers,spawns} from './world.mjs'
import {has,options,searchTime,switchTicks,cone,Trigger} from './arsenal.mjs'
import {baseAudio,primeField,musicVolume,confirmedHit,receivedHit,step,play,unlock,listen,volume,balance,nearMiss,postureSound} from './sound.mjs'
const $=s=>document.getElementById(s),args=new URLSearchParams(location.search)
import {backpack} from './backpack.mjs'
import {PickupFocus} from './scavenge.mjs'
import {decoder,wireVersion} from './wire.mjs'
import {quickSlots,reloadTime,bagCap,part,mask,magazine,gunFor,gunSlots,slotFull,isSidearm,gunSound,sightRate,magnification} from './loadout.mjs'
let en=readPref('lang')==='en',L=(cn,eng)=>en?eng:cn
const friendHome=location.protocol==='http:'&&location.hostname==='127.0.0.1'&&args.get('friends')==='1'
const webPlay=document.documentElement.hasAttribute('data-foundry-web')||(!friendHome&&/^https?:$/.test(location.protocol))
const dedicated=document.documentElement.hasAttribute('data-dedicated')
const diagnostics=dedicated?window.f07Diagnostics:null
let linkedRoom=webPlay?linkTarget(location.href,location.origin):''
let remoteInvite='',hostInvite='',bridgeState='',webMirror=false
let page='home',room='',socket,token='',snapshot,me,prev,received=0,self,aim=0,yaw=0,pitch=0,sway=0,hurt=0,selected=-1
let tap=false,keys={},mouse=false,right=false,jump=false,seq=0,pending=[],debt=0,lastPing=0,rtt=0,watch=false,spec=-1,boot=false,phase,playing=false
const motion=new MotionBuffer(),link=new LinkMeter(),trigger=new Trigger(),bag=backpack(L,send,lock,suspend)
const wheel=quickWheel(L,send,play)
const bowHUD=bowFeedback($('bowMeter'),play)
const cardFeedback=draftFeedback()
let loose=false,letDown=false,stopNock
let lastWeapon=-1,stopReload,lastGather=0,pickHistory=[],equipAt=0
const pickupFocus=new PickupFocus(),shots=new WeaponRecoil()
let moveCone=0,drill=null,station=null
let switching=false,r,readyGate=0,inspectAt=0
function goRange(enter){
 if(enter)saveName()
 openStage(enter?'foundry':selectedArena(),enter?'range':'home')
}
function changeArena(intent){
 if(switching)return true
 if(selectedArena()===arenaName&&intent!=='field')return false
 openStage(selectedArena(),intent)
 return true
}
let readBag=null
let air=!expedition&&!school&&!train&&readPref('entry')==='air'
const dresser=customize(L,()=>show('home'))
const career=careerPanel(L,dresser,webPlay&&!friendHome,{notify,preferences:applyPreferences,joinParty(code){
 if(!boot||room||switching||page!=='home'||socket?.readyState<=1||document.querySelector('dialog[open]')||sessionStorage.f07)return false
 const map=mapForCode(code)
 if(map!==arenaName)openStage(map,'join',{code})
 else connect({type:'join',code,name:career.nickname,air,look:dresser.saved})
 return true
}})
function currentLoot(){
 const list=options({...self,yaw,pitch},{...snapshot,weapon:me.weapon},snapshot.items,snapshot.drops,selected)
 return pickupFocus.arrange(list,!snapshot.owned.some((v,i)=>v&&i!==3),pitch,performance.now())
}
function cycleLoot(){
 if(watch||me.drop||wheel.active||!self||me.heal||snapshot.search||mouse||aim>.4)return
 const next=pickupFocus.cycle(currentLoot(),performance.now())
 if(!next)return
 selected=next.i
 play('click',.23)
}
function gather(sweep=false){
 if(watch||me.drop||wheel.active||!self||!snapshot||me.heal||snapshot.search)return
 const choices=currentLoot()
 // A held key stays bound to the same physical pack even if rows reorder
 // during the tap/hold threshold. Reused drop indices have a different token.
 const entry=readBag&&sweep?choices.find(k=>k.i===readBag.id&&k.l.pack===readBag.pack):
  choices.find(k=>sweep?k.add&&k.add.gun<0:k.add||k.l.t===5||canTrade(k.l))
 // A capped plate must not redirect F to a gun exchange or death pack.
 // Ignore the +12 capacity penalty when comparing actual aim and proximity.
 if(!sweep&&(!entry||entry.l.t===5||!entry.add)&&!pickupFocus.order){
  const plate=choices.find(k=>!k.add&&isPlate(k.l.t))
  if(plate&&(!entry||plate.rank-12<=entry.rank-(entry.add?0:12)+.15)){
   readBag=null;notify(L(...itemLabel(plate.l.t).title)+L('已满',' · Full'));return
  }
 }
 if(!entry)return
 if(!sweep&&!entry.add&&canTrade(entry.l)){bag.open(snapshot,me,entry.i);return}
 if(!sweep&&entry.l.t===5){
  readBag={id:entry.i,pack:entry.l.pack,at:performance.now()};lastGather=readBag.at+186
  return
 }
 if(!entry.add||me.load&&entry.l.t===5){lastGather=performance.now()+150;return}
 readBag=null
 send({type:'take',i:entry.i,sweep,pack:entry.l.pack})
 lastGather=performance.now()+(sweep?171:340)
}
function canTrade(l){
 const g=gunFor(l.t)
 return g>=0&&slotFull(snapshot,g)&&!has(snapshot,g)
}
function describe(add,offer=false){
 if(!add)return ''
 let line=[]
 if(add.gun>=0&&!offer)line.push(weaponLabel(add.gun))
 if(add.gun===bowId&&offer)line.push(L('左键按住拉弓，满弓松开发射 · 右键开镜 · 切枪取消','Hold LMB, release at full draw · RMB aims · Switch to cancel'))
 for(const a of suppliesKit)if(add[a.key])line.push(L(...a.title)+' +'+add[a.key])
 if(!offer)for(const t of add.parts||[]){
  const fit=add.mounted?.find(a=>a.t===t)
  line.push(L(...part(t).name)+(fit?'  →  '+weaponLabel(fit.i):''))
 }

 for(let [i,n] of add.ammo.entries())if(n)line.push((i===add.gun?L('备弹','Reserve'):weaponLabel(i))+' +'+n)
 return line.join('　')
}
let feedCursor=0
let timeout,screenKey='',killfeed=[],announce='',until=0,sensitivity=readSensitivity(readPref('sens')),metrics=readPref('stats')==='1'
let name=localStorage.f07name||L('巡行者','Ranger')+String(Math.floor(10+Math.random()*90))
const rendered=Object.create(null)
const html=(s,v)=>{if(rendered[s]!==v){$(s).innerHTML=v;rendered[s]=v}}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const action=(id,label,primary=false,icon='→')=>'<button class="action '+(primary?'primary':'')+'" id="'+id+'">'+label+'<span>'+icon+'</span></button>'
const bind=(id,fn)=>{if($(id))$(id).onclick=fn}
import {augmentCue} from './augment-cue.mjs'
import {weaponTitle} from './weapon-title.mjs'
const weaponLabel=i=>weaponTitle(L,i)
const gallery=briefing(L,weaponLabel)
const lootLabel=i=>gunFor(i)>=0?weaponLabel(gunFor(i)):part(i)?L(...part(i).name):itemLabel(i)?L(...itemLabel(i).title):i===2?L('弹药','Ammunition'):L('战术背包','Field pack')
function plateHint(t){
 const a=itemLabel(t)
 return (a.type==='plate'?'5':'6')+L(' 打甲 · +',' to equip · +')+a.value+' · '+a.duration+' s'
}
function notify(text){clearTimeout(timeout);$('toast').textContent=text;timeout=setTimeout(()=>$('toast').textContent='',2400)}
function progress(n){
 document.querySelector('#loading .track i').style.width=100*n+'%'
 document.querySelector('#loading output').textContent=Math.round(100*n)+'%'
 $('loadStep').textContent=n<.12?L('启动渲染器','Starting renderer'):n<.41?L('载入装备与材质','Loading gear and materials'):n<.7?$('loading').dataset.scene==='base'?L('准备前线基地','Preparing the base'):train?L('列车驶入海峡','Crossing the strait'):school?L('装配教学楼','Building the academy'):L('装配铸造厂','Building the foundry'):L('准备画面','Preparing first frame')
}
function bridgeUI(){
 const button=$('copy'),caption=$('copyLabel'),status=$('connection')
 if(dedicated){
  status.textContent=L('云端对战','DEDICATED')+(room?'   '+room:'')
  if(caption)caption.textContent=L('点击房间码复制邀请链接','Click the code to copy the invite link')
  return
 }
 if(!friendHome&&!remoteInvite)return
 const ready=friendHome&&!!hostInvite&&!remoteInvite
 const text=remoteInvite?(socket?.route==='direct'?L('好友直连','DIRECT'):L('好友中转','RELAY')):
  !room?L('房主模式 · 本机开服','HOST · LOCAL SERVER'):
  ready?L('公网邀请可用','INVITES READY'):
  bridgeState==='missing'?L('缺少 Windows OpenSSH','OPENSSH MISSING'):
  bridgeState==='key'?L('主机指纹验证失败','HOST KEY MISMATCH'):
  bridgeState==='denied'||bridgeState==='limited'?L('临时通道不可用','TUNNEL UNAVAILABLE'):
  bridgeState==='unreachable'?L('公网检查失败，正在重试','RETRYING CHECK'):
  bridgeState==='checking'?L('验证公网通道…','CHECKING ROUTE…'):
  L('房主电脑 · 连接中','HOST · CONNECTING')
 status.dataset.state=remoteInvite?'guest':ready?'open':'wait'
 status.textContent=text+(room?'   '+room:'')
 if(!button||!caption)return
 button.classList.toggle('friendsReady',ready)
 button.disabled=!ready
 caption.textContent=remoteInvite?L('好友主机房间','FRIEND ROOM'):ready?L('点击下方房间码复制邀请链接','CLICK CODE TO COPY LINK'):text
 button.title=ready?L('好友打开链接即可加入','Friends can join from this link'):caption.textContent
}
function setupJoin(){
 const field=$('code'),hint=$('joinHint')
 let entry
 function normalize(){
  const raw=field.value.trim(),value=linkTarget(raw,location.origin)||raw,long=value.length>6||/^F07Y/i.test(value)
  if(dedicated&&raw.length>6){
   let ok=false
   try{ok=new URL(raw).origin===location.origin&&/^[0-9A-F]{6}$/i.test(value)}catch{}
   if(!ok){entry=null;$('submit').disabled=true;hint.textContent=L('请使用本服邀请链接或六位房间码','Use an invite or code from this server');return}
  }
  field.value=long?value:value.toUpperCase().replace(/[^0-9A-F]/g,'')
  entry=joinInfo(field.value)
  if(entry?.invite)field.value=entry.code
  $('submit').disabled=!entry
  hint.textContent=entry?.invite?L('已识别好友邀请 · 通过公网连接房主电脑','Invitation ready · Connect to your friend’s computer'):
   long?L('邀请不完整，请重新粘贴整条邀请','Invalid invitation. Paste the whole invitation again.'):
   L('粘贴邀请链接，或输入六位房间码。','Paste a room link or enter a six-character code.')
 }
 field.oninput=normalize
 field.onpaste=e=>{e.preventDefault();field.value=e.clipboardData.getData('text').trim();normalize()}
 if(linkedRoom)field.value=linkedRoom
 normalize()
 bind('submit',()=>{
  if(!entry)return
  saveName()
  if(webPlay&&!entry.invite&&mapForCode(entry.code)!==arenaName){
   openStage(mapForCode(entry.code),'join',entry);return
  }
  if(webPlay){
   $('submit').disabled=true
   hint.textContent=dedicated?L('正在连接服务器…','Connecting to server…'):L('正在连接房主…','Connecting to host…')
  }
  connect({type:'join',...entry,name:localStorage.f07name,air,look:dresser.saved})
 })
}
async function copyInvite(){
 const info=friendHome?hostInvite:room
 if(!info||remoteInvite)return
 const value=friendHome?roomLink(info,webMirror?new URL(parseFriend(info).url).origin.replace('wss:','https:'):undefined):webPlay?roomLink(info,location.origin):info
 try{
  await navigator.clipboard.writeText(value)
  notify(friendHome||webPlay?L('邀请链接已复制，发给好友即可加入','Room link copied. Send it to a friend.'):L('已复制房间码','Code copied'))
 }catch{
  if(friendHome||webPlay)window.prompt(L('复制下方邀请链接，只发给好友','Copy this private invitation link'),value)
  else window.getSelection()?.selectAllChildren($('copy'))
 }
}
let replayDeadline=0,rematchTimer
function rematchButton(){
 clearTimeout(rematchTimer)
 const button=$('again')
 if(!button)return
 const delay=replayDeadline-performance.now()
 button.disabled=delay>0
 if(delay<=0)return
 const title=button.innerHTML
 const refresh=()=>{
  if(!button.isConnected)return
  const seconds=Math.ceil((replayDeadline-performance.now())/1000)
  if(seconds<=0){button.disabled=false;button.innerHTML=title;return}
  button.textContent=L('淘汰回放中　','REPLAY  ')+seconds+'s'
  rematchTimer=setTimeout(refresh,200)
 }
 refresh()
}
function show(name,force=false){
 let key=[name,en,snapshot?.host,snapshot?.players.map(q=>q.name+q.online),snapshot?.id,snapshot?.waiting].join('|')
 if(!force&&screenKey===key)return
 const transition=page!==name||force
 if(page==='home'&&name!=='play'&&$('name')&&!$('name').readOnly)saveName()
 // A lobby update can arrive after prepareRoom() while other clients compile.
 // Keep the drawn arena alive until the gate is cancelled or the match starts.
 const staging=name==='lobby'&&(readyGate||snapshot?.zone?.warm)
 if(!staging&&!preparing&&['home','lobby','arsenal','customize','join'].includes(name))useBase()
 screenKey=key;page=name
 document.body.dataset.page=page
 let live=name==='play',clean=args.has('clean')
 for(let id of ['shade','menu','foot','bar'])$(id).hidden=live||clean
 $('hud').hidden=!live||clean
 document.documentElement.lang=en?'en':'zh-CN'
 $('lang').textContent=L('EN','简体中文')
 career.refresh()
 $('connection').textContent=room?L('已连接','CONNECTED')+'   '+room:L('服务器在线','ONLINE')
 bridgeUI()
 $('options').ariaLabel=$('options').title=L('设置与操作','Settings & controls')
 html('foot','<div class="fieldControls"><button id="help"><kbd>F1</kbd> '+L('设置与指南','Settings')+'</button><button type="button" id="quickShield"></button></div><div class="sector">'+sectorText(L)+'</div>')
 bind('help',settings)
 bind('quickShield',guard.toggle);guard.refresh()
 $('foot').dataset.view=name
 const inspector=gallery.screen(name,(dest,redraw)=>{if(!room&&socket?.readyState!==0){if(dest==='field'&&page!=='field'){if(page==='home')saveName();if(changeArena('field'))return}show(dest,redraw)}})
 const wardrobe=dresser.screen(name)
 if(live){document.body.classList.remove('victorious');return}
 const tag=s=>'<div class="eyebrow">'+s+'</div>'
 let content='',host=snapshot?.id===snapshot?.host
 if(name==='customize')content=wardrobe
 else if(name==='arsenal')content=inspector
 else if(name==='field')content=gallery.fieldPage()
 else if(name==='home'){
  content=lobbyHome(L,webPlay&&!friendHome,friendHome,nickname,action)
 }else if(name==='join'){
  content=tag(L('在线对局','ONLINE'))+'<h2>'+L('加入房间','Join room')+'</h2>'+(webPlay?nickname():'')+'<p id="joinHint" role="status"></p><input autocomplete="off" id="code" maxlength="320" spellcheck="false" placeholder="······" aria-label="'+L('好友邀请或六位码','Invitation or room code')+'">'+action('submit',L('连接房间','Connect'),true)+back()
 }else if(name==='lobby'){
  let list=snapshot.players
  const seats=snapshot.waiting?L('等待小队成员加入','Waiting for party members')+' · '+snapshot.waiting:list.length===capacity?L('席位已满','All seats taken'):L('空位将由电脑补齐','Bots fill open seats')
  const seatCards=Array.from({length:capacity},(_,i)=>{
   const p=list[i],you=p?.id===snapshot.id
   return '<div class="slot '+(you?'you':p?p.online?'live':'offline':'empty')+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+(p?escape(p.name):L('等待加入','Open seat'))+'<em>'+(p?(!p.online?L('已断线','Offline'):p.id===snapshot.host?L('房主','Host'):you?L('你','You'):L('就绪','Ready')):'')+'</em></div>'
  }).join('')
  content='<div class="roomColumn"><div class="lobbyCode"><div><small id="copyLabel">'+L('房间码　/　点击复制邀请','ROOM CODE  /  COPY INVITE')+'</small><button id="copy">'+room+'</button></div><div class="count"><b>'+list.filter(p=>p.online).length+'</b> / '+capacity+'</div></div><div class="slots'+(capacity>8?' expanded':'')+'">'+seatCards+'</div><p>'+seats+'</p>'+back()+'</div>'+
   '<section class="deployDock"><div class="arenaChip"><div>'+L(...maps[arenaName][1])+'　'+ruleButton(L)+'</div><strong>'+L(...maps[arenaName][0])+'</strong></div>'+deployment()+(host?launchAction('start',L('开始对局','Deploy')):'<p class="waiting">'+L('等待房主开始对局','Awaiting deployment')+'</p>')+'</section>'
 }else if(name==='end'){
  const survival=snapshot.standings?.find(s=>s.id===me.id)?.survival||0
  const scores=snapshot.report||{},win=coop?me.place===1:snapshot.winner===me.id,champ=snapshot.players.find(q=>q.id===snapshot.winner)
  const duel=snapshot.zone.duel
  const outcome=expedition?(coop?L('园区复电 ','Restored ')+snapshot.zone.ex.secured+' / 8':L('奖章 ','Medals ')+snapshot.zone.ex.scores[me.id]+L('　排名 ','  Rank ')+me.place):duel?L('列车对决　','Duel　')+duel.score[me.id]+' – '+duel.score[1-me.id]+(duel.forfeit!=null?L('　·　弃权','  ·  Forfeit'):''):L('排名　','Place　')+(me.place||'—')+' / '+capacity
  const stats=[[L('淘汰','Kills'),me.kills],[L('伤害','Damage'),scores.damage||0],
   [L('命中率','Accuracy'),Math.round(100*(scores.hits||0)/Math.max(1,scores.shots||0))+'%'],
   expedition?[coop?L('贡献','Contribution'):L('奖章','Medals'),snapshot.zone.ex.scores[me.id]]:[L('拾取','Items'),scores.items||0],[L('存活时间','Survival'),time(survival)],[L('对局时长','Duration'),time(snapshot.time)]]
  content='<div class="matchBanner"><div class="placement">'+L(...maps[arenaName][0])+'　 /　 '+outcome+'</div>'+
   (win?victory(L):'<div class="defeat" role="status">YOU LOSE</div>')+
   '<div class="laureate">'+(expedition?(coop?L('断电行动','Blackout'):L('密运冠军','Top courier')):win?(train?L('对决优胜','Duel champion'):L('最后的幸存者','Last one standing')):L('本局胜者','Winner'))+'<b>'+escape(coop?(win?L('电力恢复','Power restored'):L('供电中断','Blackout')):champ?.name||'—')+'</b></div></div>'+
   '<section class="debriefPanel"><div class="results">'+stats.map(([label,v])=>'<div>'+label+'<b>'+v+'</b></div>').join('')+'</div>'+
   '<div class="matchActions"><div class="debrief">'+back()+'<button id="rank">'+L('查看排名','Standings')+'　↗</button></div>'+
   (host?launchAction('again',L('原房再战','Rematch')):'<p>'+L('等待房主开启再战','Waiting for rematch')+'</p>')+'</div></section>'
 }
 html('menu',content)
 career.mount()
 if(name==='end')career.refresh()
 document.body.classList.toggle('victorious',name==='end'&&(coop?me?.place===1:snapshot?.winner===snapshot?.id))
 if(['home','lobby','field'].includes(name))bindMaps(L)
 if(dedicated&&name==='home'){
  const note=$('menu').querySelector('.disclaimer')
  note.textContent=L('创建房间后点击房间码，即可邀请好友。','Click the room code to invite friends.')
  diagnostics?.controls(note.parentNode,L,false)
 }
 if(!['home','lobby','end'].includes(name)&&transition&&!matchMedia('(prefers-reduced-motion:reduce)').matches)$('menu').animate([{opacity:0,translate:'-16px 0'},{opacity:1,translate:'0 0'}],{duration:310,easing:'cubic-bezier(.16,.86,.28,1)'})
 bind('create',()=>{if(!career.canCreate(selectedArena()))return;saveName();if(changeArena('create'))return;connect({type:'create',name:localStorage.f07name,air,look:dresser.saved})})
 bind('enterRange',()=>goRange(true))
 bind('join',()=>{saveName();show('join');$('code').focus()})
 if($('code'))setupJoin()
 bind('copy',copyInvite);bridgeUI()
 if(webPlay&&!dedicated&&$('copy')&&!remoteInvite&&typeof badge==='function')badge(L,room)
 for(const b of document.querySelectorAll('[data-entry]'))b.onclick=()=>{
  air=b.dataset.entry==='air';putPref('entry',air?'air':'ground')
  for(const x of document.querySelectorAll('[data-entry]'))x.setAttribute('aria-pressed',String(x===b))
  send({type:'entry',air})
 }
 bind('start',()=>{if(!career.canStart(snapshot))return;lock();send({type:'start'})})
 bind('rank',standings)
 bind('again',()=>send({type:'again'}))
 if(name==='end')rematchButton()
 bind('back',leave)
}
function deployment(){
 if(expedition||school)return ''
 if(train){
  const n=snapshot.zone.duel?.target||1
  return '<div class="floorEntry">'+(n===1?L('一命决胜','Single elimination'):L('抢先达到 ','First to ')+n+L(' 分',''))+'</div>'
 }
 return '<div class="deployment"><div><b>'+L('个人部署','Insertion')+'</b></div>'+
  '<button data-entry="ground" aria-pressed="'+!air+'">'+L('地面潜入','Ground')+'</button>'+
  '<button data-entry="air" aria-pressed="'+air+'">'+L('跳伞空降','Airborne')+'</button></div>'
}
function standings(){
 const board=document.createElement('dialog')
 board.id='board';board.setAttribute('aria-labelledby','boardtitle')
 board.innerHTML='<div class="eyebrow">'+L('对局结束','MATCH OVER')+'</div><h2 id="boardtitle">'+L('本局排名','Standings')+'</h2><table><thead><tr>'+
  ['#',L('代号','Callsign'),...(expedition?[L('得分','Score')]:[]),L('淘汰','Kills'),L('伤害','Damage'),L('存活','Survival')].map(label=>'<th>'+label+'</th>').join('')+
  '</tr></thead><tbody>'+snapshot.standings.map(s=>'<tr class="'+(s.id===me.id?'mine':'')+'"><td>'+s.place+'</td><td>'+who(s.id)+'</td>'+(expedition?'<td>'+snapshot.zone.ex.scores[s.id]+'</td>':'')+'<td>'+s.kills+'</td><td>'+s.damage+'</td><td>'+time(s.survival)+'</td></tr>').join('')+'</tbody></table>'+action('dismiss',L('返回结算','Back to results'),true)
 board.onclose=()=>board.remove()
 document.body.append(board);bind('dismiss',()=>board.close());board.showModal()
}
const nickname=()=>'<label class="field"><small>'+L('代号','CALLSIGN')+'</small><input id="name" autocomplete="off" maxlength="14" value="'+escape(name)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5"/></svg></label>'
function saveName(){if(career.nickname)return;if($('name'))name=$('name').value.trim()||name;localStorage.f07name=name}
function back(){return '<button class="back" id="back">←　'+(room?L('离开房间','Leave room'):L('返回','Back'))+'</button>'}
const lookFilter=new LookFilter(),guard=protection(notify,L,suspend)
let config=preferences(readPref('controls')),closeChords=0,crouchWarned=false
let pauseOnUnlock=false
function resume(){
 $('settings').close()
 if(playing)lock()
}
function backInGame(){
 if(wheel.active){wheel.close();delete keys.KeyV;return}
 if(bag.visible)return bag.close(true)
 if($('settings').open)return resume()
 if($('board')?.open)return $('board').close()
 if(drill){
  if(captured())document.exitPointerLock()
  return
 }
 if(playing)settings()
 else if(!room&&page!=='home')show('home')
}
let bob=readBob(readPref('bob'))
function applyPreferences(switched){
 if(switched&&$('settings').open)$('settings').close()
 const changedLanguage=en!==(readPref('lang')==='en')
 en=readPref('lang')==='en'
 config=preferences(readPref('controls'));toggleRun=false
 sensitivity=readSensitivity(readPref('sens'));bob=readBob(readPref('bob'))
 metrics=readPref('stats')==='1'
 air=!expedition&&!school&&!train&&readPref('entry')==='air'
 volume(readPref('vol'),false)
 musicVolume(readPref('score'),false)
 balance(readPref('amb'),readPref('fx'),false)
 if(r)r.auto=readPref('auto')!=='0'
 if(baseView&&r===baseView)baseView.activate()
 if(boot&&changedLanguage)queueMicrotask(()=>{if(!playing)show(page,true)})
}
function settings(){
 if(!boot||preparing||readyGate||stageFailed)return
 let d=$('settings')
 if(d.open)return
 if(document.pointerLockElement)document.exitPointerLock()
 suspend()
 settingsView(d,L,action,{playing,room,r,metrics,diagnostics,sensitivity,bob,link})
 career.settingsStatus?.()
 $('bob').oninput=e=>{bob=readBob(e.target.value);putPref('bob',bob)}
 const quality=$('level').value
 $('level').onchange=e=>{putPref('level',e.target.value);if(room)notify(L('下次载入游戏时生效','Applies on next load'))}
 $('auto').onchange=e=>{r.auto=e.target.checked;putPref('auto',+r.auto)}
 $('stats').onchange=e=>{metrics=e.target.checked;putPref('stats',+metrics)}
 diagnostics?.controls(d.querySelector('.tuning'),L,true)
 $('sens').oninput=e=>{sensitivity=+e.target.value;putPref('sens',sensitivity)}
 $('effects').oninput=$('bed').oninput=()=>balance($('bed').value,$('effects').value)
 $('scoreVolume').oninput=e=>musicVolume(e.target.value)
 $('volume').oninput=e=>volume(e.target.value)
 bind('done',()=>{
  if(!room&&$('level').value!==quality){
   saveName();$('settings').close()
   openStage(arenaName,drill?'range':'home')
  }else resume()
 })
 if(playing)bind('leaveMatch',leave)
 const diagnostic=playing?L('本局拦截异常位移 ','View spikes filtered ')+lookFilter.blocked+L('　·　检测到关闭组合键 ','　·　Close shortcuts seen ')+closeChords:''
 setupBindings(d,L,()=>config,c=>{config=c;putPref('controls',JSON.stringify(c))},guard,diagnostic)
 d.showModal()
}
bind('options',settings)
bind('lang',()=>{saveName();en=!en;putPref('lang',en?'en':'zh');show(page,true)})
function leave(){
 if(drill)return goRange(false)
 preparingFor='';stageFailed=false;pendingGate=null
 replay.clear();lastCombat=null;overlay.render(null,null,null,false)
 linkedRoom=''
 stopPeers();clearGate();play('roundReset')
 bag.close();$('settings').close();$('board')?.close()
 stopReload?.();stopReload=null
 if(room&&socket?.readyState===1)send({type:'leave'})
 let old=socket;socket=null;old?.close();sessionStorage.removeItem('f07')
 remoteInvite=hostInvite=bridgeState=''
 motion.clear();clearTimeout(retryTimer);retries=0;recoveryStart=0;sessionReady=false
 room=token='';snapshot=me=prev=null;phase='';playing=false;guard.duringMatch(false)
 if(document.pointerLockElement)document.exitPointerLock()
 resetInput();show('home',true)
}
let retries=0,recoveryStart=0,retryTimer,sessionReady=false
let stampAck=null,ackTimer,canCombine=false
function noteSnapshot(ws,frame){
 // Acknowledge with the next 30 Hz input. A paused, slow or spectating tab
 // must acknowledge independently so its flight window can never deadlock.
 if(!canCombine||watch||document.hidden||!playing)return send({type:'seen',round:frame.round,at:frame.time})
 stampAck={type:'seen',round:frame.round,at:frame.time}
 if(!ackTimer)ackTimer=setTimeout(()=>{
  ackTimer=null
  if(socket===ws&&stampAck)send(stampAck)
  stampAck=null
 },36)
}
function send(data){
 if(socket?.readyState!==1)return
 if(!sessionReady&&!['seen','echo','leave','answer'].includes(data.type))return
 if(data.type==='weapon'&&(me?.weapon===bowId||data.i===bowId))cancelBow()
 // Bind commands to the deal they came from, even if a delayed frame
 // crosses a train round or a very fast lobby rematch.
 if(snapshot&&data.round===undefined&&data.type!=='echo'&&data.type!=='ping')data.round=snapshot.round
 if(expedition&&snapshot?.zone?.ex&&data.stage===undefined)data.stage=snapshot.zone.ex.i
 if(data.type==='input'){
  const packet=inputPacket(data,stampAck)
  if(data.stage!==undefined)packet.stage=data.stage
  if(packet.ack!==undefined){stampAck=null;clearTimeout(ackTimer);ackTimer=null}
  link.input(data.seq,performance.now())
  socket.send(JSON.stringify(packet))
 }else socket.send(JSON.stringify(data))
}
function connect(data){
 if(socket?.readyState<=1)return
 if(career.nickname&&data.type!=='resume')data.name=career.nickname
 clearTimeout(retryTimer);sessionReady=false
 link.clear();lastPing=rtt=0
 clearTimeout(ackTimer);ackTimer=stampAck=null;canCombine=false
 const decode=decoder()
 data={...data,wire:wireVersion,deltas:1,readyGate:1,...(train&&data.type==='create'?{target:duelTarget()}:{})}
 unlock(false).catch(()=>{})
 const ticket=data.invite||(data.type==='resume'?remoteInvite:'')
 const dest=parseFriend(ticket)
 if(ticket&&(dedicated||!dest||dest.code!==data.code)){leave();notify(L('无效邀请，请向房主重新获取','Invalid invitation. Ask for a new one.'));return}
 delete data.invite
 remoteInvite=dest?.invite||''
 if(dest){data.pass=dest.pass;sessionStorage.f07owner='0'}
 let ws=socket=dest?friendSocket(remoteInvite,data.code,wireVersion,data.type==='resume'):new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+arenaPath)
 // Only complete world updates prove that a seat still works. Heartbeats
 // can survive a stalled snapshot stream. Do not wait for TCP close to finish.
 let lastWorld=0
 const timeout=setTimeout(disconnect,data.type==='resume'?(dest?12000:7000):21500)
 let lastPoll=performance.now()
 const monitor=setInterval(()=>{
  if(ws!==socket){clearInterval(monitor);return}
  const now=performance.now(),paused=now-lastPoll>1400
  lastPoll=now
  // Give queued frames a chance to run after tab throttling, shader compilation or wake.
  if(!lastWorld||paused&&!document.hidden)return
  const live=phase==='play'
  const limit=dest||document.hidden||switching||readyGate?(live?7500:6400):link.stallLimit(live)
  if(now-lastWorld>limit)disconnect()
 },400)
 ws.onopen=()=>{
  if(ws!==socket)return
  clearTimeout(timeout);lastWorld=performance.now()
  if(dest){rtt=0;bridgeUI()}
  ws.send(JSON.stringify(data.type==='resume'&&snapshot?{...data,round:snapshot.round,seen:feedCursor}:data))
 }
 ws.onclose=disconnect
 function disconnect(){
  clearInterval(monitor);clearTimeout(timeout)
  if(ws!==socket)return
  socket=null;sessionReady=false
  ws.onmessage=ws.onopen=ws.onclose=null
  if(ws.readyState<2)ws.close()
  diagnostics?.fault(token?'connection-lost':'connect-failed','game',0)
  resetInput();pending=[];bag.close()
  if(!recoveryStart)recoveryStart=performance.now()
  if(token&&performance.now()-recoveryStart>31000){
   const remote=!!remoteInvite
   leave();notify(remote?L('连接超时，请让房主重新复制邀请','Reconnect timed out. Ask for the latest invitation.'):L('重连超时，请重新加入','Reconnect timed out'));return
  }
  if(token){notify(L('连接中断，正在重连','Reconnecting…'));retryTimer=setTimeout(()=>{if(!socket&&token)connect({type:'resume',code:room,token})},Math.min(3800,560*1.63**retries++))}
  else if(remoteInvite){
   remoteInvite=''
   if(webPlay&&page==='join')show('join',true)
   notify(L('好友主机连接失败，请让房主重新复制邀请','Host unreachable. Ask for a fresh invitation.'))
  }else if(webPlay){
   if(page==='join')show('join',true)
   notify(ws.reason||L('连接失败，请核对房间链接','Connection failed. Check the invitation.'))
  }else notify(L('无法连接到服务器','Server unavailable'))
 }
 ws.onmessage=e=>{
  if(socket!==ws)return
  let data,decoded
  try{data=JSON.parse(e.data);decoded=decode(data)}
  catch{diagnostics?.fault('decode','game',0);disconnect();return}
  if(data.event==='joined')canCombine=data.ackInputs===true
  if((dest||dedicated)&&data.event==='frame')noteSnapshot(ws,data)
  if(decoded.event==='state'){
   lastWorld=performance.now();sessionReady=true;retries=0;recoveryStart=0
   if(decoded.phase==='play'&&!document.hidden)link.frame(lastWorld,decoded.seq)
   else link.last=0
  }
  receive(decoded)
 }
}
const who=id=>escape(snapshot?.players.find(p=>p.id===id)?.name||L('封锁区','Zone'))
function announceFor(t,d=2){announce=t;until=performance.now()+d*1000}
let swingSerial=-1,swingContact=0,lateMark
function clearMarkers(){
 swingSerial=-1;swingContact=0;lateMark=null
 markers.clear();incoming.clear()
}
function markHit(m,now){
 markers.push(m,now)
 if(!m.marks?.length)overlay.hit(m,now)
}
function localShot(i,serial,draw=fullDraw){
 if(i===3){swingSerial=serial;swingContact=performance.now()+100}
 inspectAt=0
 stopReload?.();stopReload=null
 const bits=mask(snapshot,i)
 shots.fire(i,bits,aim,pitch)
 if(i===bowId){
  bowHUD.clear()
  if((drill?me.mags[i]:trigger.remaining)>0)stopNock=play('bowNock',.24,null,false,.437)
 }
 const power=i===bowId?tension(draw):1
 play(gunSound(i,bits,me?.melee??career.melee),(bits&32?.46:.81)*(.61+.39*power),null,false,0,.82+.18*power,i)
 r.muzzle(i,bits)
}
function receive(m){
 switch(m.event){
 case 'awarded':career.award(m);break
 case 'pair':if(friendHome&&!remoteInvite)hostSignal(m,send);break
 case 'gateway':{
  const old=parseFriend(remoteInvite)
  if(old&&room===old.code&&token&&typeof m.address==='string'){
   const next=parseFriend(['F07Y1',room,m.address,old.pass].join(':'))
   if(next){
    remoteInvite=next.invite
    sessionStorage.f07=JSON.stringify({code:room,token,invite:remoteInvite})
   }
  }
  break
 }
 case 'bridge':{
  if(friendHome&&!remoteInvite){
   const info=parseFriend(m.invite)
   hostInvite=info?.code===room?info.invite:''
   webMirror=m.web===true;bridgeState=m.state;bridgeUI()
  }
  break
 }
 case 'error':
  if(career.problem(m.reason)){if(m.reason!=='party_wait')leave();break}
  if(m.reason==='duplicate'){leave();notify(L('此账号已在房间内','This account is already in the room'));break}
  if(m.reason==='busy'||m.reason==='version'){
   leave();notify(m.reason==='busy'?L('服务器房间已满，请稍后重试','Server at capacity. Please try later.'):L('版本已更新，请刷新网页','Update available. Refresh this page.'));break
  }
  leave();notify(m.reason==='invite'?L('邀请已失效，请向房主要最新邀请','Invitation expired. Ask for a new one.'):m.reason==='full'?L('房间已满或已开局','Room full or in progress'):m.reason==='expired'?L('重连已过期','Session expired'):L('未找到房间','Room not found'));break
 case 'replaced':
  socket=null;leave();notify(L('已在另一窗口恢复对局','Session opened in another window'));break
 case 'joined':
  cardFeedback.reset()
  primeField()
  career.clear()
  linkedRoom=''
  clearMarkers();shots.reset();motion.clear();otherSteps={};room=m.code;token=m.token;sessionStorage.f07=JSON.stringify({code:room,token,invite:remoteInvite||undefined});pending=[];self=null;resetInput();trigger.reset();break
 case 'state':{
  prev=snapshot;snapshot=m;received=performance.now();motion.push(m,received)
  if(m.round!==prev?.round||m.zone?.ex?.i!==prev?.zone?.ex?.i||m.zone?.ex?.phase!==prev?.zone?.ex?.phase||m.zone?.duel?.pause&&!prev?.zone?.duel?.pause)r?.clearShots?.()
  me=m.players.find(p=>p.id===m.id)
  if(!me)return
  if(m.phase==='lobby'||m.round!==prev?.round)lastCombat=null
  const alreadyReplaying=replay.active
  replay.record(m,received,reduced.matches)
  // Hide the results immediately, even if WebGPU skips the next paint.
  if(replay.active&&!alreadyReplaying)overlay.render(true,m.zone?.duel,me,watch)
  if(m.zone?.duel?.pause&&!prev?.zone?.duel?.pause){bag.close();resetInput();stopReload?.();stopReload=null}
  if(m.climb)me.climb=m.climb
  if(lastWeapon!==me.weapon&&(lastWeapon===bowId||me.weapon===bowId))cancelBow()
  if(lastWeapon!==me.weapon){inspectAt=0;lastWeapon=me.weapon;trigger.reset();equipAt=received;aim=0;stopReload?.();stopReload=null
   if(playing)play('gear',.32)}
  if(phase!==m.phase||m.round!==prev?.round){
   play('roundReset')
   if(m.phase==='lobby')career.clear()
   if(m.phase==='play'||m.phase==='lobby')feedCursor=0
   phase=m.phase;playing=phase==='play';guard.duringMatch(playing)
   bag.close();$('settings').close();$('board')?.close()
   if(playing){
    lookFilter.blocked=closeChords=0;crouchWarned=false
    yaw=wrap(me.yaw);pitch=clamp(me.pitch,-maxPitch,maxPitch);shots.reset(me.weapon);clearMarkers();aim=hurt=debt=0;self=null;watch=false;spec=-1;seq=0;pending=[];killfeed=[];pickHistory=[];trigger.reset();pickupFocus.clear();selected=-1;otherSteps={};focusY=undefined;resetInput();until=0
    if(!school)play('ring',.5)
   }else{stopReload?.();stopReload=null;if(document.pointerLockElement)document.exitPointerLock();resetInput()}
   if(phase==='end'){
    career.complete(room,m)
    // Leave the final human victim time to finish the local 0.44× replay.
    const finale=prev?.phase==='play'&&m.players.some(p=>!p.bot&&p.online&&!p.hp&&prev.players[p.id]?.hp)
    replayDeadline=finale?received+4250:0
    play((coop?me.place===1:m.winner===me.id)?'win':'loss',.67)
   }
  }
  if(playing){
   const notice=sceneNotice(arenaName,prev,m),confirmed=cardFeedback.accept(m,received)
   if(confirmed)play('fxDraftLock',.22)
   if(notice)play(notice,notice==='fxCanopy'?.28:notice==='fxSchoolBell'?.15:.21,null,false,confirmed?.18:0)
   if(expedition&&m.zone?.ex&&prev?.phase==='play'&&prev.zone?.ex){
    const before=prev.zone.ex,now=m.zone.ex
    if(before.i!==now.i||before.phase!==now.phase){
     // Stage boundaries are not room rematches. Preserve the connection,
     // input sequence and pointer lock but retire the previous prediction.
     bag.close();resetInput();trigger.reset();pending=[];stopReload?.();stopReload=null
     shots.reset(me.weapon);clearMarkers();replay.clear();motion.clear()
     if(now.phase!==1||before.i!==now.i){yaw=me.yaw;pitch=me.pitch}
     focusY=undefined;aim=debt=hurt=until=0
     if(now.phase===0){watch=false;spec=-1;killfeed=[];otherSteps={}}
     if(now.phase!==1)play('ring',.41)
     if(now.phase===1)announceFor(coop?L('恢复两路供电','Restore both circuits'):L('取函　›　验票　›　交付','Take　›　Validate　›　Deliver'),1.4)
    }else if(coop&&before.secured<now.secured){
     play('ring',.37)
     announceFor(L('复电完成　·　加赛增压','Power restored · Bonus circuit'),1.8)
    }else if(coop&&before.boost<now.boost){
     play('ring',.36)
     announceFor(L('增压完成　·　全队伤害 +','Boost active · Team damage +')+now.boost*2.5+'%',2.1)
    }else if(before.legs<now.legs){
     play('ring',.36)
     announceFor(coop?L('电路接通','Circuit online'):before.owner===me.id?L('交付成功','Delivered'):L('新密函抵达','New dispatch'),1.4)
    }else if(now.owner===me.id&&before.owner!==me.id){
     play('ring',.33)
     announceFor(coop?L('熔芯到手','Core secured'):L('已取函　·　间歇暴露','Acquired · Periodic ping'),1.6)
    }else if(!coop&&now.step===2&&before.step===1&&me.id===now.owner){
     play('ring',.33);announceFor(L('验票完成　·　前往出口','Validated · Move to the exit'),1.4)
    }
   }
   if(expedition&&watch&&me.hp>0){
    watch=false;spec=-1;yaw=me.yaw;pitch=me.pitch;focusY=undefined;aim=debt=hurt=0
    shots.reset(me.weapon);trigger.reset();replay.clear();clearMarkers();pending=[];resetInput()
    announceFor(L('已重返战区','Redeployed'),1.3)
   }
   while(pending.length&&pending[0].seq<=m.seq)pending.shift()
   trigger.sync(m,me,pending)
   moveCone=m.moveCone??me.speed??0
   let p=predicted({...me,lift:m.lift,vx:m.vx,vz:m.vz,stamina:m.report?.stamina,staminaWait:m.report?.staminaWait,winded:m.report?.winded})
   if(m.time>0&&!roundPaused())for(let u of pending)advance(p,u,1/30)
   if(!watch&&prev?.phase==='play'&&!me.drop&&(prev.players[m.id]?.drop||prev.time<0&&m.time>=0)){
    equipAt=received;mouse=right=tap=jump=false
    if(!expedition)announceFor(train?L('选择满配武器　·　F 拾取　G 切换','F Take weapon　G Cycle'):L('寻找枪械　·　靠近后按 F 拾取','Find a gun　·　Press F to pick it up'),3.6)
   }
   self=p
   if(school&&m.zone.final!==undefined&&prev?.zone?.final===undefined){
    const route=floorGuide(me,m.zone)
    if(route)announceFor(L('决胜楼层　','Final floor　')+route.goal+'F',3.8)
   }
   if(school&&m.zone.warning>=0&&m.zone.warning!==prev?.zone?.warning){
    announceFor((m.zone.warning+1)+'F '+L('即将封锁，请撤离','closing soon. Evacuate'),3.2)
   }
   if(prev?.zone?.closing!==m.zone.closing&&m.zone.closing)announceFor(school?(m.zone.last+1)+'F '+L('已封锁','closed'):L('封锁区正在收缩','Ring closing'))
   if(!me.hp&&!watch){
    bag.close();resetInput();watch=true;trigger.reset();stopReload?.();stopReload=null;pickHistory=[];selected=-1
    announceFor(expedition?L('等待增援','Awaiting redeployment'):L('已被淘汰　·　第 ','Eliminated　·　#')+me.place+L(' 名',''),1.8);play('loss',.37)
   }
   if(watch&&!m.players.find(q=>q.id===spec&&q.hp))followNext(m)
   if(!watch&&prev?.players?.find(p=>p.id===m.id)?.hp>me.hp)hurt=.8
   if(watch&&prev?.players?.[spec]?.hp>m.players[spec]?.hp)hurt=.54
  }
  wheel.sync(m,me);bag.draw(m,me);show(phase)
  if(m.phase==='lobby'&&m.zone?.warm)showGate(m.zone.warm)
  else if(readyGate)clearGate()
  if(m.phase!=='lobby'&&r===baseView)prepareRoom()
  break
 }
 case 'launchTimeout':
  clearGate()
  if(document.pointerLockElement)document.exitPointerLock()
  notify(L('有玩家尚未就绪，请重试','Player readiness timed out. Please retry.'));break
 case 'probe':send({type:'echo',n:m.n});link.loop=m.loop||0;link.step95=m.step95||0;diagnostics?.network?.(0,m.loop);break
 case 'inventory':{
  const text=bag.message(m.result)
  if(m.result==='ok'){if(!m.use)play('gear',.35)}
  else if(!bag.visible)notify(text)
  break
 }
 case 'pong':link.ping(performance.now()-m.at);rtt=link.latest;diagnostics?.network?.(rtt,0);break
 case 'grab':
  pickupFocus.clear()
  play(isPlate(m.t)?'plate':m.t===5?'rustle':'kit',.47)
  pickHistory.unshift({at:performance.now(),text:describe(m.add)||lootLabel(m.t)})
  break
 case 'reload':stopReload?.();stopReload=play('load',.57,null,false,0,m.duration||reloadTime(m.i??me.weapon,me.bits),m.i??me.weapon);break
 case 'healing':break // Item audio follows the same state as the hands.
 case 'hit':{
  const now=performance.now()
  const delay=strikeDelayMs(m,swingSerial,swingContact,now,!!drill)
  if(delay)lateMark={hit:m,at:now+delay}
  else markHit(m,now)
  confirmedHit(m,delay*.001);break
 }
 case 'hurt':
  if(!watch&&!m.replay){hurt=1;incoming.add(m,self??me,performance.now());receivedHit(m)}
  break
 case 'arrowImpact':{
  if(!drill)replay.note(m,me?.id,performance.now())
  const own=m.id===me?.id
  if(m.normal){
   const [x,y,z]=m.to
   if(self&&distance(watch?snapshot.players[spec]||self:self,{x,y,z})<18)play(m.hard?'crack':'thud',own?.24:.32,{x,y:y-1,z})
  }
  r.shot(m,own||watch&&spec===m.id)
  break
 }
 case 'shot':{
  if(!drill)replay.note(m,me?.id,performance.now())
  let own=m.id===me?.id,w=guns[m.i],loc=snapshot.players.find(p=>p.id===m.id)
  if(own){
   if(drill||trigger.accept(m.serial))localShot(m.i,m.serial,m.draw)
  }else if(watch&&spec===m.id){
   r.muzzle(m.i,m.bits);shots.fire(m.i,m.bits,aim);play(gunSound(m.i,m.bits,loc?.melee),m.bits&32?.41:.75,null,false,0,1,m.i)
  }else{
   play(gunSound(m.i,m.bits,loc?.melee),m.bits&32?.21:.72,loc||{id:m.id,x:m.from[0],y:m.from[1]-1.57,z:m.from[2]},false,0,1,m.i)
   const viewer=watch?spec:me?.id
   if(m.victim!==viewer&&!m.extra?.some(h=>h.victim===viewer))nearMiss(m)
  }
  if(m.normal&&m.i!==3){
   const [x,y,z]=m.to
   if(self&&distance(watch?snapshot.players[spec]||self:self,{x,y,z})<18)play(m.hard?'crack':'thud',own?.24:.32,{x,y:y-1,z},false,m.flight||0)
  }
  r.shot(m,own||watch&&spec===m.id);break
 }
 case 'kill':
  if(m.n&&m.n<=feedCursor)break
  feedCursor=m.n||feedCursor+1
  if(m.replay&&(m.age>=5.4||m.round!==snapshot?.round))break
  const attacker=snapshot.players.find(p=>p.id===m.source)
  const label=m.weapon===3&&attacker?.melee?meleeTitle(L,attacker.melee):weaponLabel(m.weapon)
  killfeed.unshift({time:performance.now()-(m.age||0)*1000,label:who(m.source)+'　<span>'+(m.head?'✛ ':'')+label+'</span>　'+who(m.target)})
  if(!m.replay&&m.source===me?.id)overlay.kill(snapshot.players[m.target]?.name||'—',m.head);break
 }
}
function followNext(m){
 stopReload?.();stopReload=null
 const live=m.players.filter(q=>q.hp&&(!coop||q.id<4))
 if(!live.length){spec=m.id;return}
 spec=live[(live.findIndex(q=>q.id===spec)+1)%live.length].id
 shots.reset(m.players[spec].weapon);clearMarkers();hurt=0;focusY=undefined;aim=m.players[spec].ads?1:0
 if(!reduced.matches)$('spectate').animate([{opacity:.25,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:180})
}
const world=$('world')
const roundPaused=()=>expedition&&snapshot?.zone?.ex?.phase!==1
const choosingKit=()=>expedition&&snapshot?.zone?.ex?.phase===0&&
 snapshot.zone.ex.cards[snapshot.id]?.length===snapshot.zone.ex.i
function chooseKit(type,slot){
 draftAction(snapshot,type,slot,packet=>{
  // Browser capture requires a trusted gesture. Reacquire on the pick itself,
  // not when the subsequent network acknowledgement arrives.
  if(packet.pick!==undefined){
   cardFeedback.request(snapshot,packet.pick)
   if(!document.pointerLockElement)lock()
  }
  send(packet)
 })
}
const controlsPaused=(look=false)=>preparing||stageFailed||!sessionReady||!!snapshot?.zone?.duel?.pause||replay.active||
 roundPaused()&&!(look&&snapshot?.zone?.ex?.phase===0&&snapshot.zone.ex.cards[me.id].length>snapshot.zone.ex.i)
const captured=()=>document.pointerLockElement===world&&!document.hidden&&focused
let focused=document.hasFocus(),toggleRun=false,locking=false
function cancelBow(slack=false){
 // A second press can arrive before the next 30 Hz command. Reserve a
 // neutral sample so it never inherits the previous pull or a pending shot.
 if(me?.weapon===bowId&&(mouse||loose))letDown=true
 mouse=tap=loose=false
 stopNock?.();stopNock=null
 trigger.drawTicks=0
 if(drill)drill.player.drawTicks=0
 bowHUD.clear(slack)
}
function resetInput(){
 cancelBow()
 inspectAt=0
 wheel.close();keys={};readBag=null;jump=tap=mouse=right=toggleRun=false
 lookFilter.reset(performance.now())
}
function suspend(){
 const needsStop=!!(snapshot?.search||mouse||right||tap||loose||jump||Object.values(keys).some(Boolean)||toggleRun||me?.speed)
 resetInput()
 if(!needsStop||!playing||watch||!me?.hp||!self||socket?.readyState!==1)return
 if(snapshot.search)send({type:'cancelSearch'})
 // Do not wait for requestAnimationFrame: a hidden tab may stop painting.
 send({type:'input',seq:++seq,x:0,z:0,...shots.aim(yaw,pitch),fire:false,ads:false,peek:0,crouch:false,run:false,gather:false})
}
function lock(){
 unlock(false).catch(()=>{})
 if(locking||document.pointerLockElement===world||document.hidden)return
 locking=true
 const failed=()=>{locking=false;if(playing&&!document.pointerLockElement)notify(L('点击画面重新控制视角','Click the game to recapture the mouse'))}
 try{world.requestPointerLock()?.catch(failed)}catch{failed()}
}
document.addEventListener('pointerlockerror',()=>{locking=false;resetInput()})
document.addEventListener('pointerlockchange',()=>{
 locking=false
 if(document.pointerLockElement===world){
  focused=document.hasFocus()
  if(bag.visible||$('settings').open||!focused){document.exitPointerLock();return}
  lookFilter.reset(performance.now());pauseOnUnlock=true;return
 }
 suspend()
 if(!drill&&playing&&!bag.visible&&pauseOnUnlock&&document.hasFocus()&&!$('settings').open)settings()
 pauseOnUnlock=false
})
$('settings').addEventListener('cancel',e=>{if(playing){e.preventDefault();resume()}})
function faded(){focused=false;locking=false;pauseOnUnlock=false;suspend()}
window.addEventListener('blur',faded)
window.addEventListener('pagehide',faded)
function returned(){focused=document.hasFocus();lookFilter.reset(performance.now())}
window.addEventListener('focus',returned)
window.addEventListener('pageshow',returned)
document.addEventListener('visibilitychange',()=>document.hidden?faded():returned())
// The whole non-editable UI owns secondary buttons. This includes the
// landing screen, native dialog backdrops and the frame after pointer unlock.
const guardMouse=e=>!e.target?.isContentEditable&&!e.target?.closest?.('input,textarea')
function ownMouse(e){
 if(e.cancelable)e.preventDefault()
 e.stopPropagation()
}
window.addEventListener('auxclick',e=>{
 if(guardMouse(e))ownMouse(e)
},true)
window.addEventListener('pointercancel',suspend,true)
window.addEventListener('mousemove',e=>{
 if((right||e.buttons&2)&&guardMouse(e))ownMouse(e)
 if(!playing||!me||controlsPaused(true)||bag.visible||!captured()||watch||$('settings').open||!self)return
 const f=.00208*sensitivity*mix(1,1/Math.pow(magnification(me.weapon,me.bits),.83),aim)
 if(!lookFilter.accept(e.movementX,e.movementY,f,performance.now()))return
 if(wheel.active)return wheel.move(e.movementX,e.movementY)
 ;({yaw,pitch}=shots.look(yaw,pitch,e.movementX*f,-e.movementY*f))
},true)
window.addEventListener('mousedown',e=>{
 if(e.button!==0&&guardMouse(e)){
  ownMouse(e)
 }
 if(!playing||bag.visible||$('settings').open||drill&&e.target.closest('#practice'))return
 const deal=expedition&&e.button===0&&e.target.closest?.('#expDraft [data-deal]')
 if(deal){
  e.preventDefault();chooseKit(deal.dataset.deal,Number(deal.dataset.slot));return
 }
 if(e.button!==0&&e.button!==2){e.preventDefault();return}
 if(modified(e)&&!shortCrouch(e)){e.preventDefault();suspend();return}
 if(!captured()){lock();return}
 if(controlsPaused()||wheel.active||me?.drop||watch||!self||!drill&&socket?.readyState!==1)return
 // Consume this click completely. A held button must not fire after the cancel ACK.
 if(e.button===0&&me?.heal>0){
  tap=mouse=false;send({type:'cancelUse',use:me.use});return
 }
 inspectAt=0
 if(e.button===0){tap=me.weapon!==bowId;mouse=true}
 if(e.button===2)right=true
},true)
window.addEventListener('mouseup',e=>{
 if(e.button===0){
  if(mouse&&me?.weapon===bowId&&captured()&&!controlsPaused()&&!watch&&!bag.visible&&!wheel.active&&!$('settings').open){
   if(!letDown&&(drill?me:trigger).drawTicks>=fullDraw)loose=true
   else cancelBow(true)
  }
  mouse=false
 }
 if(e.button===2)right=false
 if(e.button!==0&&guardMouse(e)){
  ownMouse(e)
 }
},true)
// A modifier carried into the tab from another window is not a crouch.
// Require a real Control keydown in this capture before accepting chords.
const shortCrouch=e=>config.ctrl&&!e.altKey&&!e.metaKey&&playing&&captured()&&!bag.visible&&!$('settings').open&&
 (e.code==='ControlLeft'||e.code==='ControlRight'||e.ctrlKey&&(keys.ControlLeft||keys.ControlRight))
const combatKeys=new Set([...gameKeys,'ShiftLeft','ShiftRight','Tab','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
// Protected fullscreen owns shortcuts across in-game dialogs. The game
// still requires pointer capture to issue movement and combat commands.
document.addEventListener('keydown',e=>{
 const c=e.code
 if(e.isComposing)return
 if(switching){guard.shortcut(e);return}
 const control=shortCrouch(e)&&(combatKeys.has(c)||c.startsWith('Control'))
 if(playing&&!e.repeat&&c==='KeyW'&&(e.ctrlKey||e.metaKey)&&!e.altKey)closeChords++
 if(control&&c.startsWith('Control')){
  e.preventDefault()
  if(!controlsPaused()&&!watch&&!e.repeat){
   keys[c]=true
   if(!guard.enabled()&&!crouchWarned){crouchWarned=true;notify(L('建议开启键位保护，避免 Ctrl + W 关闭页面','Enable keyboard lock to protect against Ctrl + W'))}
  }
  return
 }
 if(!control&&guard.shortcut(e)){
  if(c==='Escape'&&!e.repeat)backInGame()
  return
 }
 if(playing&&!control&&modified(e)){
  if(captured()&&!bag.visible&&!$('settings').open){
   if(guard.enabled()&&c.startsWith('Control'))return
   suspend()
   if(combatKeys.has(c)||c==='F1')e.preventDefault()
   if(!e.repeat&&(e.ctrlKey||e.metaKey)&&(c==='ControlLeft'||c==='ControlRight'||c==='KeyW'))
    notify(L('蹲伏请用 ','Crouch with ')+label(config.crouch)+L('　·　Ctrl + W 会关闭页面',' · Ctrl + W closes the tab'))
  }
  return
 }
 if(bag.visible){
  if(c==='Tab'||c==='KeyB'||c==='Escape'){e.preventDefault();if(!e.repeat)bag.close(true)}
  return
 }
 if($('board')?.open||$('career')?.open||!control&&modified(e))return
 if(c==='F1'){e.preventDefault();if(!e.repeat)settings();return}
 if($('settings').open)return
 if(c==='Escape'&&!playing&&!room&&page!=='home')return show('home')
 if(!playing&&['field','arsenal'].includes(page)&&['ArrowLeft','ArrowRight'].includes(c)){e.preventDefault();return gallery.turn(c==='ArrowLeft'?-1:1)}
 if(c==='Enter'&&page==='home'&&e.target.id==='name')return $('create').click()
  if(c==='Enter'&&!e.isComposing&&page==='join'&&['name','code'].includes(e.target.id))return $('submit').click()
 if(!playing||!focused||document.hidden)return
 if(c==='KeyR'&&captured()&&!watch&&me?.weapon===bowId){
  e.preventDefault()
  if(!e.repeat)cancelBow(true)
  return
 }
 if(station?.key(e,captured()))return
 if(c==='Escape'){
  if(drill){if(captured())document.exitPointerLock();return}
  if(wheel.active)wheel.close()
  if(!captured())settings()
  return
 }
 if(expedition&&roundPaused()){
  if(!combatKeys.has(c)&&!/^Digit[0123789]$/.test(c))return
  e.preventDefault()
  if(!e.repeat&&c==='Tab'&&choosingKit()){
   if(captured()){pauseOnUnlock=false;document.exitPointerLock()}
   else lock()
   return
  }
  if(!e.repeat&&/^Digit[0123789]$/.test(c)){
   const n=Number(c[5])
   chooseKit(n===0?'reroll':n<=3?'gun':'pick',n===0?null:n<=3?n-1:n-7)
  }
  if(c==='KeyM')keys.KeyM=true
  return
 }
 if(!combatKeys.has(c))return
 e.preventDefault()
 if(e.repeat||controlsPaused()||!self||!drill&&socket?.readyState!==1)return
 if(watch){if(c==='Tab')followNext(snapshot);else if(c==='KeyM')keys.KeyM=true;return}
 if(!captured())return
 if(wheel.active){
  const i=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(c)
  if(i!==-1)wheel.select(i)
  else if(/^Digit[1-4]$/.test(c))wheel.select(Number(c[5])-1)
  else if(['KeyW','KeyA','KeyS','KeyD'].includes(c))keys[c]=true
  return
 }
 if(config.toggle&&!me.drop&&(config.sprint===c||config.sprint==='Shift'&&c.startsWith('Shift'))&&!held(keys,config.sprint))toggleRun=!toggleRun
 keys[c]=true
 if(c==='Space'&&(!me.drop||me.drop.stage<3))jump=true
 if(me.drop)return
 if(config.inspect===c||config.inspect==='Shift'&&c.startsWith('Shift')){
  if(!me.heal&&!me.load&&!me.ads&&!mouse&&!right&&!bag.visible)inspectAt=performance.now()*.001
  return
 }
 if(c==='KeyV'){
  if(me.weapon===bowId)cancelBow()
  mouse=right=tap=jump=false;keys.KeyF=false;readBag=null
  if(snapshot.search)send({type:'cancelSearch'})
  wheel.open(snapshot,me);return
 }
 if(c==='KeyF'&&expedition){
  keys.KeyF=false
  const e=snapshot.zone.ex
  if(e.owner===me.id&&e.pass!==undefined)send({type:'pass',stage:e.i,version:e.pass})
  return
 }
 if(c==='KeyF')gather()
 if(c==='KeyG')cycleLoot()
 if(me.weapon===bowId&&['Digit5','Digit6','KeyJ','KeyH'].includes(c))cancelBow(true)
 if(c==='Digit5'||c==='Digit6')send(me.heal?{type:'cancelUse',use:me.use}:{type:c==='Digit5'?'plate':'heavyPlate'})
 if(c==='KeyJ')send(me.heal?{type:'cancelUse',use:me.use}:{type:'wrap'})
 if(c==='KeyB'||c==='Tab'){bag.open(snapshot,me);return}
 if(c==='KeyH')send(me.heal?{type:'cancelUse',use:me.use}:{type:'heal'})
 if(c==='KeyR')send({type:'reload'})
 if(/^Digit[1-4]$/.test(c)){const i=quickSlots(snapshot)[+c[5]-1];if(i>=0&&has(snapshot,i))send({type:'weapon',i})}
})
document.addEventListener('keyup',e=>{
 const was=keys[e.code]
 delete keys[e.code]
 if(!was||!playing||watch)return
 if(e.code==='KeyV')wheel.close(captured()&&(!modified(e)||shortCrouch(e)))
 if(e.code==='KeyF'){
  const pack=readBag;readBag=null;send({type:'cancelSearch'})
  if(pack&&captured()&&(!modified(e)||shortCrouch(e))&&!bag.visible&&!wheel.active&&self&&currentLoot().some(k=>k.i===pack.id&&k.l.pack===pack.pack))bag.open(snapshot,me,pack.id)
 }
})
window.addEventListener('wheel',e=>{
 if(!playing||!captured()||bag.visible||$('settings').open)return
 e.preventDefault()
 if(controlsPaused()||modified(e)&&!shortCrouch(e)||watch||!e.deltaY||!self)return
 if(station)return station.cycle(e.deltaY)
 if(wheel.active)return wheel.scroll(e.deltaY)
 if(me?.drop)return
 let list=gunSlots.filter(i=>has(snapshot,i)),j=list.indexOf(me.weapon)
 if(list.length>1)send({type:'weapon',i:list[(j+(e.deltaY>0?1:-1)+list.length)%list.length]})
},{passive:false})
const time=s=>Math.floor(Math.max(0,s)/60)+':'+String(Math.floor(Math.max(0,s))%60).padStart(2,'0')
const mapHeight=$('map').height
let radar,compass,vitals,releaseInstruments
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const incoming=incomingDisplay($('heading'))
const replay=new LastMoment(),overlay=actionOverlay(L),markers=hitDisplay($('hit'),$('hitNumbers'),L)
let lastCombat=null,mapTime=0,lastMap=false
let lastEnergy=''
function staminaHUD(p){
 const amount=Math.round(p.stamina??100),winded=!!p.winded
 const key=watch||p.drop?'hidden':amount+(winded?'!':'')
 if(key===lastEnergy)return
 lastEnergy=key
 const bar=$('stamina')
 bar.hidden=key==='hidden'
 if(bar.hidden)return
 bar.setAttribute('aria-label',L('体力','Stamina'))
 bar.setAttribute('aria-valuenow',amount)
 bar.classList.toggle('low',amount<30)
 bar.classList.toggle('winded',winded)
 $('staminaLine').style.transform='scaleX('+amount*.01+')'
}
function hud(p,alive,t){
 let {zone:z,time:elapsed,mags,ammo,med}=snapshot,w=p.weapon
 const full=!!keys.KeyM
 if(t-mapTime>79||lastMap!==full){mapTime=t;lastMap=full;radar(p,z,full,snapshot)}
 const f=p.drop
 $('hud').classList.toggle('air',!!f)
 $('flight').hidden=!f
 if(f){
  const h=Math.max(0,p.y-f.ground),stage=f.stage
  const title=stage===1?L('航线飞行','In transit'):stage===2?L('自由落体','Free fall'):L('滑翔','Under canopy')
  const tip=stage===1?L('离机','Exit')+'　·　'+Math.max(0,f.left).toFixed(1)+' s '+L('后自动跳伞','to auto exit'):stage===2?L('开伞　·　低空自动开启','Deploy  ·  Auto opens at low altitude'):L('控制落点','Steer to land')
  html('flight','<strong>'+title+'</strong>　<b>'+Math.ceil(h)+' m</b>　'+Math.abs(p.vy).toFixed(1)+' m/s<div class="alt"><i style="width:'+Math.round(h/43*100)+'%"></i></div><kbd>'+(stage<3?L('空格','Space'):'WASD')+'</kbd> '+tip)
 }
 compass(p,z)
 vitals(p,watch,snapshot,who)
 html('kitHint',watch?'':'<kbd>B</kbd> '+(expedition?L('配装','Build'):L('背包','Pack')+'　'+snapshot.bag.length+'/'+bagCap)+'　<kbd>V</kbd> '+L('补给轮盘','Quick kit')+
  '<div class="plateReserves"><span><kbd>5</kbd> '+L('小甲','Light')+'　'+snapshot.plates+'/4</span><span><kbd>6</kbd> '+L('大甲','Heavy')+'　'+snapshot.heavyPlates+'/2</span></div>')
 const route=school?floorGuide(p,z):null
 const target=route?(route.dir>0?'↑':'↓')+' '+route.goal+'F':''
 const floorNote=school?'<span class="floorInfo'+(route?.blocked?' sealed':'')+'">'+(levelOf(p.y)+1)+'F'+(target?'　'+target:'')+'</span>':''
 $('expHUD').hidden=!expedition||bag.visible||full
 if(expedition&&z.ex){
  drawExpedition(L,html,time,snapshot,me,cardFeedback.visible(snapshot))
  augmentCue(L,snapshot,me,play)
 }
 else if(train){
  const d=z.duel
  html('zone','<b>'+L('第 ','ROUND ')+d.number+L(' 回合','')+'</b>　'+(p.y>2.45?L('车顶','ROOF'):L('车厢','COACH')))
  html('score','<div><b>'+d.score[me.id]+'</b>'+L('我方','YOU')+'</div><div>'+L('目标 ','TO ')+d.target+'</div><div><b>'+d.score[1-me.id]+'</b>'+L('对手','FOE')+'</div>')
 }else{
 if(school&&z.sealed!==undefined){
  const floors=[0,1,2,3].map(i=>'<i class="'+(z.sealed&(1<<i)?'toxic':i===z.warning?'warn':i===z.final?'safe':'')+(levelOf(p.y)===i?' here':'')+'">'+(i+1)+'F</i>').join('')
  html('zone','<span class="floorStrip">'+floors+'</span><span>'+(z.warning>=0?(z.warning+1)+'F '+L('撤离','EVAC'):z.final!==undefined?L('决胜','FINAL'):L('下轮','NEXT'))+' '+time(z.left)+'</span>')
 }else html('zone',floorNote+'<b>'+z.stage+'/3　'+(z.closing?L('收缩中','Closing'):L('下次收缩','Next ring'))+'</b> '+time(z.left))
 html('score','<div><b>'+alive.length+'</b>'+L('存活','Alive')+'</div><div><b>'+p.kills+'</b>'+L('淘汰','Kills')+'</div>')
 }
 killfeed=killfeed.filter(e=>t-e.time<5400).slice(0,5)
 html('feed',killfeed.map(e=>'<div>'+e.label+'</div>').join(''))
 mags=mags.slice();mags[w]=watch?p.rounds:trigger.remaining
 $('ammo').classList.toggle('low',w!==3&&mags[w]<magazine(w,p.bits)*.28)
 const skin=w===3&&(p.melee??(watch?0:career.melee))
 const gunLabel=skin?L('近战','Melee'):weaponLabel(w)
 html('ammo','<div class="gun-name">'+(skin?meleeTitle(L,skin):gunLabel)+'</div>'+(w===3||mags[w]==null?'':'<b>'+String(mags[w]).padStart(2,'0')+'</b>'+(w===12?'<span> '+L('支箭','arrows')+'</span>':watch?'':'<span> / '+ammo[w]+'</span>')))
 let tip=''
 if(watch&&p.load)tip=L('换弹中','Reloading')
 if(!watch&&!f&&!wheel.active){
  const nearby=currentLoot(),best=nearby[0]
  pickupFocus.show(nearby)
  selected=best?.i??-1
  const bar=(name,left,max)=>'<div class="task">'+name+'　'+left.toFixed(1)+'<b style="width:'+clamp(100*(1-left/max),0,100)+'%"></b></div>'
  if(snapshot.search)tip=bar(L('搜寻中','Searching'),snapshot.search.left,searchTime)
  else if(p.load>0)tip=bar(L('换弹','Reloading'),p.load,reloadTime(w,p.bits))
  else if(p.heal>0)tip=bar(L(...(useDisplay(p.use)?.title||['使用中','Using']))+L(' · 左键取消',' · LMB cancel'),p.heal,useDisplay(p.use)?.duration||4)
  else if(best&&aim<.4&&!mouse)tip=nearby.slice(0,2).map(({l,add,d},j)=>'<div class="offer '+(j?'alt':'')+'"'+(gunFor(l.t)>=0?' data-gun':'')+'>'+
   (j?(add?'<kbd>G</kbd> ':''):add||l.t===5||canTrade(l)?'<kbd>F</kbd> '+(l.t===5?L('查看 ','Browse '):''):'')+lootLabel(l.t)+' <span>'+d.toFixed(1)+' m</span>'+
   (j?'':'<small>'+(l.t===5?add?L('查看内容 · 长按 F 快速搜集','Browse contents · Hold F to collect'):L('查看内容，管理装备','Browse and manage kit'):add?(part(l.t)?L(...part(l.t).hint):isPlate(l.t)?plateHint(l.t):describe(add,gunFor(l.t)>=0)):canTrade(l)?isSidearm(gunFor(l.t))?L('已携带副武器 · F 选择替换','Sidearm equipped · F to swap'):L('主武器已满 · F 选择替换','Rack full · F to swap'):L('已满','Full'))+'</small>')+'</div>').join('')
  else if(w!==3&&!mags[w])tip=ammo[w]?'<kbd>R</kbd> '+L('换弹','Reload'):L('弹药耗尽 · 按 4 切换近战','Empty · Press 4 for melee')
 }
 html('pickup',tip)
 pickHistory=pickHistory.filter(e=>t-e.at<2450).slice(0,3)
 html('receipts',pickHistory.map(e=>'<div>'+e.text+'</div>').join(''))
 const outside=outsideZone(p,z)
 const floorAlert=route?.blocked?L('楼层已封锁　','Floor sealed　')+target:
  route&&z.warning!==undefined&&z.left<=22?L('撤离　','EVAC　')+target+'　'+time(z.left):''
 html('message',socket?.readyState!==1||t-received>900?L('正在恢复连接…','Restoring connection…'):bag.visible||choosingKit()?'':!document.pointerLockElement?L('点击进入战斗　·　F1 设置','Click to capture mouse　·　F1 Settings'):elapsed<0?L('即将开始　','Deploying　')+Math.ceil(-elapsed):floorAlert?floorAlert:t<until?announce:outside?(watch?L('安全区外','Outside ring'):L('离开封锁区，进入橙圈！','Get inside the orange ring!')):'')
 html('spectate',watch?L('正在观战　','Spectating　')+'<b>'+who(p.id)+'</b>　<kbd>Tab</kbd> '+L('切换','Next'):'')
 $('stance').textContent=(w===3&&p.ads?L('静步　','SILENT  '):'')+(p.crouch>.25?L('蹲伏　','CROUCH  '):'')+(Math.abs(p.peek)>.3?(p.peek<0?L('◂ 左探','◂ LEAN L'):L('右探 ▸','LEAN R ▸')):'')
}
// Keep the reticle on the same clock as the report. Only smooth the base
// spread and shot pulse. Post-collision movement has already been filtered.
const cross=$('cross')
let gapBase=0,reticleGun=-1
function reticle(p,loc,dt,draw,cant=0){
 const w=p.weapon,sight=p.bits&2?'hasScope':p.bits&64?'hasPrism':''
 const hip=guns[w].pellets?'scatter':w===0||w===6||w===12?'precision':w===1?'pdw':guns[w].id
 const name=aim<=.6?hip:aim>.96&&sight?'aim glassAim '+sight:p.bits&67?'aim':'aim iron'
 if(cross.className!==name)cross.className=name
 if(sight&&aim>.96)cross.style.setProperty('--axis',((loc.peek||0)*.15+cant)+'rad')
 const air=loc.lift??(Math.abs(loc.vy)>0),heat=(watch?p.heat:snapshot.heat)||0
 const speed=watch?(p.moveCone??p.speed??p.pace):moveCone
 const unit=innerHeight*.64
 const rest=cone(w,aim,0,air,heat,p.bits,loc.crouch)
 const moving=cone(w,aim,speed,air,heat,p.bits,loc.crouch)-rest
 const target=4+(rest+(w===bowId&&draw?arrowSpread(draw):0))*unit+6*clamp(1-shots.age*8,0,1)
 gapBase=reticleGun===w?mix(gapBase,target,1-Math.exp(-28*dt)):target
 reticleGun=w
 cross.style.setProperty('--gap',(gapBase+moving*unit).toFixed(2)+'px')
}
let specRunner=-1,last=performance.now(),ui=0,focusY,otherSteps={}
function frame(now){
 if(switching||preparing||stageFailed){requestAnimationFrame(frame);return}
 if(!playing&&!replay.active&&window.ready&&now-last<(r.stats.software?31:15.5)){requestAnimationFrame(frame);return}
 const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
 let state={play:false,look:dresser.look,fitting:dresser.fitting,frontend:!['field','arsenal'].includes(page),inspect:gallery.inspect,reduced:reduced.matches,weapon:2,ads:0,kick:0,sway:0,pace:0,loading:0}
 state.melee=career.melee
 state.previewMelee=career.previewMelee
 if(state.previewMelee!==null){
  state.weapon=3;state.frontend=career.heldPreview;state.fitting=null
  state.previewInspect=career.previewInspect;state.inspect=state.frontend?null:state.previewInspect
 }
 let cut=replay.active?replay.sample(now):null
 const duel=snapshot?.zone?.duel
 if(cut?.finished){replay.active=false;cut=null}
 overlay.render(cut,playing?duel:null,me,watch&&playing,!drill&&(!sessionReady||now-received>1900))
 if(me&&(cut||duel?.pause||phase==='end')){
  const cam=cut?.cam
  // Keep the battlefield on screen and suspend all local input during results.
  if(cam||!lastCombat){
   const view=cam||{x:me.x,y:me.y+1.53,z:me.z,yaw:me.yaw,pitch:me.pitch}
   state={...state,play:true,frontend:false,inspect:null,replay:cut||{},loc:view,locale:L,
    id:-1,yaw:view.yaw,pitch:view.pitch,weapon:3,bits:0,players:cut?.players||snapshot.players,
    zone:snapshot.zone,layout:lootFor(snapshot.seed),items:snapshot.items,drops:snapshot.drops||[],selected:-1,hurt:0,reload:0,swap:0}
   if(cut?.impact)r.shot(cut.impact,false)
  }else state={...lastCombat,players:lastCombat.replay?lastCombat.players:snapshot.players,showParts:false,needsGun:false,hurt:0,kick:0,impulse:null,run:false}
  state.results=true;lastCombat=state
  listen(state.loc,state.yaw,state.pitch,state.players,me.id)
 }else if(playing&&me&&self){
  let live=snapshot.players.filter(p=>p.hp>0)
  let p=(watch?snapshot.players[spec]:me)||me
  shots.equip(p.weapon)
  // Timestamp the write. A RAF timestamp may precede it by an entire stall.
  if(!drill&&now-lastPing>1000){lastPing=performance.now();send({type:'ping',at:lastPing})}
  let dx=(keys.KeyD?1:0)-(keys.KeyA?1:0),dz=(keys.KeyW?1:0)-(keys.KeyS?1:0)
  const swapping=drill?me.swapTicks:snapshot.report?.swapTicks||0
  const aiming=!swapping&&(right||held(keys,config.scope))
  if(me.weapon===bowId&&(mouse||loose)&&(!captured()||controlsPaused()||wheel.active||bag.visible||watch||me.heal||me.drop||self.climb||!drill&&now-received>530))cancelBow()
  let u={x:dx*Math.cos(yaw)+dz*Math.sin(yaw),z:dx*Math.sin(yaw)-dz*Math.cos(yaw),yaw,pitch,ads:aiming,...stance(keys,config,toggleRun,mouse||tap||aiming||me.heal||me.load),fire:mouse||tap,gather:!!keys.KeyF,rtt}
  u.treat=me.heal>0
  if(swapping)u.fire=false
  if(u.treat){u.run=false;u.ads=false;u.fire=false}
  if(me.drop||wheel.active||self?.climb)Object.assign(u,{ads:false,peek:0,fire:false,run:false,crouch:false,gather:false})
  if(keys.KeyF&&now>lastGather)gather(true)
  // Sample each input on its own tick. Two shots in a long frame must
  // not reuse the direction from before the first report.
  const targetAim=(watch?p.ads:u.ads)&&!p.drop&&!(watch?p.climb:self.climb)&&p.weapon!==3&&!p.load&&!p.heal?1:0
  const aimRate=targetAim?sightRate(p.weapon,p.bits):9
  function advanceGun(elapsed){
   aim=clamp(aim+(targetAim?1:-1)*elapsed*aimRate,0,1)
   shots.advance(elapsed)
  }
  let remaining=dt
  debt+=dt
  while(debt>=1/30){
   debt-=1/30
   advanceGun(remaining-debt);remaining=debt
   if(watch||snapshot.time<0||roundPaused())continue
   let cmd={...u,...shots.aim(yaw,pitch),seq:++seq,type:'input',jump:jump&&!me.load&&(!u.fire||u.ads)};jump=false;tap=false;u.fire=mouse&&!swapping&&!me.drop&&!wheel.active&&!u.treat
   if(loose||letDown){
    if(me.weapon===bowId){cmd.fire=false;cmd.loose=loose&&!letDown}
    loose=letDown=false
   }
   if(swapping)cmd.fire=cmd.loose=cmd.ads=false
   if(drill){
    if(captured()&&!$('settings').open)drill.step(cmd)
    continue
   }
   send(cmd)
   if(!me.drop&&!self?.climb&&socket?.readyState===1&&now-received<530&&trigger.step(cmd))localShot(me.weapon,trigger.count,trigger.released)
   if(snapshot.time>0&&socket?.readyState===1&&now-received<550){pending.push(cmd);if(pending.length>18)pending.shift();advance(self,cmd,1/30)}
  }
  advanceGun(remaining)
  const since=drill?0:clamp((now-received)*.001,0,.12)
  const players=drill?drill.players:motion.frame(now,snapshot)
  for(const q of players)if(q.heal>0)usePose(q,since)
  let loc=watch?players.find(q=>q.id===p.id):predicted(self)
  if(!watch&&!roundPaused()&&snapshot.time>0&&debt>0&&(drill?captured():socket?.readyState===1&&now-received<550))advance(loc,u,debt)
  const pace=watch?p.pace:Math.min(1,Math.hypot(loc.vx,loc.vz)/5.07)
  const motionPlayer=players.find(q=>q.id===p.id)
  specRunner=watch&&!p.ads&&!p.load&&!p.heal&&!p.crouch&&!p.peek&&motionPlayer.speed>(specRunner===p.id ? .57 : .71)?p.id:-1
  const qYaw=watch?motionPlayer.yaw:yaw,qPitch=watch?motionPlayer.pitch:pitch
  const bore=watch?null:shots.aim(yaw,pitch)
  if(!watch)moveCone=movementSpread(p.weapon,moveCone,clamp(Math.hypot(loc.vx,loc.vz)/7.6,0,1),dt)
  listen(loc,qYaw,qPitch,players,p.id)
  for(const q of players)if(q.hp&&distance(loc,q)<31){
   const cue=footfall(otherSteps[q.id]??={},q,now)
   if(cue)step(r.footing(q),q,q.id===p.id,cue.phase,cue.landing)
  }
  const steps=otherSteps[p.id]
  sway=((steps?.phase||0)%2+(steps?.stride||0))*Math.PI
  postureSound(aim,loc.crouch,watch||!!(p.drop||p.load||p.heal||loc.climb||bag.visible))
  const impulse=shots.pose(aim,reduced.matches)
  incoming.update(qYaw,now,innerWidth,innerHeight)
  hurt*=Math.exp(-dt*3.5)
  // Follow the predicted fall directly. A one-metre snap threshold used
  // to reset the camera's smoothing repeatedly at terminal velocity.
  focusY=loc.drop||focusY===undefined||Math.abs(focusY-loc.y)>1?loc.y:mix(focusY,loc.y,1-Math.exp(-dt*21))
  let reload=p.load?clamp(1-(p.load-(drill?(captured()?debt:0):since))/reloadTime(p.weapon,p.bits),0,1):0
  const useDuration=p.heal>0?useDisplay(p.use)?.duration||0:0
  const useProgress=useDuration?clamp(1-(p.heal-since)/useDuration,0,1):0
  const loading=Math.sin(Math.PI*(reload||useProgress))
  if(u.fire||u.run||aiming||p.load||p.heal||p.drop||watch)inspectAt=0
  // Animate the local bolt on the very frame its last shot sounds. Reload
  // type, range simulation and spectator poses always use confirmed ammo.
  const rounds=watch?p.rounds:!drill&&!p.load&&p.weapon===trigger.weapon?trigger.remaining:snapshot.mags[p.weapon]
  state={play:true,inspectAt,emptyReload:p.load>0&&rounds===0,reduced:reduced.matches,bob,tilt:config.tilt,spectating:watch,rounds,layout:drill?loot:lootFor(snapshot.seed),look:p.look,locale:L,melee:drill?career.melee:p.melee??(watch?0:career.melee),
   use:p.use||'',useProgress,useDuration,
   showParts:!drill&&!watch&&!bag.visible&&!wheel.active&&!mouse&&!keys.KeyM&&aim<.24&&!p.drop&&p.weapon!==3&&snapshot.bag.length<bagCap,
   needsGun:!watch&&p.weapon===3&&!bag.visible&&!wheel.active&&!mouse&&!keys.KeyM&&!snapshot.owned.some((o,i)=>i!==3&&o),loc:{...loc,y:focusY},yaw:qYaw,pitch:qPitch,turnYaw:watch?qYaw:yaw,turnPitch:watch?qPitch:pitch,ads:aim,bore,impulse,kick:0,sway,pace,weapon:p.weapon,bits:p.bits,id:p.id,players,items:snapshot.items,drops:snapshot.drops||[],selected,zone:snapshot.zone,loading,hurt:drill?0:Math.max(hurt*.14,outsideZone(p,snapshot.zone)?.45:0),swap:watch?0:swapping?clamp((swapping-since*30)/switchTicks[p.weapon],0,1):clamp(1-(now-equipAt)/243,0,1),run:watch?specRunner===p.id:u.run&&!loc.winded&&!u.fire,reload,healing:p.heal>0}
  if(p.weapon===bowId){
   const draw=watch?motionPlayer.drawTicks:(mouse||loose)?(drill?p:trigger).drawTicks:0
   state.drawTicks=draw?Math.min(drawLimit,draw+(watch?0:debt*30)):0
   state.bowRoll=bowRoll(state.drawTicks,aim,lastCombat?.id===p.id?lastCombat.bowRoll:undefined,dt)
  }
  bowHUD.update(state.drawTicks,watch,aim<.75?0:p.bits&2?2:p.bits&64?1:0)
  lastCombat=state
  reticle(p,loc,dt,state.drawTicks,state.bowRoll)
  staminaHUD(loc)
  if(station)station.update(captured())
  else if(now-ui>45){ui=now;hud({...p,...loc,yaw:qYaw,pace},live,now)}
 }else listen(train?{x:0,y:2,z:12}:school?{x:0,y:4,z:-5}:{x:27,y:5,z:88},-.37,.057)
 r.draw(state,dt,now*.001)
 if(readyGate&&r!==baseView&&sessionReady&&!document.hidden&&readyGate!==socket?.gateAck){
  send({type:'prepared',gate:readyGate})
  if(socket)socket.gateAck=readyGate
 }
 if(lateMark&&now>=lateMark.at){markHit(lateMark.hit,lateMark.at);lateMark=null}
 markers.render(now,aim,reduced.matches,r.projectPoint)
 diagnostics?.frame(now,playing&&!cut&&!duel?.pause&&!document.hidden&&!$('settings').open&&!bag.visible,r,rtt,watch)
 if(metrics){
  const q=r.stats,kind=q.software?L('软件渲染','Software'):q.gpu?'WebGPU':'WebGL2'
  const latency=playing&&rtt?'  '+rtt+' ms'+(link.samples.length>=4?' · P95 '+link.p95+' ms':''):''
  html('perf',(playing?'':L('大厅 · ','Menu · '))+kind+'  '+q.fps+' FPS  '+Math.round(q.scale*100)+'%'+latency+(q.rescue?L('  降载','  Rescue'):q.lite?L('  轻量','  Lite'):''))
 }
 else if(!playing&&r.stats.software)html('perf',L('软件渲染 · 已降载 · F1 查看修复方法','Software rendering · F1 for help'))
 else if(playing&&remoteInvite&&socket?.readyState===1)html('perf',(socket.route==='direct'?L('好友直连','Direct'):L('好友中转','Relay'))+(rtt?'  '+rtt+' ms':''))
 else html('perf','')
 if(!window.ready){
  window.ready=true
  if(!readyGate){progress(1);$('loading').hidden=true}
 }
 requestAnimationFrame(frame)
}
function clearGate(){
 readyGate=0
 pendingGate=null
 if(phase==='lobby'){stageFailed=false;useBase()}
 if(!switching&&!preparing&&!stageFailed&&window.ready)$('loading').hidden=true
}
function showGate(gate){
 pendingGate=gate;readyGate=gate.id
 if(preparing||stageFailed)return
 if(r===baseView){prepareRoom();return}
 paintGate(gate)
}
function paintGate({ready,total,left}){
 $('loading').hidden=false
 $('recover').hidden=true
 $('loadTitle').textContent=L(...maps[arenaName][0])
 $('loadStep').textContent=L('等待玩家就绪','Waiting for players')+'　'+left+' s'
 document.querySelector('#loading output').textContent=ready+' / '+total
 document.querySelector('#loading .track i').style.width=(100*ready/Math.max(1,total))+'%'
}
function bootTitle(map,range){
 $('loading').dataset.scene=range?'range':map
 $('loadTitle').textContent=range?L('单人靶场','Practice range'):L(...maps[map][0])
 progress(.02)
}
function useRenderer(view){
 r=window.r=view
 r.auto=readPref('auto')!=='0'
 baseAudio(!!view.stats.base)
 $('perf').classList.toggle('cpuPath',!!r.stats.software)
 diagnostics?.renderer(r)
}
// The room selects the simulation. Only preparation, Recon and the practice
// range allocate a map renderer. The bay keeps its one device across rooms.
let baseView,preparing=false,stageFailed=false,preparingFor='',pendingGate
function useBase(){
 if(!baseView||args.has('clean')||drill)return
 releaseInstruments?.();releaseInstruments=null
 if(r!==baseView){baseView.activate();useRenderer(baseView)}
}
function stageTools(){
 releaseInstruments?.()
 $('map').height=mapHeight
 ;({radar,compass,vitals,dispose:releaseInstruments}=instruments(L))
}
function resetStage(){
 replay.clear();lastCombat=null;overlay.render(null,null,null,false)
 clearMarkers();motion.clear();trigger.reset();shots.reset();lastWeapon=-1
 watch=false;spec=-1;debt=aim=hurt=0;otherSteps={};focusY=undefined
}
function stageError(error,retry,exit){
 console.warn('Scene initialization',error)
 diagnostics?.fault('load-failed','game',0)
 $('loading').hidden=false
 $('loadStep').textContent=L('战区加载失败','Arena unavailable')
 $('recover').hidden=false
 $('recover').querySelector('p').textContent=L('请检查网络，然后重试或返回基地。','Check the connection, retry or return to base.')
 for(const [id,title,act] of [['retry',L('重试','Retry'),retry],['fallback',L('返回基地','Return to base'),exit]]){
  const button=$(id)
  button.textContent=title;button.hidden=false
  button.onclick=()=>{$('recover').hidden=true;act()}
 }
 if(document.pointerLockElement)document.exitPointerLock()
}
async function prepareRoom(){
 if(!room||preparing||stageFailed||r!==baseView)return
 const loadingRoom=room
 preparingFor=loadingRoom;preparing=true;baseAudio(false)
 $('loading').hidden=false;$('recover').hidden=true
 bootTitle(arenaName,false)
 try{
  await new Promise(resolve=>requestAnimationFrame(resolve))
  baseView.suspend?.()
  const view=await createRenderer(world,progress)
  if(room!==loadingRoom||!preparingFor||(!readyGate&&phase==='lobby')){
   baseView.activate();baseAudio(true)
   return
  }
  useRenderer(view);stageTools()
  // An acknowledgement follows a successful draw in frame(), never a download.
  if(readyGate&&pendingGate)paintGate(pendingGate)
  last=performance.now()
 }catch(error){
  baseView.activate();useRenderer(baseView)
  if(room===loadingRoom&&preparingFor){
   stageFailed=true
   stageError(error,()=>{stageFailed=false;prepareRoom()},leave)
  }
 }finally{
  preparing=false;preparingFor=''
  if(!stageFailed&&!readyGate)$('loading').hidden=true
 }
}
async function openStage(map,intent,entry){
 if(switching||preparing||room||socket?.readyState<=1)return
 switching=true;boot=false
 const previous=arenaName,range=intent==='range',field=intent==='field'
 const needMap=range||field||args.has('clean')
 if(needMap){
  $('loading').hidden=false;$('recover').hidden=true;bootTitle(map,range)
 }
 if(document.pointerLockElement)document.exitPointerLock()
 pauseOnUnlock=false
 $('settings').close();$('board')?.close();bag.close();resetInput()
 stopReload?.();stopReload=null
 const wasRange=!!drill
 if(wasRange){
  $('practice')?.remove();delete document.body.dataset.range
  station=drill=null;sessionReady=false;playing=false;guard.duringMatch(false)
  snapshot=me=prev=self=null;phase=''
 }
 resetStage()
 try{
  if(needMap)await new Promise(resolve=>requestAnimationFrame(resolve))
  await switchWorld(map,wasRange||range)
  if(range)drill=(await import('./range.mjs')).createRange(receive)
  if(needMap){baseView?.suspend?.();baseAudio(false);useRenderer(await createRenderer(world,progress,drill));stageTools()}
  else{
   if(!baseView)baseView=await createBaseStage(world,progress)
   baseView.activate();useRenderer(baseView)
  }
  air=!expedition&&!school&&!train&&readPref('entry')==='air'
  commitArena(map,range)
  linkedRoom=entry?.code||''
  if(range)await beginRange()
  else{
   show(field?'field':intent==='join'?'join':'home',true)
   if(intent==='create'||intent==='join')connect({type:intent,...entry,name:localStorage.f07name,air,look:dresser.saved})
  }
  guard.refresh()
  if(needMap)progress(1)
  last=performance.now();boot=true;switching=false
  $('loading').hidden=true
 }catch(error){
  switching=false
  if(baseView){baseView.activate();useRenderer(baseView)}
  stageError(error,()=>openStage(map,intent,entry),()=>openStage(previous,'home'))
 }
}
const initialPractice=!expedition&&!school&&!train&&!linkedRoom&&args.get('range')==='1'
if(initialPractice||args.has('clean')){
 bootTitle(arenaName,initialPractice)
 if(initialPractice)drill=(await import('./range.mjs')).createRange(receive)
 useRenderer(await createRenderer(world,progress,drill));stageTools()
}else{
 $('loading').dataset.scene='base'
 $('loadTitle').textContent=L('前线基地','Forward base')
 progress(.01)
 baseView=await createBaseStage(world,progress)
 useRenderer(baseView)
}
if(webPlay&&location.hash.startsWith('#join=')){
 const url=new URL(location.href);url.hash=''
 if(expedition||school||train)url.searchParams.set('map',arenaName)
 else url.searchParams.delete('map')
 history.replaceState(null,'',url)
}
await career.initial
boot=true
for(const type of ['pointerdown','keydown']){
 window.addEventListener(type,()=>unlock(false).catch(()=>{}),{once:true,passive:true})
}
async function beginRange(){
 snapshot=drill;me=self=drill.player
 yaw=pitch=debt=sway=0;equipAt=performance.now()
 me.look=dresser.saved;me.melee=career.melee;phase='play';playing=sessionReady=true
 show('play')
 function changed(reset){
  if(me.weapon===bowId||lastWeapon===bowId)cancelBow()
  lastWeapon=me.weapon
  stopReload?.();stopReload=null
  shots.reset(me.weapon);clearMarkers();r.clearShots()
  equipAt=performance.now();aim=moveCone=0
  if(!captured()&&!me.swapTicks)me.cd=0
  tap=false
  if(reset){
   yaw=pitch=debt=0;focusY=undefined;otherSteps={};resetInput()
  }else play('gear',.32)
 }
 station=(await import('./range-ui.mjs')).rangeUI(drill,L,{lock,leave,settings,changed})
 shots.reset(me.weapon)
}
if(drill)await beginRange()
else{
 show(linkedRoom?'join':'home')
 if(sessionStorage.f07&&!linkedRoom){
  try{
   const {code,token,invite}=JSON.parse(sessionStorage.f07)
   if((webPlay&&arenaName!==mapForCode(code))||!/^[A-F0-9]{6}$/.test(code)||!/^[a-f0-9]{36}$/.test(token))throw Error('Invalid session')
   connect({type:'resume',code,token,invite})
  }catch{sessionStorage.removeItem('f07')}
 }
}
requestAnimationFrame(frame)
