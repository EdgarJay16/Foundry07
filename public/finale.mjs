// Keep actual received poses, never inputs or additional information about
// opponents. A local playback cannot send commands or modify the live state.
import {trace,clamp,mix} from './world.mjs'
import {train,expedition} from './arena.mjs'
import {victory} from './operations.mjs'
const shortest=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
const ease=t=>t*t*(3-2*t)
const fields=['x','y','z','pitch','peek','crouch','travel','pace','lateral','forward','speed','vy']
function pose(a,b,t){
 if(!b||t>=1)return {...(b||a)}
 const q={...a,yaw:shortest(a.yaw,b.yaw,t)}
 for(const k of fields)if(Number.isFinite(a[k])&&Number.isFinite(b[k]))q[k]=mix(a[k],b[k],t)
 return q
}
function viewPoint(p,az,elev,radius,sink){
 const dx=Math.sin(az)*Math.cos(elev),dy=Math.sin(elev),dz=Math.cos(az)*Math.cos(elev)
 const y=p.y+1.03-.21*(p.crouch||0)-sink*.49
 let d=radius
 for(const offset of [-.2,0,.2]){
  const distance=trace(p.x+dz*offset,y,p.z-dx*offset,dx,dy,dz,radius+.19)
  d=Math.min(d,distance-.18)
 }
 d=Math.max(.18,d)
 return {x:p.x+dx*d,y:y+dy*d,z:p.z+dz*d,yaw:Math.atan2(-dx,dz),pitch:-elev,d}
}
export class LastMoment{
 constructor(){this.clear()}
 clear(){
  this.history=[];this.active=false;this.shot=null;this.impact=null;this.started=0
 }
 record(m,now,reduce){
  if(m.phase==='lobby'||this.round!==m.round){this.clear();this.round=m.round}
  const q=m.players[m.id],before=this.history.at(-1)
  if(!q||this.active||m.phase==='lobby')return
  if(!q.hp&&before?.actors[m.id]?.hp){
   this.active=true;this.started=now
   this.victim=m.id;this.reduce=reduce
   this.lead=reduce?0:Math.min(540,Math.max(0,now-this.history[0].at))
   this.impact=this.shot&&now-this.shot.at<320?this.shot.event:null
   this.replayed=false
   const a=this.impact?.from
   const az=a?Math.atan2(a[0]-q.x,a[2]-q.z):Math.PI-q.yaw
   let best=-1
   for(const offset of [.94,-.94,1.66,-1.66,2.4,-2.4,0,Math.PI]){
    for(const e of [.28,.55]){
     const d=viewPoint(q,az+offset,e,3.03,0).d
     const score=d-.25*Math.abs(Math.abs(offset)-1.18)-.34*e
     if(score>best){best=score;this.az=az+offset;this.el=e}
    }
   }
  }
  this.history.push({at:now,actors:m.players})
  while(this.history.length>21||this.history.length>2&&now-this.history[0].at>740)this.history.shift()
 }
 note(m,id,now){
  if(m.victim===id||m.extra?.some(h=>h.victim===id))this.shot={at:now,event:m}
 }
 sample(now){
  const elapsed=Math.max(0,now-this.started)
  const t=elapsed*.44-this.lead
  const at=this.started+t
  const frames=this.history,last=frames.at(-1)
  let a=frames[0],b=last
  for(let i=1;i<frames.length;i++){
   b=frames[i];if(b.at>=at)break
   a=b
  }
  const blend=a===b?1:clamp((at-a.at)/(b.at-a.at),0,1)
  const players=a.actors.map((q,i)=>pose(q,b.actors[i],blend))
  const victim=players[this.victim],sink=ease(clamp(t/820,0,1))
  const shift=this.reduce?0:ease(clamp(elapsed/3160,0,1))
  if(train&&t>0&&(victim.y<-.34||Math.abs(victim.x)>3.12||Math.abs(victim.z)>46.45)){
   victim.y-=Math.min(1.45,t*t*.000003)
  }
  const cam=viewPoint(victim,this.az+.18*shift,this.el+.095*shift,2.88+.44*shift,sink)
  const impact=t>=0&&!this.replayed&&this.impact
  if(t>=0)this.replayed=true
  return {players,cam,impact,elapsed,victim:this.victim,slow:.44,finished:t>=955,fall:Math.max(0,t/1000)}
 }
}
export function actionOverlay(L){
 const root=document.createElement('div')
 root.id='actionOverlay'
 root.innerHTML='<div id="lastFrame"><b></b><span></span><i></i></div><div id="duelCard"></div><div id="eliminated"></div><div id="impactStamp"></div><div id="hit" aria-hidden="true"></div><div id="hitNumbers" aria-hidden="true"></div>'
 document.body.append(root)
 const find=id=>root.querySelector('#'+id)
 const clip=find('lastFrame'),ticker=find('eliminated'),card=find('duelCard'),impact=find('impactStamp')
 let current='',old='',lastTime=0,damage=0,lastVictim=null
 const restart=(el,name)=>{el.getAnimations().forEach(a=>a.cancel());el.style.animation='none';void el.offsetWidth;el.style.animation=name}
 function render(cut,duel,me,watch,restoring=false){
  const status=cut?'replay':duel?.pause?'pause':''
  if(status!==current){
   document.body.dataset.shot=status;current=status
   if(cut){
    clip.querySelector('b').textContent=L('淘汰回放','FINAL MOMENT')
    clip.querySelector('span').textContent='0.44×'
   }
  }
  const wait=restoring?L('正在重连…','RECONNECTING…'):duel?.wait?
   L('等待对手重连　','WAITING FOR RIVAL  ')+duel.wait+'s':null
  if(!cut&&duel?.pause&&me){
   const won=duel.winner===me.id
   const score=duel.score[me.id]+'  –  '+duel.score[1-me.id]
   const key=(won?'win':'loss')+score
   if(old!==key){
    card.style.animation=''
    card.className=won?'point pointWon':'point pointLost'
    card.innerHTML=(won?victory(L,L('本局胜利','ROUND WON')):'<strong>YOU LOSE</strong>')+
     '<div class="splitScore"><b></b><span></span></div>'
    card.querySelector('b').textContent=score
    old=key
   }
   const progress=card.querySelector('span')
   const caption=wait||L('下一回合 ','Next round ')+Math.ceil(duel.pause)+' s'
   if(progress.textContent!==caption)progress.textContent=caption
   return
  }
  const line=!expedition&&!cut&&watch&&me&&!me.hp&&!duel?'YOU LOSE':''
  if(old!==line){
   card.className=''
   if(line)restart(card,'lastDefeat 2.5s both')
   else card.style.animation=''
   old=line;card.textContent=line
  }
 }
 return {render,kill(name,head){
  ticker.textContent=(head?L('爆头淘汰','HEADSHOT'):L('淘汰','ELIMINATED'))+'     '+name
  restart(ticker,'strikeNotice 2s both')
 },hit(m,now){
  damage=m.amount+(m.victim!=null&&m.victim===lastVictim&&now-lastTime<390?damage:0)
  lastTime=now;lastVictim=m.victim
  impact.textContent=(m.shield?L('破甲 ','BREAK '):m.head?L('爆头 ','HEAD '):'')+damage
  impact.className=m.kill?'fatal':m.shield?'armor':m.head?'critical':''
  restart(impact,'impactNotice .62s both')
 }}
}
