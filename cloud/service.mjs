import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import {accepts} from './schema.mjs'

const hour=3600000
const time=()=>Math.floor(Date.now()/hour)*hour
export function createCloud(){
 const origin=new URL(process.env.F07_ORIGIN)
 const local=origin.hostname==='127.0.0.1'&&origin.protocol==='http:'
 if((!local&&origin.protocol!=='https:')||origin.origin!==process.env.F07_ORIGIN)throw Error('Provide a canonical HTTPS origin, without a trailing slash')
 const region=process.env.F07_REGION
 if(!['HK','CN','SG','JP','US','EU','TEST'].includes(region)||!local&&region==='TEST')throw Error('Set F07_REGION to the actual data location')
 const release=local&&region==='TEST'&&process.env.F07_QA==='1'?'local-qa':readFileSync(new URL('../RELEASE',import.meta.url),'utf8').trim()
 if(!/^[a-z0-9.-]{1,40}$/.test(release))throw Error('Invalid build ID')
 const tags=release==='local-qa'?{}:JSON.parse(readFileSync(new URL('./files.json',import.meta.url),'utf8'))
 const roomLimit=Number(process.env.F07_ROOMS||3)
 if(!Number.isInteger(roomLimit)||roomLimit<1||roomLimit>50)throw Error('Invalid room limit')
 const dir=resolve(process.env.F07_DATA||'/var/lib/foundry07')
 if((dir+sep).startsWith(resolve('public')+sep))throw Error('Diagnostics must not be public')
 mkdirSync(dir,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(dir,'events.sqlite'))
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=100; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS events(at INTEGER NOT NULL, build TEXT NOT NULL, body TEXT NOT NULL); CREATE INDEX IF NOT EXISTS ages ON events(at)')
 const del=db.prepare('DELETE FROM events WHERE at <= ?')
 function cleanup(){
  del.run(time()-168*hour)
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
 }
 cleanup()
 const timer=setInterval(()=>{try{cleanup()}catch{console.warn('Diagnostics maintenance failed')}},15*60*1000)
 timer.unref()
 const insert=db.prepare('INSERT INTO events VALUES(?,?,?)')
 const trim=db.prepare('DELETE FROM events WHERE rowid < (SELECT rowid FROM events ORDER BY rowid DESC LIMIT 1 OFFSET 29999)')
 let minute=0,used=0,added=0
 function handle(req,res){
  const end=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end();return true}
  if(req.headers.host!==origin.host)return end(403)
  if(req.url==='/healthz'&&req.method==='GET')return end(204)
  if(req.url==='/cloud-info.mjs'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'})
   res.end('export const region='+JSON.stringify(region));return true
  }
  if(req.url!=='/api/diagnostics')return ['HEAD','GET'].includes(req.method)?false:end(405)
  if(req.method!=='POST')return end(405)
  if(req.headers.origin!==origin.origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return end(403)
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return end(415)
  const length=Number(req.headers['content-length'])
  if(!Number.isInteger(length)||length<2||length>1536)return end(413)
  const now=Math.floor(Date.now()/60000)
  if(minute!==now){used=0;minute=now}
  if(++used>240)return end(429)
  let data=''
  req.setEncoding('utf8')
  req.on('error',()=>res.destroy())
  req.on('data',part=>{data+=part})
  req.on('end',()=>{
   let entry
   try{entry=JSON.parse(data)}catch{return end(400)}
   if(!accepts(entry))return end(422)
   try{
    insert.run(time(),release,JSON.stringify(entry))
    if(++added%100===0)trim.run()
    end(204)
   }catch{end(503)}
  })
  return true
 }
 return {roomLimit,handle,immutable(path,url){
  if(!path.startsWith('/assets/'))return false
  const id=tags[path.slice(8)]
  return typeof id==='string'&&url===path+'?v='+id
 },verify({origin:from,req},count){
  return (req.url==='/'||req.url==='/school'||req.url==='/train'||req.url==='/?arena=tide'||req.url==='/?arena=relay')&&from===origin.origin&&req.headers.host===origin.host&&count<roomLimit*8+12
 }}
}
