import {maxParty,maxFriends,mapTitles} from './career-catalog.mjs'
import {icon,emblem,frame,escape,btn} from './career-layout.mjs'

const el=id=>document.getElementById(id)
const rosterOps=new Set(['friendAdd','friendAccept','friendReject','friendCancel','friendRemove',
 'partyInvite','partyDecline','partyCancel','partyAccept','partyLeave','partyKick','partyPromote','partyDismiss'])
const confirm=new Set(['friendRemove','partyKick','partyPromote','partyDismiss','partyLeave'])
const arenaOf=code=>code[0]==='A'?'school':code[0]==='B'?'train':'foundry'
const seats=map=>map==='train'?2:map==='school'?4:8
const compare={online:0,playing:1,offline:2}
const name=peer=>escape(peer.nickname)
const avatar=peer=>`<span class="cr-face"${frame(peer.frame)}>${emblem(peer.badge)}</span>`
const tag=t=>`data-id="${escape(t)}"`
const crError={
 party_wait:['仍有队员在连接，可在小队中移出缺席者','Party members are connecting. Remove absent members to start.'],
 party_busy:['请等待队员返回大厅，或先将其移出小队','Wait for your party to return to the lobby or remove busy members.'],
 party_capacity:['队员超过地图人数，请更换战区或精简小队','Too many members. Pick a larger arena or reduce the party.'],
 party_leader:['请等待队长建房，或先退出小队','Wait for the leader to create a room or leave your party.'],
 reserved:['剩余席位已为房主的小队预留','Remaining seats are reserved for the host’s party.']
}
export function socialUI(L,layout,api){
 const {root,launch,profile,call,message,notify,open,active,renew}=api
 const {hint,tabs,counter,compactTag,header}=layout
 const toast=document.createElement('aside')
 toast.id='partyNotice';toast.hidden=true;toast.setAttribute('aria-live','polite')
 document.body.append(toast)
 let state=null,tab='contacts',waiting,gate,operator='',backoff=0,revision=-1
 let traveling='',expiry=0,submitted=false,section='',turn=0,sleep,notice
 const online=()=>state?.friends.filter(f=>f.status!=='offline').length||0
 const status=f=>f.status==='offline'?L('离线','Offline'):f.status==='playing'?L('房间内','In a room'):L('在线','Online')
 const self=()=>profile()?.tag
 const isLeader=()=>state?.party?.leader===self()
 const inGroup=peer=>state?.party?.members.some(m=>m.tag===peer.tag)
 function item(peer,right,sub='',lead=false){
  return `<div class="cr-person" data-presence="${peer.status||'none'}">
   ${avatar(peer)}<div class="cr-detail"><strong>${lead?icon('leader'):''}${name(peer)}</strong>
   <small>${sub||status(peer)}　·　Lv.${peer.level}</small></div><div class="cr-choices">${right}</div></div>`
 }
 function act(name,id,key,cn,en,plain=false){
  const title=L(cn,en)
  return btn(name,plain?title:icon(key),tag(id)+' '+hint(title))
 }
 function invitations(){
  return state.invites.map(inv=>item(inv,
   act('partyDecline',inv.ticket,'close','拒绝','Decline')+
   act('partyAccept',inv.ticket,'done','加入','Accept',true),L('邀你加入小队','Party invite'))).join('')
 }
 function contacts(){
  if(tab==='requests'){
   const incoming=state.received.map(f=>item(f,
    act('friendReject',f.tag,'close','拒绝','Decline')+act('friendAccept',f.tag,'done','同意','Accept',true),L('申请成为好友','Friend request'))).join('')
   const pending=state.sent.map(f=>item(f,act('friendCancel',f.tag,'close','撤回','Cancel',true),L('等待对方同意','Pending'))).join('')
   return (incoming+pending)||empty('暂无好友申请','No friend requests')
  }
  const rows=state.friends.slice().sort((a,b)=>compare[a.status]-compare[b.status]).map(f=>{
   const hold=state.pending.find(inv=>inv.tag===f.tag)
   const add=inGroup(f)?`<small>${L('同队','In party')}</small>`:
    hold?act('partyCancel',hold.ticket,'close','撤回邀请','Cancel invite',true):
    f.status==='online'&&(!state.party||isLeader())?act('partyInvite',f.tag,'plus','邀请','Invite',true):''
   return item(f,add+act('friendRemove',f.tag,'remove','删除好友','Remove friend'))
  })
  return rows.join('')||empty('还没有好友，输入角色名发送申请','Enter an operator name to add your first friend')
 }
 function empty(cn,en){return `<div class="cr-empty">${icon('group')}<p>${L(cn,en)}</p></div>`}
 function team(){
  const group=state.party,leader=isLeader()
  const list=group?.members||[state.self]
  const roster=list.map((p,i)=>{
   const me=p.tag===self()
   return item(p,leader&&!me?act('partyPromote',p.tag,'leader','转交队长','Make leader')+
    act('partyKick',p.tag,'remove','移出小队','Remove from party'):'',me?L('我','You'):'',i===0)
  }).join('')
  const mode=group?.travel
  const pending=state.pending.map(inv=>{
   const f=state.friends.find(q=>q.tag===inv.tag)
   return f?item(f,act('partyCancel',inv.ticket,'close','撤回邀请','Cancel invite'),L('等待回应','Invited')):''
  }).join('')
  const note=mode?btn('follow',L('跟随队长进入 ','Follow to ')+L(...mapTitles[arenaOf(mode.code)])+icon('arrow'),'class="cr-primary"'):
   `<p>${group&&!leader?L('队长建房时将自动跟随。','You’ll follow when the leader creates a room.'):L('邀请在线好友，建房时一起进入。','Invite online friends before creating a room.')}${L('进局后各自为战。',' Everyone competes solo.')}</p>`
  return `<div class="cr-sideTitle">${L('我的小队','My party')}<small>${list.length} / ${maxParty}</small></div>
   <div class="cr-sideList">${invitations()}${roster}${pending}</div>
   <div class="cr-actions">${note}
   ${group?`<div class="cr-options">${btn('partyLeave',icon('exit')+L('离队','Leave'))}
     ${leader?btn('partyDismiss',L('解散','Disband')):''}</div>`:''}</div>`
 }
 function board(){
  if(!state)return `<p>${L('连接好友列表…','Connecting to friends…')}</p>`
  return `<section class="cr-left"><div class="cr-segments">
   ${tabs('socialTab',tab,[['contacts','好友','Friends',state.friends.length],['requests','申请','Requests',state.received.length]])}
   <small>${online()} ${L('在线','online')}</small></div>
   <div class="cr-list">${contacts()}</div>
   <small>${state.friends.length} / ${maxFriends} ${L('好友','friends')}</small></section>
   <section class="cr-right">${team()}</section>`
 }
 function content(p){
  return header(L('好友与小队','Friends & party'))+`<div class="cr-search">
   <form data-form="add"><input name="target" autocomplete="off" autocapitalize="none" required maxlength="18" placeholder="${L('角色名或 #好友编号','Name or #friend ID')}" aria-label="${L('查找好友','Find a friend')}">
   <button class="cr-primary" type="submit">${icon('plus')}${L('添加好友','Add friend')}</button></form>
   <div><small>${L('我的编号','My ID')}</small>${compactTag(p)}</div></div>
   <div class="cr-socialBody">${board()}</div>`
 }
 function redraw(){
  const panel=root.querySelector('.cr-socialBody')
  if(!active()||!panel)return
  const left=panel.querySelector('.cr-list')?.scrollTop||0,right=panel.querySelector('.cr-sideList')?.scrollTop||0
  const {act,id}=document.activeElement?.dataset||{}
  panel.innerHTML=board()
  if(!state)return
  panel.querySelector('.cr-list').scrollTop=left
  panel.querySelector('.cr-sideList').scrollTop=right
  if(act)Array.from(panel.querySelectorAll('button')).find(n=>n.dataset.act===act&&n.dataset.id===id)?.focus({preventScroll:true})
 }
 function roster(){
  const row=el('partyRoster'),home=document.body.dataset.page==='home'
  if(!row)return
  row.hidden=!home||!operator
  if(row.hidden)return
  const group=state?.party,invite=!(group&&(!isLeader()||group.members.length>=maxParty))
  const people=group?.members||[]
  const lead=group?.leader
  row.innerHTML=`<button type="button" class="cr-lineup" ${hint(L('编辑小队','Edit party'))}>
   ${people.slice(0,4).map(m=>`<span class="cr-compact" title="${name(m)}">${avatar(m)}${m.tag===lead?icon('leader'):''}</span>`).join('')}
   ${people.length>4?`<strong>+${people.length-4}</strong>`:''}
   ${invite?`<span class="cr-call">${icon('plus')}<b>${L('邀请好友','Invite')}</b></span>`:
     `<span class="cr-call">${icon('group')}<b>${L('小队','Party')}</b></span>`}
   </button>`
  row.onclick=()=>open('social')
 }
 function invitation(){
  const inv=state?.invites[0]
  const visible=document.body.dataset.page==='home'&&inv&&!document.querySelector('dialog[open]')
  toast.hidden=!visible
  if(visible)toast.innerHTML=`${avatar(inv)}
   <div><strong>${name(inv)}</strong><small>${L('邀请你加入小队','Invited you to a party')}</small></div>
   ${act('partyDecline',inv.ticket,'close','拒绝','Decline')}${act('partyAccept',inv.ticket,'done','加入','Join',true)}`
 }
 function refresh(){
  const n=(state?.invites.length||0)+(state?.received.length||0)
  launch.hidden=!['home','join','lobby'].includes(document.body.dataset.page)||(!operator&&document.body.dataset.page==='lobby')
  launch.innerHTML=icon('group')+`<span>${L('好友','Friends')}</span>`+counter(n)
  launch.title=launch.ariaLabel=L('好友与小队','Friends & party')+(n?' · '+n:'')
  roster()
  invitation()
 }
 function follow(force=false){
  clearTimeout(gate)
  const trip=state?.party?.travel
  if(!trip||document.hidden||document.body.dataset.page!=='home'||performance.now()>=expiry)return
  if(!force){
   if(traveling===trip.serial)return
   try{if(localStorage.f07convoy===trip.serial)return}catch{}
   if(root.open&&!active()||submitted)return
  }
  if(root.open)root.close()
  if(api.join?.(trip.code)){
   traveling=trip.serial
   try{localStorage.f07convoy=trip.serial}catch{}
  }else gate=setTimeout(follow,900)
 }
 function deliver(next){
  if(!next||!operator)return
  if(next.self.tag!==operator){renew();return}
  const revisionId=+next.stamp.split('.')[1]
  if(revisionId<revision)return
  revision=revisionId
  if(['revision','melee','frame','badge'].some(k=>next.self[k]!==profile()?.[k]))renew()
  if(next.party?.travel)expiry=performance.now()+next.party.travel.seconds*1000
  const prior=state?.party,current=next.party
  state=next
  refresh();redraw();follow()
  if(prior&&!submitted&&document.body.dataset.page==='home'){
   const joined=current?.members.find(m=>!prior.members.some(old=>m.tag===old.tag))
   const left=prior.members.find(m=>!current?.members.some(now=>m.tag===now.tag))
   if(joined)say(joined.nickname+L(' 已加入小队',' joined the party'))
   else if(!current&&prior.members.length>1)say(L('小队已解散','Party disbanded'))
   else if(left&&current)say(left.nickname+L(' 已离开小队',' left the party'))
   else if(current&&prior.leader!==current.leader&&isLeader())say(L('你已成为队长','You are now the leader'))
   else if(!current&&prior.members.length===1)say(L('邀请已结束','Invitation ended'))
  }
 }
 async function listen(key){
  if(!operator||key!==turn||document.body.dataset.page==='play')return
  const ctl=waiting=new AbortController()
  let delay=25
  try{
   const result=await call('social',{since:state?.stamp},ctl.signal)
   if(key!==turn)return
   if(result.signedOut){delay=1800;renew();return}
   backoff=0
   deliver(result.social)
  }catch(error){
   if(ctl.signal.aborted||key!==turn)return
   if(error.message==='expired'||error.message==='set_name')renew()
   backoff=Math.min(15000,Math.max(1700,backoff*2))
   delay=error.message==='rate'?15000:backoff
  }finally{
   if(key===turn){
    waiting=null
    sleep=setTimeout(()=>listen(key),delay)
   }
  }
 }
 function sync(){
  const id=profile()?.nickname?self():'',mode=document.body.dataset.page==='play'?'play':'lobby'
  if(id!==operator||mode!==section){
   turn++;clearTimeout(sleep);waiting?.abort();waiting=null;submitted=false
   if(id!==operator){state=null;revision=-1;operator=id;traveling='';tab='contacts';clearTimeout(gate)}
   section=mode
   if(id&&mode==='lobby')listen(turn)
  }
  refresh()
  follow()
 }
 function say(text){
  clearTimeout(notice)
  const output=root.querySelector('output')
  if(output&&active()){
   output.textContent=text
   if(text)notice=setTimeout(()=>{if(output.textContent===text)output.textContent=''},4200)
  }
  else notify(text)
 }
 async function submit(op,data={}){
  if(submitted)return
  const key=turn
  submitted=true
  if(active())say(L('同步中…','Syncing…'))
  try{
   const result=await call(op,data)
   if(key!==turn)return
   if(op==='friendAdd'){
    const input=root.querySelector('input[name=target]')
    if(input)input.value=''
    tab='requests'
   }
   if(op==='friendAccept')tab='contacts'
   deliver(result.social)
   const note=op==='friendAdd'?L('已发送好友申请','Request sent'):
    op==='partyInvite'?L('邀请已发出，60 秒内有效','Invitation sent. Expires in 60 seconds.'):
    op==='partyAccept'?L('已加入小队，等待队长建房','Party joined. Waiting for the leader.'):''
   if(active()||note)say(note)
  }catch(error){
   if(key!==turn)return
   say(message(error))
   if(error.message==='expired')renew()
  }finally{if(key===turn)submitted=false;follow()}
 }
 function actOn(el){
  const {act,id}=el.dataset
  if(act==='socialTab'){tab=id;redraw();return true}
  if(act==='follow'){follow(true);return true}
  if(!rosterOps.has(act))return false
  if(confirm.has(act)&&!el.dataset.verify){
   redraw()
   const fresh=Array.from(root.querySelectorAll('button')).find(n=>n.dataset.act===act&&n.dataset.id===id)
   if(fresh){
    fresh.dataset.verify='1'
    fresh.textContent=L('确认','Sure?')
    fresh.focus()
    const names={friendRemove:L('删除好友','Remove friend'),partyLeave:L('离开小队','Leave party'),
     partyKick:L('移出小队','Remove from party'),partyPromote:L('转交队长','Transfer leadership'),partyDismiss:L('解散小队','Disband party')}
    say(names[act]+'？')
   }
   return true
  }
  submit(act,['partyCancel','partyDecline','partyAccept'].includes(act)?{ticket:id}:{target:id})
  return true
 }
 function problem(reason){
  if(!Object.hasOwn(crError,reason))return false
  notify(L(...crError[reason]))
  return true
 }
 toast.onclick=e=>{const b=e.target.closest('button[data-act]');if(b)actOn(b)}
 launch.onclick=()=>open('social')
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)follow()})
 root.addEventListener('close',()=>{invitation();follow()})
 return {content,sync,refresh,submit,actOn,problem,follow,
  canStart(snapshot){return !(snapshot?.waiting>0&&problem('party_wait'))},
  canCreate(map){
   const group=state?.party
   if(group&&!isLeader())return !problem('party_leader')
   if(group?.members.some(m=>m.status==='playing'))return !problem('party_busy')
   if(group&&group.members.length>seats(map))return !problem('party_capacity')
   return true
  }
 }
}
