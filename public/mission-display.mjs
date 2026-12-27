import {coop} from './arena.mjs'
import {district} from './district.mjs'
import {perks,choices,events} from './expedition.mjs'
const locations=[district(false).points,district(true).points]
export function drawExpedition(L,html,time,m,me){
 const z=m.zone,e=z.ex,id=me.id,deck=e.cards[id]||''
 const [x,y,cn,en]=locations[+coop][e.site]
 const inside=Math.hypot(me.x-x,me.z-y)<=z.next.r&&me.hp>0
 html('zone','<b>'+L(cn,en)+'</b> '+(e.i+1)+'/8　'+time(z.left))
 const leader=Math.max(...e.scores)
 html('score','<div><b>'+time(e.left)+'</b>'+L('剩余','Left')+'</div>'+(coop?
  '<div><b>'+e.secured+'/8</b>'+L('修复 ≥5','Need 5')+'</div>':
  '<div><b>'+e.scores[id]+'</b>'+L('我的得分','Score')+'</div><div><b>'+leader+'</b>'+L('领先','Best')+'</div>'))
 const extra=e.bonus===20?L('增压完成 · 全队伤害 +','Boost · Team damage +')+e.boost*2.5+'%':L('已修复 · 可选内圈增压 ','Secured · Bonus hold ')+e.bonus+'/20'
 const intro=coop?(e.charge===60?extra:L('守点充能 ','Charge ')+Math.floor(e.charge)+'/60'):L('占点得分','Control')
 const status=me.hp?(inside?L('在据点内','On site'):L('前往信标','To beacon')):L('重返 ','Return ')+e.down[id]+'s'
 const options=deck.length===e.i?choices(m.seed,id,e.i,deck):[]
 const draft=options.length?'<div class="pickTitle">'+L('选择强化','DRAFT')+' · '+e.draft+' s</div>'+options.map((n,i)=>{
  const [cn,en,zh,us]=perks[n]
  return '<div class="perk"><kbd>'+(7+i)+'</kbd><b>'+L(cn,en)+'</b><small>'+L(zh,us)+'</small></div>'
 }).join(''):''
 const built=Array.from(new Set(deck)).map(n=>L(perks[n][0],perks[n][1])+(deck.indexOf(n)!==deck.lastIndexOf(n)?' ×2':'')).join(' · ')
 html('expHUD','<div class="objective"><b>'+status+'</b>　'+intro+'　/　'+L(...events[e.event])+'</div>'+
  (draft?'<aside>'+draft+'</aside>':'')+(built?'<div class="installed">'+built+'</div>':''))
}
