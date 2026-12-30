// Geometry-independent mixing calculations. Distances and heights are in metres.
import {quarter,promenade,underArch} from './park-zones.mjs'
const sat=x=>Math.max(0,Math.min(1,x))
export const reports=['rifle','smg','pistol','blade','carbine','scatter','single','belt','pdw','heavy','twin','revolver']
export const strides=['metal','stone','splash','tile','grate','roof']
export const velocity=[770,410,352,0,694,389,886,728,463,748,376,424]
export const suppressedPitch=[.91,1.065,1.14,1,.985,1,.77,.85,1.17,.815,1,1]
export const reloadPitch=[.93,1.12,1.21,1,1.03,.856,.88,.786,1.154,.851,.93,1.055]
// Reference distance, pre-limiter gain, contribution to reflected energy,
// shell bounce gain. The manually opened twin does not eject on firing.
const styles={
 rifle:[12.4,.96,1.03,.078],smg:[8.3,.9,.64,.054],pistol:[8.75,.92,.72,.056],
 carbine:[10,.94,.89,.066],scatter:[12.8,1.02,1.13,.086],single:[14.5,1.04,1.25,.098],
 belt:[11,.82,.86,.064],pdw:[7.9,.86,.61,.05],heavy:[12.2,.96,1.07,.081],
 revolver:[11.8,.97,.98,0],twin:[12.6,1.03,1.13,0],quiet:[4.2,.91,.23,.066]
}
const profiles=new Map(Object.entries(styles).map(([key,[ref,gain,room,caseLevel]])=>
 [key,Object.freeze({ref,gain,room,caseLevel})]))
