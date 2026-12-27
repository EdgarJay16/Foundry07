import {expedition,train} from './public/arena.mjs'
import {blocked,floor,contacts,roadY,halfWidth,halfDepth,stairs} from './public/world.mjs'

// Consecutive indices in a cell represent distinct walkable elevations.
// Both the room referee and the portable host use this compact, immutable
// adjacency list. No scene objects are kept alive by waypoints.
const width=2*halfWidth-1,depth=2*halfDepth-1
const offsets=[[1,0],[0,1],[1,1],[1,-1]],steps=[.25,.5,.75]
let cells,X,Y,Z,first,edge,group,order,bounds
let stamp=0,visited,parents,costs
const cell=(x,z)=>(x+halfWidth-1)+(z+halfDepth-1)*width
export function warmNavigation(){
 if(cells)return
 cells=new Uint32Array(width*depth+1)
 const heights=[],surfaces=new Set()
 let laneX
 const surface=b=>{
  if(b.hi>=19||b.tag==='rail')return
  // The broadphase reaches beyond the nominal tread width. A node there
  // would encourage a sprinting pawn to step off the side on descent.
  if(expedition&&b.tag==='step'&&Math.abs(laneX-b.x)>b.w/2-.52)return
  surfaces.add(b.hi)
 }
 for(let z=1-halfDepth;z<halfDepth;z++)for(let x=1-halfWidth;x<halfWidth;x++){
  laneX=x;surfaces.clear();surfaces.add(roadY(x,z))
  contacts(x,z,.22,surface)
  for(const y of surfaces){
   if(train&&(y<0||y>3.21))continue
   if(!blocked(x,z,y,.47)&&floor(x,z,y)<=y+.32)heights.push(y)
  }
  cells[cell(x,z)+1]=heights.length
 }
 const N=heights.length
 X=new Int16Array(N);Y=Float64Array.from(heights);Z=new Int16Array(N)
 for(let c=0;c<width*depth;c++)for(let n=cells[c];n<cells[c+1];n++){
  X[n]=c%width+1-halfWidth;Z[n]=Math.floor(c/width)+1-halfDepth
 }
 first=new Uint32Array(N+1)
 let arcs=new Uint32Array(N*8),tail=0
 for(let n=0;n<N;n++)for(const [dx,dz] of offsets){
  if(X[n]+dx>=halfWidth||Math.abs(Z[n]+dz)>=halfDepth)continue
  const c=cell(X[n]+dx,Z[n]+dz)
  for(let m=cells[c];m<cells[c+1];m++){
   const dy=Y[m]-Y[n]
   if(Math.abs(dy)>.83)continue
   // At a train hatch a diagonal can interpolate through empty space over
   // the upper step. The capsule would hit the lip before its next rise.
   // Align to a run before climbing and leave it only on a level landing.
   if(train&&dx&&(Y[n]>0&&Y[n]<3.2||Y[m]>0&&Y[m]<3.2))continue
   let ok=true
   for(const f of steps){
    const x=X[n]+dx*f,y=Y[n]+dy*f,z=Z[n]+dz*f
    if(blocked(x,z,y,.42)||Math.abs(floor(x,z,y)-y)>.37){ok=false;break}
   }
   if(!ok)continue
   if(tail+2>arcs.length){const more=new Uint32Array(arcs.length*2);more.set(arcs);arcs=more}
   arcs[tail++]=n;arcs[tail++]=m
   first[n+1]++;first[m+1]++
  }
 }
 for(let i=1;i<=N;i++)first[i]+=first[i-1]
 const cursor=first.slice()
 edge=new Uint32Array(tail)
 for(let i=0;i<tail;i+=2){
  const a=arcs[i],b=arcs[i+1]
  edge[cursor[a]++]=b;edge[cursor[b]++]=a
 }
 // Also store BFS order, so an inaccessible destination can be projected
 // onto the nearest point of a single reachable component in one pass.
 group=new Uint32Array(N);order=new Uint32Array(N);bounds=[0]
 let count=0
 for(let root=0;root<N;root++){
  if(group[root]||first[root]===first[root+1])continue
  const id=bounds.length
  group[root]=id;order[count++]=root
  for(let k=bounds[id-1];k<count;k++){
   const n=order[k]
   for(let i=first[n];i<first[n+1];i++){
    const v=edge[i]
    if(!group[v]){group[v]=id;order[count++]=v}
   }
  }
  bounds.push(count)
 }
 visited=new Uint32Array(N)
 parents=new Int32Array(N)
 costs=new Float64Array(N)
}
if(typeof document==='undefined')warmNavigation()

