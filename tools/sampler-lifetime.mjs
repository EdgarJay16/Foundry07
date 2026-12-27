// Node-only regression for the local Three.js sampler fix. Expose the
// private class in this test process only. Nothing is written to the bundle.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const target=new URL('../public/vendor/three.webgpu.min.js',import.meta.url)
const hooks=registerHooks({
 resolve(id,ctx,next){
  if(id==='three/webgpu')return {url:target.href,shortCircuit:true}
  return next(id,ctx)
 },
 load(url,ctx,next){
  if(url!==target.href)return next(url,ctx)
  const source=readFileSync(target,'utf8')
  const setter=source.indexOf('set texture(')
  const symbol=source.slice(source.lastIndexOf('class ',setter),setter).match(/^class (\w+) extends/)[1]
  return {format:'module',shortCircuit:true,source:source+'\nexport { '+symbol+' as TestSampler };'}
 }
})
const {TestSampler,Texture,TextureLoader}=await import(target)
const {StaticMaps,mapBindings}=await import('../public/map-bindings.mjs')
hooks.deregister()
const count=t=>t._listeners?.dispose?.length||0
const a=new Texture(),b=new Texture(),s=new TestSampler('color',a)
const copy=s.clone()
assert.equal(count(a),2)
for(let i=0;i<25000;i++)s.texture=i%2?b:a
assert.equal(count(a),1)
assert.equal(count(b),1)
a.dispose()
assert.equal(copy.texture,null)
assert.equal(s.texture,b,'retired map must not invalidate the new binding')
s.texture=null
assert.equal(count(b),0)
// Cross-stage textures retain renderer hooks but release all temporary ones.
const loader=TextureLoader.prototype.loadAsync
TextureLoader.prototype.loadAsync=async()=>new Texture()
let atlas
try{atlas=await new StaticMaps().loadAsync('test')}
finally{TextureLoader.prototype.loadAsync=loader}
const persistent=()=>{}
atlas.addEventListener('dispose',persistent)
for(let j=0;j<8;j++){
 const scope=mapBindings({initTexture(){}},[null,atlas])
 const binding=new TestSampler('albedo',null)
 scope.draw(()=>{
  for(let i=0;i<1000;i++)binding.texture=i%2?atlas:b
 })
 assert.equal(count(atlas),2)
 scope.dispose()
 assert.equal(count(atlas),1)
 assert(atlas.hasEventListener('dispose',persistent))
 assert.equal(count(b),0)
}
console.log('PASS independent cloned samplers, 25000 swaps, 8 map lifetimes')
