// Syntax, export-name and import graph checks on the packaged modules. Does
// not execute the game, create a renderer or connect to a signaling service.
import vm from 'node:vm'
import {readSync,openSync,closeSync,fstatSync} from 'node:fs'
import {resolve,basename} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const file=resolve('..',basename(process.cwd())+'.html')
const fd=openSync(file,'r'),bytes=Buffer.alloc(4200000)
try{readSync(fd,bytes,0,bytes.length,fstatSync(fd).size-bytes.length)}
finally{closeSync(fd)}
const source=JSON.parse(bytes.toString('utf8').split('id="source">')[1].split('</script>')[0])
const mods=new Map(Object.entries(source).map(([n,s])=>['f07/'+n,new vm.SourceTextModule(s,{identifier:'f07/'+n})]))
for(const n of ['three','three/webgpu'])mods.set(n,mods.get('f07/vendor/three.webgpu.min.js'))
mods.set('three/tsl',mods.get('f07/vendor/three.tsl.min.js'))
const resolveName=(specifier,from)=>{
 assert(mods.has(specifier),'Unresolved '+specifier+' from '+from.identifier)
 return mods.get(specifier)
}
const root=mods.get('f07/game.mjs')
await root.link(resolveName)
const reachable=Array.from(new Set(mods.values())).filter(m=>m.status==='linked').length
for(const m of mods.values())if(m.status==='unlinked')await m.link(resolveName)
const hash=createHash('sha256')
for(const name of ['portable.mjs','portable-core.mjs','navigation.mjs','world.mjs','wire.mjs','distribution.mjs','support.mjs','deploy.mjs','precision.mjs','cover.mjs','loadout.mjs','arsenal.mjs']){
 const code=source[name]
 assert(code,'Missing '+name)
 hash.update(code)
}
console.log(JSON.stringify({file:basename(file),linked:Object.keys(source).length,reachable,roomLogic:hash.digest('hex'),pass:true}))
