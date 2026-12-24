// Run through Dev.cmd. Check the paths actually inherited by a Node process,
// including the values Windows programs use before any JS has run.
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..','.cache')
assert.equal(process.env.F07_DEV_CACHE,root)
const fields=fs.readFileSync(path.join(__dirname,'cache.env'),'utf8').trim().split(/\r?\n/)
for(const entry of fields){
 const [key,value]=entry.split('=')
 assert.equal(path.resolve(process.env[key]),path.resolve(root,value),key)
 assert(fs.statSync(process.env[key]).isDirectory())
}
assert.equal(path.resolve(os.tmpdir()),path.join(root,'tmp'))
assert.notEqual(path.parse(root).root.toLowerCase(),'c:\\')
;(async()=>{
 const {browserArgs}=await import('./open-web.mjs')
 const {website}=await import('../public/friends.mjs')
 for(const address of [website,'http://127.0.0.1:55117/?friends=1','http://localhost:7071/']){
  const args=browserArgs(address)
  assert.equal(args[0],'--user-data-dir='+path.join(root,'player'))
  assert.equal(args[1],'--disk-cache-dir='+path.join(root,'http'))
  assert.equal(args.at(-1),address)
 }
 assert.throws(()=>browserArgs('https://wrong.example/'))
 console.log(JSON.stringify({tempDrive:path.parse(os.tmpdir()).root,variables:fields.length,launchers:3,pass:true}))
})().catch(e=>{console.error(e.message);process.exitCode=1})
