// Read back the same camera on the first frame of a pan and eight frames later.
// Use fixed animation time, no moving characters, fixed render scale and repeat the test
// across reflection update phases. The camera and world still use the real game pipeline.
const fs=require('node:fs')
module.exports=async(t,shot,prefix)=>{
 const runs=[]
 for(const [label,x,y,z,yaw,pitch] of [['wet',-100,0,84,.14,-.23],['freight',-19,0,86,-.11,.02],['hall',-35,0,21,.39,.15],['bridge',-22,18,-37,.25,.26],['tunnel',38,-4,41,0,0]]){
  const results=await t.evaluate(async({x,y,z,yaw,pitch})=>{
   let base=r.draw
   const canvas=document.createElement('canvas'),w=canvas.width=innerWidth,h=canvas.height=innerHeight
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   function grab(){ctx.drawImage(document.querySelector('#world'),0,0,w,h);return ctx.getImageData(0,0,w,h).data}
   const sum=[],aims=[],moved=[]
   await new Promise(resolve=>{
    let j=-26,first,settled,reference
    r.draw=()=>{
     let step=j%23
     const pan=j>=0&&step<12
     base({play:true,id:0,players:[],loc:{x,y,z,peek:0},items:'',drops:[],zone:null,yaw:yaw+(pan?.142:0),pitch,weapon:2,ads:0,kick:0,pace:0,sway:0,hurt:0,swap:0,loading:0,reload:0},1/60,7.5)
     if(j>=0){
      if(step===0||step===12)first=grab()
      if(step===7||step===19)settled=grab()
      if(step===10||step===22){
       const final=grab()
       function compare(a,b){
        let hi=0,delta=0,n=0
        for(let v=4;v<h-4;v+=2)for(let u=4;u<w-4;u+=2){
         if(u>w*.55&&v>h*.54)continue
         const i=4*(v*w+u)
         const d=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3
         if(d>10)hi++
         delta+=d;n++
        }
        return [delta/n,hi*100/n]
       }
       moved.push(compare(first,final));sum.push(compare(settled,final))
       if(!pan){if(reference)aims.push(compare(reference,final));reference=final}
      }
     }
     if(++j>=23*6){r.draw=()=>base({play:true,id:0,players:[],loc:{x,y,z,peek:0},items:'',drops:[],zone:null,yaw,pitch,weapon:2,ads:0,kick:0,pace:0,sway:0,hurt:0,swap:0,loading:0,reload:0},1/60,7.5);resolve()}
    }
    window.undoReview=()=>{r.draw=base}
   })
   const avg=v=>[0,1].map(i=>+(v.reduce((a,b)=>a+b[i],0)/v.length).toFixed(5))
   return {moving:avg(moved),held:avg(sum),repeat:avg(aims)}
  },{x,y,z,yaw,pitch})
  console.log(label,results)
  runs.push({label,...results})
  await shot('-'+label)
  await t.evaluate(()=>undoReview())
 }
 fs.writeFileSync('review/'+prefix+'-variation.json',JSON.stringify(runs,null,2))
}
