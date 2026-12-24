// Serialize GPU tests. Abort the queue if browser reserve checks fail.
const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),assert=require('node:assert/strict')
const prefix=process.argv[2]||'regress'
assert.match(prefix,/^[a-zA-Z0-9_-]+$/)
const files='review/polish/'+prefix
const trials={
  drift:{TEMPORAL:'1'},
  kit:{KIT:'1'},
  pack:{LOCKER:'1'},
  packgl:{GL:'1',EN:'1',LOCKER:'1'},
  details:{POSES:'armsv21equipped armssgstop armssmgads armssmgstop armssmgads armssmgequipped armssmgequippedads lean detail'},
  detailgl:{GL:'1',POSES:'armssmgads armssmgstop armssmgads armssmgequipped armssmgequippedads armsscope armsscopeads'},
}
for(const ms of [80,180,260])for(const gl of ['','1'])trials['lag'+ms+(gl?'gl':'w')]={GL:gl,LAG:String(ms),STRICT:'1'}
let ok=true
for(let name of process.argv.length>3?process.argv.slice(3):Object.keys(trials)){
 const opts=trials[name]
 assert(opts)
 const out=spawnSync(process.execPath,['tools/capture.cjs','polish/'+prefix+name],{windowsHide:true,encoding:'utf8',env:{...process.env,...opts},timeout:120000})
 const result=out.stdout+'\n'+out.stderr
 fs.writeFileSync(files+name+'.log',result)
 const pass=out.status===0&&result.includes('BROWSER ERRORS 0')
 console.log(JSON.stringify({name,pass,time:new Date().toISOString(),low:result.match(/QA low-water marks: (.*)/)?.[1]}))
 if(!pass){
  console.log(result.slice(-530))
  ok=false
  if(result.includes('reserve')||result.includes('Paused QA')||out.error)break
 }
}
if(!ok)process.exitCode=1
