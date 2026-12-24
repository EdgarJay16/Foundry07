// Only enumerate the hardware exposed to the isolated QA browser on loopback.
import {open} from '../tools/online-guard.cjs'
import {testHost} from './test-host.mjs'
const local=await testHost()
let b
try{
 b=await open(true,{lowPower:true,channel:process.argv.includes('--edge')?'msedge':'chrome'})
 const page=await b.newPage()
 await page.goto(local.url+'/cloud-info.mjs')
 const rows=await page.evaluate(async()=>{
  const rows=[]
  for(const powerPreference of ['low-power','high-performance']){
   const gl=document.createElement('canvas').getContext('webgl2',{powerPreference})
   const ext=gl?.getExtension('WEBGL_debug_renderer_info')
   const info=(await navigator.gpu?.requestAdapter({powerPreference}))?.info
   rows.push({powerPreference,gl:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',
    webgpu:info?[info.vendor,info.architecture,info.description]:null})
  }
  return rows
 })
 console.log(rows)
 const cdp=await b.newBrowserCDPSession()
 console.log((await cdp.send('SystemInfo.getInfo')).gpu.devices.map(d=>[d.vendorId,d.deviceString]))
}finally{await b?.close();local.stop()}
