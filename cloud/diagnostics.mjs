import {region} from './cloud-info.mjs'
import {accepts,modules,failures,categories,modelPattern,gpuPattern} from './schema.mjs'

function chip(text=''){
 const name=text.replace(/\(R\)|\(TM\)/gi,'').replace(/\s+/g,' ')
 if(/swiftshader|llvmpipe|software adapter|microsoft basic render|lavapipe/i.test(name))return 'Software'
 const parts=name.match(/(?:RTX [2-6]\d{3}(?: Ti| SUPER)?|GTX \d{3,4}(?: Ti)?|RX \d{3,4}(?: XTX| XT)?|Arc [AB]\d{3}|Apple M[1-9](?: Pro| Max| Ultra)?|Adreno \d{3}|Mali-G\d{2,3}|Intel (?:UHD|Iris))\b/i)
 const tag=parts?.[0].replace('SUPER','Super')
 if(tag&&gpuPattern.test(tag))return tag
 return ['NVIDIA','AMD','Intel','Apple','Qualcomm','ARM'].find(x=>name.toLowerCase().includes(x.toLowerCase()))||'Unknown'
}
const limit=(v,max)=>Number.isFinite(v)?Math.round(Math.min(max,Math.max(0,v))):0
const bucket=(n,steps)=>n?steps.find(v=>n<=v)||steps.at(-1):0
function basic(){
 const ua=navigator.userAgent
 return {
  browser:/Edg\//.test(ua)?'Edge':/Firefox/.test(ua)?'Firefox':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other',
  os:/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Other',
  model:/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android|Mobile/.test(ua)?'Mobile':/Macintosh/.test(ua)?'Mac':'Desktop',
  cores:bucket(navigator.hardwareConcurrency,[2,4,8,12,16,24,32]),
  ram:bucket(navigator.deviceMemory,[1,2,4,8,16,32,64]),gpu:'Unknown'
 }
}
function detectGPU(r){
 if(r?.stats.software)return 'Software'
 const backend=r?.renderer?.backend
 const adapter=backend?.device?.adapterInfo||backend?.adapter?.info
 let name=[adapter?.vendor,adapter?.description,adapter?.architecture].filter(Boolean).join(' ')
 if(!r?.stats.gpu){
  const gl=backend?.gl||r?.renderer?.getContext?.(),info=gl?.getExtension('WEBGL_debug_renderer_info')
  if(info)name=gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
 }
 return chip(name||'')
}

export function sample(times,ping,gpuMs,calls){
 const n=times.length
 const sorted=times.slice().sort((a,b)=>a-b)
 const ms=Math.round(times.reduce((s,v)=>s+v,0))
 const slowest=sorted.slice(-Math.ceil(n*.01))
 const low=slowest.length*1000/slowest.reduce((s,v)=>s+v,0)
 return {kind:'perf',frames:n,ms,fps:limit(1000*n/ms,1000),low:limit(low,1000),p95:limit(sorted[Math.ceil(n*.95)-1],30000),
  stalls:limit(sorted.filter(t=>t>50).length,2400),rtt:limit(ping,9999),gpuMs:limit(gpuMs,10000),calls:limit(calls,50000)}
}

