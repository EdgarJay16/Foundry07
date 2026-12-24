// Review scene uses the live player renderer, lighting, PBR and post pipeline.
module.exports=async(t,shot)=>{
 await t.evaluate(()=>{
  const draw=r.draw
  window.pose='front'
  const base={x:-99,y:0,z:92.5}
  r.draw=(orig,dt,t)=>{
   let key=window.pose,gun=key.includes('sg')?5:key.includes('v21')?4:key.includes('pistol')?2:key.includes('knife')?3:key.includes('smg')?1:0
   const load=key.includes('load')?Number(key.match(/\d+$/)?.[0]??37)/100:0
   let close=key.includes('detail'),view=key.startsWith('arms'),stride=key.includes('walk')
   let q={id:2,x:base.x,y:0,z:base.z-(view?6:close?1.11:3.21),hp:92,weapon:gun,peek:key.includes('lean')?1:0,bits:key.includes('scope')?2:key.includes('equipped')?57:key.includes('can')?32:key.includes('mag')?8:key.includes('stop')?16:0,
    yaw:({front:2.85,side:1.59,back:.37,walk:2.1,detail:2.62,detailback:.47})[key]??2.87,
    crouch:+key.includes('crouch'),travel:stride?1.91:0,ads:false,pitch:stride?-.21:-.13,pace:+stride,speed:+stride,vy:0,load:0,heal:0,shot:0}
   let state={play:true,id:0,players:[q],loc:base,items:'',drops:[],zone:null,yaw:0,pitch:view?-.071:close?-.096:key.includes('crouch')?-.315:-.21,
    weapon:gun,bits:key.includes("remote")?0:q.bits,ads:key.includes('ads')?1:0,kick:0,pace:0,sway:0,hurt:0,swap:0,
    loading:Math.sin(Math.PI*load),reload:load}
   if(key.includes('solo'))state.players=[]
   if(!view)state.weapon=2
   return draw(state,dt,12.8)
  }
 })
 for(let k of (process.env.POSES||'front detail side back walk arms armsload armspistol armsknife armssmg').split(' ')){
  await t.evaluate(k=>window.pose=k,k);await t.waitForTimeout(890);await shot('-'+k)
 }
}
