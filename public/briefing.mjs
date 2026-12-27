import {districtBriefings} from './district.mjs'
import {bowIcon} from './fittings.mjs'
import {guns} from './world.mjs'
import {arenaName,campus,train,expedition,coop} from './arena.mjs'
import {maps,ruleButton} from './operations.mjs'
import {trainBriefings} from './train.mjs'
const foundrySectors=[
 {view:1,label:['南部货场','Freight yard'],desc:['集装箱和铁路平车之间适合近距离交火。利用货柜端墙换弹，沿轨道向厂房侧门推进。','Use the ends of containers to reload. Follow the tracks to the side entrances.']},
 {view:2,label:['铸造大厅','Foundry hall'],desc:['从两翼楼梯登上吊车梁。控制室能观察厂内通道，屋顶通往北面的天桥。','Stairs on either flank reach the crane girders. The roof leads to the northern bridge.']},
 {view:6,label:['吊车梁通道','Crane girders'],desc:['黄扶手标出厂房内的高架通道。先看对侧楼梯，再沿梁下的设备掩护转移。','Yellow rails trace the elevated walkways. Check the opposite stairs before crossing under the girders.']},
 {view:4,label:['屋顶天桥','Roof bridge'],desc:['天桥连接厂房屋顶与北部厂区。上桥后缺少掩护，若对面有人架枪，可改走地下管廊。','The exposed bridge links the roof to the north yard. Take the underground gallery if the far end is covered.']},
 {view:3,label:['北部冷却区','Cooling yard'],desc:['从变压器之间穿行，留意塔内环道的高处火力。留足时间撤回安全区。','Use transformers for cover. Check the ring walkways above before crossing open ground.']},
 {view:5,label:['地下管廊','Pipe gallery'],desc:['从东侧坡道下行，沿管道绕过地面战场。出口狭窄，听脚步再上坡。','Take the eastern ramp to bypass the hall. Listen for footsteps before climbing back up.']},
 {view:8,label:['散料码头','Ore quay'],desc:['沿西岸料斗和输送廊接近维修车间。看清吊机底座两侧后再穿越卸料区。','Follow the conveyor to the western workshops. Check both sides of the crane before crossing the unloading lane.']},
 {view:7,label:['精炼塔区','Refinery'],desc:['东侧管线遮住地面视野。登上检修台可观察塔间通道，撤离时留意车间侧门。','Approach under the pipe runs. The service deck overlooks the tower lanes. Watch the workshop doors as you leave.']}
]
// Overview uses the existing menu camera. Point numbers remain stable for the
// hotkeys, while the overview stays outside the numbered list.
function overview(L){
 if(expedition)return L(...maps[arenaName][3])
 if(train)return L('特快列车驶过跨海大桥。货舱狭长，车顶开阔，黄色舷梯连接两条通路。','The express crosses the strait. Yellow ladders link narrow cargo aisles to the open roof.')
 if(campus)return L('阳光照进教学楼中庭。楼下是高三的九间教室，顶层是素描、色彩和造型画室。','Daylight cuts through the atrium. Nine classrooms sit below the drawing, color and sculpture studios.')
 return L('晨雾从海岸漫进厂区。铁路穿过南货场，越过铸造大厅的天桥便是北侧的双塔。','Sea mist rolls across the freight yard. The skybridge stretches over the hall toward the twin towers.')
}
const order=[4,9,0,6,1,8,7,5,10,2,11,12,3]
export function briefing(L,weaponLabel){
 let sectors=foundrySectors
 const nav=document.createElement('nav')
 nav.id='operations';document.getElementById('bar').insertBefore(nav,document.querySelector('.tools'))
 const stage=document.createElement('div')
 stage.id='exhibit';stage.hidden=true
 document.body.insertBefore(stage,document.getElementById('menu'))
 let weapon=0,sector=-1,az=0,elev=0,drag=false,here='',go
 // TW-2's horizontal pair overlaps in the usual side profile. Inspect it
 // from the muzzle end, high enough to see the two bores and the top rib.
 const homeAz=()=>order[weapon]===10?3.34:0
 const resetPose=()=>{az=homeAz();elev=order[weapon]===10?.37:0}
 const degrees=()=>Math.round(((az-homeAz())*180/Math.PI%360+360)%360)
 const action=(id,s)=>'<button class="returnHome" id="'+id+'">‹　'+s+'</button>'
 const n=i=>String(i+1).padStart(2,'0')
 const renderNav=()=>{
  const names=[['行动大厅','Play'],['战区简报','Recon'],['武器库','Armory'],['角色','Operator']]
  nav.innerHTML=['home','field','arsenal','customize'].map((id,i)=>'<button data-page="'+id+'" aria-pressed="'+(here===id)+'">'+L(...names[i])+'</button>').join('')
 }
 nav.onclick=e=>{const dest=e.target.closest('button')?.dataset.page;if(dest)go(dest)}
 function screen(name,show){
  if(name==='field'&&here!==name){
   sector=-1
   const sites=expedition?districtBriefings(coop):train?trainBriefings:campus?.campusBriefings
   sectors=sites?sites.map(([cn,en,a,b],i)=>({view:i+1,label:[cn,en],desc:[a,b]})):foundrySectors
  }
  here=name;go=show
  const armed=name==='arsenal',field=name==='field'
  nav.hidden=!['home','field','arsenal','customize'].includes(name)
  if(!nav.hidden)renderNav()
  stage.hidden=!armed;drag=false
  if(!new URLSearchParams(location.search).has('clean'))window.setView?.(field&&sector>=0?sectors[sector].view:0)
  if(!armed)return
  const g=guns[order[weapon]],strike=g.pellets?g.damage+' × '+g.pellets:g.damage
  stage.innerHTML='<div class="spin" tabindex="0" role="slider" aria-label="'+L('旋转武器','Rotate weapon')+'" aria-valuemin="0" aria-valuemax="360" aria-valuenow="'+degrees()+'"><span role="status">↔　'+L('拖动查看','Drag to inspect')+'　 /　 '+L('双击复位','Double click to reset')+'</span></div>'
  const list=(arr,labels)=>'<div class="armStats">'+arr.map((v,j)=>'<div><small>'+L(...labels[j])+'</small><strong>'+v+'</strong></div>').join('')+'</div>'
  return '<div class="lineTitle">'+L('武器库','Armory')+'　 /　 '+n(weapon)+'　—　'+order.length+'</div><h2 class="gunTitle">'+weaponLabel(order[weapon])+'</h2><div class="category">'+g.name+'</div>'+
   list([strike,g.range+' m',order[weapon]===3?'—':g.mag,g.arrowSpeed?g.arrowSpeed+' m/s':order[weapon]===3?'—':g.load+' s'],[['基础伤害','Damage'],['有效射程','Range'],g.arrowSpeed?['箭袋容量','Quiver']:['弹匣容量','Magazine'],g.arrowSpeed?['箭速','Arrow speed']:['换弹时间','Reload']])+
   '<div class="armList" style="--armKit:url(&quot;'+(globalThis.f07Asset?.('rack.png')||'assets/rack.png')+'&quot;)">'+order.map((id,i)=>'<button data-item="'+i+'" aria-pressed="'+(i===weapon)+'" class="'+(i===weapon?'active':'')+'">'+(id===12?bowIcon():'<i aria-hidden="true" style="--row:'+id+'"></i>')+'<b>'+weaponLabel(id)+'</b><small>'+guns[id].name+'</small></button>').join('')+action('home',L('返回大厅','Back to play'))+'</div>'
 }
 function select(index){
  if(index===sector)return
  const keyboard=document.activeElement?.closest('.reconPanel')
  sector=index;go('field',true)
  if(keyboard)document.querySelector('.reconPanel [aria-pressed=true]')?.focus({preventScroll:true})
 }
 function fieldPage(){
  const place=sectors[sector],map=maps[arenaName],intro=overview(L)
  return '<section class="reconPanel"><div class="lineTitle">'+L(...map[1])+'　 /　 '+L(...map[2])+'　'+ruleButton(L)+'</div>'+
   '<div aria-live="polite" aria-atomic="true"><h2 class="placeTitle">'+L(...(place?place.label:map[0]))+'</h2>'+
   '<p class="reconCopy">'+(place?L(...place.desc):intro)+'</p></div>'+
   '<div class="reconTabs"><button data-overview aria-pressed="'+(!place)+'">'+L('战区总览','Overview')+'</button>'+
   '<span>'+L('切换机位','Switch view')+'　<kbd>←</kbd> <kbd>→</kbd></span></div>'+
   '<div class="areaList">'+sectors.map((q,i)=>'<button class="'+(i===sector?'active':'')+'" aria-pressed="'+(i===sector)+'" data-location="'+i+'"><small>'+n(i)+'</small>'+L(...q.label)+'</button>').join('')+'</div>'+
   action('home',L('返回大厅','Back to play'))+'</section>'
 }
 const clamp=v=>Math.max(-1.15,Math.min(1.15,v))
 const turn=()=>stage.firstElementChild?.setAttribute('aria-valuenow',String(degrees()))
 stage.onpointerdown=e=>{if(e.button===0){drag=true;stage.setPointerCapture(e.pointerId)}}
 stage.onlostpointercapture=stage.onpointerup=()=>drag=false
 stage.onpointermove=e=>{if(drag){az+=e.movementX*.011;elev=clamp(elev+e.movementY*.01);turn()}}
 stage.ondblclick=()=>{resetPose();turn()}
 stage.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();az+=e.key==='ArrowLeft'?-.15:.15;turn()}
 }
 document.getElementById('menu').addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button)return
  if(button.id==='home')go('home')
  if(button.classList.contains('readBrief'))go('field')
  if(button.hasAttribute('data-overview'))select(-1)
  if(button.dataset.location!==undefined)select(+button.dataset.location)
  if(button.dataset.item!==undefined){weapon=+button.dataset.item;resetPose();go('arsenal',true)}
 })
 return {screen,fieldPage,turn(d){
  if(here==='field')select((sector+1+d+sectors.length+1)%(sectors.length+1)-1)
  if(here==='arsenal'){weapon=(weapon+order.length+d)%order.length;resetPose();go(here,true)}
 },get inspect(){return here==='arsenal'?{id:order[weapon],az,elev,drag}:null}}
}
