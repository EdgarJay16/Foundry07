import {suppliesKit,useStatus} from './support.mjs'
const icons=[
 'M4 8h24v19H4z M11 8V4h10v4 M16 12v11 M10.5 17.5h11',
 'M5 19 19 5q4-4 8 0t0 8L13 27q-4 4-8 0t0-8z M10 14l8 8 M14 10l8 8 M7 23h1 M22 9h1',
 'M16 3 28 7v9q-1 8-12 13Q5 24 4 16V7z M11 15.5h10',
 'M16 3 28 7v9q-1 8-12 13Q5 24 4 16V7z M11 13h10 M11 18h10'
]
// Preserve up / down shortcuts. Left and right are the two new plate sizes.
const turns=[0,2,-1,1],order=[0,3,1,2]
export const supplyIcon=i=>'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'
export function sector(x,y){
 if(Math.hypot(x,y)<19)return -1
 return Math.abs(y)>=Math.abs(x)?y<0?0:1:x<0?2:3
}
export function quickWheel(L,send,feedback){
 const root=document.createElement('div')
 root.id='wheel';root.hidden=true;document.getElementById('hud').appendChild(root)
 let index=-1,x=0,y=0,key='',p,m
 function draw(){
  const next=[index,p.hp,p.armor,+!!(m.search||p.heal||p.load),...suppliesKit.map(a=>m[a.key])].join('/')
  if(key===next)return
  key=next
  const item=suppliesKit[index],reason=useStatus({...p,search:m.search},item,m)
  const ok=reason==='ok'
  const info=!item?L('指向物品','Aim to choose'):ok?L('松开 V 使用','Release V to use'):reason==='reserve'?L('已满','Full'):reason==='busy'?L('操作中','Busy'):L('未携带','Empty')
  const gain=item?Math.min(item.value,item.cap-p[item.stat]):0
  root.innerHTML=suppliesKit.map((a,i)=>'<div class="dose '+(index===i?'chosen ':'')+(!m[a.key]||a.cap<=p[a.stat]?'muted':'')+'" style="--i:'+turns[i]+'"><svg viewBox="0 0 200 200"><path d="M32 29.4A98 98 0 0 1 168 29.4L129.6 67.5A44 44 0 0 0 70.4 67.5Z"/></svg><div>'+supplyIcon(i)+'<b>'+L(...a.title)+'</b><span><i>'+(i+1)+'</i>　'+(m[a.key]||0)+' / '+a.limit+'</span></div></div>').join('')+
   '<div class="wheelCore"><b>'+(item?L(...item.title):L('快捷补给','Quick kit'))+'</b><strong>'+(item?'+'+gain+'　'+item.duration+' s':'1 – 4')+'</strong><small>'+info+'</small></div>'+
   '<div class="wheelFoot">'+L('回到中心取消　·　滚轮切换','Center to cancel　·　Scroll to select')+'</div>'
 }
 function choose(n){
  if(n!==index){index=n;if(n>=0)feedback('click',.21);draw()}
 }
 function close(confirm=false){
  if(root.hidden)return
  root.hidden=true
  const item=suppliesKit[index]
  if(confirm&&item&&useStatus({...p,search:m.search},item,m)==='ok')send({type:item.type})
 }
 function sync(state,player){
  if(root.hidden)return
  if(!player?.hp||player.drop||state.phase!=='play')return close()
  m=state;p=player;draw()
 }
 return {
  get active(){return !root.hidden},close,sync,
  open(state,player){
   if(!player?.hp||player.drop||!root.hidden)return
   key='';index=-1;x=y=0;root.hidden=false;sync(state,player)
  },
  move(a,b){
   x+=a;y+=b
   const scale=Math.max(1,Math.hypot(x,y)/85);x/=scale;y/=scale
   choose(sector(x,y))
  },
  select(i){
   if(!suppliesKit[i])return
   x=i===2?-55:i===3?55:0;y=i===0?-55:i===1?55:0;choose(i)
  },
  scroll(d){this.select(order[(order.indexOf(index)+(d>0?1:index<0?0:-1)+4)%4])}
 }
}
