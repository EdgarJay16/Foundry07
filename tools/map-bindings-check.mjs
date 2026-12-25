// Run with tools/three-alias.mjs. This is a lifecycle test, not a GPU timer.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {StaticMaps,mapBindings} from '../public/map-bindings.mjs'

// Replace only the browser image decoder. Loading, adding and removing
// disposal subscriptions still go through the project's Three modules.
class Ready extends EventTarget{
 width=16
 height=16
 complete=true
 set src(_){queueMicrotask(()=>this.dispatchEvent(new Event('load')))}
}
const loader=new StaticMaps()
globalThis.document={createElementNS:()=>new Ready()}
let atlas,other,sky
try{
 ;[atlas,other,sky]=await Promise.all(['atlas','other','sky'].map(p=>loader.loadAsync(p+'.jpg')))
}finally{delete globalThis.document}
assert(atlas.isTexture&&atlas.image.width===16)
const calls={driver:0,shared:0,foreign:0,stage:0,second:0}
const initialized=new Set(),driver=()=>calls.driver++
const renderer={initTexture(map){
 if(initialized.has(map))return
 map.addEventListener('dispose',driver)
 initialized.add(map)
}}
const foreign=new T.Texture()
const permanent=()=>calls.shared++
atlas.addEventListener('dispose',permanent)
const assetSet=[sky,atlas,atlas,other]
for(let i=0;i<120;i++){
 const a=mapBindings(renderer,assetSet),b=mapBindings(renderer,assetSet)
 const first=()=>calls.stage++,second=()=>calls.second++
 const transient=()=>{}
 const error=new Error('interrupted frame')
 const result=a.draw((state,dt,t)=>{
  assert(state.active&&t===4&&dt===1/60)
  atlas.addEventListener('dispose',first)
  atlas.addEventListener('dispose',first)
  atlas.addEventListener('dispose',permanent)
  other.addEventListener('dispose',transient)
  other.removeEventListener('dispose',transient)
  assert.throws(()=>b.draw(()=>{
   atlas.addEventListener('dispose',second)
   throw error
  }),e=>e===error)
  other.addEventListener('dispose',first)
  return true
 },{active:true},1/60,4)
 assert(result)
 a.dispose();a.dispose()
 assert(!atlas.hasEventListener('dispose',first))
 assert(!other.hasEventListener('dispose',first))
 assert(atlas.hasEventListener('dispose',second))
 assert(atlas.hasEventListener('dispose',permanent))
 b.dispose()
 assert(!atlas.hasEventListener('dispose',second))
}
const scope=mapBindings(renderer,assetSet)
scope.draw(()=>{for(const t of [sky,foreign])t.addEventListener('dispose',()=>calls.foreign++)})
scope.dispose()
for(const t of [sky,atlas,other,foreign])t.dispose()
assert.equal(initialized.size,2)
assert.deepEqual(calls,{driver:2,shared:1,foreign:2,stage:0,second:0})
console.log('PASS shared texture ownership, interrupted draws and 240 independent scene lifetimes',calls)
