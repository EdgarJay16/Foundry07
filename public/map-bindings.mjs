import * as T from 'three/webgpu'

// Decoded maps live across matches. Three's sampler copies subscribe to
// texture disposal, retaining their node graphs after a stage is evicted.
// Record only subscriptions created synchronously by this stage's draws.
// Our vendored three.webgpu Sampler keeps one private #dropTexture callback
// per instance (including clones), so removal uses the original identity.
// Keep each pair once here as well, even when a sampler alternates targets.
let active=null
class AtlasTexture extends T.Texture{
 addEventListener(type,listener){
  if(type==='dispose'&&active?.maps.has(this)&&!this.hasEventListener(type,listener)){
   active.hooks.get(this).add(listener)
  }
  super.addEventListener(type,listener)
 }
}
export class StaticMaps extends T.TextureLoader{
 async loadAsync(path,onProgress){
  return new AtlasTexture().copy(await super.loadAsync(path,onProgress))
 }
}


// Keep the original 512px cube faces and half-float CubeUV chain for the
// shared outdoor sky. A controlled target lets range teardown detach its
// own sampler subscriptions without invalidating cached world lighting.
const probes=new WeakMap()
export function outdoorProbe(renderer,sky){
 let probe=probes.get(sky)
 if(probe)return probe
 const side=2**Math.floor(Math.log2(sky.image.width*.25))
 // Three's CubeUV packing reserves a strip for small rough mips.
 const rt=new T.RenderTarget(3*Math.max(side,112),4*side,{
  type:T.HalfFloatType,format:T.RGBAFormat,colorSpace:T.LinearSRGBColorSpace,
  minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false
 })
 probe=rt.texture=new AtlasTexture().copy(rt.texture)
 probe.name='Foundry / ambient'
 probe.mapping=T.CubeUVReflectionMapping
 probe.isPMREMTexture=true
 rt.scissorTest=true
 const filter=new T.PMREMGenerator(renderer)
 try{filter.fromEquirectangular(sky,rt)}
 catch(error){rt.dispose();throw error}
 finally{filter.dispose()}
 function release(){
  sky.removeEventListener('dispose',release)
  probes.delete(sky)
  rt.dispose()
 }
 sky.addEventListener('dispose',release)
 probes.set(sky,probe)
 return probe
}

export function mapBindings(renderer,textures,probe){
 // Leave environment generation and the HUD sheet outside this scope.
 // Install renderer-owned lifetimes before recording the stage's hooks.
 const maps=new Set(textures.slice(1,23).filter(t=>t instanceof AtlasTexture))
 for(const map of maps)renderer.initTexture(map)
 // The probe was already initialized by PMREMGenerator. Calling
 // initTexture on an existing render target would recreate its storage.
 if(probe instanceof AtlasTexture&&probe.isPMREMTexture)maps.add(probe)
 const hooks=new Map()
 for(const map of maps)hooks.set(map,new Set())
 const scope={maps,hooks}
 return {
  draw(fn,state,dt,t){
   const previous=active
   active=scope
   try{return fn(state,dt,t)}finally{active=previous}
  },
  dispose(){
   for(const [map,set] of hooks)for(const listener of set)map.removeEventListener('dispose',listener)
   hooks.clear();maps.clear()
  }
 }
}
