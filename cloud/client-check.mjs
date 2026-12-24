// Deterministic client-only tests. No traffic leaves this process.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {accepts} from './schema.mjs'
registerHooks({resolve(spec,context,next){
 if(spec==='./cloud-info.mjs')return {url:'data:text/javascript,export const region="TEST"',shortCircuit:true}
 return next(spec,context)
}})
const {install,sample}=await import('./diagnostics.mjs')
const target=new EventTarget(),uploads=[],inputLog=[]
let reads=0
const fake=()=>({children:[],dataset:{},append(...a){this.children.push(...a)},querySelector(){return null},add(){}})
const document=Object.assign(new EventTarget(),{hidden:false,querySelectorAll(){return []},createElement:fake,createTextNode:txt=>txt,getElementById(){return null}})
const values=new Map()
Object.assign(globalThis,{window:target,innerHeight:1080,innerWidth:1920,document,
 localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},
 addEventListener:target.addEventListener.bind(target),setInterval:()=>0,
 fetch:async(path,opt)=>{inputLog.push([path,opt.referrerPolicy,opt.credentials]);uploads.push(JSON.parse(opt.body));return {status:204}}})
Object.defineProperty(globalThis,'navigator',{value:{get userAgent(){reads++;return 'Windows NT 10.0 Chrome/141'},
 userAgentData:{getHighEntropyValues:async()=>({model:'a user serial number'})},hardwareConcurrency:16,deviceMemory:8}})
install()
const report=window.f07Diagnostics
const r={renderer:{backend:{device:{adapterInfo:{vendor:'nvidia',description:'NVIDIA GeForce RTX 4060 Laptop GPU'}}}},stats:{gpu:true,scale:1,calls:510,ms:12},level:2,auto:true}
report.renderer(r)
const panel=fake()
report.controls(panel,x=>x,false)
const box=panel.children[0].children[0].children[0]
const frames=(base,n)=>{for(let i=0;i<n;i++)report.frame(base+i*1000/60,true,r,42,false)}
frames(100,2000);report.fault('asset')
assert.equal(reads,0);assert.equal(uploads.length,0)
box.checked=true;box.onchange()
await Promise.resolve()
frames(36000,2)
for(const ms of [46,37,42,326,44])report.network(ms,24)
frames(36033.333,1818)
assert.deepEqual([uploads[0].map,uploads[0].path,uploads[0].rtt,uploads[0].rtt95,uploads[0].loopMax],['foundry','full',44,326,24])
assert(!accepts({...uploads[0],map:'arbitrary'}))
assert.equal(uploads[0].fps,60);assert.equal(uploads[0].low,60);assert.equal(uploads[0].p95,17)
assert.equal(uploads[0].gpu,'RTX 4060');assert.equal(uploads[0].model,'Desktop')
report.frame(70000,false,r,0,false)
r.stats.school=true;r.stats.rescue=true
report.fault('TypeError','render',42);report.fault('TypeError','render',42)
assert.deepEqual([uploads[1].map,uploads[1].path],['school','rescue'])
assert(!accepts({...uploads[1],path:'not-a-render-mode'}))
const {map,path,...legacy}=uploads[1]
assert(accepts(legacy))
assert(!accepts({...legacy,map}))
assert(!accepts({...uploads[1],user:'not allowed'}))
assert.equal(uploads.length,2)
target.dispatchEvent(Object.assign(new Event('error'),{error:new Error('secret'),filename:'https://private.example/game.mjs?secret',lineno:59}))
assert.equal(uploads[2].source,'game')
frames(73000,100)
document.hidden=true;document.dispatchEvent(new Event('visibilitychange'))
assert.equal(uploads[3].fps,60)
assert(!JSON.stringify(uploads).match(/serial|secret|private|example|https|Chrome\/141/))
for(const row of uploads)assert(accepts(row))
for(const req of inputLog)assert.deepEqual(req,['/api/diagnostics','no-referrer','omit'])
box.checked=false;box.onchange()
frames(78000,2000);report.fault('audio-load')
assert.equal(uploads.length,4);assert.equal(values.size,0)
const heavy=sample([...Array(99).fill(16),100],0,0,0)
assert.equal(heavy.stalls,1);assert.equal(heavy.low,10)
console.log('PASS default off, opt-in, model allowlist, 60 FPS and 1% Low, slow frames, error sanitization, duplicate suppression, hidden, opt-out')
