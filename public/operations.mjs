import {arenaName,mapForCode} from './arena.mjs'
import {landmark} from './postcards.mjs'
export const maps={
 foundry:[['铸造厂 07','Foundry 07'],['7 人单排','7 solos'],['滨海工业区　 /　 清晨','COASTAL PLANT  /  DAWN'],['地面出发或选择空降。搜集装备，穿过三轮缩圈，生存到最后。','Deploy by land or air. Gear up and survive three zone collapses.']],
 school:[['白桦教学楼','Birch Academy'],['4 人单排','4 solos'],['四层教学楼　 /　 白昼','FOUR FLOORS  /  DAY'],['每层部署一人。封锁预警持续 36 秒，及时换层，留到最后。','One player per floor. Move within 36 seconds of a lockdown warning.']],
 train:[['海峡特快','Strait Express'],['1 对 1','1 v 1'],['跨海大桥　 /　 朝阳','SEA BRIDGE  /  SUNRISE'],['沿车厢或车顶推进。每轮从出生点拾取满配枪，坠车即输掉本轮。','Fight inside or on the roof. Pick up a fitted gun at spawn. A fall costs the round.']]
}
const advice={
 foundry:['地面 / 空降','Ground or air'],
 school:['逐层封锁','Floor lockdown'],
 train:['双线对攻 · 坠车淘汰','Two decks · Fatal falls']
}
let selected=arenaName
let goal=Number(new URLSearchParams(globalThis.location?.search).get('target'))
if(![1,10,30].includes(goal))goal=1
export const duelTarget=()=>goal
function destination(map){
 const url=new URL(location.href)
 if(map==='foundry')url.searchParams.delete('map')
 else url.searchParams.set('map',map)
 if(map==='train')url.searchParams.set('target',String(goal))
 else url.searchParams.delete('target')
 url.hash=''
 return url
}
export function selectMap(next,room=''){
 const map=room?mapForCode(room):typeof next==='boolean'?(next?'school':'foundry'):next
 const url=destination(map)
 url.hash=room?'join='+room:''
 sessionStorage.removeItem('f07')
 if(room)sessionStorage.f07Switch=JSON.stringify({room,at:Date.now()})
 else sessionStorage.removeItem('f07Switch')
 location.assign(url.href)
}
// The map buttons switch only this lightweight local briefing. Load the 3D
// scene once, when the player chooses to host or to open Recon.
export function changeArena(intent){
 if(selected===arenaName)return false
 if(sessionStorage.f07)return false
 sessionStorage.f07Destination=JSON.stringify({map:selected,at:Date.now(),intent})
 selectMap(selected)
 return true
}
export function recoverArena(linked){
 const item=sessionStorage.f07Destination
 if(!item)return
 sessionStorage.removeItem('f07Destination')
 if(linked||sessionStorage.f07)return
 try{
  const {map,at,intent}=JSON.parse(item)
  if(map!==arenaName||Date.now()-at<0||Date.now()-at>150000)return
  if(intent==='create')document.querySelector('#create')?.click()
  else if(intent==='field')document.querySelector('#operations [data-page=field]')?.click()
 }catch{}
}
export const sectorText=L=>'<b>'+L(...maps[arenaName][0])+'</b><small>'+L(...maps[arenaName][2])+'</small>'
function contract(L){
 if(selected!=='train')return '<span>'+L(...maps[selected][3])+'</span>'
 return '<div class="duelRule" role="group" aria-label="'+L('获胜条件','Victory condition')+'">'+
 [1,10,30].map(n=>'<button type="button" data-target="'+n+'" aria-pressed="'+(goal===n)+'">'+(n===1?L('一命决胜','Sudden death'):L('先到 '+n+' 分','First to '+n))+'</button>').join('')+'</div>'
}
export function mapSelector(L){
 return '<div class="maps" role="group" aria-label="'+L('选择地图','Select map')+'">'+Object.entries(maps).map(([id,[title,sub]])=>
  '<button type="button" data-map="'+id+'" aria-pressed="'+(selected===id)+'">'+landmark(id)+
  '<span><b>'+L(...title)+'</b><small>'+L(...sub)+'</small></span></button>').join('')+
  '</div><div class="mapBrief" aria-live="polite">'+contract(L)+'</div>'
}
export function bindMaps(L,choose){
 const group=document.querySelector('#menu .maps'),info=document.querySelector('#menu .mapBrief')
 if(!group||!info)return
 function footer(){
  const summary=document.querySelector('#menu .advice')
  if(summary)summary.textContent=L(...advice[selected])
  const caption=document.querySelector('#foot .sector')
  if(caption)caption.innerHTML='<b>'+L(...maps[selected][0])+'</b><small>'+L(...maps[selected][2])+'</small>'
 }
 footer()
 group.onclick=e=>{
  const next=e.target.closest('[data-map]')?.dataset.map
  if(!Object.hasOwn(maps,next)||selected===next)return
  selected=next
  for(const b of group.children)b.setAttribute('aria-pressed',b.dataset.map===selected)
  info.innerHTML=contract(L)
  footer();choose()
 }
 info.onclick=e=>{
  const b=e.target.closest('[data-target]')
  if(!b||b.ariaPressed==='true')return
  goal=Number(b.dataset.target)
  for(const option of info.querySelectorAll('button'))option.setAttribute('aria-pressed',option===b)
  // A shared invitation takes the server's rule. A direct train URL keeps
  // the host's choice through a manual refresh or quality change.
  if(arenaName==='train'&&location.protocol!=='file:')history.replaceState(null,'',destination('train'))
  choose()
 }
}
export function lobbyHome(L,chooseMap,friend,nickname,action){
 return '<div class="operationHome"><div class="lineTitle">'+L('选择战区','SELECT ARENA')+(chooseMap?'<button type="button" class="readBrief"><span class="advice">'+L(...advice[selected])+'</span><b>'+L("查看简报","View intel")+' ↗</b></button>':'')+'</div>'+
 '<h1>'+L('熔铸','FOUNDRY')+' <b>07</b></h1>'+
 (chooseMap?mapSelector(L):'')+nickname()+
 '<div class="order">'+action('create',friend?L('创建好友房间','Host friends'):L('创建房间','Create room'),true,'→')+(friend?'':action('join',L('加入房间','Join room'),false,'↗'))+action('enterRange',L('单人靶场','Range'),false,'◎')+'</div>'+
 '<p class="disclaimer">'+(friend?L('创建后点击房间码复制邀请链接，保持主机窗口运行。','Copy the room code to invite friends. Keep your host running.'):L('创建房间后，点击房间码即可邀请好友。','Create a room and click its code to invite friends.'))+'</p></div>'
}
export function victory(L){
 return '<div class="champion" role="status"><svg viewBox="0 0 112 82" aria-hidden="true"><path class="wings" d="M4 14h31l12 12H15zm104 0H77L65 26h32zM15 33h24l10 10H25zm82 0H73L63 43h24zM26 50h19l7 8H34zm60 0H67l-7 8h18z"/><path class="crest" d="M56 3 78 22 72 58 56 75 40 58 34 22z"/><path class="one" d="M45 30l12-9h6v28h5v6H46v-6h8V31l-6 4z"/></svg><strong>'+L('胜利','VICTORY')+'</strong></div>'
}
