import {coop,stageSeconds} from './arena.mjs'
import {district} from './district.mjs'
import {perks,choices,events} from './expedition.mjs'
const locations=[district(false).points,district(true).points]
const eventNotes=[
 ['占点每秒额外 1 分','+1 point per second'],
 ['控制半径 8 米','8 m control radius'],
 ['重返时间缩短','Shorter redeploy'],
 ['每次淘汰 5 分','5 points per kill']
]
const color=['#ffab70','#abcbff','#5cdcc9','#feb6b9','#b0d1ff','#ffe19e','#ffb283','#a7e1e2']
export function drawExpedition(L,html,time,m,me){
 const z=m.zone,e=z.ex,id=me.id,deck=e.cards[id]||''
 const [x,y,cn,en]=locations[+coop][e.site]
 const inside=Math.hypot(me.x-x,me.z-y)<=z.next.r&&me.hp>0
 const accent=coop?'tide':'relay'
 const title=L(cn,en)
 html('zone','<b>'+title+'</b> '+(e.i+1)+'/8　'+time(z.left))
 const leader=Math.max(...e.scores),score=e.scores[id]
 html('score','<div><b>'+time(e.left)+'</b>'+L('剩余','Left')+'</div>'+(coop?
  '<div><b>'+e.secured+'/8</b>'+L('修复 ≥5','Need 5')+'</div>':
  '<div><b>'+score+'</b>'+L('我的得分','Score')+'</div><div><b>'+leader+'</b>'+L('最高','Best')+'</div>'))
 const secured=e.charge===60,boost=e.bonus===20
 const extra=boost?L('全队伤害 +','Team damage +')+e.boost*2.5+'%':L('内圈增压 ','Inner ring ')+e.bonus+'/20'
 const intro=coop?(secured?extra:L('修复 ','Repair ')+Math.floor(e.charge)+'/60'):
  score<leader?L('落后 ','Gap ')+(leader-score)+L(' 分',' pts'):score?L('当前领先','In the lead'):L('占点得分','Hold to score')
 const status=me.hp?(inside?(coop&&boost?L('已增压','Boosted'):L('控制区内','Holding')):L('前往','Reach')):L('重返 ','Return ')+e.down[id]+'s'
 const progress=coop?(secured?e.bonus/20:e.charge/60):z.left/stageSeconds
 html('expStatus','<div class="objective '+accent+(inside?' holding':'')+'">'+
  '<div class="exMain"><b>'+status+'</b><strong>'+title+'</strong><span>'+intro+'</span></div>'+
  '<div class="exBar"><i style="width:'+Math.round(progress*100)+'%"></i></div>'+
  '<div class="exEvent">'+L(...events[e.event])+'　·　'+L(...eventNotes[e.event])+'</div></div>')
 // Preserve the choice elements across score updates and countdown ticks.
 // Otherwise re-inserting their HTML restarts the entry animation every second.
 const options=deck.length===e.i?choices(m.seed,id,e.i,deck):[]
 const draft=options.length?'<aside class="'+accent+'"><div class="pickTitle">'+L('选择强化','DRAFT')+
  '<span>'+L('超时默认首项','Auto-pick first')+'</span><time></time></div>'+options.map((n,i)=>{
   const [cn,en,zh,us]=perks[n]
   return '<div class="perk" style="--tone:'+color[n]+'"><kbd>'+(7+i)+'</kbd><b>'+L(cn,en)+
     (deck.includes(String(n))?' Ⅱ':'')+'</b><small>'+L(zh,us)+'</small></div>'
  }).join('')+'</aside>':''
 html('expDraft',draft)
 if(draft){
  const clock=document.querySelector('#expDraft time'),text=e.draft+' s'
  if(clock&&clock.textContent!==text)clock.textContent=text
 }
 const built=Array.from(new Set(deck)).map(n=>'<span style="--tone:'+color[n]+'">'+L(perks[n][0],perks[n][1])+(deck.indexOf(n)!==deck.lastIndexOf(n)?' ×2':'')+'</span>').join('')
 html('expKit',built?'<div class="installed">'+built+'</div>':'')
}
