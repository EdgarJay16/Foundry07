// Simulate full-length runs at the real 30 Hz step, without rendering or sockets.
import assert from 'node:assert/strict'
import {start,tick,damage} from './authority.mjs'
import {arenaName,expedition,coop,matchSeconds} from '../public/arena.mjs'
import {choices,choose,allies,runTick} from '../public/expedition.mjs'
import {blocked,spawns,rng,visible,eyePoint,distance} from '../public/world.mjs'
import {path} from '../navigation.mjs'
import {district} from '../public/district.mjs'
assert(expedition)
for(const s of spawns){
 assert(!blocked(s.x,s.z,0,.6),JSON.stringify(s))
 for(const [x,z] of district(coop).points){
  const route=path(s,{x,y:0,z})
  assert(route.length&&distance(route.at(-1),{x,y:0,z})<2)
 }
}
// Replenishing supplies must never mint more arrows, even on death.
{
 const p={id:0,bot:false,ws:{readyState:0},last:Date.now()},r={players:[p]}
 start(r)
 p.cards='4';p.owned[12]=true;p.rack[1]=12;p.mags[12]=7;p.ammo[12]=0
 r.time=30;runTick(r,1/30)
 assert.equal(p.ammo[12],0);assert.equal(p.mags[12],7)
 p.armor=0;damage(r,p,300,r.players[4])
 r.time=p.down+.5;runTick(r,1/30)
 assert.equal(p.hp,100);assert.equal(p.mags[12],7)
 if(coop){
  const [x,z]=r.ex.goal
  p.x=x;p.z=z
  r.ex.charge=59.5
  for(let i=0;i<24;i++){r.time++;runTick(r,1/30)}
  assert.equal(r.ex.secured,1);assert.equal(r.ex.boost,1)
  assert.equal(p.mags[12],7);assert.equal(p.ammo[12],0)
 }
}
const n=Number(process.argv[2])||1
for(let seed=1;seed<=n;seed++)for(const style of ['objective','hunt','idle']){
 Math.random=rng(3026+seed)
 const ws={readyState:0}
 const p={id:0,ws,bot:false,last:Date.now()},r={players:[p]}
 start(r)
 const cards=choices(r.seed,0,0,'')
 assert.equal(new Set(cards).size,3)
 choose(r,p,1,0);choose(r,p,0,3);assert(!p.cards)
 assert.equal(allies(p,r.players[1]),coop)
 assert(!allies(p,r.players[6]))
 const noise=rng(seed)
 let route=[],next=0,stage=-1,ticks=0,at=0,down=0,tracked,react=0,drift=0
 const points=[]
 for(;r.phase==='play'&&ticks<40000;ticks++){
  const t=r.time,e=r.ex,old=p.hp
  if(stage!==e.i){
   stage=e.i;points.push(e.order[stage])
   choose(r,p,stage,style==='hunt'?1:0)
   choose(r,p,stage,1);assert.equal(p.cards.length,stage+1)
   next=0
  }
  p.last=Date.now()
  if(!p.hp&&t>=0)down++
  if(p.hp&&t>=0&&style!=='idle'){
   if(t>=next){
    const q=r.players.filter(q=>q!==p&&!allies(p,q)&&q.hp&&q.grace<t&&visible(p,q)).sort((a,b)=>distance(a,p)-distance(b,p))[0]
    const target=style==='hunt'&&q?q:{x:e.goal[0],z:e.goal[1],y:0}
    route=path(p,target);next=t+.68
   }
   while(route.length&&distance(p,route[0])<.55)route.shift()
   const a=route[0]
   const q=r.players.filter(q=>q!==p&&!allies(p,q)&&q.hp&&visible(p,q)&&q.grace<t).sort((a,b)=>distance(a,p)-distance(b,p))[0]
   const A=eyePoint(p),B=q?eyePoint(q):a||A
   const x=B.x-A.x,z=B.z-A.z
   if(tracked!==q){tracked=q;react=t+.25+noise()*.12}
   if(!(ticks%6))drift=(noise()-.5)*.046
   const fire=!!q&&react<t&&t%1.25<.76
   p.input={x:a?(a.x-p.x)*2:0,z:a?(a.z-p.z)*2:0,yaw:Math.atan2(x,-z)+drift,pitch:q?Math.atan2(B.y-A.y-.31,Math.hypot(x,z)):0,fire,run:!fire,ads:fire}
   if(Math.hypot(p.x-e.goal[0],p.z-e.goal[1])<e.radius)at++
  }
  tick(r)
  if(!old&&p.hp){next=0;route=[]}
 }
 assert.equal(r.phase,'end')
 assert.equal(matchSeconds,1320)
 assert.equal(new Set(points).size,5)
 assert(points.every((v,i)=>i===0||v!==points[i-1]))
 assert(r.players.every(q=>q.cards.length===8&&Number.isFinite(q.x+q.y+q.z)))
 assert.equal(p.place===1,coop?r.ex.secured>=5:r.winner===0)
 if(style==='idle')assert.notEqual(p.place,1)
 console.log(arenaName,seed,style,'on point',Math.round(at/30),'kills',p.kills,'deaths',p.falls,'down',Math.round(100*down/ticks)+'%','score',p.points,'place',p.place,'secured',r.ex.secured,'bonus',r.ex.boost,'route',points.join(''))
}
