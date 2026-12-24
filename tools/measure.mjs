import {blocked,trace} from '../public/world.mjs'
let long=0,count=0,max=0
for(let x=-117;x<120;x+=5)for(let z=-97;z<100;z+=5){
 if(blocked(x,z,0))continue
 for(let i=0;i<24;i++){
  let distance=trace(x,1.57,z,Math.sin(i*Math.PI/24),0,Math.cos(i*Math.PI/24),300)
  count++
  max=Math.max(max,distance)
  if(distance>90)long++
 }
}
console.log({tested:count,over90:long,max})
