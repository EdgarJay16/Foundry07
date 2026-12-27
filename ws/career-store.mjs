// Single-writer worker. Password hashing, SQLite transactions and backups stay off the simulation thread.
import * as crypto from 'node:crypto'
import {mkdirSync,existsSync,renameSync,realpathSync} from 'node:fs'
import {join,sep} from 'node:path'
import * as sqlite from 'node:sqlite'
import {parentPort,workerData} from 'node:worker_threads'
import {normalizeLook} from '../public/outfit.mjs'
import {badges,goods,meleeSkins,levelAt,estimateReward} from '../public/career-catalog.mjs'
import {validPreferences} from '../public/player-settings.mjs'
import {contacts,socialStore} from './career-social-store.mjs'

const day=86400000
const hashCode=value=>crypto.createHash('sha256').update(value).digest('hex')
function derive(value,salt,algorithm){
 if(algorithm==='argon2id'){
  if(!crypto.argon2Sync)throw Error('This credential requires Node 24.7 or later')
  return crypto.argon2Sync('argon2id',{message:value,nonce:salt,parallelism:1,tagLength:32,memory:32768,passes:3})
 }
 // Node 22 does not expose Argon2. Parameters follow OWASP's scrypt memory tradeoff.
 return crypto.scryptSync(value,salt,32,{N:32768,r:8,p:3,maxmem:67108864})
}
function credential(value){
 const salt=crypto.randomBytes(16),algorithm=crypto.argon2Sync?'argon2id':'scrypt'
 return [algorithm,salt,derive(value,salt,algorithm)]
}
const okPass=value=>typeof value==='string'&&value.length>=10&&value.length<=128&&value.trim().length>=10
const username=value=>typeof value==='string'&&/^[a-zA-Z\d_\u4e00-\u9fff]{3,18}$/.test(value)?value.toLowerCase():''
const recovery=()=>crypto.randomBytes(18).toString('base64url')
const fail=error=>({error})
const catalog=new Map([...goods,...meleeSkins].map(x=>[x[0],x]))
export function openStore(directory){
 mkdirSync(directory,{recursive:true,mode:0o700})
 directory=realpathSync(directory)
 const pub=realpathSync(new URL('../public',import.meta.url))
 if((directory+sep).toLowerCase().startsWith((pub+sep).toLowerCase()))throw Error('Private directory required')
 const file=join(directory,'career.sqlite'),db=new sqlite.DatabaseSync(file)
 if(db.prepare('PRAGMA user_version').get().user_version>1)throw Error('Unsupported career schema')
 // Keep a consistent pre-upgrade copy on the host when adding persistent
 // preferences/sessions to a populated v1 database. Never copy a live WAL by hand.
 const hasTable=name=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
 if(hasTable('operators')&&!hasTable('login_sessions')){
  const prior=join(directory,'career.before-settings.sqlite')
  if(!existsSync(prior)){
   const next=prior+'.'+crypto.randomBytes(4).toString('hex')+'.next'
   db.prepare('VACUUM INTO ?').run(next)
   renameSync(next,prior)
  }
 }
 db.exec(`PRAGMA journal_mode=WAL;
 PRAGMA synchronous=FULL;
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=1000;
 CREATE TABLE IF NOT EXISTS operators(
   id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, algorithm TEXT NOT NULL,
   salt BLOB NOT NULL, digest BLOB NOT NULL, recovery TEXT NOT NULL,
   look TEXT NOT NULL, badge INTEGER NOT NULL DEFAULT 0, frame TEXT NOT NULL DEFAULT '',
   xp INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0 CHECK (coins>=0));
 CREATE TABLE IF NOT EXISTS player_settings(
   who INTEGER PRIMARY KEY REFERENCES operators(id), version INTEGER NOT NULL, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS login_sessions(
   token_hash TEXT PRIMARY KEY, who INTEGER NOT NULL REFERENCES operators(id), expiry INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS login_by_owner ON login_sessions(who);
 CREATE INDEX IF NOT EXISTS login_by_expiry ON login_sessions(expiry);
 CREATE TABLE IF NOT EXISTS collection(
   who INTEGER NOT NULL REFERENCES operators(id), item TEXT NOT NULL, at INTEGER NOT NULL, price INTEGER NOT NULL,
   PRIMARY KEY(who,item));
 CREATE TABLE IF NOT EXISTS record(
   who INTEGER NOT NULL REFERENCES operators(id), series TEXT NOT NULL, arena TEXT NOT NULL, at INTEGER NOT NULL,
   kills INTEGER NOT NULL, deaths INTEGER NOT NULL, pvpKills INTEGER NOT NULL, pvpDeaths INTEGER NOT NULL,
   aiDeaths INTEGER NOT NULL, win INTEGER NOT NULL, humans INTEGER NOT NULL, xp INTEGER NOT NULL, coins INTEGER NOT NULL,
   PRIMARY KEY(who,series));
 CREATE INDEX IF NOT EXISTS record_by_time ON record(who,at);
 CREATE TABLE IF NOT EXISTS inbox(series TEXT PRIMARY KEY, payload TEXT NOT NULL);
 PRAGMA user_version=1;`)
 const one=(sql,...args)=>db.prepare(sql).get(...args),all=(sql,...args)=>db.prepare(sql).all(...args),run=(sql,...args)=>db.prepare(sql).run(...args)
 function tx(callback){
  db.exec('BEGIN IMMEDIATE')
  try{const value=callback();db.exec('COMMIT');return value}catch(error){db.exec('ROLLBACK');throw error}
 }
 const social=socialStore(db,{one,all,run,tx})
 function settings(id){
  const row=one('SELECT version,payload FROM player_settings WHERE who=?',id)
  return row?{version:row.version,values:JSON.parse(row.payload)}:null
 }
 function restore(){
  run('DELETE FROM login_sessions WHERE expiry<=?',Date.now())
  return all(`SELECT token_hash AS key,expiry,id,tag,nickname,badge,frame,xp,melee,revision
   FROM login_sessions s JOIN operators ON s.who=id JOIN identity i ON i.who=id`)
 }
 function profile(id){
  const p=one(`SELECT username,look,badge,frame,xp,coins,tag,nickname,revision,melee
   FROM operators JOIN identity ON who=id WHERE id=?`,id)
  if(!p)return fail('expired')
  p.settings=settings(id)
  p.owned=all('SELECT item FROM collection WHERE who=? ORDER BY at DESC',id).map(q=>q.item)
  p.stats=all(`SELECT arena,count(*) games,sum(kills) kills,sum(deaths) deaths,sum(pvpKills) pvpKills,
   sum(pvpDeaths) pvpDeaths,sum(aiDeaths) aiDeaths,sum(win) wins FROM record WHERE who=? GROUP BY arena`,id)
  p.history=all(`SELECT * FROM (
   SELECT arena label,at,xp,coins,win,humans FROM record WHERE who=?
   UNION ALL SELECT item,at,0,-price,0,0 FROM collection WHERE who=?
   UNION ALL SELECT 'rename',at,0,-price,0,0 FROM renames WHERE who=?
  ) ORDER BY at DESC LIMIT 8`,id,id,id)
  return {profile:p}
 }
 function api({op,id,input,old,issue}){
  // Only the HTTP owner supplies these fields. They never come from user JSON.
  function remember(uid,revoke=false){
   if(revoke)run('DELETE FROM login_sessions WHERE who=?',uid)
   if(!issue)return
   if(old)run('DELETE FROM login_sessions WHERE token_hash=?',old)
   run('DELETE FROM login_sessions WHERE expiry<=?',Date.now())
   run('INSERT INTO login_sessions VALUES(?,?,?)',issue.key,uid,issue.expiry)
  }
  // Recheck queued writes if the session changed while a previous job was running.
  if(id&&old&&!['register','login','recover','logout'].includes(op)&&
   !one('SELECT 1 FROM login_sessions WHERE token_hash=? AND who=? AND expiry>?',old,id,Date.now()))return fail('expired')
  if(op==='logout'||op==='revoke'){
   run(op==='logout'?'DELETE FROM login_sessions WHERE who=? AND token_hash=?':'DELETE FROM login_sessions WHERE who=? AND token_hash<>?',id,old)
   return {ok:true}
  }
  if(op==='settings')return tx(()=>{
   if(one('SELECT tag FROM identity WHERE who=?',id)?.tag!==input.tag)return fail('expired')
   if(!validPreferences(input.values))return fail('invalid')
   const current=settings(id)
   if(input.initial&&current)return {settings:current}
   const values={...current?.values,...input.values},version=(current?.version||0)+1
   run(`INSERT INTO player_settings VALUES(?,?,?) ON CONFLICT(who)
    DO UPDATE SET version=excluded.version,payload=excluded.payload`,id,version,JSON.stringify(values))
   return {settings:{version,values}}
  })
  if(['register','login','recover','password'].includes(op)){
   const name=username(input.name)
   if(!name&&op!=='password')return fail('name')
   if(!okPass(input.pass))return fail('weak')
   const p=op==='password'?one('SELECT * FROM operators WHERE id=?',id):one('SELECT * FROM operators WHERE username=?',name)
   if(op==='register'){
    if(p)return fail('taken')
    const code=recovery()
    const values=[name,...credential(input.pass),hashCode(code),normalizeLook(input.look)]
    const uid=tx(()=>{
     const key=run('INSERT INTO operators(username,algorithm,salt,digest,recovery,look) VALUES(?,?,?,?,?,?)',...values).lastInsertRowid
     social.seed(key)
     remember(key)
     return key
    })
    return {...profile(uid),uid,code}
   }
   if(op==='recover'){
    if(typeof input.code!=='string'||!p||!crypto.timingSafeEqual(Buffer.from(hashCode(input.code)),Buffer.from(p.recovery)))return fail('invalid')
   }else{
    const plain=op==='login'?input.pass:input.old
    if(typeof plain!=='string'||plain.length>128)return fail('invalid')
    const check=derive(plain,p?.salt??crypto.randomBytes(16),p?.algorithm??(crypto.argon2Sync?'argon2id':'scrypt'))
    if(!p||!crypto.timingSafeEqual(check,p.digest))return fail('invalid')
    if(op==='login'){
     if(issue)tx(()=>remember(p.id))
     return {...profile(p.id),uid:p.id}
    }
   }
   const code=recovery()
   const next=credential(input.pass)
   tx(()=>{
    run('UPDATE operators SET algorithm=?,salt=?,digest=?,recovery=? WHERE id=?',...next,hashCode(code),p.id)
    remember(p.id,true)
   })
   return {...profile(p.id),uid:p.id,revoke:true,code}
  }
  if(op==='profile')return profile(id)
  if(op==='directory')return social.directory(id)
  if(contacts.has(op))return tx(()=>social.contact(op,id,input))
  return tx(()=>{
   const who=one('SELECT look,xp,coins FROM operators WHERE id=?',id)
   if(!who)return fail('expired')
   if(op==='rename'){
    const error=social.rename(id,input)
    if(error)return error
   }else if(op==='look'){
    if(typeof input.look!=='string'||normalizeLook(input.look)!==input.look)return fail('invalid')
    if(who.look!==input.before&&who.look!==input.look)return fail('stale')
    run('UPDATE operators SET look=? WHERE id=?',input.look,id)
   }else if(op==='badge'){
    if(!Number.isInteger(input.index)||!badges[input.index]||levelAt(who.xp)<badges[input.index][0])return fail('locked')
    run('UPDATE operators SET badge=? WHERE id=?',input.index,id)
   }else if(op==='clearFrame'){
    run("UPDATE operators SET frame='' WHERE id=?",id)
   }else if(['buy','equip'].includes(op)&&catalog.has(input.item)){
    const item=catalog.get(input.item),skin=meleeSkins.indexOf(item)
    const owned=one('SELECT 1 FROM collection WHERE who=? AND item=?',id,input.item)
    if(op==='buy'&&!owned&&skin!==0){
     if(who.coins<item[3])return fail('balance')
     run('UPDATE operators SET coins=coins-? WHERE id=?',item[3],id)
     run('INSERT INTO collection VALUES(?,?,?,?)',id,input.item,Date.now(),item[3])
    }else if(op==='equip'){
     if(!owned&&skin!==0)return fail('locked')
     if(skin>=0)run('UPDATE identity SET melee=? WHERE who=?',skin,id)
     else if(item[4])run('UPDATE operators SET look=? WHERE id=?',item[4]+who.look.slice(5),id)
     else run('UPDATE operators SET frame=? WHERE id=?',input.item,id)
    }
   }else return fail('invalid')
   return profile(id)
  })
 }
 // Only the simulation can enqueue a series. Durably record intent before changing the wallet.
 function settle(match){
  run('INSERT OR IGNORE INTO inbox VALUES(?,?)',match.series,JSON.stringify(match))
  const receipt=tx(()=>{
   const result=[]
   const {series,arena,at,human,entries}=JSON.parse(one('SELECT payload FROM inbox WHERE series=?',match.series).payload)
   for(const e of entries){
    const id=e.id
    if(one('SELECT 1 FROM record WHERE who=? AND series=?',id,series))continue
    const recent=one('SELECT COUNT(*) n FROM record WHERE who=? AND at>? AND xp>0',id,at-60000).n
    const {xp,coins}=estimateReward(e.valid&&recent<3,human,e.win,
     e.survival==null?null:{arena,survival:e.survival,kills:e.kills,target:e.target,late:e.late})
    run('INSERT INTO record VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',id,series,arena,at,e.kills,e.deaths,e.pvpKills,e.pvpDeaths,e.aiDeaths,+e.win,+human,xp,coins)
    run('UPDATE operators SET xp=xp+?,coins=coins+? WHERE id=?',xp,coins,id)
    result.push({id,xp,coins})
   }
   run('DELETE FROM inbox WHERE series=?',series)
   return result
  })
  return receipt
 }
 for(const row of all('SELECT payload FROM inbox'))settle(JSON.parse(row.payload))
 let copying=false,last=0
 async function checkpoint(){
  const dest=join(directory,'career.backup.sqlite')
  if(copying||Date.now()-last<day&&existsSync(dest))return
  copying=true
  try{
   const next=dest+'.'+crypto.randomBytes(4).toString('hex')+'.next'
   if(sqlite.backup)await sqlite.backup(db,next)
   else db.prepare('VACUUM INTO ?').run(next)
   // A rollback must never bring back a device that signed out after the copy.
   const snapshot=new sqlite.DatabaseSync(next)
   try{snapshot.exec('PRAGMA journal_mode=DELETE; DELETE FROM login_sessions')}finally{snapshot.close()}
   renameSync(next,dest)
   last=Date.now()
  }finally{copying=false}
 }
 return {api,restore,settle,checkpoint,close:()=>db.close()}
}
if(workerData?.role==='career'){
 const store=openStore(workerData.directory)
 parentPort.on('message',m=>{
  try{
   const result=m.restore?store.restore():m.match?store.settle(m.match):store.api(m.request)
   parentPort.postMessage({key:m.key,result})
   if(!m.restore&&!result?.error&&(m.match||!['profile','directory','login'].includes(m.request.op))){
    store.checkpoint().catch(()=>console.warn('Career backup unavailable'))
   }
  }catch{parentPort.postMessage({key:m.key,error:true})}
 })
}
