// Exercise the release as shipped. Check names (not just totals), each
// stage's first request and the hash of every cloud model, texture and sound.
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const assets=fileURLToPath(new URL('../public/assets/',import.meta.url))
const source=readdirSync(assets,{recursive:true}).map(n=>n.replaceAll('\\','/'))
const models=files=>files.filter(f=>f.endsWith('.glb'))
const sounds=files=>files.filter(f=>f.endsWith('.wav'))
const music=files=>files.filter(f=>f.endsWith('.mp3'))
const baseModels=['0.glb','3.glb','crew.glb']
const skins=[4,5,6].flatMap(i=>['c','n','m'].map(c=>c+i+'.png'))
const baseImages=['base-hangar.jpg',...skins]
const backgrounds={relay:'field/atrium.wav',tide:'field/rolling.wav',school:'field/atrium.wav',train:'field/rolling.wav',foundry:'field/surf.wav'}
const canonical=f=>f.replace(/^(?:compact|stream)\//,'').replace(/^(pane|[cnm][012456])\.jpg$/,'$1.png')
const artwork=f=>/^(?:(?:stream|compact)\/)?(?:base-hangar|sky|starbay|estuary|campus-day|vapor|halo|yard|front|pane|[cnm][012456])\.(jpg|png)$/.test(f)
const unique=files=>[...new Set(files)].sort()
const same=(actual,expected,label)=>assert.deepEqual(unique(actual),unique(expected),label)
function sceneImages(map,lite){
 const extra={
  foundry:['sky.jpg','yard.png','pane.png',...[0,1,2].flatMap(i=>['c','n','m'].map(c=>c+i+'.png'))],
  school:['campus-day.jpg','c1.png'],
  relay:['estuary.jpg',...[0,1].flatMap(i=>['c','n','m'].map(c=>c+i+'.png'))],
  tide:['starbay.jpg',...[0,1].flatMap(i=>['c','n','m'].map(c=>c+i+'.png'))],
  train:['sky.jpg','c0.png','c1.png','m1.png',...(lite?[]:['n1.png'])]
 }
 return [...baseImages,'vapor.png','halo.png','front.png',...extra[map]]
}
async function releaseTags(page){
 const response=await page.request.get(new URL('/asset-url.mjs',page.url()).href)
 assert(response.ok(),'Missing release manifest')
 const encoded=(await response.text()).match(/\bconst tags=(\{[^\r\n]+\})/)
 assert(encoded,'Invalid release manifest')
 const tags=JSON.parse(encoded[1])
 assert(Object.values(tags).every(tag=>/^[a-f0-9]{16}$/.test(tag)))
 return tags
}
// Attach before navigation so even flights still in progress or interrupted
// before the first frame count as work. Timings alone miss those requests.
export function watchStage(page,{cloud=false,local=true,baseline=false}={}){
 const flights=[]
 let tags,files
 page.on('request',r=>{
  const url=new URL(r.url())
  if(url.pathname.startsWith('/assets/'))flights.push([url.pathname.slice(8),url.search])
 })
 const names=()=>flights.map(([f])=>f)
 async function inventory(){
  if(files)return
  if(cloud)tags=await releaseTags(page)
  files=tags?Object.keys(tags):source
  if(local&&!baseline)for(const select of [models,sounds,music])same(select(files),select(source),'Source and release '+select.name)
  assert(models(files).length&&sounds(files).length,'Asset inventory is empty')
  if(!baseline){
   assert(files.includes('base.mp3'),'Missing base score')
   for(const key of ['katana','pan','hammer'])for(const take of [0,1]){
    const clip='field/'+key+take+'.wav'
    assert(files.includes(clip),'Missing melee sound '+clip)
   }
  }
 }
 function check(list,label){
  const keys=new Set(list)
  for(const [f,query] of flights)if(keys.has(f)){
   assert(files.includes(f),label+' absent from inventory '+f)
   if(tags)assert.equal(query,'?v='+tags[f],label+' cache key '+f)
   assert(!/retry|undefined/.test(query),label+' fallback '+f)
  }
 }
 async function scene(map){
  await inventory()
  const first=!map,prefix=map||'base'
  const {base,lite}=await page.evaluate(()=>({base:!!r.stats.base,lite:!!r.stats.lite}))
  if(!baseline)assert.equal(base,first,prefix+' renderer')
  const requested=names(),meshes=models(requested),images=requested.filter(artwork)
  same(meshes,first?baseModels:models(files),prefix+' model set')
  if(!baseline){
   const expected=first?baseImages:sceneImages(map,lite)
   same(images.map(canonical),expected,prefix+' texture set')
   assert.equal(meshes.length,unique(meshes).length,prefix+' model fetched twice')
   assert.equal(images.length,unique(images).length,prefix+' texture fetched twice')
  }
  check([...meshes,...images],prefix)
  return {glb:unique(meshes).length,images:unique(images).length}
 }
 async function standby(activated=false){
  await inventory()
  if(activated){
   await page.evaluate(async()=>{window.qaMixer=await import('/sound.mjs')})
   await page.waitForFunction(()=>{
    const score=qaMixer.musicStatus()
    return score.base&&score.playing&&score.position>.05
   },null,{timeout:30000})
  }
  const clips=sounds(names()),tracks=music(names())
  // Starting the score can use byte ranges. Each request must still name
  // the same file. Map cards must not launch new WAV requests, even cached.
  assert.deepEqual(clips,activated?['click.wav']:[],'Lobby fetched combat audio before entering a room')
  same(tracks,activated?['base.mp3']:[],'Unexpected pregame streaming')
  check([...clips,...tracks],'Base audio')
 }
 async function audio(map,count){
  await inventory()
  const requested=names(),clips=sounds(requested),tracks=music(requested)
  const beds=unique(Object.values(backgrounds))
  const expected=sounds(files).filter(f=>!beds.includes(f)||f===backgrounds[map])
  const additional=beds.filter(f=>f!==backgrounds[map]&&clips.includes(f))
  assert.equal(count,expected.length,'Map sound bank size')
  same(clips,[...expected,...additional],map+' sound bank')
  if(!baseline)assert.equal(clips.length,unique(clips).length,map+' sound requested twice')
  same(tracks,music(files),'Base soundtrack')
  check([...clips,...tracks],map+' audio')
  return {wav:unique(clips).length,mp3:unique(tracks).length}
 }
 async function primed(map){
  // Do not call unlock() here. The room's own join event must preheat the
  // active sound bank before any test-driven playback or combat starts.
  await page.evaluate(async()=>{window.qaMixer=await import('/sound.mjs')})
  await page.waitForFunction(()=>{
   const status=qaMixer.diagnostics()
   if(status.failed.length)throw Error('Sound failure '+status.failed.join(','))
   return status.loads>=qaMixer.audioCount
  },null,{timeout:100000})
  const {loads,count}=await page.evaluate(()=>({loads:qaMixer.diagnostics().loads,count:qaMixer.audioCount}))
  const actual=await audio(map,count)
  assert.equal(loads,actual.wav)
  return actual
 }
 return {scene,audio,standby,primed}
}
