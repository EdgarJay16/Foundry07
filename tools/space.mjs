// Background resource log only. It does not change system settings or remove user data.
import {statfsSync,mkdirSync,appendFileSync} from 'node:fs'
import {freemem} from 'node:os'
const volume=process.platform==='win32'?process.env.SystemDrive+'\\':'/'
const until=Date.parse(process.argv[2]),dir='review/polish/night'
if(!Number.isFinite(until))throw Error('Specify a UTC end time')
mkdirSync(dir,{recursive:true})
const file=dir+'/space.jsonl'
const gb=v=>+(v/1073741824).toFixed(3)
let low=Infinity
function sample(){
 const f=statfsSync(volume),available=gb(f.bavail*f.bsize)
 low=Math.min(low,available)
 const entry={at:new Date().toISOString(),free:available,low,ram:gb(freemem())}
 appendFileSync(file,JSON.stringify(entry)+'\n')
 if(Date.now()<until)setTimeout(sample,Math.min(45000,until-Date.now()))
 else console.log(entry)
}
sample()
