// Only for local QA workers. Do not touch the user's browser, profile or system settings.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {tmp:root}=require('./devcache.cjs')
const system=process.platform==='win32'?process.env.SystemDrive+'\\':'/'
const gb=2**30
const available=()=>{const d=fs.statfsSync(system);return {disk:d.bavail*d.bsize/gb,ram:os.freemem()/gb}}
function format({disk,ram}){return 'free system disk '+disk.toFixed(2)+' GiB, free RAM '+ram.toFixed(2)+' GiB'}
// Windows balances unused RAM and the system commit limit separately. A
// shortfall in the latter can grow a dynamic pagefile even while RAM is free.
const name=path.basename(process.argv[1])
const tiny=['transport.cjs','panel.cjs','listen.cjs'].includes(name)
const guarded=tiny&&!!process.env.F07_PY
const effects=name==='ballistics.cjs'
const solo=['night.cjs','party.cjs','ballistics.cjs'].includes(name)&&process.platform==='win32'&&path.parse(root).root.toLowerCase()!==system.toLowerCase()&&!!process.env.F07_PY
const initial=available()
// Off-screen DOM and data channels can run without loading Three, models,
// sounds or GPU buffers. When the pagefile is still large, require *more*
// commit and RAM, host all I/O on the secondary drive, and stop on 50 MiB
// disk drift. The render tests do not use this profile.
const isolated=guarded&&initial.disk<4.6&&['panel.cjs','transport.cjs'].includes(name)&&
 process.platform==='win32'&&path.parse(root).root.toLowerCase()!==system.toLowerCase()
// The isolated 720p worker uses one headless instance, no persistent profile,
// and E: for all temporary files. Stop on actual commit or disk pressure.
const compact=solo&&name==='night.cjs'&&!process.argv.includes('--hd')
// Timed visual checks can be frame limited to leave the desktop GPU idle
// between frames. The visual-only worker can skip decoding the sound banks.
// Never report this mode as a throughput benchmark.
const paced=compact&&process.argv.includes('--paced')
const visuals=paced&&process.argv.includes('--silent')
const floor=compact?3.35:effects&&solo?4:5.8
const reserve=compact?1.42:2.1
function commitFree(){
 if(process.platform!=='win32')return Infinity
 if(process.env.F07_PY){
  const read=require('node:child_process').spawnSync(process.env.F07_PY,[path.join(__dirname,'reserve.py')],{encoding:'utf8',windowsHide:true,timeout:3000})
  return read.status===0?JSON.parse(read.stdout).commit:0
 }
 const query=require('node:child_process').spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'],{windowsHide:true,encoding:'utf8',timeout:8000})
 return query.status===0?Number(query.stdout)/1048576:0
}
const headroom=commitFree(),multi=['company.cjs','portable.cjs'].includes(path.basename(process.argv[1]))
// One constrained viewport with a process-external Windows commit monitor.
// No parallel GPU windows, default user profile, shader disk cache or recordings.
if(name==='party.cjs'&&(headroom<7.2||initial.ram<7.1))throw Error('Direct room reserve low')
// A keyboard check mounts only the local UI and the offline referee. One
// headless tab, 96 MiB renderer heap, no network, GPU, audio or model data.
// Require a bounded Node heap and the live Windows watchdog for this mode.
const shieldOnly=isolated&&name==='panel.cjs'&&process.argv.includes('--file-controls')&&process.argv.includes('--shield')&&
 require('node:v8').getHeapStatistics().heap_size_limit<144*1024**2
const requiredCommit=shieldOnly?3.05:visuals?6.5:paced?8.1:isolated?4.85:tiny?2:multi?13:solo?floor:7
const requiredRam=shieldOnly?4.1:visuals?4.65:paced?6.1:isolated?3.6:tiny?3:multi?13:solo?5.8:8.5
const requiredDisk=isolated||paced?2.85:tiny&&guarded?4.6:tiny?8:solo?5.2:12
if(initial.disk<requiredDisk||initial.ram<requiredRam||headroom<requiredCommit)throw Error('Paused QA before launch: '+format(initial)+', commit available '+headroom.toFixed(2)+' GiB')
const browsers=new Set()
let stopping=false,lowest={...initial},timer
let budgetWatch,latest
function check(){
 const now=available()
 lowest.disk=Math.min(lowest.disk,now.disk);lowest.ram=Math.min(lowest.ram,now.ram)
 const diskFloor=isolated||paced?initial.disk-.05:Math.max(tiny&&guarded?4.3:tiny?7.9:solo?4.9:10,initial.disk-(solo||guarded?.28:1.25))
 const ramFloor=visuals||isolated?2.65:paced?3.55:tiny?1.9:3.3
 const commitFloor=shieldOnly?2.24:visuals||isolated?3.25:paced?4:tiny?1.24:reserve
 if(stopping||now.disk>=diskFloor&&now.ram>=ramFloor&&(!solo&&!guarded||latest&&latest.commit>commitFloor))return
 stopping=true
 process.exitCode=1
 console.error('Stopping test-owned browser(s) for resource reserve:',format(now))
 for(const b of browsers)b.close().catch(()=>{})
}
exports.startMonitor=async()=>{
 if(tiny&&!guarded)return
 if(!solo&&!guarded)throw Error('Single-window reserve not available')
 budgetWatch=require('node:child_process').spawn(process.env.F07_PY,[path.join(__dirname,'reserve.py'),'--watch'],{windowsHide:true,stdio:['pipe','pipe','inherit']})
 let low=headroom
 const rl=require('node:readline').createInterface({input:budgetWatch.stdout})
 rl.on('line',line=>{latest=JSON.parse(line);low=Math.min(low,latest.commit);check()})
 rl.on('close',()=>{latest=null;check();console.log('Minimum commit reserve',low.toFixed(2),'GiB')})
 for(let i=0;i<60&&!latest;i++)await new Promise(r=>setTimeout(r,60))
 if(!latest||latest.commit<requiredCommit)throw Error('Commit reserve low')
}
exports.stopMonitor=()=>{stopping=true;budgetWatch?.kill()}
exports.track=b=>{
 if(stopping){b.close().catch(()=>{});throw Error('QA reserve triggered')}
 browsers.add(b)
 if(!timer)timer=setInterval(check,750).unref()
 b.once('disconnected',()=>{
  browsers.delete(b)
  if(!browsers.size){clearInterval(timer);timer=null;console.log('QA low-water marks:',format(lowest))}
 })
 check()
 return b
}
