// Score empty service bays by how many very long ground-level rays they interrupt.
globalThis.generateBays=true
const {blocks,blocked,trace,loot,spawns,rng,box:layout}=await import('../public/world.mjs')
import {writeFileSync} from 'node:fs'
const rand=rng(719),rays=[]
for(let x=-118;x<=118;x+=3)for(let z=-98;z<=98;z+=3)if(!blocked(x,z,0))for(let j=0;j<32;j++){
 let dx=Math.sin(j*Math.PI/32),dz=Math.cos(j*Math.PI/32)
 let length=trace(x,1.57,z,dx,0,dz,260)
 if(length>89)rays.push({x,z,dx,dz,length,active:true})
}
console.log('Long rays before',rays.length)
let candidates=[]
const d=(x,z,w,h)=>(
 x-w/2<42&&x+w/2>34&&Math.abs(z)<59||
 Math.abs(x+22)<5&&Math.abs(z)<25||
 Math.abs(x+14)<10&&z<-58||
 Math.abs(x+48)<5&&z<-40||Math.abs(x-51)<5&&z<-40||
 z>89&&x<-55||
 Math.abs(z-54)<h/2+1.15||Math.abs(z-65)<h/2+1.15||
 (Math.abs(z)<29&&Math.abs(x+42)<5)||
 Math.abs(x+100)<6&&z>=72||
 spawns.concat(loot).some(p=>Math.abs(p.x-x)<w/2+2&&Math.abs(p.z-z)<h/2+2)||
 blocks.some(b=>b.lo<3.8&&b.hi>.5&&Math.abs(x-b.x)<(w+b.w)/2+1.1&&Math.abs(z-b.z)<(h+b.d)/2+1.1))
for(let x=-116;x<=116;x+=2)for(let z=-96;z<=96;z+=2)for(let [w,h] of [[2.6,6],[7,2.4],[3.4,3.4]]){
 if(d(x,z,w,h))continue
 let list=[]
 for(let r of rays){
  let t=Math.min((x+w/2-r.x)/(r.dx||1e-9),(x-w/2-r.x)/(r.dx||1e-9)),u=Math.max((x+w/2-r.x)/(r.dx||1e-9),(x-w/2-r.x)/(r.dx||1e-9))
  let a=Math.min((z+h/2-r.z)/(r.dz||1e-9),(z-h/2-r.z)/(r.dz||1e-9)),b=Math.max((z+h/2-r.z)/(r.dz||1e-9),(z-h/2-r.z)/(r.dz||1e-9))
  let start=Math.max(t,a,0),end=Math.min(u,b,r.length)
  if(end-start>.65)list.push([r,Math.min(1,(97-start)*.17)])
 }
 if(list.length)candidates.push({x,z,w,h,list})
}
let best=[],saved=[]
for(let i=0;i<64;i++){
 let max=0,pick
 for(let c of candidates){
  let score=0
  for(let [r,w] of c.list)if(r.active)score+=Math.max(.012,w)*Math.min(1,r.length/135)
  if(score>max){max=score;pick=c}
 }
 if(!pick||max<2.8)break
 let {x,z,w,h}=pick
 for(let [r,v] of pick.list)if(v>0)r.active=false
 saved.push([x,z,w,h,+(2.2+rand()*1.45).toFixed(2)])
 candidates=candidates.filter(c=>Math.abs(c.x-x)>(c.w+w)/2+6||Math.abs(c.z-z)>(c.h+h)/2+6)
}
console.log('Cover',saved.length,'Long rays after',rays.filter(q=>q.active).length)
// Spot checks from a second grid catch alignments the service-bay pass misses.
for(let [x,z,w,h,y] of saved)layout(x,y/2,z,w,y,h,'','bay')
const gaps=[]
for(let x=-117;x<120;x+=5)for(let z=-97;z<100;z+=5)if(!blocked(x,z,0))for(let i=0;i<24;i++){
 let dx=Math.sin(i*Math.PI/24),dz=Math.cos(i*Math.PI/24),dist=trace(x,1.57,z,dx,0,dz,260)
 if(dist>90)gaps.push({x,z,dx,dz,dist})
}
gaps.sort((a,b)=>b.dist-a.dist)
for(let g of gaps){
 if(trace(g.x,1.57,g.z,g.dx,0,g.dz,91)<=90)continue
 for(let t of Array.from({length:80},(_,i)=>Math.round(g.dist/2)+(i%2?1:-1)*Math.ceil(i/2))){
  if(t<5||t>87)continue
  let x=Math.round(g.x+t*g.dx),z=Math.round(g.z+t*g.dz)
  if(d(x,z,2.25,2.25)||Math.abs(z)>97||Math.abs(x)>117||Math.abs(x+22)<3||Math.abs(x+14)<3||Math.abs(x-38)<5)continue
  saved.push([x,z,2.25,2.25,2.94]);layout(x,1.47,z,2.25,2.94,2.25,'','scrubber');break
 }
}
console.log('Polishing pass',saved.length,'total placements')
writeFileSync(new URL('../public/cover.mjs',import.meta.url),'export const bays='+JSON.stringify(saved)+'\n')
