require('./devcache.cjs')
const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const t=await b.newPage()
 t.on('websocket',s=>{console.log(s.url().split('?')[0]);s.on('framesent',m=>console.log('out',JSON.parse(m.payload).type));s.on('framereceived',m=>console.log('signal',JSON.parse(m.payload).type));s.on('socketerror',console.log)})
 await t.goto(require('url').pathToFileURL(process.cwd()+'/public/index.html').href.replace('index.html','vendor/LICENSE-three').replace('LICENSE-three','three.tsl.min.js'))
 t.on('pageerror',e=>console.log(e.message)); t.on('console',m=>console.log(m.type(),m.text().slice(0,180)))
 await t.addScriptTag({path:'public/vendor/peerjs.min.js'})
 const result=await t.evaluate(()=>new Promise(resolve=>{
 let host,guest;const id='f07-check-'+crypto.getRandomValues(new Uint32Array(1))[0]
 const done=v=>{resolve(v);host?.destroy();guest?.destroy()}
 setTimeout(()=>done('timeout'),16000)
 host=new Peer(id,{debug:2,secure:true,config:{iceServers:[]}})
 host.on('error',e=>done('host '+e.type))
 host.on('connection',c=>c.on('data',d=>c.send(d+' OK')))
 host.on('open',()=>{console.log('open');guest=new Peer(id+'-b',{debug:3,config:{iceServers:[]}})
 guest.on('error',e=>done('guest '+e.type))
 guest.on('open',()=>{console.log('guest');const c=guest.connect(id,{serialization:'json',reliable:true});c.on('open',()=>c.send('hello'));c.on('data',x=>done(x))})})
 }))
 console.log(result)
 }finally{await b.close()}
})()