export const profile=key=>profiles.get(key)
// Explicit directions are world-space. The old player visibility query starts
// and ends at eye level, skips soft obstructions and cuts out at weapon range.
export function transmission(ear,source,kind,school,trace){
 const dx=source.x-ear.x,dy=source.y-ear.y,dz=source.z-ear.z
 const d=Math.max(.001,Math.hypot(dx,dy,dz)),floorDistance=Math.abs(dy)
 const step=kind==='step',report=kind==='shot'
 const across=school&&floorDistance>(step?2.06:2.65)
 const surface=across?{}:undefined
 const first=d<.75?d:trace(ear.x,ear.y,ear.z,dx/d,dy/d,dz/d,d,surface)
 let walls=0
 if(first<d-.082){
  // A second ray distinguishes a railing or desk from a continuous slab.
  // Keep footsteps below waist height on both tests.
  const lift=step?.56:.32
  const rail=surface?.tag==='rail',upper=rail?{}:undefined
  const over=d<64&&trace(ear.x,ear.y+lift,ear.z,dx/d,dy/d,dz/d,d,upper)>=d-.082
  // Two bars of the open atrium guard can intercept both ray heights.
  // Check just past the first bar before treating it as a light screen:
  // another landing or a wall behind it must still muffle the report.
  let light=over
  if(rail&&upper.tag==='rail'){
   const skip=first+.15
   light=skip>=d-.082||trace(ear.x+dx*skip/d,ear.y+dy*skip/d,ear.z+dz*skip/d,dx/d,dy/d,dz/d,d-skip)>=d-skip-.082
  }
  walls=light?.38:1
  if(across&&!light)walls+=Math.min(.66,.22+floorDistance*.043)
 }
 const air=Math.max(0,d-3)
 const cutoff=(report?17900:16100)*Math.exp(-air*(school?.019:.0165))
 // Occlusion removes the direct high-frequency edge, never the whole sound.
 const filter=Math.max(515,Math.min(cutoff,18200*Math.exp(-walls*2.22)))
 const gain=Math.exp(-walls*(step?.93:report?.62:.76))
 return {meters:d,walls,filter,gain,delay:Math.min(.48,d/(school?343:341))}
}
// Resolve at heel contact, never per rendered frame. Use the same footprint
// as movement, so a boot straddling a stair edge hears the supporting tread.
export function tread(p,contacts,train,school,practice,wet,arena){
 if(practice)return 'stone'
 if(school)return 'tile'
 let support,best=.185
 contacts(p.x,p.z,.3601,b=>{
  const d=Math.abs(b.hi-p.y)
  if(d<best){support=b;best=d}
 })
 if(train)return support?.tag==='step'?'grate':p.y>=3.1?'roof':'metal'
 if(support){
  if(support.mat==='grate'||support.tag==='bridge'||support.tag==='step')return 'grate'
  if(support.tag==='cargo'||support.tag==='roof')return 'roof'
  if(['iron','panel','steel','rust','plate'].includes(support.mat)||support.tag==='car')return 'metal'
  if(support.mat==='crete'||support.mat==='concrete')return 'stone'
 }
 if(Math.abs(p.y)<.1){
  if(arena==='tide')return !promenade(p.x,p.z)&&quarter(p.x,p.z)===1?'stone':'tile'
  if(arena==='relay')return Math.abs(Math.abs(p.x)-36)<2.5?'metal':'tile'
 }
 if(p.y<-.28)return 'stone'
 if(p.y>.17)return 'metal'
 return wet?.[4*(Math.floor(4*(p.x+150))+1200*Math.floor(4*(p.z+100)))+3]>135?'splash':'stone'
}
export function stepMix(surface,q,local,phase,landing=false){
 const key=strides.includes(surface)?surface:'stone'
 const pace=sat(Number(q?.speed??q?.pace)||0),duck=sat(Number(q?.crouch)||0)
 const sign=phase%2?-1:1
 const speed=pace*pace
 // Speed is normalized by 7.6 m/s. Keep landings heavy even from rest.
 const stride=sat((pace-.38)/.41)
 const energy=landing?1.25*(.66+.23*pace+.24*speed):.293+.364*pace+.275*stride*stride*(3-2*stride)+.243*speed
 const level=(local?.247:.508)*energy*(1-(landing?.62:.52)*duck)
 const pitch=(landing?.874:.923+pace*.092-.023*duck)*(1+sign*.027)
 return {key,level,pitch,pan:sign*(.095+.059*pace),kit:level*(.087+speed*.156)*(1-.47*duck),kitDelay:.03+.047*(1-pace)}
}
export function roomAt(p,school,shops,trace,train=false,arena){
 if(arena==='tide'){
  // Open midway, with a short local return from the shuttered booths.
  const kiosk=sat((15-Math.abs(Math.abs(p.x)-46))/8)*sat((13-Math.abs(Math.abs(p.z)-28))/6)
  const hub=sat(1-Math.hypot(p.x,p.z)/24)
  const passage=underArch(p.x,p.y||0,p.z)
  return {inside:Math.max(kiosk*.17,passage),duct:0,late:.042+.041*kiosk+.045*passage,early:.04+.053*kiosk+.078*passage,distant:.071-.055*passage,
   levels:{draught:.135-.081*passage,rolling:.165-.084*passage,roomtone:.057+.09*passage,duct:.035+.133*hub,vapor:.016,buzz:.064+.031*kiosk}}
 }
 if(arena==='relay'){
  // Broad clock hall, low ceiling below bridges, narrow passages through
  // the coaches. Shorten the return as the listener leaves the open nave.
  const x=Math.abs(p.x),z=Math.abs(p.z),y=p.y||0
  const coach=sat((4.2-Math.abs(x-36))*.46)*sat(3.6-y)
  const bridge=sat((7.2-Math.abs(z-25))*.5)*sat((60-x)*.5)
  const gallery=sat((11-Math.abs(x-67))*.5)*sat((41-z)*.5)
  const low=Math.max(coach,sat(4.7-y)*Math.max(bridge,gallery),gallery*sat(9.75-y)*sat((11-z)*.5))
  const platform=sat((14-Math.abs(x-36))*.085)
  return {inside:1,duct:0,late:.245-.109*low,early:.114+.073*low,distant:.095-.047*low,
   levels:{draught:.05,atrium:.136-.06*low,roomtone:.136+.077*low,duct:.09+.052*low,vapor:.017+.037*platform,buzz:.047}}
 }
 if(train){
  // The bridge runs under the carriage. Fade from the closed cabin to
  // the rushing roof on the stairs without restarting a single source.
  const f=sat((p.y-.24)/2.83),roof=f*f*(3-2*f)
  const inside=1-roof
  return {
   inside,duct:0,late:.028+.087*inside,early:.026+.127*inside,distant:.019+.033*roof,
   levels:{draught:.063+.249*roof,rolling:.236+.139*inside,roomtone:.126*inside,
    duct:.092*inside,vapor:.017+.057*roof,buzz:.031*inside}
  }
 }
 if(school){
  // A long corridor carries a later flutter than an enclosed classroom.
  const ray=(x,z)=>trace(p.x,p.y+1.26,p.z,x,0,z,18)
  const ns=ray(0,1)+ray(0,-1),ew=ray(1,0)+ray(-1,0)
  const corridor=sat((Math.max(ns,ew)-11)/17)
  const open=sat((Math.min(ns,ew)-4)/14)
  const upstairs=sat(p.y/12)
  return {
   inside:1,duct:0,late:.091+.034*corridor+.014*open,
   early:.086+.034*(1-open),distant:.009+.036*corridor,
   levels:{draught:.051+.025*upstairs,atrium:.115+.053*upstairs+.024*open,
    roomtone:.155+.027*(1-open),duct:.064,vapor:.012,buzz:.032}
  }
 }
 const gallery=sat(-p.y*.39)
 const hall=sat((62-Math.abs(p.x))*.24)*sat((26-Math.abs(p.z))*.22)*sat((18-p.y)*.42)*(1-gallery)
 let shop=0
 for(const {x,z} of shops){
  const at=sat((16.3-Math.abs(x-p.x))*.48)*sat((7.7-Math.abs(z-p.z))*.53)
  shop=Math.max(shop,at*sat((7.5-p.y)*.9))
 }
 const inside=sat(hall+gallery+shop),coast=sat(Math.max((-p.z+25)/112,(-p.x-111)/38))
 const plant=sat((p.x-111)/16)*sat((35-Math.abs(p.z))/12)
 const height=sat((p.y-6)/11)*(1-inside)
 return {
  inside,duct:gallery,late:.081+.166*hall+.205*gallery+.114*shop,
  early:.019+.11*hall+.131*gallery+.046*plant+.121*shop,
  distant:.107*(1-.83*inside),
  levels:{
   draught:.234-.155*inside+.124*height,surf:(.16+.217*coast)*(1-.81*inside),
   roomtone:.056+.193*hall+.207*gallery+.078*plant+.143*shop,
   duct:.211+.116*gallery,vapor:.138*(1-gallery)+.083*plant,buzz:.07
  }
 }
}
