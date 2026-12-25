import {normalizeLook,looks,dyes,lenses,piping} from './outfit.mjs'

const kits=[['林地','Woodland'],['深港','Harbour'],['陶土','Clay'],['玄武','Basalt'],['冻原','Tundra'],['风沙','Dune']]
const tabs=[['服装染色','Uniform'],['头部装备','Headgear'],['体貌','Build']]
const channels=[['作战服','Fatigues'],['携行具','Plate carrier'],['头盔','Helmet'],['护目镜','Visor'],['识别带','Marker tape']]
const cloth=[['苔绿','Moss'],['沙土','Sand'],['岩灰','Stone'],['钢蓝','Steel blue'],['棕褐','Umber'],['鼠尾草','Sage'],['石墨','Graphite'],['麦秆','Straw']]
const optics=[['琥珀','Amber'],['烟蓝','Blue smoke'],['橄榄','Olive'],['铜红','Copper'],['炭灰','Charcoal'],['白银','Silver']]
const markings=[['金橙','Gold'],['灰白','Chalk'],['铁锈','Rust'],['低视度','Low-vis']]
const hardware=[
 [['标准座','Shroud'],['双筒夜视仪','Twin optics'],['侧挂灯','Side light']],
 [['轻型面罩','Low profile'],['双滤罐','Dual filter'],['护颌','Jaw guard']]
]
const profile=[['头围','Head width'],['下颌宽度','Jaw width'],['躯干围度','Torso build']]
const cameras=[['全身','Full'],['半身','Torso'],['面部','Head']]
const presets=[[2.77,.876],[1.52,1.302],[.87,1.612]]
const facing=.27
const angleLabel=a=>Math.round((a*180/Math.PI%360+360)%360)
const step=v=>v>4?'+'+(v-4):String(v-4)
const arrow=left=>'<svg aria-hidden="true" viewBox="0 0 20 20"><path d="'+(left?'m13 4-6 6 6 6':'m7 4 6 6-6 6')+'"/></svg>'
const icons=[
 ['M4 14c3-14 29-14 32 0v5l-6 2v-6H10v6l-6-2zM15 6h10v9H15zM18 9h4v3h-4z',
  'M5 17V8l4-3h22l4 3v9M9 10V4h7v6m8 0V4h7v6M12 10a6 6 0 1 0 .01 0m16 0a6 6 0 1 0 .01 0M18 15h4',
  'M4 18C4 1 25-1 30 12M5 19h22v-6H5m5 3h9m10-5h6v10h-6zM37 12v8'],
 ['M5 6l9-3h12l9 3-4 12-11 5-11-5zM14 9h12m-11 4h10m-8 4h6',
  'M10 11V7l10-4 10 4v4M12 19l8 4 8-4M8 10a6 6 0 1 0 .01 0m24 0a6 6 0 1 0 .01 0M17 11h6v4h-6z',
  'M4 5l7 1 9 8 9-8 7-1-2 10-14 8-14-8zM7 9l6 6m20-6-6 6M16 6h8']
]
export function customize(L,go,click=()=>{}){
 const menu=document.getElementById('menu'),stage=document.createElement('aside')
 stage.id='fitStage';stage.hidden=true
 document.body.insertBefore(stage,menu)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let saved
 try{saved=normalizeLook(localStorage.f07look)}catch{saved=looks[0]}
 let active=false,draft=saved,tab=0,view=1,angle=facing,drag=null,prevTime=0,signed=false,saving=false
 let [depth,height]=presets[view]
 const el=id=>document.getElementById(id)
 const title=()=>{const n=looks.indexOf(draft);return n<0?L('自定义','Custom'):L(...kits[n])}
 const name=i=>L(...channels[i])
 function dye(i){
  const palette=i<3?dyes:i===3?lenses:piping,labels=i<3?cloth:i===3?optics:markings
  return '<div class="fitDye" role="group" aria-label="'+name(i)+'"><div><b>'+name(i)+'</b><span>'+L(...labels[+draft[i]])+'</span></div><div class="fitSamples">'+palette.map((color,j)=>{
   const desc=L(...labels[j])
   return '<button style="--chip:'+color+'" data-fit="'+i+'" data-value="'+j+'" title="'+desc+'" aria-label="'+desc+'" aria-pressed="'+(+draft[i]===j)+'"></button>'
  }).join('')+'</div></div>'
 }
 function gear(i){
  const legend=i?L('面部防护','Respirator'):L('头盔挂件','Helmet mount')
  return '<div class="fitHardware"><b>'+legend+'</b><div role="group" aria-label="'+legend+'">'+hardware[i].map((label,j)=>
   '<button data-fit="'+(i+5)+'" data-value="'+j+'" aria-pressed="'+(+draft[i+5]===j)+'"><svg viewBox="0 0 40 26" aria-hidden="true"><path d="'+icons[i][j]+'"/></svg>'+L(...label)+'</button>').join('')+'</div></div>'
 }
 function sliders(){
  return profile.map((label,i)=>{
   const v=+draft[i+7]
   return '<label class="fitSlider"><b>'+L(...label)+'</b><output id="fitRead'+i+'">'+step(v)+'</output><input data-shape="'+i+'" type="range" value="'+v+'" min="0" max="8" step="1"></label>'
  }).join('')+'<p class="fitNote">'+L('外形调整不会改变碰撞范围和战斗属性。','Appearance never changes hitboxes or combat stats.')+'</p>'
 }
 function controls(){
  return '<div class="fitContent">'+(tab===0?dye(0)+dye(1)+dye(2)+dye(4):tab===1?gear(0)+gear(1)+dye(3):sliders())+'</div>'
 }
 function panel(){
  return '<section id="fitPanel"><div class="lineTitle">'+L('干员定制','Operator')+'<button type="button" id="meleeOpen" hidden>'+L('近战收藏','Melee collection')+'</button></div>'+
   '<div class="fitTop"><h2 id="fitName">'+title()+'</h2><span id="fitStatus" role="status">'+status()+'</span></div>'+
   '<div class="fitKits" role="group" aria-label="'+L('套装预设','Presets')+'">'+kits.map((label,i)=>
    '<button data-kit="'+i+'" aria-pressed="'+(looks[i]===draft)+'"><i>'+[0,1,2].map(j=>'<em style="--chip:'+dyes[looks[i][j]]+'"></em>').join('')+'</i>'+L(...label)+'</button>').join('')+'</div>'+
   '<div class="fitTabs" role="group" aria-label="'+L('编辑分类','Categories')+'">'+tabs.map((label,i)=>'<button data-fit-tab="'+i+'" aria-pressed="'+(tab===i)+'">'+L(...label)+'</button>').join('')+'</div>'+
   controls()+'<div class="fitActions"><button id="fitReset"'+(draft===saved?' disabled':'')+'>'+L('撤销修改','Revert')+'</button><button id="fitSave">'+L('保存并返回','Save & exit')+'</button></div></section>'
 }
 function status(){return draft===saved?L('已装备','Equipped'):L('待保存','Unsaved')}
 function sync(){
  el('fitName').textContent=title()
  el('fitStatus').textContent=status()
  el('fitReset').disabled=draft===saved
  for(const node of menu.querySelectorAll('[data-kit]'))node.setAttribute('aria-pressed',looks[+node.dataset.kit]===draft)
 }
 function redraw(){
  const focus=document.activeElement?.dataset
  menu.querySelector('.fitContent').outerHTML=controls()
  if(focus?.fit!==undefined)menu.querySelector('[data-fit="'+focus.fit+'"][data-value="'+focus.value+'"]')?.focus({preventScroll:true})
  sync()
 }
 function set(i,value){draft=normalizeLook(draft.slice(0,i)+value+draft.slice(i+1))}
 menu.addEventListener('focusin',e=>{
  if(active&&e.target.dataset.shape!==undefined)zoom(+e.target.dataset.shape===2?1:2)
 })
 menu.addEventListener('input',e=>{
  if(!active||e.target.dataset.shape===undefined)return
  const i=+e.target.dataset.shape
  set(i+7,e.target.value);el('fitRead'+i).textContent=step(+e.target.value)
  sync()
 })
 menu.addEventListener('change',e=>{if(active&&e.target.dataset.shape!==undefined)click()})
 menu.addEventListener('click',async e=>{
  const node=e.target.closest('#fitPanel button')
  if(!active||!node||saving)return
  const d=node.dataset
  click()
  if(node.id==='fitSave'){
   if(signed){
    saving=true
    node.disabled=true
    try{
     await api.onCommit(draft)
     if(active)go()
    }catch(error){if(active){node.disabled=false;el('fitStatus').textContent=error.message}}
    finally{saving=false}
    return
   }
   try{localStorage.f07look=draft}catch{
    el('fitStatus').textContent=L('无法保存，请检查浏览器存储','Browser storage unavailable')
    return
   }
   saved=draft;go();return
  }
  if(node.id==='fitReset')draft=saved
  if(d.kit!==undefined)draft=looks[+d.kit]
  if(d.fit!==undefined)set(+d.fit,d.value)
  if(d.fitTab!==undefined){
   tab=+d.fitTab
   for(const n of menu.querySelectorAll('[data-fit-tab]'))n.setAttribute('aria-pressed',n===node)
   zoom(tab===1?2:1)
  }
  redraw()
 })
 function zoom(i){
  view=i
  for(const n of stage.querySelectorAll('[data-view-fit]'))n.setAttribute('aria-pressed',+n.dataset.viewFit===i)
 }
 function rotate(v){
  angle=v%(2*Math.PI)
  el('fitOrbit').setAttribute('aria-valuenow',angleLabel(angle))
 }
 function orbit(){
  const left=L('向左旋转','Rotate left'),right=L('向右旋转','Rotate right')
  return '<div id="fitOrbit" role="slider" tabindex="0" aria-label="'+L('旋转干员','Rotate operator')+'" aria-valuemin="0" aria-valuemax="360" aria-valuenow="'+angleLabel(angle)+'"></div>'+
   '<div class="fitView"><button aria-label="'+left+'" data-spin="-1">'+arrow(true)+'</button>'+cameras.map((label,i)=>'<button data-view-fit="'+i+'" aria-pressed="'+(i===view)+'">'+L(...label)+'</button>').join('')+
   '<button aria-label="'+right+'" data-spin="1">'+arrow(false)+'</button></div>'+
   '<div class="fitHelp">'+L('拖动旋转　·　双击复位','Drag to rotate　·　Double-click to reset')+'</div>'
 }
 stage.onpointerdown=e=>{
  if(e.target.id!=='fitOrbit'||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,start:angle}
  stage.setPointerCapture(e.pointerId)
 }
 stage.onpointermove=e=>{
  if(e.pointerId===drag?.id)rotate(drag.start-(e.clientX-drag.x)*.011)
 }
 stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=()=>{drag=null}
 stage.ondblclick=e=>{if(e.target.id==='fitOrbit')rotate(facing)}
 stage.onkeydown=e=>{
  if(e.target.id!=='fitOrbit'||!['ArrowLeft','ArrowRight','Home'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  rotate(e.key==='Home'?facing:angle+(e.key==='ArrowLeft'?.14:-.14))
 }
 stage.onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  click()
  if(button.dataset.spin!==undefined)rotate(angle-.28*(+button.dataset.spin))
  else zoom(+button.dataset.viewFit)
 }
 function fitting(aspect){
  const now=performance.now(),ease=reduced.matches||!prevTime?1:1-Math.exp(-.015*(now-prevTime))
  prevTime=now
  const target=presets[view]
  depth+=(target[0]-depth)*ease
  height+=(target[1]-height)*ease
  const offset=.218*aspect
  return {fitting:true,x:offset*depth,y:-height,z:-depth,pitch:-.038,yaw:-Math.PI+Math.atan(offset)+angle}
 }
 function screen(name){
  const here=name==='customize'
  stage.hidden=!here
  if(active!==here){draft=saved;angle=facing;tab=0;view=1;prevTime=0;drag=null}
  active=here
  if(!active)return
  stage.innerHTML=orbit()
  return panel()
 }
 let preview
 const api={screen,get look(){return active?draft:preview||saved},get saved(){return saved},get fitting(){return active?fitting:null},
  tryOn(value){preview=value?normalizeLook(value):null},
  useProfile(value,connected){
   signed=connected
   saved=normalizeLook(value)
   if(!active)draft=saved
  }}
 return api
}
