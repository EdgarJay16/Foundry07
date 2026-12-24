// node --expose-gc tools/route-profile.mjs
import {spawns,loot,rng} from '../public/world.mjs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const baseline=process.argv.includes('--baseline')
const prev=new URL('../review/polish/tmp/nav-before.mjs',import.meta.url)
const pathToModule=baseline?prev:new URL('../navigation.mjs',import.meta.url)
const bytes=()=>{global.gc?.();let m=process.memoryUsage();return m.heapUsed+m.arrayBuffers}
const before=bytes(),t=performance.now()
const {path}=await import(pathToModule)
const warm=performance.now()-t,mem=bytes()-before
const hash=createHash('sha256'),rand=rng(703)
const sample=()=>({x:rand()*300-150,y:rand()<.65?0:rand()*24-4,z:rand()*200-100})
let lengths=0,empty=0,times=[]
for(let j=0;j<loot.length+512;j++){
 const from=j<loot.length?spawns[Number(loot[j].x>0)*5]:sample()
 const to=j<loot.length?loot[j]:sample()
 const begin=performance.now(),list=path(from,to)
 times.push(performance.now()-begin)
 lengths+=list.length
 if(!list.length)empty++
 hash.update(JSON.stringify(list.map(({x,y,z})=>[x,y,z])))
}
times.sort((a,b)=>a-b)
const total=times.reduce((a,b)=>a+b)
const report={baseline,count:times.length,lengths,empty,digest:hash.digest('hex'),warmMs:+warm.toFixed(2),MiB:+(mem/1048576).toFixed(2),p50:+times[500].toFixed(3),p95:+times[950].toFixed(3),p99:+times[990].toFixed(3),sumMs:Math.round(total)}
console.log(JSON.stringify(report))
assert(!process.argv[2]?.startsWith('sha=')||report.digest===process.argv[2].slice(4))