const key='f07-diagnostics-v1-'+region
const pending=new Set(),seen=new Set()
let enabled=false,device=null,render,phase='boot',last=0,times=[],elapsed=0,ping=0,previousAudio=0
let latencies=[],loopMax=0,slowMs=0
function network(rtt,loop){
 if(!enabled||!['match','spectate'].includes(phase)||document.hidden)return
 if(rtt>0&&latencies.length<128)latencies.push(rtt)
 if(loop>0)loopMax=Math.max(loopMax,loop)
}
function clear(){last=0;times=[];elapsed=0;ping=0;latencies=[];loopMax=0;slowMs=0}
function metadata(){
 const q=render?.stats
 const h=innerHeight
 const scene=q?{map:q.arenaName||(q.train?'train':q.school?'school':'foundry'),path:q.rescue?'rescue':q.lite?'lite':'full'}:{}
 return {...device,...scene,phase,backend:q?q.gpu?'WebGPU':'WebGL2':'loading',
  quality:['Low','Medium','High','Ultra'][render?.level]||'unknown',
  screen:h<=720?'720p':h<=900?'900p':h<=1080?'1080p':h<=1440?'1440p':h<=2160?'2160p':'larger',
  scale:limit((q?.scale||0)*100,100),auto:!!render?.auto}
}
async function post(event){
 if(!enabled||!device||pending.size>=4)return false
 const data={...metadata(),...event}
 if(!accepts(data))return false
 const controller=new AbortController()
 pending.add(controller)
 const timeout=setTimeout(()=>controller.abort(),6500)
 try{
  const res=await fetch('/api/diagnostics',{method:'POST',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true,signal:controller.signal,redirect:'error'})
  return res.status===204
 }catch{return false}finally{clearTimeout(timeout);pending.delete(controller)}
}
function flush(){
 if(enabled&&times.length&&elapsed>=1000){
  const q=render?.stats,a=latencies.sort((a,b)=>a-b)
  void post({...sample(times,a[Math.floor(a.length/2)]??ping,q?.ms,q?.calls),
   rtt95:limit(a[Math.ceil(a.length*.95)-1]??ping,9999),
   loopMax:limit(loopMax,30000),slowSeconds:limit(slowMs/1000,121)})
 }
 clear()
}
function toggle(on,store=true){
 clear();enabled=on;seen.clear()
 if(store)try{if(on)localStorage.setItem(key,'yes');else localStorage.removeItem(key)}catch{}
 if(!on){
  device=null
  for(const request of pending)request.abort()
 }else{
  const current=device=basic()
  try{current.gpu=detectGPU(render)}catch{}
  try{navigator.userAgentData?.getHighEntropyValues?.(['model']).then(({model})=>{
   if(device===current&&typeof model==='string'&&modelPattern.test(model))device.model=model
  }).catch(()=>{})}catch{}
 }
 for(const input of document.querySelectorAll('[data-allow-diag]'))input.checked=on
 for(const control of document.querySelectorAll('[data-report]'))control.hidden=!on
}
function fault(code,source='other',line=0){
 if(!enabled||seen.size>=16)return
 if(!modules.includes(source))source='other'
 const event={kind:'fault',code:failures.includes(code)?code:'Error',source,line:limit(line,200000)}
 const id=[event.code,source,event.line].join('/')
 if(!seen.has(id)){seen.add(id);void post(event)}
}
function controls(parent,L,manual){
 parent.querySelector('.cloudDiag')?.remove()
 const box=document.createElement('div')
 box.className='cloudDiag'
 const label=document.createElement('label')
 const input=document.createElement('input')
 input.type='checkbox';input.checked=enabled;input.dataset.allowDiag=''
 input.onchange=()=>toggle(input.checked)
 label.append(input,document.createTextNode(L('分享性能与故障数据（可选）','Share diagnostics (optional)')))
 const note=document.createElement('small')
 const area={HK:['中国香港','Hong Kong'],CN:['中国内地','Mainland China'],SG:['新加坡','Singapore'],JP:['日本','Japan'],US:['美国','USA'],EU:['欧盟','EU'],TEST:['本机测试','Local test']}[region]
 note.textContent=L('帧率、延迟、地图、系统与浏览器、机型与显卡、画质和错误代码。存至'+area[0]+'游戏服，保留 7 天。可在 F1 关闭，不影响联机。',
 'FPS, latency, map, OS, browser, hardware, quality and error codes. Stored on the '+area[1]+' server for 7 days. Opt out in F1 anytime.')
 box.append(label,note)
 if(manual){
  const form=document.createElement('div')
  form.dataset.report='';form.hidden=!enabled
  const select=document.createElement('select')
  select.setAttribute('aria-label',L('问题类型','Problem category'))
  const names=L(['卡顿','声音中断','画面异常','操作异常','碰撞异常','连接异常','背包异常','其他'],['Stutter','Audio','Graphics','Controls','Collision','Network','Inventory','Other'])
  categories.forEach((v,i)=>select.add(new Option(names[i],v)))
  const send=document.createElement('button');send.type='button';send.textContent=L('反馈问题','Report issue')
  send.onclick=async()=>{
   send.disabled=true
   const ok=await post({kind:'player',code:select.value})
   send.textContent=ok?L('已收到','Received'):L('未发送','Not sent')
   setTimeout(()=>{send.disabled=false;send.textContent=L('反馈问题','Report issue')},2500)
  }
  form.append(select,send);box.append(form)
 }
 parent.append(box)
}
function frame(now,live,r,latency,watch){
 if(!enabled)return
 const next=live?watch?'spectate':'match':'menu'
 if(phase!==next){flush();phase=next}
 if(!live)return
 const dt=now-last
 if(last&&dt>0&&dt<30000){times.push(dt);elapsed+=dt;if(dt>50)slowMs+=dt}
 last=now
 ping=latency
 if(elapsed>=30000||times.length>=30000)flush()
}
function renderer(r){
 render=r;phase='menu'
 if(enabled)try{device.gpu=detectGPU(r)}catch{}
 r.renderer?.backend?.device?.lost?.then(info=>{if(info.reason!=='destroyed')fault('device-lost','render')}).catch(()=>{})
 document.getElementById('world')?.addEventListener('webglcontextlost',()=>fault('context-lost','render'))
}
export function install(){
 try{if(localStorage.getItem(key)==='yes')toggle(true,false)}catch{}
 window.addEventListener('storage',e=>{if(!e.key||e.key===key)toggle(e.key===key&&e.newValue==='yes',false)})
 addEventListener('error',e=>{
  if(!enabled)return
  if(e.target!==window){fault('asset','assets');return}
  const source=String(e.filename||'').split('/').pop().split('.')[0]
  fault(e.error?.name,source,e.lineno)
 },true)
 addEventListener('unhandledrejection',()=>fault('rejection'))
 addEventListener('pagehide',flush)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else clear()})
 setInterval(async()=>{
  if(!enabled||!window.ready||document.hidden)return
  try{
   const sound=(await import('./sound.mjs')).diagnostics?.()
   if(sound?.failed?.length)fault('audio-load','sound')
   if(sound?.interruptions>previousAudio)fault('audio-stopped','sound')
   previousAudio=sound?.interruptions||0
  }catch{}
 },15000)
 window.f07Diagnostics={fault,controls,frame,renderer,network}
}
