// Exercise the exact room simulation without opening a listening port.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
const file=new URL('../server.mjs',import.meta.url)
const server=readFileSync(file,'utf8')
const imports=server.split('\n').filter(s=>s.startsWith('import ')&&(s.includes('./public/')||s.includes('./navigation')||s.includes('./ws/career'))).join('\n')
registerHooks({load(url,context,next){
 if(url!==file.href)return next(url,context)
 return {shortCircuit:true,format:'module',source:imports+
  '\nconst dt=1/30,settle=()=>{},randomBytes=n=>({toString:()=>Math.floor(Math.random()*4294967296).toString(16)})\n'+
  server.slice(server.indexOf('const num='),server.indexOf("io.on('connection'"))+'\nexport {start,tick,lobby,snapshot,damage,fire,manageKit}'}
}})
export const {start,tick,lobby,snapshot,damage,fire,manageKit}=await import(file.href)
