import {output} from '../cloud/output.mjs'
// Bake the selector atlas from the project's clean, fixed-camera renders.
// Run after the graphics acceptance suite. This never opens a visible window.
import {open} from './online-guard.cjs'
import {resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
const base=process.argv[2]||output
const sectors=['high-local-view-3.jpg','school-high-local-view-1.jpg','train-review-high-0.jpg']
const source=sectors.map(f=>'data:image/jpeg;base64,'+readFileSync(resolve(base,f)).toString('base64'))
const browser=await open(false)
try{
 const p=await browser.newPage()
 const url=await p.evaluate(async source=>{
  const atlas=document.createElement('canvas')
  const w=1440,h=960
  atlas.width=w*3;atlas.height=h
  const ctx=atlas.getContext('2d',{alpha:false})
  ctx.imageSmoothingQuality='high'
  for(const [i,src] of source.entries()){
   const im=new Image()
   im.src=src;await im.decode()
   const f=[.436,.504,.51][i]
   const height=im.height*[.99,.95,.94][i],width=height*w/h
   const x=Math.max(0,Math.min(im.width-width,im.width*f-width*.5))
   const y=(im.height-height)*[.1,.9,.46][i]
   ctx.drawImage(im,x,y,width,height,i*w,0,w,h)
  }
  return atlas.toDataURL('image/jpeg',.92)
 },source)
 const data=Buffer.from(url.split(',')[1],'base64')
 writeFileSync('public/assets/sectors.jpg',data)
 console.log('Three original arena views',data.length,'bytes')
}finally{await browser.close()}
