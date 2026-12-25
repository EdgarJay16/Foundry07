import {output} from './output.mjs'
import {tmp} from '../tools/devcache.cjs'
import {spawn} from 'node:child_process'
import {resolve,join} from 'node:path'
import {mkdtempSync} from 'node:fs'
import {once} from 'node:events'
import {createServer} from 'node:net'
export async function testHost(baseline=false,desktop=false){
 const cwd=desktop?resolve('.'):resolve(output,baseline?'baseline070':'runtime')
 // Windows may reserve arbitrary port ranges for other services.
 const probe=createServer()
 probe.listen(0,'127.0.0.1')
 await once(probe,'listening')
 const port=probe.address().port
 await new Promise((resolve,reject)=>probe.close(e=>e?reject(e):resolve()))
 const url='http://127.0.0.1:'+port
 const data=mkdtempSync(join(tmp,'cloud-test-'))
 const env={...process.env,PORT:String(port),F07_ORIGIN:url,F07_DATA:data,F07_REGION:'TEST',F07_ROOMS:'1',F07_PRIVATE_HOST:'0',F07_TEST_SPEED:'30'}
 if(desktop)Object.assign(env,{HOST:'127.0.0.1',F07_ORIGIN:'',F07_TEST_SPEED:'1'})
 return start({url,cwd,data,env})
}
async function start({url,cwd,data,env}){
 const child=spawn(process.execPath,['--disable-warning=ExperimentalWarning','server.mjs'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 child.stdout.once('data',()=>{})
 const exit=()=>child.kill()
 process.once('exit',exit)
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Did not start')})])
  function stop(){
   process.removeListener('exit',exit)
   if(child.exitCode!==null||child.signalCode!==null)return
   const stopped=once(child,'exit')
   exit()
   return stopped
  }
  return {url,cwd,data,env,stop,async restart(){
   await stop()
   return start({url,cwd,data,env})
  }}
 }catch(err){exit();throw err}
}
