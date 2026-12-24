// Each participant loads the deployed WebRTC transport with its own module
// globals. No peer, server, network clock or state packet is mocked.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {open}=require('./online-guard.cjs')
const tag=process.argv[2]
assert(/^web[a-z0-9_-]+$/.test(tag))
const base='review/polish/'+tag
const log=data=>{
 const entry=JSON.stringify({...data,at:new Date().toISOString()})
 console.log(entry)
 fs.appendFileSync(base+'.jsonl',entry+'\n')
}
async function run(){
 const {website}=await import('../public/friends.mjs')
 const render=process.argv.includes('--render')
 const browser=await open(render)
 const errors=[]
 try{
  const pool=await browser.newPage({viewport:{width:480,height:340}})
  pool.on('pageerror',e=>{errors.push(e.name);log({error:e.name,message:e.message.split('://')[0].slice(0,85)})})
  pool.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('?')[0].slice(0,130))})
  // Load the public HTTPS origin and start the network layer independently
  // of the UI so the other five seats do not allocate five renderers.
  await pool.route('**/game.js',r=>r.fulfill({contentType:'application/javascript',body:'window.ready=true'}))
  const res=await pool.goto(website,{timeout:55000})
  assert.equal(res.status(),200)
  const imports=Object.fromEntries(['world','navigation','loadout','arsenal','distribution'].map(n=>['f07/'+n+'.mjs',website+'/'+n+'.js']))
  const stations=[]
  async function create(){
   const name='station'+stations.length
   await pool.evaluate(name=>{document.body.append(Object.assign(document.createElement('iframe'),{name}))},name)
   const page=pool.frame({name})
   stations.push(page)
   await page.setContent('<!doctype html><meta charset=utf-8><div id="connection"></div><script type="importmap">'+JSON.stringify({imports})+'</script><script src="'+website+'/vendor/peerjs.min.js"></script>')
   await page.evaluate(async origin=>{
    const {openRoom}=await import(origin+'/portable.js')
    const {decoder,wireVersion}=await import(origin+'/wire.js')
    window.closes=0;window.framesSeen=0
    window.send=o=>ws.send(JSON.stringify(o))
    window.join=m=>{
     const decode=decoder()
     window.snap=null
     window.ws=openRoom(m,()=>{},(cn,en)=>en)
     ws.onopen=()=>send({...m,wire:wireVersion})
     ws.onclose=()=>window.closes++
     ws.onmessage=({data})=>{
      const s=decode(JSON.parse(data))
      if(s.event==='joined')window.ticket=s
      if(s.event==='probe')send({type:'echo',n:s.n})
      if(s.event==='error')throw Error('join failed '+s.reason)
      if(s.event==='state'){
       window.snap=s;window.p=s.players[s.id];window.framesSeen++
       if(s.players.length===6&&s.phase==='play')window.noBots=s.players.every(q=>!q.bot)
      }
     }
    }
   },website)
   return page
  }
  log({test:'production HTTPS and six RTC clients',http:res.status()})
  await require('./party.cjs').run(browser,create,log,errors,base,!render,render?website:null)
  const clients=await Promise.all(stations.map(f=>f.evaluate(()=>({seen:window.framesSeen,noBots:window.noBots,closes:window.closes}))))
  assert(clients.length===(render?5:6)&&clients.every(c=>c.seen>60&&c.noBots))
  log({clients,pass:true})
 }finally{
  if(errors.length)log({errors:errors.slice(0,4)})
  await browser.close()
 }
}
run().catch(e=>{log({failed:true,message:e.message.split('://')[0].slice(0,182)});process.exitCode=1})
