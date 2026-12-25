// Real cookies and account UI. All data belongs to a short-lived local test host.
import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {openStore} from '../ws/career-store.mjs'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'

let server=await testHost(false,true),browser
const {url,data}=server,errors=[]
const accounts=join(data,'accounts')
const pass=randomBytes(15).toString('hex')
const names=['Drift','Marble']
const saved=async c=>({cookies:await c.cookies(url),origins:[]})
const context=storageState=>browser.newContext({storageState,viewport:{width:1440,height:900}})
async function call(c,op,fields={},status=200){
 const res=await c.request.post(url+'/api/career',{headers:{Origin:url},data:{op,...fields}})
 const body=await res.json()
 assert.equal(res.status(),status,op+' '+(body.error||res.status()))
 return body
}
async function page(c,legacy=false){
 const p=await c.newPage()
 p.setDefaultTimeout(11000)
 p.on('pageerror',e=>errors.push(e.message))
 // Exercise the real client, only replacing the two expensive renderers.
 for(const [file,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
  await p.route('**/'+file+'.mjs',r=>r.fulfill({contentType:'application/javascript',
   body:'export async function '+entry+'(){return {activate(){},draw(){},level:0,stats:{gpu:true,calls:0,ms:8,scale:1}}}'}))
 }
 if(legacy)await p.addInitScript(()=>{
  localStorage.f07sens='0.42'
  localStorage.f07controls=JSON.stringify({sprint:'Shift',crouch:'KeyC',left:'KeyT',right:'KeyE'})
  localStorage.f07practice=JSON.stringify({xp:30,coins:22,recent:[]})
  localStorage.f07career='1'
 })
 await p.goto(url)
 await p.waitForFunction(()=>window.ready)
 return p
}
const who=(p,i)=>p.waitForFunction(n=>{
 const el=document.querySelector('#name')
 return el&&(n?el.readOnly&&el.value===n:!el.readOnly)
},names[i]||'')
async function signIn(p,i){
 await p.click('#careerOpen')
 await p.fill('#career [name=name]','guest_'+i)
 await p.fill('#career [name=pass]',pass)
 await p.click('#career [type=submit]')
 await p.waitForSelector('#career table')
 await who(p,i)
 await p.click('#career [data-act=close]')
}
async function signOut(p){
 await p.click('#careerOpen')
 await p.click('#career [data-act=tab][data-id=password]')
 await p.click('#career [data-act=logout]')
 await who(p,-1)
 await p.click('#career [data-act=close]')
}
const read=async p=>{
 await p.click('#options')
 const values=await p.evaluate(()=>Object.fromEntries(
  ['#sensExact','[data-key=left]','#quickCtrl','#tilt','#sprintMode','#auto','#stats','#level','#volume','#bed','#effects','#scoreVolume','#bob'].map(s=>{
   const el=document.querySelector(s)
   return [s,el.type==='checkbox'?el.checked:el.value]
  })))
 await p.click('#done')
 return values
}
async function waitSettings(c,test){
 for(let i=0;i<60;i++){
  const {profile}=await call(c,'profile')
  if(profile?.settings&&test(profile.settings.values))return profile
  await new Promise(r=>setTimeout(r,80))
 }
 throw Error('Settings not saved')
}
try{
 const store=openStore(accounts)
 for(const [i,nickname] of names.entries()){
  const {uid}=store.api({op:'register',input:{name:'guest_'+i,pass}})
  assert(!store.api({op:'rename',id:uid,input:{nickname,before:0}}).error)
 }
 store.close()
 browser=await open(false)
 const first=await context(),a=await page(first,true)
 await who(a,-1)
 const guest=await read(a)
 assert.equal(guest['#sensExact'],'0.42')
 await signIn(a,0)
 const {tag}=await waitSettings(first,v=>v.sens==='0.42'&&JSON.parse(v.controls).left==='KeyT')
 assert.deepEqual(await read(a),guest)
 await a.click('#options')
 await a.selectOption('#level','2')
 await a.check('#stats')
 await a.uncheck('#auto')
 const range=(id,value)=>a.locator('#'+id).evaluate((el,v)=>{
  el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
 },value)
 await range('bob','.15')
 await a.click('#tab-sound')
 await range('volume','0')
 await range('bed','.4')
 await range('effects','.75')
 await range('scoreVolume','.19')
 await a.click('#tab-controls')
 await a.selectOption('[data-key=left]','KeyZ')
 await a.selectOption('#quickCtrl','off')
 await a.selectOption('#tilt','0.15')
 await a.selectOption('#sprintMode','tap')
 await a.fill('#sensExact','0.17')
 await a.press('#sensExact','Enter')
 await a.click('#done')
 await a.click('#lang')
 const {settings}=await waitSettings(first,v=>v.lang==='en'&&v.sens==='0.17')
 const expected={'#sensExact':'0.17','[data-key=left]':'KeyZ','#quickCtrl':'off','#tilt':'0.15','#sprintMode':'tap',
  '#auto':false,'#stats':true,'#level':'2','#volume':'0','#bed':'0.4','#effects':'0.75','#scoreVolume':'0.19','#bob':'0.15'}
 assert.deepEqual(await read(a),expected)
 assert.deepEqual(Object.keys(settings.values).sort(),'amb auto bob controls fx lang level score sens stats vol'.split(' '))
 for(const values of [{coins:'1000'},{sens:'5'},{controls:'{}'},{__unexpected:'1'}])
  await call(first,'settings',{tag,values},400)
 const second=await context(),b=await page(second)
 await signIn(b,0)
 assert.deepEqual(await read(b),expected)
 // Keep the draft on the editing browser when disconnected. A change to a
 // different field on another device must survive the retry.
 await b.click('#options')
 await b.waitForSelector('#prefStatus[data-state=saved]')
 await second.setOffline(true)
 await b.click('#tab-controls')
 await b.fill('#sensExact','0.23')
 await b.press('#sensExact','Enter')
 await b.waitForSelector('#prefStatus[data-state=retry]')
 await call(first,'settings',{tag,values:{score:'0.33'}})
 await second.setOffline(false)
 await b.waitForSelector('#prefStatus[data-state=saved]')
 await b.click('#done')
 await waitSettings(first,v=>v.sens==='0.23'&&v.score==='0.33')
 expected['#sensExact']='0.23';expected['#scoreVolume']='0.33'
 assert.deepEqual(await read(b),expected)
 const oldLogin=await saved(first),valid=await saved(second)
 const cookie=valid.cookies.find(c=>c.name.startsWith('f07local'))
 assert(cookie.httpOnly&&cookie.sameSite==='Strict'&&cookie.expires-Date.now()/1000>29*86400)
 await signOut(a)
 assert.deepEqual(await read(a),guest)
 await signIn(a,1)
 await waitSettings(first,v=>v.sens==='0.42')
 await call(first,'settings',{tag,values:{sens:'0.1'}},401)
 assert.deepEqual(await read(a),guest)
 assert.equal((await call(first,'profile')).profile.nickname,names[1])
 assert.deepEqual(await read(b),expected)
 const unrelated=await saved(first)
 await first.close();await second.close()
 console.log('PASS legacy migration, controls, sensitivity, audio, display, language, user isolation and invalid writes')
 const db=new DatabaseSync(join(accounts,'career.sqlite'))
 const hash=createHash('sha256').update(cookie.value).digest('hex')
 assert.equal(db.prepare('SELECT count(*) AS n FROM login_sessions').get().n,2)
 assert.equal(db.prepare('SELECT count(*) AS n FROM login_sessions WHERE token_hash=?').get(hash).n,1)
 assert.equal(db.prepare('SELECT count(*) AS n FROM login_sessions WHERE length(token_hash)<>64').get().n,0)
 db.prepare('UPDATE login_sessions SET expiry=0 WHERE token_hash=?').run(
  createHash('sha256').update(unrelated.cookies.find(c=>c.name.startsWith('f07local')).value).digest('hex'))
 db.close()
 server=await server.restart()
 const restored=await context(valid),p=await page(restored)
 await who(p,0)
 assert.equal(await p.evaluate(()=>document.documentElement.lang),'en')
 assert.deepEqual(await read(p),expected)
 for(const state of [oldLogin,unrelated]){
  const c=await context(state)
  assert.equal((await call(c,'profile')).profile,null)
  await c.close()
 }
 const other=await context()
 await call(other,'login',{name:'guest_0',pass})
 const revoked=await saved(other)
 await call(restored,'revoke')
 await other.close()
 await restored.close()
 server=await server.restart()
 const removed=await context(revoked),remaining=await context(valid)
 assert.equal((await call(removed,'profile')).profile,null)
 assert.equal((await call(remaining,'profile')).profile.tag,tag)
 await call(remaining,'password',{old:pass,pass:randomBytes(15).toString('hex')})
 server=await server.restart()
 const outdated=await context(valid)
 assert.equal((await call(outdated,'profile')).profile,null)
 assert.equal((await call(remaining,'profile')).profile.settings.values.sens,'0.23')
 const backup=new DatabaseSync(join(accounts,'career.backup.sqlite'),{readOnly:true})
 assert.equal(backup.prepare('SELECT count(*) AS n FROM login_sessions').get().n,0)
 backup.close()
 assert.deepEqual(errors,[])
 console.log('PASS cookie-only browser restore, offline retry, three server restarts, expiry, logout, password rotation, device revocation and backup isolation')
}finally{
 await browser?.close()
 await server.stop()
}
