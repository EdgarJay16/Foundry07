// Watch only the owned, isolated QA browser. A Windows paging-file expansion
// competes with C: even if every application cache is on the secondary drive.
const {tmp}=require('./devcache.cjs')
const path=require('node:path')
const {spawn,execFileSync}=require('node:child_process')
const readline=require('node:readline')
const py=process.env.F07_PY||'python'
const script=path.join(__dirname,'reserve.py')
exports.open=async function open(graphics=false,{lowPower=false,channel='chrome',cpu=false}={}){
 const first=JSON.parse(execFileSync(py,[script],{windowsHide:true}))
 if(first.disk<2.5||first.commit<(graphics?3:1.9)||first.physical<(graphics?2.1:1.45))
  throw Error('Insufficient system reserve '+JSON.stringify(first))
 if(path.parse(tmp).root.toLowerCase()==='c:\\')throw Error('QA path must be off C:')
 let browser,stop=false
 const low={disk:first.disk,commit:first.commit,physical:first.physical}
 const monitor=spawn(py,[script,'--watch'],{windowsHide:true,stdio:['ignore','pipe','inherit']})
 const report=readline.createInterface({input:monitor.stdout})
 function shutdown(){
  if(stop)return
  stop=true;process.exitCode=1
  console.error('QA stopped for resource reserve',low)
  browser?.close().catch(()=>{})
 }
 report.on('line',line=>{
  const state=JSON.parse(line)
  for(const key of Object.keys(low))low[key]=Math.min(state[key],low[key])
  if(state.disk<first.disk-.14||state.commit<1.12||state.physical<.65)shutdown()
 })
 report.on('close',()=>{if(!stop)shutdown()})
 try{
  const {chromium}=require('playwright')
  browser=await chromium.launch({channel,headless:true,downloadsPath:tmp,
   args:[...(cpu?['--use-angle=swiftshader']:[]),...(lowPower?['--force_low_power_gpu']:[]),graphics?'--enable-gpu':'--disable-gpu','--mute-audio','--no-first-run',
    '--disable-gpu-shader-disk-cache','--disable-extensions','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
    '--disk-cache-size=16777216','--media-cache-size=8388608','--js-flags=--max-old-space-size='+(graphics?400:132)]})
  browser.once('disconnected',()=>{stop=true;monitor.kill();console.log('Minimum free GiB',low)})
  if(stop){await browser.close();throw Error('Reserve lost on browser startup')}
  return browser
 }catch(e){stop=true;monitor.kill();throw e}
}
