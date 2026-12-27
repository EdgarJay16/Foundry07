import {arenaName} from './arena.mjs'
import {landmark} from './postcards.mjs'
import {arenaSeats} from './seats.mjs'
const solos=n=>[n+' 人单排',n+' solos']
export const maps={
 foundry:[['铸造厂 07','Foundry 07'],solos(arenaSeats.foundry),['滨海工业区　 /　 清晨','COASTAL PLANT  /  DAWN'],['地面潜入或跳伞空降。搜集装备，挺过三轮缩圈。','Deploy by land or air. Gear up and survive three zone collapses.']],
 school:[['白桦教学楼','Birch Academy'],solos(arenaSeats.school),['四层教学楼　 /　 白昼','FOUR FLOORS  /  DAY'],['每层部署一人。封锁预警持续 36 秒，及时换层，留到最后。','One player per floor. Move within 36 seconds of a lockdown warning.']],
 tide:[['潮汐泵站','Tideworks'],['合作 PvE · 1–4 人','Co-op PvE · 1–4'],['守卫 / 22 分钟','DEFENSE / 22 MIN'],['守住信标，累计充能 60 点修复一站。八轮修好五站即获胜。每轮按 7 / 8 / 9 选强化。','Charge a beacon to 60. Restore five of eight to win. Draft with 7 / 8 / 9.']],
 relay:[['星湾游乐园','Starbay Park'],['争夺 PvP · 8 人','PvP · 8 solos'],['争夺 / 22 分钟','CONTROL / 22 MIN'],['据点内每秒得分，淘汰再加分。八轮总分最高获胜，每轮按 7 / 8 / 9 选强化。','Score each second on site and earn points for kills. Top score after eight sectors wins. Draft with 7 / 8 / 9.']],
 train:[['海峡特快','Strait Express'],['1 对 1','1 v 1'],['跨海大桥　 /　 朝阳','SEA BRIDGE  /  SUNRISE'],['沿车厢或车顶推进。每轮从出生点拾取满配枪，坠车即输掉本轮。','Fight inside or on the roof. Pick up a fitted gun at spawn. A fall costs the round.']]
}
const advice={
 foundry:['地面 / 空降','Ground or air'],
 school:['逐层封锁','Floor lockdown'],
 tide:['协作防御 · 随机强化','Co-op · Draft upgrades'],
 relay:['据点争夺 · 随机强化','Control · Draft upgrades'],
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
// A card click changes only the briefing. The game applies the latest
// selection when creating a room or opening Recon, in the same document.
export const selectedArena=()=>selected
export function commitArena(map,range=false){
 if(!range)selected=map
 const url=destination(map)
 if(range){url.searchParams.set('range','1');url.searchParams.delete('clean')}
 else url.searchParams.delete('range')
 history.replaceState(null,'',url)
}
export const sectorText=L=>'<b>'+L(...maps[arenaName][0])+'</b><small>'+L(...maps[arenaName][2])+'</small>'
function contract(L){
 if(selected!=='train')return '<span>'+L(...maps[selected][3])+'</span>'
 return '<div class="duelRule" role="group" aria-label="'+L('获胜条件','Victory condition')+'">'+
 [1,10,30].map(n=>'<button type="button" data-target="'+n+'" aria-pressed="'+(goal===n)+'">'+(n===1?L('一命决胜','Sudden death'):L('先到 '+n+' 分','First to '+n))+'</button>').join('')+'</div>'
}
export function mapSelector(L){
 return '<div class="maps" role="group" aria-label="'+L('选择地图','Select map')+'">'+Object.entries(maps).map(([id,[title,sub,where]],i)=>
  '<button type="button" data-map="'+id+'" aria-pressed="'+(selected===id)+'">'+landmark(id)+
  '<span class="placeBand"><small>'+L(...where)+'</small><b>'+L(...title)+'</b></span><em>'+L(...sub)+'</em><span class="selectedCheck" aria-hidden="true">✓</span></button>').join('')+
  '</div><div class="mapBrief" aria-live="polite">'+contract(L)+'</div>'
}
export function bindMaps(L,choose=()=>{}){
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
  group.dataset.choice=selected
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
const symbols={
 map:'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21ZM9 3v15.5M15 5.5V21',
 join:'M3 12h12M10 7l5 5-5 5M13 3h7v18h-7',
 range:'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0ZM12 1v6M12 17v6M1 12h6M17 12h6M11 12h2',
 room:'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 8h8v8H8z',
 arrow:'M4 12h16M13 5l7 7-7 7'
}
export const sigil=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>'
export function launchAction(id,text,sub=''){
 return '<button type="button" class="action primary launchAction" id="'+id+'"><span>'+text+(sub?'<small>'+sub+'</small>':'')+'</span>'+sigil('arrow')+'</button>'
}
export function lobbyHome(L,chooseMap,friend,nickname,action){
 const go=(id,key,cn,en)=>'<button class="utility" type="button" id="'+id+'">'+sigil(key)+L(cn,en)+'</button>'
 const briefing='<button type="button" class="readBrief">'+L('查看简报','View intel')+' <span>↗</span></button>'
 const chosen=chooseMap?mapSelector(L):'<div class="maps"><button type="button" class="readBrief" aria-pressed="true">'+landmark(selected)+'<span><b>'+L(...maps[selected][0])+'</b><small>'+L(...maps[selected][1])+'</small></span></button></div><div class="mapBrief">'+contract(L)+'</div>'
 const help=friend?L('创建后点击房间码复制邀请链接，保持主机窗口运行。','Copy the room code to invite friends. Keep the host running.'):L('点击房间码可复制邀请链接。','Click your room code to copy an invitation.')
 return '<div class="operationHome"><section class="mapDeck"><div class="mapHeading">'+sigil('map')+'<h1>'+L(chooseMap?'选择战区':'当前战区',chooseMap?'Select arena':'Current arena')+'</h1>'+briefing+'</div>'+chosen+'</section>'+
 '<section class="deployDock"><div id="partyRoster" hidden></div>'+nickname()+
 '<div class="supportActions">'+(friend?'':go('join','join','加入房间','Join room'))+go('enterRange','range','单人靶场','Practice')+'</div>'+
 launchAction('create',friend?L('创建好友房间','Host friends'):L('开始游戏','Play'),friend?'':L('创建房间','Create room'))+'</section>'+
 '<aside class="dataOptions"><p class="disclaimer">'+help+'</p></aside></div>'
}
export function victory(L,title=L('胜利','VICTORY')){
 return '<div class="champion" role="status"><svg viewBox="0 0 112 82" aria-hidden="true"><path class="wings" d="M4 14h31l12 12H15zm104 0H77L65 26h32zM15 33h24l10 10H25zm82 0H73L63 43h24zM26 50h19l7 8H34zm60 0H67l-7 8h18z"/><path class="crest" d="M56 3 78 22 72 58 56 75 40 58 34 22z"/><path class="one" d="M45 30l12-9h6v28h5v6H46v-6h8V31l-6 4z"/></svg><strong>'+title+'</strong></div>'
}
