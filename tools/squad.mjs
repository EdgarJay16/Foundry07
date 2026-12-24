// Offline deterministic simulation of the same 30 Hz room tick, without binding
// a socket or advancing a real client. The main build has no training entrypoint.
import {registerHooks} from 'node:module'
import {readFileSync,openSync,readSync,closeSync,fstatSync} from 'node:fs'
import {resolve,basename} from 'node:path'
import assert from 'node:assert/strict'
import {rng,distance,guns,blocked} from '../public/world.mjs'
const file=new URL('../server.mjs',import.meta.url)
// The optional file test exercises the actual embedded tick and its
// dependencies. Only the surrounding I/O and the random seed are replaced.
let packed
if(process.argv.includes('--packed')){
 const fd=openSync(resolve('..',basename(process.cwd())+'.html'),'r'),tail=Buffer.alloc(4200000)
 readSync(fd,tail,0,tail.length,fstatSync(fd).size-tail.length);closeSync(fd)
 packed=JSON.parse(tail.toString().split('id="source">')[1].split('</script>')[0])
}
const server=packed?packed['portable-core.mjs']:readFileSync(file,'utf8')
const imports=server.split('\n').filter(s=>s.startsWith('import ')&&(s.includes('./public/')||s.includes('./navigation')||s.includes('f07/'))).join('\n')
registerHooks({
 resolve(name,ctx,next){
  if(packed&&name.startsWith('f07/'))return {shortCircuit:true,url:'embedded:'+name.slice(4)}
  return next(name,ctx)
 },
 load(url,context,next){
 if(url.startsWith('embedded:'))return {shortCircuit:true,format:'module',source:packed[url.slice(9)]}
 if(url!==file.href)return next(url,context)
 return {shortCircuit:true,format:'module',source:imports+
  '\nconst dt=1/30,settle=()=>{},beginSeries=()=>{},recordDeath=()=>{},recordActivity=()=>{},randomBytes=n=>({toString:()=>Math.floor(Math.random()*4294967296).toString(16)})\n'+
  server.slice(server.indexOf('const num='),server.indexOf('io.on(\'connection\''))+'\nexport {start,tick,lobby}'}
}})
const {start,tick,lobby}=await import(file.href)
const totals=[]
const entry=process.argv[4]||'ground'
assert(['ground','air','mixed'].includes(entry))
for(let i=0;i<+(process.argv[2]||6);i++){
 Math.random=rng(1983746+(Number(process.argv[3])||0)+i*547)
 const r={players:[]}
 lobby(r)
 // Exercise the normal fill rule with one or two initial computer seats.
 if(entry!=='ground')r.players.push({id:0,name:'A',bot:true,air:true})
 if(entry==='mixed')r.players.push({id:1,name:'B',bot:true,air:false})
 start(r)
 const airSeats=r.players.filter(p=>p.drop).map(p=>p.id)
 assert.equal(airSeats.length,{ground:0,air:6,mixed:3}[entry])
 const first=[],wield=new Set(),kits=new Set(),looted=new Set(),armed=new Set()
 let blocks=0,worst=0,stuck=[],loc,firstConflict,invalid=0
 const landed=[],positions=[]
 const at=performance.now()
 for(let j=0;j<13000&&r.phase==='play';j++){
  tick(r)
  if(r.time<0)continue
  for(const p of r.players){
   if(!p.hp||p.drop)continue
   if(landed[p.id]===undefined){
    landed[p.id]=r.time;positions[p.id]=[p.x,p.y,p.z].map(n=>+n.toFixed(2))
   }
   if(Number(process.argv[5])===p.id&&j%60===0&&first[p.id]===undefined){
    console.error(Math.round(r.time),[p.x,p.y,p.z].map(n=>+n.toFixed(2)),p.hp,p.route.length,p.route.at(-1))
   }
   if(p.weapon!==3){first[p.id]??=r.time;wield.add(p.weapon)}
   if(p.mods.some(Boolean))kits.add(p.id)
   if(p.armor)armed.add(p.id)
   if(p.bag.length)looted.add(p.id)
   if(p.shot)firstConflict??=r.time
   const stuckNow=Math.hypot(p.input.x,p.input.z)>.55&&p.speed<.03&&!p.heal&&!p.focus
   stuck[p.id]=stuckNow?(stuck[p.id]||0)+1:0
   if(stuck[p.id]>worst){worst=stuck[p.id];loc=[p.id,p.x,p.y,p.z].map(x=>+x.toFixed(2))}
   if(stuck[p.id]===90)blocks++
   if(stuck[p.id]===18&&process.argv.includes('--inspect'))console.error('blocked',r.time,p.id,p.x,p.z,p.route.slice(0,3),p.input.x,p.input.z,p.route.at(-1))
   if(j%60===0&&blocked(p.x,p.z,p.y,.32,1.28))invalid++
  }
 }
 const sum=k=>r.players.reduce((v,p)=>v+p[k],0)
 assert(r.phase==='end'&&r.feed.length===5&&r.players.filter(p=>p.hp).length===1)
 const a={entry,packed:!!packed,airSeats,positions,winner:r.winner,landed:landed.map(t=>+t.toFixed(1)),seed:r.seed,seconds:Math.round(r.time),first:first.map(x=>+x.toFixed(1)),contact:Math.round(firstConflict),guns:[...wield],mods:kits.size,armored:armed.size,looters:looted.size,
  kills:r.feed.filter(e=>e.source!=null).length,shots:sum('shot'),hits:sum('hits'),items:sum('nGrab'),blocks,worst:+(worst/30).toFixed(2),loc,invalid,ms:Math.round(performance.now()-at)}
 console.log(JSON.stringify(a));totals.push(a)
}
const mean=Object.fromEntries(['seconds','contact','mods','armored','looters','kills','shots','hits','items','blocks','worst','invalid','ms'].map(k=>[k,+(totals.reduce((a,c)=>a+c[k],0)/totals.length).toFixed(2)]))
console.log(JSON.stringify({games:totals.length,mean}))
