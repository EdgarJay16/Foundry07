const vendor=new URL('../public/vendor/',import.meta.url)
export async function resolve(specifier,context,next){
 const module={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}[specifier]
 if(module)return {url:new URL(module,vendor).href,shortCircuit:true}
 return next(specifier,context)
}
