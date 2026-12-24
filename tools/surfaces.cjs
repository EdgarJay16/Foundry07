// Fixed exposure settle, no scripted post-capture color changes.
module.exports=async(t,shot)=>{
 const views=[
  ['stack',-100,0,89.9,.835,.221],
  ['doors',-96,0,94.4,.891,-.095],
  ['gallery',38,-.2,-54.8,-.091,.132],
  ['intake',-52,0,-41,0,.23],
  ['basin',-55,0,-58,-1.09,.014],
  ['freight',-15,0,81,.23,-.15],
  ['line',-31,0,67,.22,.05],
  ['hall',17.5,6,3,-.8,-.15]
 ]
 await t.evaluate(()=>{
  const draw=r.draw
  r.draw=(s,dt,t)=>{
   if(!window.spot)return draw(s,dt,t)
   const [x,y,z,yaw,pitch]=window.spot
   draw({play:true,id:0,players:[],loc:{x,y,z,peek:0},items:'',drops:[],zone:null,yaw,pitch,weapon:4,bits:13,ads:0,kick:0,pace:0,sway:0,hurt:0,swap:0,loading:0,reload:0},1/60,7.5)
  }
 })
 for(let [label,...v] of views){
  await t.evaluate(v=>window.spot=v,v);await t.waitForTimeout(1250)
  await shot('-'+label)
 }
}
