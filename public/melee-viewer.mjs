// The canvas stays in the base scene. Only a transparent hit surface and
// controls join the top-layer dialog, keeping the rest of the UI inert.
export function meleeViewer(dialog,L){
 const state={id:3,az:0,elev:0,zoom:1,drag:false,frame:null}
 let area,active,turn,last=0,drag,held=false
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 const bounds=()=>{
  if(!area?.isConnected)return
  const r=area.getBoundingClientRect()
  if(r.width&&r.height)state.frame={x:(r.left+r.width*.5)/innerWidth-.5,y:.5-(r.top+r.height*.5)/innerHeight,
    scale:Math.min(r.width,r.height)/innerHeight,size:Math.min(r.width,r.height)}
 }
 const resize=new ResizeObserver(bounds)
 function stop(){
  if(!drag)return
  const id=drag.id
  drag=null;state.drag=false
  if(area?.hasPointerCapture(id))area.releasePointerCapture(id)
 }
 function auto(on){
  turn=on
  last=performance.now()
  dialog.querySelector('[data-view=spin]')?.setAttribute('aria-pressed',String(on))
 }
 function zoom(value){
  const max=held?2.65:2.16
  state.zoom=clamp(value,.64,max)
  dialog.querySelector('[data-view=in]').disabled=state.zoom===max
  dialog.querySelector('[data-view=out]').disabled=state.zoom===.64
  dialog.querySelector('.cr-zoom').textContent=Math.round(100*state.zoom)+'%'
 }
 function reset(){
  stop();auto(false);zoom(1)
  state.az=state.elev=0
 }
 function rotate(x,y){
  state.az+=x
  state.elev=clamp(state.elev+y,-1.46,1.46)
 }
 function clear(){
  stop();resize.disconnect()
  active=area=state.frame=null
  turn=false
 }
 function show(content,skin,inHand){
  if(skin===null){clear();dialog.innerHTML=content;return}
  const fresh=skin!==active||held!==inHand
  stop();resize.disconnect()
  active=skin;held=inHand
  const hint=held?L('拖动转身 · 滚轮拉近','Drag to turn · Scroll to zoom'):L('拖动旋转 · 滚轮缩放','Drag to rotate · Scroll to zoom')
  const btn=(key,title,body=title)=>'<button type="button" data-view="'+key+'" title="'+title+'" aria-label="'+title+'">'+body+'</button>'
  dialog.innerHTML='<div class="cr-collection">'+content+'</div>'+
   '<div class="cr-orbit"><div class="cr-inspect" tabindex="0" role="group" aria-label="'+hint+'"></div>'+
   '<div class="cr-dial"><span class="cr-dragHint">'+hint+'</span>'+
   btn('spin',L('自动旋转','Auto rotate'),'360°')+
   btn('out',L('缩小','Zoom out'),'−')+'<span class="cr-zoom"></span>'+btn('in',L('放大','Zoom in'),'+')+
   btn('reset',L('复位','Reset'))+'</div></div>'
  area=dialog.querySelector('.cr-inspect')
  state.frame=null
  resize.observe(area)
  if(fresh)reset()
  else{auto(turn);zoom(state.zoom)}
 }
 dialog.addEventListener('pointerdown',e=>{
  if(e.target!==area||drag||!e.isPrimary||e.button!==0)return
  e.preventDefault()
  area.focus({preventScroll:true})
  area.setPointerCapture(e.pointerId)
  auto(false)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  state.drag=true
 })
 dialog.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  const k=4.6/Math.max(300,state.frame?.size||innerHeight)
  rotate((e.clientX-drag.x)*k,(e.clientY-drag.y)*k*.8)
  drag.x=e.clientX;drag.y=e.clientY
 })
 for(const key of ['pointerup','pointercancel','lostpointercapture'])dialog.addEventListener(key,e=>{
  if(drag?.id===e.pointerId)stop()
 })
 window.addEventListener('blur',stop)
 dialog.addEventListener('wheel',e=>{
  if(!area||!e.target.closest('.cr-orbit'))return
  e.preventDefault();e.stopPropagation()
  zoom(state.zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1),-190,190)*.0014))
 },{passive:false})
 dialog.addEventListener('dblclick',e=>{if(e.target===area)reset()})
 dialog.addEventListener('click',e=>{
  const action=e.target.closest('button[data-view]')?.dataset.view
  if(!action||!area)return
  if(action==='spin')auto(!turn)
  else if(action==='reset')reset()
  else zoom(state.zoom+(action==='in'?.15:-.15))
 })
 dialog.addEventListener('keydown',e=>{
  if(e.target!==area||e.ctrlKey||e.altKey||e.metaKey)return
  switch(e.key){
   case 'ArrowLeft':auto(false);rotate(-.17,0);break
   case 'ArrowRight':auto(false);rotate(.17,0);break
   case 'ArrowUp':auto(false);rotate(0,-.14);break
   case 'ArrowDown':auto(false);rotate(0,.14);break
   case '+':case '=':zoom(state.zoom+.12);break
   case '-':zoom(state.zoom-.12);break
   case 'Home':reset();break
   case ' ':if(!e.repeat)auto(!turn);break
   default:return
  }
  e.preventDefault()
 })
 function pose(){
  if(!area)return null
  if(!state.frame)bounds()
  if(turn){
   const now=performance.now()
   state.az+=Math.min(90,now-last)*.00084
   last=now
  }
  return state
 }
 return {show,pose,clear}
}
