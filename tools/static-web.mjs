// Explicit backup serving is restricted to the immutable, public website file list.
import {createReadStream,readFileSync,realpathSync,statSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pipeline} from 'node:stream'
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
 '.png':'image/png','.jpg':'image/jpeg','.bin':'application/octet-stream','.wav':'audio/wav','.txt':'text/plain'}
export function webFiles(){
 const root=realpathSync(fileURLToPath(new URL('../.site/dist/',import.meta.url)))
 const files=new Map()
 const manifest=JSON.parse(readFileSync(new URL('./web-files.json',import.meta.url),'utf8'))
 for(const [file,bytes] of Object.entries(manifest)){
  const type=types[extname(file)],path=resolve(root,file)
  if(!type||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)+$/.test(file)||
    realpathSync(path)!==path||statSync(path).size!==bytes)throw Error('Rebuild website before hosting: '+file)
  files.set('/'+file,{type,path,bytes})
 }
 if(!files.has('/index.html')||!files.has('/game.js'))throw Error('Missing game')
 return (req,res)=>{
  const key=req.url.split('?')[0],item=files.get(key==='/'?'/index.html':key)
  if(!item||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':item.type,'Content-Length':item.bytes,
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Cache-Control':key.startsWith('/assets/')?'public, max-age=86400':'no-cache'})
  if(req.method==='HEAD')res.end()
  else pipeline(createReadStream(item.path),res,()=>{})
 }
}
