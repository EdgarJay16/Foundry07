import {output} from './output.mjs'
// Verify the public, decoded resources against this checkout's staged cloud build.
import {createReadStream,statSync} from 'node:fs'
import {readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {isIPv4} from 'node:net'
import {extname,join,resolve} from 'node:path'
import {get,Agent} from 'node:https'
import {createGunzip} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import assert from 'node:assert/strict'

const address=process.argv[2]
assert(isIPv4(address),'Expected the deployed IPv4 address')
const root=resolve(output+'/runtime/public')
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.wav':'audio/wav','.mp3':'audio/mpeg'}
const files=(await readdir(root,{recursive:true})).filter(f=>Object.hasOwn(types,extname(f)))
const sizes=new Map(files.map(file=>[file,statSync(join(root,file)).size]))
files.sort((a,b)=>sizes.get(a)-sizes.get(b))
const counts={}
const agent=new Agent({keepAlive:true,maxSockets:5})
let transferred=0,compressed=0,completed=0
async function digest(stream){
 const hash=createHash('sha256')
 for await(const chunk of stream)hash.update(chunk)
 return hash.digest('hex')
}
async function check(file){
  const ext=extname(file)
  const url='https://'+address+'/'+(file==='index.html'?'':file.replaceAll('\\','/'))
  const before=Date.now()
  const response=await new Promise((ok,fail)=>{
   const req=get(url,{agent,headers:{'Accept-Encoding':'gzip'},signal:AbortSignal.timeout(120000)},ok)
   req.setTimeout(16000,()=>req.destroy(Error('No data for 16s')))
   req.once('error',fail)
  })
  assert.equal(response.statusCode,200,file)
  assert.equal(response.headers['content-type']?.split(';')[0],types[ext],file)
  const gzip=response.headers['content-encoding']==='gzip',hash=createHash('sha256')
  const length=Number(response.headers['content-length'])
  await pipeline(response,...(gzip?[createGunzip()]:[]),hash)
  assert.equal(hash.read().toString('hex'),await digest(createReadStream(join(root,file))),file)
  counts[ext]=(counts[ext]||0)+1
  transferred+=length
  if(gzip)compressed++
  if(++completed%40===0||Date.now()-before>4000)
   console.log('OK',completed,file,length,'bytes',Date.now()-before,'ms')
}
async function verify(){
 while(files.length){
  const file=files.pop()
  for(let i=0;;i++){
   try{await check(file);break}
   catch(e){
    console.error(file,e.message)
    if(e.code==='ERR_ASSERTION'||i>=1)throw e
   }
  }
 }
}
const start=Date.now()
try{await Promise.all(Array.from({length:4},verify))}finally{agent.destroy()}
assert(counts['.html']&&counts['.glb']&&counts['.wav'])
console.log('Verified public resources by SHA-256 and content type',counts,
 {files:Object.values(counts).reduce((a,b)=>a+b),compressed,transferred,ms:Date.now()-start})
