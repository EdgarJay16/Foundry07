import {coop} from './arena.mjs'
import {district} from './district.mjs'
import {offers} from './expedition.mjs'
import {rounds as R} from './round-rules.mjs'
import {weaponTitle} from './weapon-title.mjs'
import {bowIcon} from './fittings.mjs'
import {family,perks,combo,build,tier} from './augments.mjs'
import {draftModel} from './draft-controls.mjs'

const sites=[district(false).points,district(true).points]
const escape=s=>String(s??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c])
const marker=n=>String(n).padStart(2,'0')
function site(id,L,height=false){
 const p=sites[+coop][id]
 return p?L(p[2],p[3])+(height&&p[4]?' ↑'+p[4]+'m':''):L('掉落位置','Drop')
}
function eventTag(e,L){
 return [
  coop?L('敌方伤害 −12%','Raid damage −12%'):L('位置脉冲 8s','Ping 8s'),
  L('每 20s 补给','Supply every 20s'),
  L('增援 ','Return ')+R.rapid+'s',
  coop?L('互动加速 50%','Interact +50%'):L('位置脉冲 3s','Ping 3s')
 ][e.event]
}
const mission=(e,L)=>L(...(coop?R.tide:R.relay)[e.mode])
function prompt(m,p,L){
 const e=m.zone.ex,mine=p.id===e.owner,who=id=>escape(m.players[id]?.name)
 const bonus=coop&&R.late[e.i]
 if(e.phase===0)return [mission(e,L),site(e.site,L),L(...R.events[e.event]),eventTag(e,L)]
 if(e.phase===2)return [L('战报','Results'),mission(e,L),'',e.next?L('下一轮自动部署','Automatic deployment'):L('准备结算','Final results')]
 let verb='',note='',target=site(e.site,L)
 if(coop){
  if(e.rest){verb=L('整备','Regroup');note=e.rest+'s'}
  else if(e.elite>=0){verb=L('击破','Break');target=L('精英守卫','Sentinel');note=L('夺取熔芯','Recover core')}
  else if(!e.step){verb=L('启动','Start');note=e.calm?L('敌方重整','Raid lull'):L('发电机','Generator')}
  else if(e.owner<0){verb=L('取回','Recover');note=L('熔芯','Core')}
  else if(mine){verb=L('送电','Deliver');note=L('你持有熔芯','You have the core')}
  else if(!e.awake){verb=L('协助接电','Link up');note=L('需要你到场','You are needed')}
  else{verb=L('护送','Escort');note=who(e.owner)}
 }else{
  if(e.lure){verb=L('信号干扰','Jammed');target=L('上次脉冲','Last ping');note=e.lure+'s'}
  else if(e.owner<0){verb=e.step?L('夺回','Recover'):L('抢夺','Take');note=e.step===2?L('已验票','Stamped'):L('密函','Dispatch')}
  else{
   verb=mine?(e.step===1?L('验票','Validate'):L('交付','Deliver')):L('拦截','Intercept')
   note=mine?L('持函　暴露倒计时 ','You · Pulse in ')+e.pulse+'s':who(e.owner)+'　'+L('脉冲 ','Ping ')+e.pulse+'s'
  }
 }
 const mode=e.mode
 if(coop&&mode===1||coop&&mode===4){
  verb=mode===1?L('追猎','Hunt'):L('首领','Boss')
  target=e.elite>=0?who(e.elite):L('增援','Incoming')
  note=e.elite>=0?L('耐久 ','HP + armor ')+e.guard:e.rest+'s'
 }else if(coop&&mode===2){
  verb=L('焰火连击','Firestorm');target=L('火花 ','Sparks ')+e.value+'/'+e.goal
  note=e.chain?L('双倍 ','Double ')+e.chain+'s':L('连击窗口 4s','Chain in 4s')
 }else if(coop&&mode===3){
  verb=e.owner<0?L('夺芯','Recover'):mine?L('过载','Charge'):L('护送','Escort')
  note=L('电量 ','Power ')+e.value+'/'+e.goal
 }else if(!coop&&mode===1){
  verb=L('头号悬赏','Most Wanted');target=e.marked<0?L('首杀','First blood'):who(e.marked)
  note=L('领先 ','Top ')+e.value+'/'+e.goal
 }else if(!coop&&mode===3){
  verb=L('兑现','Cash Out');note=L('未存 ','At risk ')+e.purses[p.id]
 }else if(!coop&&(mode===2||mode===4)){
  verb=e.owner<0?L('夺票','Claim'):mine?L('持票','Carrier'):L('截票','Steal')
  note=mine?mode===2?L('过闸 +6','Gate +6'):L('末班列车','Last Train'):e.owner>=0?who(e.owner):mission(e,L)
 }
 const tip=coop?L('增压 +','Power +')+e.boost*2.5+'%':
  L('本轮 ','Round ')+e.live[p.id]+'　/　'+L('最高 ','Best ')+Math.max(...e.live)
 if(!p.hp)return [L('重返 ','Return ')+e.down[p.id]+'s',target,verb,tip]
 const personal=bonus?L('额外 +','Bonus +')+bonus+' '+L('币','cr')+' '+(!m.report?.contributed?L('得任务分或淘汰 2 人','Task or 2 kills'):e.legs<R.circuits?L('行动中','Active'):'✓'):''
 const pass=mine&&e.pass!==undefined?'<b>F　'+(coop?L('交接 / 放下','Pass / Drop'):L('放下诱敌','Drop decoy'))+'</b>':personal||eventTag(e,L)
 return [verb,target,note,tip+'　·　'+pass]
}
function plan(m,L){
 const e=m.zone.ex
 if(!e.route)return ''
 return e.route.map((x,i)=>'<span><b>'+marker(i+1)+'</b>'+site(x,L,true)+'</span>').join('<i>›</i>')
}
let lastDeal='',condenseAt=0
function draft(m,L,accent,confirmed){
 const e=m.zone.ex,id=m.id,deck=e.cards[id],hand=e.hands?.[id]
 const {gun,swapped,waiting}=draftModel(m)
 const reward=coop&&R.late[e.i]?'<div class="dealLink">'+L('本轮达标且个人获得任务分或淘汰 2 人　额外 +','Complete task + earn task points or get 2 kills　+')+R.late[e.i]+L(' 铸币',' credits')+'</div>':''
 if(deck.length!==e.i){
  const signature=[m.round,m.seed,id,e.i].join('/'),now=performance.now()
  if(signature!==lastDeal){lastDeal=signature;condenseAt=now+1500}
  const selected=parseInt(deck.at(-1),36)
  const bonus=combo(deck.slice(0,-1),selected,L)
  return '<section class="dealResult '+(confirmed?'confirmed ':'')+accent+(now>=condenseAt?' compact':'')+'" style="--tone:'+family(selected)[2]+'"><header>'+L('配装完成','Loadout ready')+'<time></time></header>'+
   '<strong>'+weaponTitle(L,m.players[id].weapon)+'　·　'+L(...perks[selected].slice(0,2))+'</strong>'+
   (bonus?'<div class="dealLink">'+L('联动　','Linked　')+bonus+'</div>':'')+
   '<footer>'+plan(m,L)+'</footer></section>'
 }
 if(!hand?.length)return ''
 const guns=offers(m.seed,e.i)
 const level=tier(e.i)+1
 const source=globalThis.f07Asset?.('rack.png')||'assets/rack.png'
 const labels=[L('机动','Mobile'),L('火力','Assault'),L('精确','Precise')]
 return '<section class="dealHand '+accent+'" data-swap="'+swapped+'" style="--armKit:url(&quot;'+source+'&quot;)">'+
  '<header><b>'+mission(e,L)+'　'+['Ⅰ','Ⅱ','Ⅲ'][level-1]+'</b>'+
  '<small>'+L('1–3 指定武器　 7–9 确认强化　 Tab 光标','1–3 Weapon　 7–9 Confirm perk　 Tab Cursor')+'</small><time></time></header>'+
  '<div class="dealColumns">'+hand.map((n,i)=>{
   const [cn,en,zh,us]=perks[n]
   const [name,title,tint,pair,triple]=family(n),extra=combo(deck,n,L),w=guns[i],active=gun===i
   const benefit=extra?'↗ '+extra:L('2 件　','2×  ')+L(...pair)+'<br>'+L('3 件　','3×  ')+L(...triple)
   const redraw=swapped<0&&i===(gun<0?1:gun)
   return '<article style="--tone:'+tint+'" class="'+(active?'locked':'')+'">'+
    '<button type="button" class="dealGun" data-deal="gun" data-slot="'+i+'" aria-pressed="'+active+'">'+
    '<kbd>'+(i+1)+'</kbd><b>'+weaponTitle(L,w)+'</b><small>'+(active?'✓':labels[i])+'</small>'+
    (w===12?bowIcon(2):'<i style="--row:'+w+'"></i>')+'</button>'+
    '<button type="button" class="perk" data-deal="pick" data-slot="'+i+'"'+(waiting?' disabled':'')+'>'+
    '<kbd>'+(7+i)+'</kbd><b>'+L(cn,en)+'</b><em>'+L(name,title)+'</em>'+
    '<small>'+L(zh,us)+'</small><span class="dealLink">'+benefit+'</span></button>'+
    (swapped<0?'<button type="button" class="redraw" data-deal="reroll" data-slot="'+i+'"'+(waiting?' disabled':'')+'>'+
      (redraw?'<kbd>0</kbd>':'↻')+L('换一张','Reroll')+'</button>':
     '<div class="spent">'+(swapped===i?'↻ '+L('已重抽','Redrawn'):'')+'</div>')+
   '</article>'
  }).join('')+'</div><footer>'+plan(m,L)+'</footer>'+reward+'</section>'
}
function report(m,L,accent){
 const e=m.zone.ex,id=m.id,award=e.awards?.[id]||0
 const title=coop?(e.legs>=R.circuits?L('行动成功','Success'):L('行动失败','Failed')):
  e.victor===id?L('本轮第一','Round won'):e.victor>=0?L('领先　','Leader　')+escape(m.players[e.victor].name):L('本轮结束','Round ended')
 const data=coop?mission(e,L)+'　·　'+L('增压 +','Boost +')+e.boost*2.5+'%':
  L('行动分 ','Round points ')+e.live[id]+'　·　'+L('奖章 +','Medals +')+award
 const follow=e.next?e.next.map((x,i)=>'<span><b>'+marker(i+1)+'</b>'+site(x,L,true)+'</span>').join('<i>›</i>'):''
 const gain=coop&&m.report?.bonus
 const extra=gain?'<div class="dealLink">'+L('个人加成 +','Personal bonus +')+gain+L(' 铸币',' credits')+'　+'+(gain*2.5)+' XP</div>':''
 return '<section class="dealResult '+accent+'"><header>'+L('第 ','Round ')+marker(e.i+1)+L(' 轮','')+'<time></time></header>'+
  '<strong>'+title+'</strong><div>'+data+'</div>'+extra+
  (follow?'<footer>'+L('下一轮','Next')+follow+'</footer>':'')+'</section>'
}
export function drawExpedition(L,html,time,m,me,confirmed=false){
 const z=m.zone,e=z.ex,id=me.id,deck=e.cards[id]||''
 const accent=coop?'tide':'relay'
 const stage=[L('备战','Draft'),L('行动','Live'),L('战报','Results')][e.phase]
 html('zone','<b>'+stage+'</b> '+(e.i+1)+'/'+R.count+'　'+time(z.left))
 html('score','<div><b>'+time(e.left)+'</b>'+L('剩余','Left')+'</div>'+(coop?
  '<div><b>'+e.boost+'/4</b>'+L('增压','Boost')+'</div>':
  '<div><b>'+e.scores[id]+'</b>'+L('奖章','Medals')+'</div><div><b>'+Math.max(...e.scores)+'</b>'+L('最高','Best')+'</div>'))
 const [verb,target,note,info]=prompt(m,me,L)
 const active=e.phase===1&&e.tap===id
 const delta=z.next.y-me.y
 const lift=e.phase!==2&&Math.abs(delta)>R.height?' <span class="lift">'+(delta>0?'↑':'↓')+Math.round(Math.abs(delta))+'m</span>':''
 const progress=active?e.progress:e.phase===1?Math.min(1,(coop||e.mode>0&&e.mode<4)?e.value/e.goal:e.step/2)*100:
  100*z.left/(e.phase===2?R.report:R.draft)
 html('expStatus','<div data-phase="'+e.phase+'" class="objective '+accent+(active?' holding':'')+'">'+
  '<div class="exMain"><b>'+verb+'</b><strong>'+target+lift+'</strong><span>'+note+'</span></div>'+
  '<div class="exBar"><i style="width:'+Math.round(progress)+'%"></i></div>'+
  '<div class="exEvent">'+info+'</div></div>')
 html('expDraft',e.phase===0?draft(m,L,accent,confirmed):e.phase===2?report(m,L,accent):'')
 if(e.phase!==1){
  const clock=document.querySelector('#expDraft time'),text=z.left+' s'
  if(clock&&clock.textContent!==text)clock.textContent=text
 }
 const built=build(deck,L).map(a=>'<span style="--tone:'+a.tint+'">'+a.name+' ×'+a.n+(a.n>1?' ↗':'')+'</span>').join('')
 const applied=confirmed&&e.phase===1&&deck.length>e.i?parseInt(deck[e.i],36):-1
 const badge=applied>=0?'<span class="freshCard" style="--tone:'+family(applied)[2]+'">'+L(...perks[applied].slice(0,2))+'</span>':''
 html('expKit',built?'<div class="installed">'+badge+built+'</div>':'')
}
