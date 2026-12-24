// Measure firing lanes at normal head heights and propose locations for service cabinets.
// Does not alter the game. Review selected cabinets against real traversals and loot.
import {blocked,trace,floor,eyeHeight,spawns,loot,contacts,halfWidth,halfDepth,rng} from '../public/world.mjs'
const rays=[],bays=[],choices=[]
const data=[[-147,-97,5,24,1.57],[-148,-98,3,44,1.57],[-147,-97,3,36,1.17],[-147,-95,4,52,1.7],[-115,-95,4,52,1.7]]
if(process.argv.includes('--dense'))data.push([-149.25,-98.4,3.5,80,1.5],[-148,-97.75,3,72,1.23])
let total=0,longest=0,excess=0
for(const [x0,z0,step,n,h] of data){
 const dirs=Array.from({length:n},(_,i)=>[Math.sin(i*Math.PI/n),Math.cos(i*Math.PI/n)])
 for(let x=x0;x<halfWidth;x+=step)for(let z=z0;z<halfDepth;z+=step){
  if(blocked(x,z,0))continue
  for(const [dx,dz] of dirs){
   const d=trace(x,h,z,dx,0,dz,365)
   total++;longest=Math.max(longest,d)
   if(d<=90)continue
   excess++
   // Every subsegment of a very long rail or wall has to be broken too.
   if(d<=142||process.argv.includes('--report'))rays.push({x,z,dx,dz,d})
   else{
    const n=Math.ceil((d-90)/15)
    for(let j=0;j<=n;j++){
     const start=(d-90)*j/n
     rays.push({x:x+dx*start,z:z+dz*start,dx,dz,d:90})
    }
   }
  }
 }
}
console.log({total,excess,longest})
if(process.argv.includes('--sample')){
 const rand=rng(Number(process.argv[process.argv.indexOf('--sample')+1])||88790),audit=[]
 const batches=process.argv.includes('--batches')?Number(process.argv[process.argv.indexOf('--batches')+1]):1
 if(!Number.isInteger(batches)||batches<1||batches>50)throw Error('--batches expects 1 to 50 million samples')
 let checked=0,furthest=0
 for(let i=0;i<1000000*batches;i++){
  const x=(rand()-.5)*297,z=(rand()-.5)*197,h=1.14+.55*rand(),theta=rand()*2*Math.PI
  if(blocked(x,z,0))continue
  checked++
  const dx=Math.sin(theta),dz=Math.cos(theta),d=trace(x,h,z,dx,0,dz,365)
  furthest=Math.max(furthest,d)
  if(d>90)audit.push([x,z,h,dx,dz,d].map(n=>+n.toFixed(5)))
 }
 audit.sort((a,b)=>b[5]-a[5])
 console.log({checked,overshoot:audit.length,longest:+furthest.toFixed(5)})
 if(process.argv.includes('--pairs')){
  // Re-test the unoccluded samples at actual eye heights. A point in midair
  // above the pipe trench or inside a waist-high crate is not a firing position.
  const pairs=[]
  for(const [x,z,,ux,uz,d] of audit){
   const norm=Math.hypot(ux,uz),dx=ux/norm,dz=uz/norm
   const clear=(ax,az,bx,bz,len,h)=>trace(ax,h,az,dx,0,dz,len)>=len&&trace(bx,h,bz,-dx,0,-dz,len)>=len
   const supported=(ax,az)=>Math.abs(floor(ax,az,0))<.01&&!blocked(ax,az,0)
   if(!supported(x,z))continue
   for(let n=Math.floor(d*10);n>900;n--){
    const len=n/10,bx=x+dx*len,bz=z+dz*len
    if(!supported(bx,bz))continue
    const crouch=[0,1].find(c=>clear(x,z,bx,bz,len,eyeHeight({crouch:c})))
    if(crouch===undefined)continue
    const wide=[-.15,.15].every(s=>clear(x+s*dz,z-s*dx,bx+s*dz,bz-s*dx,len,eyeHeight({crouch})))
    pairs.push({x,z,bx:+bx.toFixed(3),bz:+bz.toFixed(3),crouch,len,wide})
    break
   }
  }
  pairs.sort((a,b)=>b.len-a.len)
  console.log(JSON.stringify({pairs:pairs.length,wide:pairs.filter(p=>p.wide).length,maximum:pairs[0]?.len||0,examples:pairs.slice(0,5),widePairs:pairs.filter(p=>p.wide)}))
 }
 if(process.argv.includes('--report'))console.log(JSON.stringify(audit))
 else for(const [x,z,h,dx,dz,d] of audit)rays.push({x,z,dx,dz,d})
}
if(!rays.length||process.argv.includes('--report'))process.exit(0)
const fixed=[...loot,...spawns].filter(o=>o.y<=2&&o.y>=-.5)
const free=(x,z,w,b,margin)=>{
 if(Math.abs(x)+w>148||Math.abs(z)+b>98||Math.abs(x-38)<w+3.72&&Math.abs(z)<57+b||
  Math.abs(z-54)<b+1.45||Math.abs(z-65)<b+1.45||
  Math.abs(z)<27+b&&Math.abs(z)>22-b&&[-42,-18,6,30,54].some(g=>Math.abs(g-x)<5+w))return false
 if(fixed.some(q=>Math.abs(x-q.x)<w+1.42&&Math.abs(z-q.z)<b+1.42))return false
 let blocked=false
 contacts(x,z,Math.max(w,b)+margin,q=>{
  if(q.lo>2.32||q.hi<.05)return
  if(Math.abs(x-q.x)<w+q.w/2+margin&&Math.abs(z-q.z)<b+q.d/2+margin)blocked=true
 })
 return !blocked
}
const hit=(c,r)=>{
 const a=(c.x-r.x)/(r.dx||1e-10),b=(c.z-r.z)/(r.dz||1e-10)
 const da=c.w/Math.abs(r.dx||1e-10),db=c.b/Math.abs(r.dz||1e-10)
 const begin=Math.max(0,a-da,b-db),end=Math.min(r.d,a+da,b+db)
 if(end-begin<.1||begin>=89.2||end<r.d-89.2)return 0
 return Math.min(1,(end-begin)*1.7)*.35+.48+.17*(1-Math.abs((begin+end)/r.d-1))
}
for(let x=-147;x<=147;x+=.5)for(let z=-97;z<=97;z+=.5){
 if(!free(x,z,.23,.23,1.34))continue
 for(const span of [1.24,-1.24,2.54,-2.54,4.11,-4.11,2.3]){
  const depth=span===2.3?2.3:Math.abs(span)>4?.42:Math.abs(span)<2?.68:.46
  const w=(span>0?span:depth)*.5,b=(span>0?depth:-span)*.5
  if(!free(x,z,w,b,Math.abs(span)>4?1.85:1.34))continue
  const cell={x,z,span,w,b,near:[]}
  for(const r of rays){
   const v=hit(cell,r)
   if(v)cell.near.push({r,v})
  }
  if(cell.near.length)bays.push(cell)
 }
}
console.log(bays.length,'open positions')
for(let i=0;i<80;i++){
 let best=0,t
 for(const c of bays){
  let score=0
  for(const {r,v} of c.near)if(!r.done)score+=v
  if(!score)continue
  // Prefer substantial barriers in exposed lanes, movable equipment
  // in the yard and compact switchgear for individual narrow gaps.
  const bulk=score>3.5?1.15:.9,pallet=c.z>30||score>6?1.095:.916
  score=score/(1+Math.abs(c.span)*.028)*(c.span===2.3?pallet:Math.abs(c.span)>4?bulk:1)
  if(score<=best||choices.some(p=>Math.abs(c.x-p.x)<c.w+p.w+3&&Math.abs(c.z-p.z)<c.b+p.b+3))continue
  best=score;t=c
 }
 if(!t)break
 for(const {r} of t.near)r.done=true
 choices.push(t)
}
const uncovered=rays.filter(r=>!r.done)
console.log('remaining',uncovered.length,'positions',choices.length)
console.log(JSON.stringify(choices.map(({x,z,span})=>[x,z,span])))
console.log(uncovered.slice(0,5))
