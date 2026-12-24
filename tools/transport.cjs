// Exercise the actual packed referee, signaling transport and backpack UI without a 3D context.
// The renderer has its own profile runs. Successful checks here only describe transport and UI.
const budget=require('./budget.cjs')
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const label=process.argv[2]||'p2p'
assert.match(label,/^[a-zA-Z0-9_-]+$/)
const path='review/polish/'+label,file=process.cwd()+'.html'
const log=o=>{let line=JSON.stringify({...o,at:new Date().toISOString()});console.log(line);fs.appendFileSync(path+'.jsonl',line+'\n')}
function extracted(){
 const fd=fs.openSync(file,'r')
 function text(at,n){const buf=Buffer.alloc(n);fs.readSync(fd,buf,0,n,at);return buf.toString('utf8')}
 const start=text(0,350000),tail=text(fs.fstatSync(fd).size-3800000,3800000)
 fs.closeSync(fd)
 const style=start.match(/<style>[\s\S]*?<\/style>/g).join('')
 const peer=start.match(/<script>[^]*?<\/script>/)[0]
 const modules=JSON.parse(tail.split('id="source">')[1].split('</script>')[0])
 const selected={}
 for(let name of ['arena','campus','world','wire','distribution','scavenge','outfit','support','deploy','wheel','precision','cover','loadout','gear','arsenal','backpack','navigation','portable-core','portable'])selected[name+'.mjs']=modules[name+'.mjs']
 return '<!doctype html><meta charset="utf-8">'+style+'<div id="connection"></div><div id="hud"></div>'+peer+
 '<script type="application/json" id="source">'+JSON.stringify(selected).replaceAll('<','\\u003c')+'</script>'
}
async function run(){
 await budget.startMonitor()
 const party=process.argv[1].endsWith('party.cjs')
 const six=process.argv.includes('--six')
 const ui=extracted(),errors=[]
 const shell=require('node:path').join(require('./devcache.cjs').tmp,'kit-view.html')
 fs.writeFileSync(shell,'<!doctype html><meta charset="utf-8">')
 const b=await chromium.launch({channel:'chrome',headless:true,args:[party?'--enable-gpu':'--disable-gpu','--mute-audio','--disable-gpu-shader-disk-cache','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 budget.track(b)
 let host,guest,pool,count=0
 async function create(separate=false){
  let page=separate?null:pool
  if(!page){
   page=await b.newPage({viewport:party?{width:480,height:300}:{width:1280,height:720}})
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
   page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().split('?')[0]);console.error('browser',errors.at(-1))}})
   await page.goto(pathToFileURL(shell).href)
  }
  if(!separate&&(party||six)){
   // Independent module globals and real Peer/RTC objects within one renderer.
   pool=page
   const name='guest'+count++
   await pool.evaluate(name=>{document.body.append(Object.assign(document.createElement('iframe'),{name}))},name)
   page=pool.frame({name})
  }
  await page.setContent(ui)
  await page.evaluate(async rack=>{
   window.f07Asset=()=>rack
   const L=(a,b)=>a,imports={}
   for(let [path,source] of Object.entries(JSON.parse(document.querySelector('#source').textContent)))imports['f07/'+path]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
   document.head.append(Object.assign(document.createElement('script'),{type:'importmap',textContent:JSON.stringify({imports})}))
   const {openRoom}=await import('f07/portable.mjs')
   const {decoder,wireVersion}=await import('f07/wire.mjs')
   const {backpack}=await import('f07/backpack.mjs')
   const {lootFor}=await import('f07/distribution.mjs')
   const send=o=>ws.send(JSON.stringify(o))
   window.send=send
   window.bag=backpack(L,send,()=>{},()=>{})
   window.join=m=>{
    const decode=decoder()
    window.ws=openRoom(m,()=>{},L)
    window.snap=null
    ws.onopen=()=>send({...m,wire:wireVersion})
    ws.onclose=()=>window.closes++
    ws.onmessage=({data})=>{
     const raw=JSON.parse(data),s=decode(raw)
     if(raw.event==='frame')send({type:'seen',round:s.round,at:s.time})
     if(s.event==='joined')window.ticket=s
     if(s.event==='probe')send({type:'echo',n:s.n})
     if(s.event==='state'){
      window.snap=s;window.p=s.players[s.id]
      if(bag.visible)bag.draw(s,p)
     }
     if(s.event==='inventory')bag.message(s.result)
    }
   }
   window.closes=0
   const {gunFor}=await import('f07/loadout.mjs')
   const {inReach}=await import('f07/arsenal.mjs')
   const {distance}=await import('f07/world.mjs')
   const {path}=await import('f07/navigation.mjs')
   const {quickWheel}=await import('f07/wheel.mjs')
   window.wheel=quickWheel(L,send,()=>{})
   window.scavenge=()=>{
    let seq=0,route=[],next=0,attempt=0
    window.walk=setInterval(()=>{
     if(p.weapon!==3||!p.hp){clearInterval(walk);return}
     const visible=lootFor(snap.seed).flatMap((l,i)=>snap.items[i]==='1'&&gunFor(l.t)>=0&&l.y===0?[{l,i,d:distance(l,p)}]:[]).sort((a,b)=>a.d-b.d)
     const hand=visible.find(k=>inReach(p,k.l))
     if(hand){send({type:'take',i:hand.i});return}
     if(next<=snap.time){
      route=path(p,visible[attempt++%3].l);next=snap.time+4.2
     }
     while(route.length&&distance(p,route[0])<.8)route.shift()
     const goal=route[0]||p
     send({type:'input',seq:++seq,x:goal.x-p.x,z:goal.z-p.z,run:true,yaw:0,pitch:-.38})
    },1000/30)
   }
  },pathToFileURL(process.cwd()+'/public/assets/rack.png').href)
  return page
 }
 try{
  if(party||six)return await require('./party.cjs').run(b,create,log,errors,path,six)
  host=await create()
  await host.evaluate(()=>join({type:'create',name:'ATLAS'}))
  await host.waitForFunction(()=>window.ticket&&ws.state==='open',null,{timeout:40000})
  const code=await host.evaluate(()=>ticket.code)
  guest=await create()
  await guest.evaluate(code=>join({type:'join',name:'WING',air:true,code}),code)
  await guest.waitForFunction(()=>window.snap?.players.length===2)
  await host.evaluate(()=>send({type:'start'}))
  await guest.waitForFunction(()=>snap.phase==='play'&&snap.time>.1)
  await guest.evaluate(()=>send({type:'input',seq:1,jump:true,yaw:p.yaw,pitch:-.64}))
  await guest.waitForFunction(()=>!p.drop)
  assert(await guest.evaluate(()=>p.weapon===3&&snap.owned.filter(Boolean).length===1&&!snap.ammo.some(Boolean)))
  await guest.evaluate(()=>{wheel.open(snap,p);wheel.select(1)})
  await guest.waitForTimeout(240)
  await guest.screenshot({path:path+'-wheel.png'})
  await guest.evaluate(()=>{wheel.close();scavenge()})
  await guest.waitForFunction(()=>p.weapon!==3,null,{timeout:23000})
  const weapon=await guest.evaluate(()=>{clearInterval(walk);bag.open(snap,p);return p.weapon})
  await host.waitForFunction(w=>snap.players[1].weapon===w,weapon)
  assert.equal(await guest.evaluate(()=>p.bits),0)
  await guest.waitForTimeout(310)
  await guest.screenshot({path:path+'-bag.png'})
  const key=await guest.evaluate(()=>({code:ticket.code,token:ticket.token}))
  await guest.evaluate(()=>{bag.close();ws.close()})
  await host.waitForFunction(()=>!snap.players[1].online)
  await guest.evaluate(data=>join({type:'resume',...data}),key)
  await guest.waitForFunction(w=>snap?.players[1].online&&p.weapon===w&&p.bits===0,weapon)
  log({test:'P2P knife landing, gun pickup and slot rejoin',weapon,pass:true})
  await host.waitForFunction(()=>snap.phase==='end',null,{timeout:460000})
  await guest.waitForFunction(()=>snap.phase==='end')
  const result=await host.evaluate(()=>({seconds:snap.time,winner:snap.winner,seats:snap.standings.length}))
  assert.equal(result.winner,await guest.evaluate(()=>snap.winner))
  assert.equal(result.seats,7)
  await host.evaluate(()=>send({type:'again'}))
  await guest.waitForFunction(()=>snap.phase==='lobby')
  assert.equal(await guest.evaluate(()=>ticket.code),code)
  log({test:'P2P match and rematch',...result,errors:errors.length,pass:!errors.length})
  assert.equal(errors.length,0)
 }finally{await b.close()}
}
run().finally(()=>budget.stopMonitor()).catch(e=>{console.error(e);process.exitCode=1})
