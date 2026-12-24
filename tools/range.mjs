import {registerHooks} from 'node:module'
if(process.env.HOST!=='127.0.0.1')throw Error('Loopback tests only')
registerHooks({resolve(specifier,ctx,next){
 if(specifier==='./public/deploy.mjs'&&ctx.parentURL.endsWith('/server.mjs'))
  return {url:new URL('./yard.mjs',import.meta.url).href,shortCircuit:true}
 return next(specifier,ctx)
}})
await import('../server.mjs')
