// Reproduce server movement against real collision at the default 30 Hz tick.
import {distance,move,rng,blocked,spawns,loot} from '../public/world.mjs'
import {path} from '../navigation.mjs'
const random=rng(18391),rounds=+process.argv[2]||300
let stuck=0,empty=0,arrived=0,miss=0,d=0,worst=[]
for(let j=0;j<rounds;j++){
 const from=j%3?spawns[j%6]:loot[Math.floor(random()*loot.length)]
 const p={x:from.x,y:from.y,z:from.z,vy:0}
 let end
 do{end={x:Math.round(random()*224-112),y:0,z:Math.round(random()*182-91)}}while(blocked(end.x,end.z,end.y))
 const route=path(p,end)
 if(!route.length){
  if(distance(p,end)<.56)arrived++
  else{empty++;worst.push({from,end,route:'empty'})}
  continue
 }
 let stall=0
 if(distance(route.at(-1),end)>3)miss++
 let failure=false
 for(let t=0;t<1800;t++){
  while(route.length&&distance(route[0],p)<Number(process.argv[3]||.56))route.shift()
  if(!route.length)break
  let n=route[0],old={...p}
  move(p,{x:n.x-p.x,z:n.z-p.z,run:true},1/30)
  const delta=distance(p,old);d+=delta
  if(delta<.01)stall++;else stall=0
  if(stall>12||t>=1799){
   worst.push({from,end,p,n:[n.x,n.y,n.z]})
   stuck++;break
  }
 }
}
console.log({rounds,stuck,empty,arrived,miss,d})
console.log(JSON.stringify(worst.slice(0,4)))
