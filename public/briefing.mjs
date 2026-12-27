import {bowIcon} from './fittings.mjs'
import {guns} from './world.mjs'
import {arenaName,campus,train,expedition,coop} from './arena.mjs'
import {maps,duelTarget} from './operations.mjs'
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
 if(expedition)return [L(...maps[arenaName][3]),L('持枪部署，阵亡后保留装备重返。每轮有 25 秒三选一，超时领取第一项强化。','Deploy armed. Return with your kit after death. Choose within 25 seconds or receive the first upgrade.'),coop?L('真人守点充能。修复后再守内圈 20 秒，全队获补给，伤害提升 2.5%，可叠加。','Players charge the site. Hold the inner ring for another 20s for supplies and +2.5% team damage.'):L('占点每秒 +1，淘汰 +3。平分比较淘汰，再比阵亡次数。','+1 per second on point and +3 per kill. Ties favor kills, then fewer deaths.')]
 const goal=duelTarget()
 if(train)return [
  L('跨海列车正在驶向朝阳。车厢内货箱密集，车顶视野开阔，黄边阶梯让两条路线随时交汇。','Race across the bridge at sunrise. Yellow stairs connect the tight cargo aisles to the exposed roof.'),
  L('每轮两人分处两端，随机落位车内或车顶。脚边是相同的四把满配枪和弹药。','Start at opposite ends on random decks. Both racks offer the same four fitted guns and ammo.'),
  (goal===1?L('一命决胜。','One life each. '):L('先到 '+goal+' 分获胜，每轮重新配枪。','First to '+goal+'. New guns each round. '))+L('坠车也会输掉本轮。','A fall costs the round.')]
 if(campus)return [
  L('阳光穿过白桦教学楼的中庭。一至三层分布着九个高三班，顶层是素描、色彩和造型画室。','Daylight cuts through the atrium. Nine senior classrooms occupy floors 1–3. The three art studios sit on floor 4.'),
  L('每人从不同楼层出发。先搜教室和办公室，记住东西两端的楼梯。','Start on a separate floor. Search classrooms and offices, then locate both stairwells.'),
  L('听到本层封锁预警后，36 秒内撤离。封锁层持续扣血，最终只留一个安全楼层。','Leave a marked floor within 36 seconds. Sealed floors keep dealing damage until only one floor is safe.')]
 return [
  L('晨雾从海岸漫进厂区。南侧铁路货场通往铸造大厅，越过屋顶天桥就能看到北面的双冷却塔。','Sea mist rolls into the freight yard. Cross the foundry hall and take the roof bridge toward the twin cooling towers.'),
  L('可选地面出发或空降。落地只有近战武器，先找枪和弹药，再沿掩体转移。','Choose a ground start or an air drop. You start with a melee weapon. Find a gun and ammo before moving out.'),
  L('安全区随机收缩三次。跟随白圈提前转移，最后一名幸存者获胜。','The zone shrinks three times. Move toward the next safe area early. Last survivor wins.')]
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
   const sites=expedition?(coop?[
    ['涡轮大厅','Turbine hall','借机组切断交叉火力，保护中央控制点。','Break crossfire with the turbine housings.'],
    ['西闸','West locks','登上检修平台压制两侧入口。','Cover the lock entrances from the service platform.'],
    ['南船坞','South docks','货柜掩护的侧道可以避开中厅。','Flank through cargo lanes to bypass the nave.']
   ]:[
    ['摩天轮','Sky Wheel','利用轮架与售票亭切断视线，抢占中心。','Cut sightlines at the wheel supports and ticket stalls.'],
    ['旋木广场','Carousel','沿旋转木马外沿进入北侧据点，留意东侧高台。','Flank the carousel. Watch the terrace to the east.'],
    ['糖果街看台','Candy stands','高台能看清两条进场路线。','Watch the two approaches from above.']
   ]):train?trainBriefings:campus?.campusBriefings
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
  return '<div class="lineTitle">'+L('武器库','Armory')+'　 /　 '+n(weapon)+'　—　'+order.length+'</div><h2 class="gunTitle">'+g.name+'</h2><div class="category">'+weaponLabel(order[weapon])+'</div>'+
   list([strike,g.range+' m',order[weapon]===3?'—':g.mag,g.arrowSpeed?g.arrowSpeed+' m/s':order[weapon]===3?'—':g.load+' s'],[['基础伤害','Damage'],['有效射程','Range'],g.arrowSpeed?['箭袋容量','Quiver']:['弹匣容量','Magazine'],g.arrowSpeed?['箭速','Arrow speed']:['换弹时间','Reload']])+
   '<div class="armList" style="--armKit:url(&quot;'+(globalThis.f07Asset?.('rack.png')||'assets/rack.png')+'&quot;)">'+order.map((id,i)=>'<button data-item="'+i+'" aria-pressed="'+(i===weapon)+'" class="'+(i===weapon?'active':'')+'">'+(id===12?bowIcon():'<i aria-hidden="true" style="--row:'+id+'"></i>')+'<b>'+guns[id].name+'</b><small>'+weaponLabel(id)+'</small></button>').join('')+action('home',L('返回大厅','Back to play'))+'</div><p class="disclaimer">'+L('仅供检视。进入战区后搜寻枪械。','Preview only. Find firearms in the field.')+'</p>'
 }
 function select(index){
  if(index===sector)return
  const keyboard=document.activeElement?.closest('.reconPanel')
  sector=index;go('field',true)
  if(keyboard)document.querySelector('.reconPanel [aria-pressed=true]')?.focus({preventScroll:true})
 }
 function fieldPage(){
  const place=sectors[sector],map=maps[arenaName],intro=overview(L)
  const row=(label,body)=>'<div><dt>'+label+'</dt><dd>'+body+'</dd></div>'
  return '<section class="reconPanel"><div class="lineTitle">'+L(...map[1])+'　 /　 '+L(...map[2])+'</div>'+
   '<div aria-live="polite" aria-atomic="true"><h2 class="placeTitle">'+L(...(place?place.label:map[0]))+'</h2>'+
   '<p class="reconCopy">'+(place?L(...place.desc):intro[0])+'</p></div>'+
   '<dl>'+row(L('入场','Start'),intro[1])+row(L('胜负','Rules'),intro[2])+'</dl>'+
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
