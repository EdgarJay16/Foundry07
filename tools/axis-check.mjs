import {trace,blocked,halfWidth,halfDepth,contacts,loot,spawns} from '../public/world.mjs'
const points=[...loot.filter(l=>l.y===0),...spawns]
for(const u of [0,1]){
 const width=u?halfDepth:halfWidth,extent=u?halfWidth:halfDepth
 const t=(x,z)=>u?[z,x]:[x,z]
 const rows=[]
 for(let z=-extent+.75;z<=extent-.75;z+=.25){
  let longest=90,x0
  for(let x=-width+1;x<width-89;x+=1){
   const [a,b]=t(x,z)
   if(blocked(a,b,0))continue
   const d=trace(a,1.54,b,1-u,0,u,365)
   if(d>longest){longest=d;x0=x}
   x+=Math.floor(d)
  }
  if(x0==null)continue
  let last=rows.at(-1)
  if(last?.z1===z-.25&&Math.abs(last.x-x0)<48){
   last.z1=z
   if(longest>last.d){last.d=longest;last.x=x0}
  }else rows.push({z0:z,z1:z,x:x0,d:longest})
 }
 rows.sort((a,b)=>b.d-a.d)
 console.log('axis',u,'lanes',rows.length)
 for(const lane of rows.slice(0,28)){
  const {x,z0,z1,d}=lane
  const wall=z1>=extent-3||z0<=3-extent
  const span=wall?3.6:z1-z0<1.45?2.54:4.16
  const z=wall?Math.sign(z0)*(extent-.2-span/2):(z0+z1)/2
  const options=[]
  for(let p=-width+1;p<=width-1;p++){
   const [a,b]=t(p,z),[w,h]=t(.26,span/2)
   if(points.some(q=>Math.abs(q.x-a)<w+1.35&&Math.abs(q.z-b)<h+1.35))continue
   if(Math.abs(a-38)<3.8+w&&Math.abs(b)<56+h&&Math.abs(b)>47-h)continue
   let free=true
   contacts(a,b,span/2+1.35,q=>{
    if(wall&&q.tag==='perimeter'||q.lo>2.3||q.hi<.1) return
    if(Math.abs(q.x-a)<w+q.w/2+1.25&&Math.abs(q.z-b)<h+q.d/2+1.25)free=false
   })
   if(free)options.push(p)
  }
  let picks=[],pos=x,k=0
  while(pos+86<x+d&&k++<8){
   const p=options.filter(p=>p>pos+12&&p<pos+85).at(-1)
   if(p==null)break
   picks.push(p);pos=p
  }
  console.log([z0,z1,x,Math.round(d),z,span,picks,x+d-pos>90?'!':''].join(' '))
 }
}
