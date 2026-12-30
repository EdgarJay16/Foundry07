// Long or short black-box sessions with private loopback sockets. The firing
// line fixture controls the landing and loose items only, never player state.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const school=process.argv.includes('--school')||process.env.F07_MAP==='school'
process.env.F07_MAP=school?'school':'foundry'
const {capacity,arenaPath}=await import('../public/arena.mjs')
// The outdoor firing line has no equivalent across four different floors.
// Use the actual indoor worker and its real floor assignments there.
const station=school?null:(await import('./yard.mjs')).station
const port=21900+Math.floor(Math.random()*600)
const server=spawn(process.execPath,[school?'server.mjs':'tools/range.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',F07_MAP:'foundry',F07_ORIGIN:'',F07_PRIVATE_HOST:'0',F07_TEST_SPEED:'1'},stdio:['ignore','pipe','inherit'],windowsHide:true})
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(fn,duration=6000){
 const deadline=performance.now()+duration
 while(!fn()){if(performance.now()>deadline)throw Error('timeout '+fn);await sleep(21)}
}
const sockets=new Set()
async function join(code,token,name='Restore'){
 const ws=new WebSocket('ws://127.0.0.1:'+port+arenaPath)
 const c={ws,send:m=>ws.send(JSON.stringify(m)),events:[],input:{},seq:0}
 sockets.add(c)
 ws.onmessage=({data})=>{
  let m=JSON.parse(data)
  if(m.event==='probe'){c.send({type:'echo',n:m.n});return}
  if(m.event==='state'){c.s=m;c.p=m.players[m.id];return}
  c[m.event]=m;c.events.push(m)
 }
 ws.onclose=()=>{sockets.delete(c);c.closed=true}
 await Promise.race([once(ws,'open'),once(ws,'error').then(()=>{throw Error('Failed WS')})])
 c.send({type:token?'resume':code?'join':'create',code,token,name})
 await until(()=>c.error||c.joined&&c.p)
 return c
}
let timer
try{
 await once(server.stdout,'data')
 timer=setInterval(()=>{
  for(let c of sockets)if(c.ws.readyState===1&&c.s?.phase==='play'&&c.p?.hp)c.send({type:'input',seq:++c.seq,...c.input})
 },1000/30)
 const runs=Number(process.argv.slice(2).find(v=>/^\d+$/.test(v))||1)
 assert(runs>0)
 for(let step=1;step<=runs;step++){
  const a=await join(null,null,'Control'),code=a.joined.code
  const b=await join(code,null,'Bravo'),d=await join(code,null,'Delta')
  const extra=await join(code,null,'Exit')
  extra.send({type:'leave'});await until(()=>a.s.players.length===3&&extra.closed)
  const rejected=await join(code,extra.joined.token)
  assert.equal(rejected.error?.reason,'expired');rejected.ws.close()
  const old=await join(code,null,'Echo'),neo=await join(code,old.joined.token)
  await until(()=>old.replaced&&old.closed)
  assert.equal(neo.p.name,'Echo')
  assert.equal(neo.s.id,old.s.id)
  const seats=[a,b,d,neo]
  while(seats.length<capacity)seats.push(await join(code,null,'Guest '+seats.length))
  await until(()=>a.s.players.length===capacity&&a.s.players.every(p=>p.online))
  const denied=await join(code)
  assert.equal(denied.error?.reason,'full');denied.ws.close()
  a.send({type:'start'})
  await until(()=>seats.every(c=>c.s.time>0&&!c.p.drop))
  const y=b.p.y
  let savedArmor
  if(school)assert.deepEqual(seats.map(c=>c.p.y).sort((a,b)=>a-b),[0,4,8,12])
  for(const c of seats){
   assert.equal(c.p.weapon,3)
   if(school)continue
   c.send({type:'take',i:station[c.s.id][2]})
   c.send({type:'take',i:station[c.s.id][0]})
  }
  if(!school){
   const cancelHeld=async use=>{
    const mag=b.s.mags[2],shots=b.p.shot,held=b.seq+9
    b.input={fire:true,pitch:1.32}
    b.send({type:'cancelUse',use})
    await until(()=>!b.p.heal&&b.s.seq>=held)
    b.input={}
    const released=b.seq+2
    await until(()=>b.s.seq>=released)
    assert.equal(b.p.shot,shots,'held cancel fired a shot while using '+use)
    assert.equal(b.s.mags[2],mag)
   }
   await until(()=>b.s.heavyPlates===1&&b.p.weapon===2&&a.p.weapon===2)
   assert(!b.p.use&&!b.p.heal)
   assert.equal(b.p.armor,50)
   b.send({type:'heavyPlate'});await until(()=>b.p.use==='heavyPlate'&&a.s.players[1].use==='heavyPlate')
   assert(b.p.heal>2&&b.s.heavyPlates===1)
   assert.equal(a.s.players[1].heavyPlates,undefined)
   b.send({type:'cancelUse',use:'plate'});await sleep(175)
   assert.equal(b.p.use,'heavyPlate')
   await cancelHeld('heavyPlate')
   assert.equal(b.s.heavyPlates,1);assert.equal(b.p.armor,50)
   const shots=b.p.shot
   b.input={fire:true,pitch:1.32}
   await until(()=>b.p.shot>shots)
   b.input={}
   d.send({type:'heavyPlate'})
   await until(()=>d.p.use==='heavyPlate')
   d.ws.close();await until(()=>!a.s.players[2].online)
   const resumed=seats[2]=await join(code,d.joined.token)
   assert.equal(resumed.s.heavyPlates,1)
   assert.equal(resumed.p.use,'heavyPlate')
   resumed.send({type:'cancelUse',use:'heavyPlate'})
   await until(()=>!resumed.p.heal)
   assert.equal(resumed.s.heavyPlates,1);assert.equal(resumed.p.armor,50)
   // Six seconds of gameplay plus a bounded transport and snapshot allowance.
   b.send({type:'heavyPlate'})
   await until(()=>b.p.use==='heavyPlate')
   const readyAt=b.s.time+b.p.heal
   assert(b.p.heal>5.5&&b.p.heal<=6)
   await until(()=>b.p.armor===100&&b.s.heavyPlates===0,8000)
   assert(b.s.time>=readyAt-.09&&b.s.time<readyAt+.45)
   a.input={fire:true,ads:true,yaw:Math.PI/2,pitch:-.01}
   await until(()=>b.p.hp<100);a.input={}
   await until(()=>!b.p.use)
   assert(b.p.armor<100&&b.p.armor>=0)
   savedArmor=b.p.armor
   await sleep(430)
   b.send({type:'take',i:station[1][1]});await until(()=>b.s.med>0)
   const oldHp=b.p.hp,oldMed=b.s.med
   b.send({type:'heal'});await until(()=>b.p.use==='heal')
   b.input={jump:true,x:1,run:true};await until(()=>b.p.y>y+.1)
   b.input={x:1,run:true};assert(Math.hypot(b.s.vx,b.s.vz)<=2.61)
   await cancelHeld('heal')
   assert.equal(b.s.med,oldMed);assert.equal(b.p.hp,oldHp)
   await until(()=>b.p.y===y&&!b.p.vy)
   b.input={ads:true,jump:true,x:1,run:true};await until(()=>b.p.y>y+.1&&b.p.ads)
   b.input={};assert(Math.hypot(b.s.vx,b.s.vz)<=3.01)
   await until(()=>b.p.y===y&&!b.p.vy)
   b.send({type:'heal'});await until(()=>b.p.use==='heal')
  }
  b.ws.close();await until(()=>!a.s.players[1].online)
  await sleep(step%3===0?3280:610)
  const rebuilt=await join(code,b.joined.token)
  assert.equal(rebuilt.s.id,1)
  assert.equal(rebuilt.p.y,y)
  if(!school){
   assert.equal(rebuilt.p.armor,savedArmor)
   await until(()=>!rebuilt.p.heal&&rebuilt.s.med===0)
   assert.equal(rebuilt.p.hp,100)
   assert.equal(rebuilt.p.weapon,2)
  }else assert.equal(rebuilt.p.weapon,3)
  a.ws.close();await until(()=>rebuilt.s.host===1)
  const res=await join(code,a.joined.token)
  assert.equal(res.s.host,1)
  for(let c of [...seats.slice(2),res])c.send({type:'leave'})
  await until(()=>rebuilt.s.phase==='end')
  assert.equal(rebuilt.s.winner,1);assert.equal(new Set(rebuilt.s.standings.map(r=>r.place)).size,capacity)
  rebuilt.send({type:'again'})
  await until(()=>rebuilt.s.phase==='lobby')
  assert.equal(rebuilt.s.players.length,1)
  assert.equal(rebuilt.s.id,0);assert.equal(rebuilt.s.host,0)
  rebuilt.send({type:'leave'});await until(()=>!sockets.size)
  console.log(JSON.stringify({school,capacity,step,at:new Date().toISOString(),pass:true}))
 }
}finally{
 clearInterval(timer)
 for(const c of sockets)c.ws.close()
 server.kill()
}
