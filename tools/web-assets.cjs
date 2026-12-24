// Verify the deployed browser payload in an isolated Chrome without GPU allocation.
require('./devcache.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const path=require('node:path')
const tag=process.argv[2]
assert(/^web[0-9a-z_-]+$/.test(tag))
;(async()=>{
 const {website}=await import('../public/friends.mjs')
 const browser=await require('./online-guard.cjs').open()
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const hashes={}
  for(const name of Object.keys(require('./web-files.json'))){
   if(name==='index.html'||name.endsWith('.txt'))continue
   hashes[name]=createHash('sha256').update(fs.readFileSync(path.resolve('.site/dist',name))).digest('hex')
  }
  // Pause only the initial game bootstrap. Fetch the real client as part of the verification.
  await page.route('**/game.js',route=>route.fulfill({contentType:'text/javascript',body:'window.verifiedPage=true'}),{times:1})
  const r=await page.goto(website,{timeout:45000})
  assert.equal(r.status(),200)
  await page.waitForFunction(()=>window.verifiedPage)
  await page.screenshot({path:'review/polish/'+tag+'-loading.jpg',quality:89})
  const report=await page.evaluate(async expected=>{
   if(!isSecureContext)throw Error('Secure context required')
   const {GLTFLoader}=await import('/vendor/GLTFLoader.js')
   const render=await import('/render.js')
   if(!render.createRenderer)throw Error('Missing renderer')
   let next=0,verified=0,models=0,wav=0,textures=0,meshCount=0,total=0
   const entries=Object.entries(expected),errors=[]
   const ctx=new OfflineAudioContext(2,1,48000)
   async function one([file,hash]){
    const res=await fetch('/'+file,{signal:AbortSignal.timeout(50000)})
    if(!res.ok)throw Error('HTTP '+res.status)
    const raw=await res.arrayBuffer()
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('')
    if(digest!==hash)throw Error('content mismatch')
    total+=raw.byteLength
    if(file.endsWith('.bin')){
     const model=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
     if(new DataView(model).getUint32(0,true)!==0x46546c67)throw Error('invalid glTF')
     if(file==='assets/2.glb.bin'){
      const doc=await new GLTFLoader().parseAsync(model,'')
      doc.scene.traverse(obj=>{if(obj.isMesh)meshCount++})
     }
     models++
    }else if(file.endsWith('.wav')){
     const clip=await ctx.decodeAudioData(raw)
     if(!clip.length)throw Error('invalid audio')
     wav++
    }else if(file.endsWith('.png')||file.endsWith('.jpg')){
     const tex=await createImageBitmap(new Blob([raw]))
     tex.close();textures++
    }
    verified++
   }
   async function worker(){
    while(next<entries.length){
     const pair=entries[next++]
     try{await one(pair)}catch{try{await one(pair)}catch(e){errors.push([pair[0],e.message.slice(0,62)])}}
    }
   }
   await Promise.all([worker(),worker(),worker()])
   return {verified,models,wav,textures,meshCount,total,errors}
  },hashes)
  console.log(JSON.stringify(report).slice(0,700))
  fs.writeFileSync('review/polish/'+tag+'.json',JSON.stringify(report)+'\n')
  assert.equal(report.verified,Object.keys(hashes).length)
  assert(report.meshCount>0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1})
