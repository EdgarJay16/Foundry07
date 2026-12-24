// Offscreen contact sheets, no network services, no user browser profile.
const fs=require('node:fs'),path=require('node:path')
const out=path.join(__dirname,'..','review','polish')
const root=path.join(__dirname,'..','public')
const imports={'three/webgpu':'/vendor/three.webgpu.min.js',three:'/vendor/three.webgpu.min.js','three/tsl':'/vendor/three.tsl.min.js'}
async function review(){
 const browser=await require('./online-guard.cjs').open()
 try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
   const {hostname,pathname}=new URL(route.request().url())
   if(hostname!=='art.invalid')return route.abort()
   if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports})+'</script>'})
   if(!/^\/(vendor\/)?[\w.-]+\.m?js$/.test(pathname))return route.abort()
   let body=fs.readFileSync(path.join(root,pathname),'utf8')
   if(pathname==='/campus-atlas.mjs')body+='\nexport {printAtlas}'
   if(pathname==='/campus-render.mjs')body+='\nexport {plasterStudy}'
   if(pathname==='/foundry.mjs')body+='\nexport {stencilSheet}'
   return route.fulfill({contentType:'text/javascript',body})
  })
  await page.goto('http://art.invalid/')
  const result=await page.evaluate(async()=>{
   const {campusPlan,societies,departments}=await import('/campus.mjs')
   const {printAtlas,prints}=await import('/campus-atlas.mjs')
   const {plasterStudy}=await import('/campus-render.mjs')
   const {stencilSheet}=await import('/foundry.mjs')
   const all=Object.values(prints),plan=campusPlan()
   const ids=plan.rooms.map(r=>(r.kind==='class'?'class':r.kind==='studio'?'studio':'dept')+(r.kind==='studio'?r.series-9:r.series))
   if(ids.some(key=>!prints[key])||new Set(ids).size!==20||societies.length!==9||departments.length!==8)throw Error('incomplete wall art')
   for(let a of all)for(let b of all){
    if(a===b)continue
    if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)throw Error('atlas overlap')
   }
   const atlas=printAtlas(2,plan,plasterStudy(2)).image
   const ink=stencilSheet(false).map.image
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   c.width=1080;c.height=720
   for(const [j,id] of [...societies.keys()].entries()){
    const {x,y,w,h}=prints['class'+id]
    ctx.drawImage(atlas,x,y,w,h,j%3*360,Math.floor(j/3)*180,360,180)
   }
   for(let i=0;i<4;i++){
    const {x,y,w,h}=prints['dept'+(i*2+1)]
    ctx.drawImage(atlas,x,y,w,h,i*270,540,270,180)
   }
   const clubs=c.toDataURL('image/jpeg',.94)
   c.width=1024;c.height=512
   ctx.fillStyle='#767f83';ctx.fillRect(0,0,1024,512)
   ctx.drawImage(ink,0,0,2048,1024,0,0,1024,512)
   const murals=c.toDataURL('image/jpeg',.94)
   return {clubs,murals,rooms:ids.length,tiles:all.length}
  })
  if(errors.length)throw Error(errors.join(', '))
  fs.mkdirSync(out,{recursive:true})
  for(const key of ['clubs','murals']){
   fs.writeFileSync(path.join(out,key+'.jpg'),Buffer.from(result[key].split(',')[1],'base64'))
  }
  console.log(out,{rooms:result.rooms,tiles:result.tiles})
 }finally{await browser.close()}
}
review().catch(e=>{console.error(e);process.exitCode=1})
