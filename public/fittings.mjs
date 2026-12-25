// Side-on Blender renders of the actual weapon meshes and mounted parts.
// A single texture, no extra graphics context or per-frame work in the match.
import {meleeSkins,meleeTitle} from './career-catalog.mjs'
import {projection} from './fitting-sheet.mjs'
import {attachments,slots} from './loadout.mjs'
import {guns} from './world.mjs'

function layer(frame,key){
 if(!frame)return ''
 const [x,y,w,h,sx,sy]=frame
 return '<i data-piece="'+key+'" style="left:'+x*100/480+'%;top:'+y*100/160+'%;width:'+w*100/480+'%;height:'+h*100/160+
  '%;background-position:'+sx*100/(projection.width-w)+'% '+sy*100/(projection.height-h)+'%;background-size:'+projection.width*100/w+'% '+projection.height*100/h+'%"></i>'
}
export function meleeIcon(skin){
 const url=globalThis.f07Asset?.('melee.png')||'assets/melee.png'
 const row=Number.isInteger(skin)&&meleeSkins[skin]?skin-1:0
 return '<i class="preview skinArt" aria-hidden="true" style="background:url(&quot;'+url+'&quot;) center '+(row*50)+'% / 100% 300% no-repeat"></i>'
}
export function weaponView(L,id,bits,part,remove=false,skin=0){
 if(id===3&&skin){
  const name=meleeTitle(L,skin)
  return '<div class="assembly" data-kit="0"><strong>'+name+'</strong><small>'+L('近战外观','Melee skin')+'</small>'+
   '<div class="weaponView" role="img" aria-label="'+name+'">'+meleeIcon(skin)+'</div></div>'
 }
 const row=projection.frames[id]
 if(!row)return ''
 const active=part?.allow.includes(id)
 const kit=active?(bits&~slots[part.slot])|(remove?0:part.bit):bits
 const test=kit!==bits
 let layers=layer(row[0],'base'),names=[guns[id].name]
 if(!(kit&slots[0]))layers+=layer(row[1],'iron')
 for(const [j,a] of attachments.entries()){
  if(!(kit&a.bit))continue
  layers+=layer(row[2+j],a.key)
  names.push(L(...a.name))
 }
 const label=test?L('试装预览','Preview'):kit?L('已改装','Fitted'):id===3?L('近战','Melee'):L('裸枪','Base')
 return '<div class="assembly'+(test?' compare':'')+'" data-kit="'+kit+'"><strong>'+guns[id].name+'</strong><small>'+label+'</small>'+
 '<div class="weaponView" role="img" aria-label="'+names.join(' · ')+'">'+layers+'</div></div>'
}
