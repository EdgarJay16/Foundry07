// Real-time, serial full matches. Each trial starts a fresh local room and browser.
// A completed trial is never re-run under the same prefix. Incomplete trials leave logs.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {appendFileSync,readFileSync,existsSync,createWriteStream,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const tag=process.argv[2],spec=process.argv.slice(3)
if(!/^[A-Za-z0-9_-]+$/.test(tag)||!spec.length||spec.some(s=>!/^([gw])([0-3])(e?)(a?)$/.test(s)))throw Error('matrix.mjs tag w2 g0e w1a ...')
const path='review/polish/'+tag,results=path+'.jsonl'
const log=d=>{let msg=JSON.stringify({...d,at:new Date().toISOString()});console.log(msg);appendFileSync(results,msg+'\n')}
const run=async mode=>{
 const name=tag+'-'+mode,prefix='review/polish/'+name
 if(existsSync(results)&&readFileSync(results,'utf8').trim().split('\n').some(line=>{let r=JSON.parse(line);return r.mode===mode&&r.pass}))return true
 const hash=createHash('sha256')
 for(let f of ['server.mjs','navigation.mjs',...readdirSync('public').filter(f=>/\.(html|css|mjs)$/.test(f)).map(v=>'public/'+v)])hash.update(readFileSync(f))
 const build=hash.digest('hex').slice(0,12)
 log({start:mode,build})
 const child=spawn(process.execPath,['tools/capture.cjs','polish/'+name],{
  env:{...process.env,FULL:'1',INPUT:'1',SPEED:'1',HEIGHT:'1080',WIDTH:'1920',LEVEL:mode[1],GL:mode[0]==='g'?'1':'',EN:mode.includes('e')?'1':'',AUTO:mode.includes('a')?'1':'',BURST:'',POSES:'',PEERS:'',GAME:''},
  stdio:['ignore','pipe','pipe'],windowsHide:true})
 let output=''
 for(let stream of [child.stdout,child.stderr])stream.on('data',d=>{output+=d;appendFileSync(prefix+'.log',d)})
 const [code]=await once(child,'close')
 let summary={}
 if(existsSync(prefix+'-profile.json')){
  let data=JSON.parse(readFileSync(prefix+'-profile.json','utf8'))
  summary={...data.profile,stages:data.stages,spectated:data.spectated,audio:data.diagnostics?.at(-1)?.audio?.loops}
 }
 let pass=code===0&&output.includes('BROWSER ERRORS 0')&&summary.backend===(mode[0]==='w'?'WebGPU':'WebGL2')
 log({mode,build,pass,code,...summary,...(pass?{}:{tail:output.slice(-475)})})
 return pass
}
let failed=0
for(let mode of spec)if(!await run(mode))failed++
if(failed)process.exitCode=1
