// Presence, short-lived invitations and travel tickets live only on the host.
// Friends and public callsigns are durable; private account names never leave
// the owner. Neither clients nor simulation workers can publish a room code.
import {randomBytes} from 'node:crypto'
import {contacts} from './career-social-store.mjs'
import {levelAt,maxParty} from '../public/career-catalog.mjs'

const fail=error=>({error})
const nonce=()=>randomBytes(12).toString('hex')
const lifetime=60000
export const socialOps=new Set(['social',...contacts,'partyInvite','partyCancel','partyAccept','partyDecline',
 'partyLeave','partyKick','partyPromote','partyDismiss'])
export const publicCard=({tag,nickname,badge,frame,xp,melee,revision})=>({
 tag,nickname,badge,frame,level:levelAt(xp),melee,revision
})
export function createSocial(run,clock=Date.now){
 const peers=new Map(),invitations=new Map()
 const session=nonce()
 let rev=0
 const version=()=>session+'.'+ ++rev
 const online=p=>p&&(p.rooms.size>0||p.seen+lifetime>clock())
 function notify(p){
  if(!p)return
  p.stamp=version()
  for(const wake of p.pollers)wake()
 }
 function publish(p,cardChanged=false){
  notify(p)
  for(const other of peers.values()){
   if(other===p)continue
   // Drop the durable fallback on profile changes. When the owner signs
   // out immediately after renaming, old names must not reappear offline.
   if(cardChanged&&other.known?.has(p.id))invalidate(other)
   else if(p.group&&other.group===p.group||other.friends?.has(p.id))notify(other)
  }
 }
 function view(id,base,presence=true){
  const p=peers.get(id)
  const {nickname,tag,frame,badge,level}=p?.card??base
  const status=presence?(online(p)?(p.rooms.size?'playing':'online'):'offline'):undefined
  return {nickname,tag,frame,badge,level,status}
 }
 function enter(id,card){
  let p=peers.get(id)
  if(!p){
   p={id,card,rooms:new Map(),connections:new Set(),pollers:new Set(),cooldowns:new Map(),stamp:version()}
   peers.set(id,p)
  }
  const updated=Object.keys(card).some(k=>card[k]!==p.card[k])
  const changed=!online(p)||updated
  p.seen=clock()
  p.card=card
  if(changed)publish(p,updated)
  return p
 }
 function invalidate(p){
  if(p){p.roster=null;notify(p)}
 }
 async function directory(p){
  if(!p.roster)p.roster=run({request:{op:'directory',id:p.id}})
  const expected=p.roster
  let list
  try{list=await expected}catch(error){if(p.roster===expected)p.roster=null;throw error}
  if(expected!==p.roster)return directory(p)
  p.known=new Set(list.map(item=>item.id))
  p.friends=new Set(list.filter(item=>item.kind==='friend').map(item=>item.id))
  return list
 }
 function wait(p,signal){
  return new Promise(resolve=>{
   const wake=()=>{
    p.pollers.delete(wake)
    signal?.removeEventListener('abort',wake)
    clearTimeout(timer)
    resolve()
   }
   const timer=setTimeout(wake,20000)
   if(signal?.aborted)return wake()
   p.pollers.add(wake)
   signal?.addEventListener('abort',wake,{once:true})
  })
 }
 function summarize(p,list){
  const data={stamp:p.stamp,self:p.card,friends:[],received:[],sent:[],invites:[],pending:[],party:null}
  for(const item of list){
   const linked=item.kind==='friend'
   data[linked?'friends':item.kind].push(view(item.id,item,linked))
  }
  const g=p.group,now=clock()
  for(const [ticket,invite] of invitations){
   if(invite.until<=now)continue
   const {from,to}=invite
   if(to===p)data.invites.push({...view(from.id),ticket,seconds:Math.ceil((invite.until-now)/1000)})
   if(from===p)data.pending.push({tag:to.card.tag,ticket})
  }
  if(g){
   const leader=g.members[0]
   data.party={leader:leader.card.tag,members:g.members.map(peer=>view(peer.id))}
   const t=g.trip
   if(t&&t.expected.includes(p.id)&&p!==leader&&now<t.until&&!p.rooms.size)data.party.travel={code:t.code,serial:t.serial,seconds:Math.ceil((t.until-now)/1000)}
  }
  return {social:data}
 }
 function updateGroup(g){
  for(const member of g.members){
   for(const ws of member.connections)sync(ws,member)
   notify(member)
  }
 }
 function sync(ws,p){
  const g=p.group
  ws.party=g?.members.length>1?{key:g.key,leader:g.members[0].id,ids:g.members.map(member=>member.id),
   occupied:g.members.some(member=>member.rooms.size>0)}:null
  ws.updateParty?.(ws.party)
 }
 function cancelWhen(check){
  for(const [ticket,invite] of invitations){
   if(check(invite)){
    invitations.delete(ticket)
    notify(invite.from)
    notify(invite.to)
   }
  }
 }
 function disband(g){
  g.trip=null
  for(const member of g.members){
   member.group=null
   for(const ws of member.connections)sync(ws,member)
   notify(member)
  }
  g.members=[]
  cancelWhen(inv=>inv.group===g)
 }
 function remove(member){
  const g=member.group
  if(!g)return
  if(g.members.length<=2)return disband(g)
  if(g.members[0]===member){g.trip=null;cancelWhen(inv=>inv.group===g)}
  g.members.splice(g.members.indexOf(member),1)
  member.group=null
  for(const ws of member.connections)sync(ws,member)
  notify(member)
  updateGroup(g)
 }
 function endEmpty(g){
  if(g&&g.members.length===1&&![...invitations.values()].some(inv=>inv.group===g))disband(g)
 }
 function forget(id){
  const p=peers.get(id)
  if(!p)return
  remove(p)
  peers.delete(id)
  cancelWhen(inv=>inv.from===p||inv.to===p)
  p.seen=0
  publish(p)
 }
 function sweep(){
  const now=clock()
  cancelWhen(inv=>inv.until<=now)
  for(const p of peers.values()){
   if(!online(p)&&!p.pollers.size){forget(p.id);continue}
   if(p.group?.trip?.until<=now){p.group.trip=null;updateGroup(p.group)}
   endEmpty(p.group)
   for(const [who,until] of p.cooldowns)if(until<=now)p.cooldowns.delete(who)
  }
 }
 const timer=setInterval(sweep,4000)
 timer.unref()
 function attach(id,ws,card){
  const p=enter(id,card)
  p.connections.add(ws)
  ws.nickname=card.nickname||'#'+card.tag
  ws.melee=card.melee
  sync(ws,p)
  ws.roomPresence=info=>{
   if(peers.get(id)!==p)return
   const before=p.rooms.get(ws)
   p.rooms.set(ws,info)
   p.seen=clock()
   const g=p.group
   if(!before){
    // Unaccepted invitations never become reservations after room creation.
    cancelWhen(inv=>inv.from===p||inv.to===p)
    endEmpty(g)
    if(p.group)updateGroup(p.group)
   }
   if(g&&g.members[0]===p){
    if(info.trip?.key===g.key&&info.phase==='lobby'){
     g.trip={...info.trip,code:info.code}
    }else if(g.trip?.serial&&before?.trip?.serial===g.trip.serial)g.trip=null
   }
   publish(p)
  }
  ws.once('close',()=>{
   p.connections.delete(ws)
   if(!p.rooms.delete(ws))return
   p.seen=clock()
   if(peers.get(id)!==p)return
   if(p.group?.members[0]===p&&![...p.rooms.values()].some(r=>r.trip?.serial===p.group.trip?.serial)){
    p.group.trip=null
   }
   if(p.group)updateGroup(p.group)
   publish(p)
  })
 }
 function party(p,list,op,input){
  const g=p.group,lead=g?.members[0]===p,now=clock()
  const target=input.target
  if(op==='partyInvite'){
   if(g&&!lead)return fail('leader')
   const friend=list.find(q=>q.kind==='friend'&&q.tag===target)
   if(!friend)return fail('stale_friend')
   const other=peers.get(friend.id)
   if(!online(other))return fail('offline')
   if(other.group||other.rooms.size||p.rooms.size||g?.members.some(m=>m.rooms.size))return fail('occupied')
   const values=[...invitations.values()]
   if(values.some(i=>i.from===p&&i.to===other))return fail('pending_out')
   if((p.cooldowns.get(other.id)||0)>now)return fail('quiet_invite')
   if(values.filter(i=>i.from===p).length+(g?.members.length??1)>=maxParty)return fail('party_full')
   if(values.filter(i=>i.to===other).length>=maxParty)return fail('occupied')
   if(!g){
    // A player creating their own party can no longer accept invitations.
    cancelWhen(inv=>inv.to===p)
    p.group={key:nonce(),members:[p]}
   }
   p.cooldowns.set(other.id,now+20000)
   invitations.set(nonce(),{from:p,to:other,group:p.group,until:now+lifetime})
   notify(p);notify(other)
   return
  }
  if(['partyAccept','partyDecline','partyCancel'].includes(op)){
   const inv=invitations.get(input.ticket)
   if(!inv||inv.until<=now||inv.group.members[0]!==inv.from||
     (op==='partyCancel'?inv.from!==p:inv.to!==p))return fail('late')
   const group=inv.group
   if(op==='partyAccept'){
    if(g||p.rooms.size||group.members.some(m=>m.rooms.size))return fail('occupied')
    if(!list.some(q=>q.kind==='friend'&&q.id===inv.from.id))return fail('stale_friend')
    if(!online(inv.from))return fail('offline')
    if(group.members.length>=maxParty)return fail('party_full')
    p.group=group
    group.members.push(p)
    cancelWhen(i=>i.to===p)
    updateGroup(group)
   }else{
    cancelWhen(i=>i===inv)
    endEmpty(group)
   }
   return
  }
  if(!g)return fail('late')
  if(op==='partyLeave'){remove(p);return}
  if(!lead)return fail('leader')
  if(op==='partyDismiss'){disband(g);return}
  const member=g.members.find(m=>m.card.tag===target)
  if(!member||p===member)return fail('late')
  if(op==='partyKick'){remove(member);return}
  if(op==='partyPromote'){
   if(g.members.some(m=>m.rooms.size))return fail('occupied')
   cancelWhen(i=>i.group===g)
   g.members.splice(g.members.indexOf(member),1)
   g.members.unshift(member)
   g.trip=null
   updateGroup(g)
   return
  }
  return fail('invalid')
 }
 async function request({op,id,input,signal,valid}){
  const p=peers.get(id)
  if(!p?.card.nickname)return fail('set_name')
  const stale=()=>signal?.aborted||peers.get(id)!==p||!valid()
  if(op==='social'&&input.since===p.stamp){
   if(p.pollers.size>=3)return fail('rate')
   await wait(p,signal)
   if(stale())return fail('expired')
   p.seen=clock()
   if(input.since===p.stamp)return {social:null}
  }
  if(contacts.has(op)){
   const {peer,error}=await run({request:{op,id,input}})
   if(error)return fail(error)
   const other=peers.get(peer)
   invalidate(p);invalidate(other)
   if(op==='friendRemove'&&other){
    cancelWhen(i=>i.to===other&&i.from===p||i.to===p&&i.from===other)
    if(p.group&&p.group===other.group)remove(p.group.members[0]===p?other:p)
   }
  }
  const list=await directory(p)
  if(stale())return fail('expired')
  if(op!=='social'&&!contacts.has(op)){
   const error=party(p,list,op,input)
   if(error)return error
  }
  return summarize(p,list)
 }
 return {enter,attach,request,forget,sweep,wake:id=>notify(peers.get(id)),close:()=>clearInterval(timer)}
}
