// Deterministic shortest-route coverage probe, not live player telemetry.
// Run via Dev.cmd node tools/landmark-routes.mjs with F07_MAP=foundry or school.
import {spawns,loot,rng,halfDepth,halfWidth} from '../public/world.mjs'
import {path} from '../navigation.mjs'
import {school,train,levelOf} from '../public/arena.mjs'
import assert from 'node:assert/strict'
assert(!train)
const rand=rng(42107),pick=a=>a[Math.floor(rand()*a.length)]
const step=school?4:20
const points=Array.from({length:Math.ceil(2*halfDepth/step)},()=>new Uint32Array(Math.ceil(2*halfWidth/step)))
const tables=school?['1F','2F','3F','4F','west stairs','east stairs','atrium','window route']:['west yard','center yard','east yard','hall','east workshop','west workshop','skybridge','pipe gallery','west tower','east tower','north substation','crane deck','roof']
const counts=Object.fromEntries(tables.map(t=>[t,0]))
const legs=[],unreachable=[]
function visit(a,b){
 const route=path(a,b),p=route.at(-1)||a,regions=new Set()
 const error=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z)
 if(error>2.5)unreachable.push([b.x,b.y,b.z,+error.toFixed(1)])
 for(const {x,y,z} of route){
  const column=Math.floor((halfWidth+x)/step),row=Math.floor((halfDepth+z)/step)
  if(points[row]&&column>=0&&column<points[row].length)points[row][column]++
  if(school){
   regions.add((levelOf(y)+1)+'F')
   if(Math.abs(x)>18&&z< -3.6)regions.add(x<0?'west stairs':'east stairs')
   if(Math.abs(x)<9&&z<0)regions.add('atrium')
   if(z>8.8)regions.add('window route')
  }else if(y<-.1)regions.add('pipe gallery')
  else if(z>25)regions.add(x<-60?'west yard':x>60?'east yard':'center yard')
  else if(z< -25){
   if(y>17&&Math.abs(x+22)<3)regions.add('skybridge')
   else if(Math.abs(z+70)<19&&Math.abs(x+48)<19)regions.add('west tower')
   else if(Math.abs(z+70)<19&&Math.abs(x-48)<19)regions.add('east tower')
   else regions.add('north substation')
  }else if(Math.abs(x)<60){
   regions.add('hall')
   if(y>15)regions.add('roof')
   else if(y>5)regions.add('crane deck')
  }else if(Math.abs(x)<106&&Math.abs(x)>73&&Math.abs(z)>10&&Math.abs(z)<24)regions.add(x<0?'west workshop':'east workshop')
 }
 for(const key of regions)counts[key]++
 legs.push(route.length)
}
for(let [i,item] of loot.entries())visit(spawns[i%spawns.length],item)
for(let i=0;i<2200;i++)visit(pick(loot),pick(loot))
const routes=legs.length,misses=Array.from(new Set(unreachable.map(String)))
const grid=points.map(row=>Array.from(row,x=>x>=10000?'#':x>=3000?'X':x>=1000?'O':x>=300?'o':x>=100?'+':x?'.':' ').join('')).join('\n')
console.log({sites:loot.length,routes,counts,unreachable:misses.length,first:misses.slice(0,10)})
console.log(grid)
