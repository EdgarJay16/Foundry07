// No browser or public network needed for this check.
import vm from 'node:vm'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {resolve,basename,posix} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const directory=process.argv.find(a=>a.startsWith('--dist='))?.slice(7)
const web=directory?resolve(directory):existsSync('.site/dist/index.html')?resolve('.site/dist'):resolve('..',basename(process.cwd())+'-site','dist')
const get=name=>readFileSync(resolve(web,name))
const index=get('index.html').toString()
const aliases=JSON.parse(index.split('type="importmap">')[1].split('</script>')[0]).imports
const modules=new Map()
const load=path=>{
 if(!modules.has(path))modules.set(path,new vm.SourceTextModule(get(path).toString(),{identifier:path}))
 return modules.get(path)
}
await load('game.js').link((spec,from)=>load(aliases[spec]?.slice(1)||posix.join(posix.dirname(from.identifier),spec)))
assert(modules.size>=45)
for(const entry of ['base-stage.js','sound.js','render.js','game.js','melee.js','weapon-actions.js','field-weave.js'])
 assert(modules.has(entry),entry+' missing from game graph')
assert(index.includes('data-foundry-web')&&index.includes('vendor/peerjs.min.js'))
for(const file of ['vendor/peerjs.min.js','web.css','design.css','customize.css'])assert(get(file).length>500)
const files=readdirSync(resolve(web,'assets'),{recursive:true,withFileTypes:true}).filter(d=>d.isFile())
const assets=resolve('public/assets')
const expected=readdirSync(assets,{recursive:true}).filter(n=>/\.(?:glb|png|jpg|wav|mp3)$/.test(n))
assert.equal(files.length,expected.length)
for(const name of expected)assert(existsSync(resolve(web,'assets',name+(name.endsWith('.glb')?'.bin':''))),name)
assert(get('assets/base.mp3').equals(readFileSync(resolve(assets,'base.mp3'))))
let models=0
for(const file of files){
 const data=readFileSync(resolve(file.parentPath,file.name))
 if(file.name.endsWith('.glb.bin')){
  const glb=gunzipSync(data)
  assert.equal(glb.toString('ascii',0,4),'glTF')
  assert.equal(glb.readUInt32LE(8),glb.length)
  assert(glb.equals(readFileSync('public/assets/'+file.name.slice(0,-4))))
  models++
 }
}
assert.equal(models,expected.filter(n=>n.endsWith('.glb')).length)
console.log(JSON.stringify({modules:modules.size,assets:files.length,losslessModels:models,pass:true}))