function near(p,area=0){
 const ax=Math.round(p.x),az=Math.round(p.z)
 let best=-1,d=Infinity
 for(let r=0;r<9;r++){
  for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
   if(Math.abs(x)<r&&Math.abs(z)<r)continue
   if(Math.abs(ax+x)>=halfWidth||Math.abs(az+z)>=halfDepth)continue
   const c=cell(ax+x,az+z)
   for(let n=cells[c];n<cells[c+1];n++){
    if(!group[n]||area&&group[n]!==area)continue
    const q=Math.hypot(X[n]-p.x,Y[n]-p.y,Z[n]-p.z)
    if(q<d){d=q;best=n}
   }
  }
  if(d<=r+.5)break
 }
 if(best===-1&&area)for(let i=bounds[area-1];i<bounds[area];i++){
  const n=order[i],q=Math.hypot(X[n]-p.x,Y[n]-p.y,Z[n]-p.z)
  if(q<d){d=q;best=n}
 }
 return best
}
const length=(n,m)=>Math.hypot(X[n]-X[m],Y[n]-Y[m],Z[n]-Z[m])
// A* is synchronous. Reuse its priority queue across bots without allocating
// a JS object per expanded node. Duplicate entries retain their original cost.
let heaps=new Uint32Array(512),scores=new Float64Array(512),pending=new Float64Array(512)
const extend=b=>{const a=new b.constructor(b.length*2);a.set(b);return a}
function moveEntry(i,j){heaps[i]=heaps[j];scores[i]=scores[j];pending[i]=pending[j]}
export function path(a,b){
 if(!cells)warmNavigation()
 const start=near(a)
 if(start<0)return []
 const end=near(b,group[start])
 if(end===start||end<0)return []
 let size=0
 function push(n){
  if(size===heaps.length){heaps=extend(heaps);pending=extend(pending);scores=extend(scores)}
  const score=costs[n]+length(n,end)*1.11
  let i=size++
  while(i){
   const p=(i-1)>>1
   if(scores[p]<=score)break
   moveEntry(i,p);i=p
  }
  heaps[i]=n;scores[i]=score;pending[i]=costs[n]
 }
 if(++stamp>=4294967295){visited.fill(0);stamp=1}
 parents[start]=-1;costs[start]=0;visited[start]=stamp;push(start)
 while(size){
  const curr=heaps[0],queued=pending[0]
  size--
  let i=0
  while(2*i+1<size){
   let child=2*i+1
   if(child+1<size&&scores[child+1]<scores[child])child++
   if(scores[size]<=scores[child])break
   moveEntry(i,child);i=child
  }
  if(size)moveEntry(i,size)
  if(queued!==costs[curr])continue
  if(curr===end)break
  for(let j=first[curr];j<first[curr+1];j++){
   const n=edge[j],cost=queued+length(curr,n)
   if(visited[n]===stamp&&costs[n]<=cost)continue
   visited[n]=stamp;parents[n]=curr;costs[n]=cost;push(n)
  }
 }
 const route=[]
 for(let n=end;n!==start&&n>=0;n=parents[n])route.push({x:X[n],y:Y[n],z:Z[n]})
 // The metre grid puts its only stair node just 12 cm from a lip.
 // Guide capsules down the tread centreline to leave braking room.
 if(train)for(const p of route){
  if(Math.abs(p.x)!==1)continue
  for(const stair of stairs){
   const d=(p.z-stair.z)*stair.dir
   if(Math.sign(p.x)===Math.sign(stair.x)&&d>=-.4&&d<6.05){
    p.x=stair.x;break
   }
  }
 }
 return route.reverse()
}
