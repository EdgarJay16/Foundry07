import {arenaName} from './arena.mjs'
import {landmark} from './postcards.mjs'
import {arenaSeats} from './seats.mjs'
const solos=n=>[n+' 人单排',n+' solos']
export const maps={
 foundry:[['铸造厂 07','Foundry 07'],solos(arenaSeats.foundry),['滨海工业区　 /　 清晨','COASTAL PLANT  /  DAWN'],['地面潜入或跳伞空降。搜集装备，挺过三轮缩圈。','Deploy by land or air. Gear up and survive three zone collapses.']],
 school:[['白桦教学楼','Birch Academy'],solos(arenaSeats.school),['四层教学楼　 /　 白昼','FOUR FLOORS  /  DAY'],['每层部署一人。封锁预警持续 36 秒，及时换层，留到最后。','One player per floor. Move within 36 seconds of a lockdown warning.']],
 tide:[['星湾游乐园','Starbay Park'],['1–4 人合作','1–4 co-op'],['断电行动　 /　 22 分钟','BLACKOUT  /  22 MIN'],['海湾电网陷入瘫痪，备用电路沿游乐设施铺开，熔芯是重启园区的关键。','Power has failed along the bay. A network of emergency circuits links the rides to the core.']],
 relay:[['星港总站','Starport Central'],['8 人单排','8 solos'],['密函争夺　 /　 22 分钟','INTERCEPT  /  22 MIN'],['末班列车已经封闭。密函在大厅与站台间转手，检票闸机仍在运行。','The last train is locked. A case changes hands between the concourse and platforms. The gates are still running. Eight rounds.']],
 train:[['海峡特快','Strait Express'],['1 对 1','1 v 1'],['跨海大桥　 /　 朝阳','SEA BRIDGE  /  SUNRISE'],['沿车厢或车顶推进。每轮从出生点拾取满配枪，坠车即输掉本轮。','Fight inside or on the roof. Pick up a fitted gun at spawn. A fall costs the round.']]
}
const identities={
 foundry:['厂房','Plant','战术生存','Survival','#ffc161','M2 27V15l8-5v5l8-5v5h3l1-11h4l1 11h3v12ZM6 20h3m3 0h3m3 0h3m3 0h3'],
 school:['教学楼','School','逐层封锁','Lockdown','#adcaff','M3 27V11h8v16m10 0V11h8v16M1 27h30M11 11V8l5-4 5 4v3m-7 16v-6h4v6M6 15h2m-2 4h2m16-4h2m-2 4h2M16 10v3l2 1'],
 tide:['游乐园','Park','合作 PvE','Co-op PvE','#84edde','M16 2a12 12 0 1 0 0 24a12 12 0 1 0 0-24ZM4 14h24M16 2v12m-9-8 9 8 9-8M8 30l8-16 8 16m-18 0h20'],
 relay:['总站','Central','争夺 PvP','PvP Raid','#f19e73','M2 26V12C4 1 28 1 30 12v14M6 21v-9l2-2h16l2 2v9l-2 2H8ZM7 28l5-5m13 5-5-5M6 16h20m-10-6v6M9 20h3m8 0h3'],
 train:['列车','Train','双线对攻','Duel','#dbb5fb','M2 26h29M4 22h23q5-1 1-5l-9-9H3m5 5h6m4-1 5 5H12M1 17h8']
}
const ids=Object.keys(identities)
const emblem=id=>'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="'+identities[id][5]+'"/></svg>'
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
const rules={
 foundry:[
  ['单人生存','Solo survival','地面潜入或高空伞降。起始装备仅有近战武器，物资随机散布在厂区。','Ground or airborne start. Melee only, with randomized gear across the plant.'],
  ['安全区','Safe zone','三轮收缩，最后一名幸存者获胜。','Three collapses. Last survivor wins.']],
 school:[
  ['楼层封锁','Lockdown','四层各一名玩家，物资分布在教室、画室和办公室。','One player per floor. Classrooms, studios and offices contain gear.'],
  ['安全层','Safe floor','随机楼层在预警 36 秒后开始持续造成伤害，直至只剩一个安全楼层。','A random floor becomes hazardous after a 36-second warning, until only one floor is safe.']],
 tide:[
  ['断电行动','Blackout','每条电路由通电、击破精英、送达熔芯组成。两条电路点亮一轮。','Each circuit runs from power-up to an elite fight and a core delivery. Two circuits clear the round.'],
  ['增压','Overdrive','第三次交付为全队提供补给和持续增伤。八轮中五轮成功即为胜方。','A third delivery supplies the team and boosts damage. Five successful rounds out of eight win.']],
 relay:[
  ['密函争夺','Intercept','密函经过闸机后可以交付。携带者位置间歇公开，密函掉落后保留验票状态。','A case can be delivered after validation. Its carrier pings periodically. Dropped cases retain validation.'],
  ['奖章','Medals','取函、验票和交付均计分。单轮前五名奖励 6、4、3、2、1 枚奖章，按取函、验票、交付分别封顶 2、4、6 枚。八轮累计最多者获胜。','Taking, validating and delivering score points. Top five earn 6, 4, 3, 2 and 1 medals, capped at 2 for pickup, 4 for validation or 6 for delivery. Most medals after eight rounds wins.']],
 train:[
  ['双线对攻','Two decks','双方在列车两端随机部署，可用武器相同。坠车视为淘汰。','Random starts at opposite ends with matching gear. Falling counts as elimination.'],
  ['赛制','Series','一命决胜、先得 10 分或先得 30 分。每轮重新配枪。','Sudden death, first to 10 or first to 30. New gear each round.']]
}
export function ruleButton(L){
 const label=L('玩法规则','Match rules')
 return '<button type="button" class="zoneInfo" aria-haspopup="dialog" aria-label="'+label+'" title="'+label+'">!</button>'
}
function explain(L,id,owner){
 const content=[...rules[id]]
 if(id==='relay'||id==='tide')content.push(
  ['强化','Augments','每轮三选一，武器可独立更换，单张可重抽一次。同系第二、第三张分别触发联动。','One of three each round. Weapon choice is independent. One reroll. Two and three of a family unlock bonuses.'],
  ['备战','Draft','1–3　武器　　0　换卡　　7–9　强化','1–3  Weapon　 0  Redraw　 7–9  Augment'],
  id==='relay'?['交接','Drop','F　放下密函。定位信号残留 2 秒。','F　Drop case. Last signal lingers for 2s.']:['交接','Handoff','F　转交熔芯给附近的队友。','F　Hand the core to a nearby ally.'])
 const view=document.createElement('dialog')
 view.className='zoneRules'
 view.setAttribute('aria-labelledby','zoneRulesTitle')
 view.innerHTML='<button type="button" aria-label="'+L('关闭','Close')+'">×</button><h2 id="zoneRulesTitle">'+L(...maps[id][0])+'</h2>'+
  content.map(([zh,en,a,b])=>'<h3>'+L(zh,en)+'</h3><p>'+L(a,b)+'</p>').join('')
 owner.append(view)
 view.onkeydown=e=>e.stopPropagation()
 view.onclick=e=>{if(e.target===view||e.target.closest('button'))view.close()}
 view.onclose=()=>view.remove()
 view.showModal()
}
function contract(L){
 if(selected!=='train')return ''
 return '<div class="duelRule" role="group" aria-label="'+L('获胜条件','Victory condition')+'">'+
 [1,10,30].map(n=>'<button type="button" data-target="'+n+'" aria-pressed="'+(goal===n)+'">'+(n===1?L('一命决胜','Sudden death'):L('先到 '+n+' 分','First to '+n))+'</button>').join('')+'</div>'
}
function postcard(L,id,compare=false){
 const [title,sub,where]=maps[id], [, ,mode,alt,color]=identities[id]
 return '<span class="zonePrint" style="--signal:'+color+'">'+landmark(id)+
  '<span class="zoneMode">'+emblem(id)+L(mode,alt)+'</span>'+
  (compare?'':'<span class="zoneExpand"><svg viewBox="0 0 18 18" stroke="currentColor" fill="none" stroke-width="1.6" aria-hidden="true"><path d="M1 1h6v6H1zM11 1h6v6h-6zM1 11h6v6H1zM11 11h6v6h-6z"/></svg>'+L('战区全览','All maps')+'</span>')+
  '<span class="zoneName"><small>'+L(...where)+'</small><b>'+L(...title)+'</b><span>'+L(...sub)+'</span></span></span>'
}
export function mapSelector(L){
 return '<button type="button" class="zoneHero" aria-haspopup="dialog">'+postcard(L,selected)+'</button>'+
  '<div class="maps zoneTabs" role="group" aria-label="'+L('快速切换战区','Quick select')+'">'+ids.map(id=>
   '<button type="button" data-map="'+id+'" aria-label="'+L(...maps[id][0])+'" aria-pressed="'+(id===selected)+'">'+emblem(id)+L(identities[id][0],identities[id][1])+'</button>').join('')+
  '</div><div class="mapBrief" aria-live="polite">'+contract(L)+'</div>'+
  '<dialog class="zoneAtlas" aria-labelledby="zTitle"><header>'+sigil('map')+'<b id="zTitle">'+L('战区全览','All maps')+'</b><button type="button" data-back>'+L('返回','Back')+'　<span>Esc</span></button></header>'+
  '<div class="zoneStrip">'+ids.map(id=>'<button type="button" data-venue="'+id+'">'+postcard(L,id,true)+'</button>').join('')+'</div>'+
  '</dialog>'
}
export function bindMaps(L,choose=()=>{}){
 const infoButton=document.querySelector('#menu .zoneInfo')
 if(infoButton)infoButton.onclick=()=>explain(L,document.body.dataset.page==='home'?selected:arenaName,document.getElementById('menu'))
 const group=document.querySelector('#menu .zoneTabs'),info=document.querySelector('#menu .mapBrief')
 if(!group||!info)return
 const zone=group.parentElement,hero=zone.querySelector('.zoneHero'),atlas=zone.querySelector('.zoneAtlas')
 const panels=[...atlas.querySelectorAll('[data-venue]')]
 function footer(){
  const caption=document.querySelector('#foot .sector')
  if(caption)caption.innerHTML='<b>'+L(...maps[selected][0])+'</b><small>'+L(...maps[selected][2])+'</small>'
 }
 function pick(id){
  if(!ids.includes(id)||selected===id)return
  selected=id
  group.dataset.choice=selected
  for(const b of group.children)b.setAttribute('aria-pressed',b.dataset.map===selected)
  hero.innerHTML=postcard(L,selected)
  info.innerHTML=contract(L)
  footer();choose()
 }
 function browse(e,items,quick){
  const i=items.indexOf(e.target)
  if(i<0||e.altKey||e.ctrlKey||e.metaKey)return
  const n=items.length,dir={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key]
  if(dir===undefined)return
  e.preventDefault()
  items[dir].focus()
  if(quick)pick(ids[dir])
 }
 footer()
 group.onclick=e=>pick(e.target.closest('[data-map]')?.dataset.map)
 group.onkeydown=e=>browse(e,[...group.children],true)
 hero.onclick=()=>{
  for(const b of panels)b.setAttribute('aria-pressed',b.dataset.venue===selected)
  atlas.showModal()
  panels[ids.indexOf(selected)].focus()
 }
 atlas.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();atlas.close()}
  else browse(e,panels,false)
  e.stopPropagation()
 }
 atlas.onclick=e=>{
  const btn=e.target.closest('[data-venue]')
  if(btn)pick(btn.dataset.venue)
  if(btn||e.target.closest('[data-back]')||e.target===atlas)atlas.close()
 }
 atlas.onclose=()=>{if(hero.isConnected)hero.focus({preventScroll:true})}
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
 return '<div class="operationHome"><section class="'+(chooseMap?'zoneBoard':'mapDeck')+'"><div class="mapHeading">'+sigil('map')+'<h1>'+L(chooseMap?'选择战区':'当前战区',chooseMap?'Select arena':'Current arena')+'</h1>'+ruleButton(L)+briefing+'</div>'+chosen+'</section>'+
 '<section class="deployDock"><div id="partyRoster" hidden></div>'+nickname()+
 '<div class="supportActions">'+(friend?'':go('join','join','加入房间','Join room'))+go('enterRange','range','单人靶场','Practice')+'</div>'+
 launchAction('create',friend?L('创建好友房间','Host friends'):L('开始游戏','Play'),friend?'':L('创建房间','Create room'))+'</section>'+
 '<aside class="dataOptions"><p class="disclaimer">'+help+'</p></aside></div>'
}
export function victory(L,title=L('胜利','VICTORY')){
 return '<div class="champion" role="status"><svg viewBox="0 0 112 82" aria-hidden="true"><path class="wings" d="M4 14h31l12 12H15zm104 0H77L65 26h32zM15 33h24l10 10H25zm82 0H73L63 43h24zM26 50h19l7 8H34zm60 0H67l-7 8h18z"/><path class="crest" d="M56 3 78 22 72 58 56 75 40 58 34 22z"/><path class="one" d="M45 30l12-9h6v28h5v6H46v-6h8V31l-6 4z"/></svg><strong>'+title+'</strong></div>'
}
