import {weaponTitle} from './weapon-title.mjs'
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
// The bow's limbs span the long axis of a rack cell. Keep the original
// firearm/attachment atlas intact, including cached installations.
export function bowIcon(bits=0){
 const sight=bits&2?'M145 39h36v-8h-36z':bits&64?'M149 39h25v-8h-25z':bits&1?'M154 40v-9h13v9':''
 return '<i class="preview skinArt" aria-hidden="true" style="background:none">'+
  '<svg viewBox="0 0 300 100" width="100%" height="100%" stroke-linejoin="round" fill="none">'+
  '<path stroke="#e9a95d" stroke-width="2" d="M24 89l252-23M276 89L24 66M24 89h252"/>'+
  '<path stroke="#b9d4da" stroke-width="6" d="M24 72l37-35 24-18 49 24h32l49-24 24 18 37 35M60 38l70 6M240 38l-70 6"/>'+
  '<path stroke="#7695ab" stroke-width="5" d="M81 23l-19 13-37 36M219 23l19 13 37 36"/>'+
  '<path stroke="#eea352" stroke-width="5" d="M72 31l13-12M215 19l13 12M135 43h30"/>'+
  '<g stroke="#c3d8df" stroke-width="4"><circle cx="24" cy="72" r="17"/><circle cx="276" cy="72" r="17"/>'+
  '<path d="M9 72h30M24 57v30M261 72h30M276 57v30"/></g><path fill="#eea352" stroke="#ffb550" stroke-width="2" d="'+sight+'"/></svg></i>'
}
export function meleeIcon(skin){
 const url=globalThis.f07Asset?.('melee.png')||'assets/melee.png'
 const row=Number.isInteger(skin)&&meleeSkins[skin]?skin-1:0
 return '<i class="preview skinArt" aria-hidden="true" style="background:url(&quot;'+url+'&quot;) center '+(row*50)+'% / 100% 300% no-repeat"></i>'
}
export function weaponView(L,id,bits,part,remove=false,skin=0){
 if(id===12){
  const kit=part?.allow.includes(id)?(bits&~slots[0])|(remove?0:part.bit):bits
  const sight=attachments.find(a=>kit&a.bit)
  return '<div class="assembly" data-kit="'+kit+'"><strong>'+weaponTitle(L,12)+'</strong><small>'+(sight?L(...sight.name):L('固定箭袋','Fixed quiver'))+'</small>'+
   '<div class="weaponView" role="img" aria-label="CB-40">'+bowIcon(kit)+'</div></div>'
 }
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
 let layers=layer(row[0],'base'),names=[weaponTitle(L,id)]
 if(!(kit&slots[0]))layers+=layer(row[1],'iron')
 for(const [j,a] of attachments.entries()){
  if(!(kit&a.bit))continue
  layers+=layer(row[2+j],a.key)
  names.push(L(...a.name))
 }
 const label=test?L('试装预览','Preview'):kit?L('已改装','Fitted'):id===3?L('近战','Melee'):L('裸枪','Base')
 return '<div class="assembly'+(test?' compare':'')+'" data-kit="'+kit+'"><strong>'+weaponTitle(L,id)+'</strong><small>'+label+'</small>'+
 '<div class="weaponView" role="img" aria-label="'+names.join(' · ')+'">'+layers+'</div></div>'
}
