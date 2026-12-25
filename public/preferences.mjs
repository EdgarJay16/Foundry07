import {readPref} from './player-settings.mjs'
// Keep the match input bindings and audio graph in game.mjs. This layer owns
// only presentation and switching focus between settings categories.
const pages=[
 ['display','画面','Display','M2 3H22V17H2ZM7 21H17M12 17V21'],
 ['sound','声音','Audio','M3 9H7L13 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19'],
 ['controls','操作','Controls','M2 5H22V19H2ZM5 9H7M10 9H12M15 9H19M5 12H8M11 12H14M17 12H19M7 15H17'],
 ['guide','操作指南','Field guide','M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20'],
 ['diagnostics','诊断与反馈','Diagnostics','M2 12H6L9 4L14 20L17 12H22']
]
function range(id,value,lo=0,hi=1,step=.01){
 const n=Math.max(lo,Math.min(hi,Number(value)||0))
 return '<span class="dimmer"><input id="'+id+'" type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+n+'"><output for="'+id+'"></output></span>'
}
const toggle=(id,checked)=>'<input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'>'
export function settingsView(d,L,action,{playing,room,r,metrics,diagnostics,sensitivity,bob=.35,link,tab}){
 const groups=pages.filter(([id])=>id!=='diagnostics'||diagnostics)
 const opts=[L('低','Low'),L('中','Medium'),L('高','High'),L('极高','Ultra')]
 const head=(id,body)=>{
  const [,cn,en]=groups.find(([key])=>key===id)
  return '<section class="settingGroup" role="tabpanel" id="pane-'+id+'" aria-labelledby="tab-'+id+'" hidden><h3>'+L(cn,en)+'</h3>'+body+'</section>'
 }
 const row=(value,cn,en,note='')=>'<label><span>'+L(cn,en)+(note?'<small>'+note+'</small>':'')+'</span>'+value+'</label>'
 const guide=[
  ['WASD','移动','Move'],['Space','跳跃 / 攀爬 / 开伞','Jump / mantle / deploy'],[L('左键　右键','LMB　RMB'),'射击 / 瞄准','Fire / aim'],
  ['R','装填','Reload'],['1 – 4','切换武器','Weapon slots'],['F','拾取 / 长按搜集','Loot / hold to collect'],
  ['G','切换附近物资','Cycle items'],['B　Tab','背包 · 拖出丢枪','Pack · drag out to drop'],['V','按住打开补给轮盘','Hold for supplies'],
  ['5　6','小甲 / 大甲 · 再按或左键取消','Light / heavy plate · repeat or LMB to cancel'],
  ['H　J','医疗包 / 绷带 · 再按取消','Med kit / bandage · repeat to cancel'],['M','展开地图','Map'],['Tab','切换观战','Cycle spectator'],['X / I','备用瞄准 / 检视（可改键）','Alternate aim / inspect (defaults)']
 ]
 const first=groups.some(([id])=>id===tab)?tab:'display'
 d.setAttribute('aria-labelledby','settingsTitle')
 d.innerHTML='<div class="settingsTop"><h2 id="settingsTitle">'+L('设置','Settings')+'</h2><small>'+
 (playing?L('对局仍在进行','Match in progress')+'　':'')+'<span role="status" id="prefStatus">'+
 (playing?'':L('更改自动保存','Changes saved automatically'))+'</span></small></div>'+
 '<div class="fieldGrid"><div class="settingNav" role="tablist" aria-orientation="vertical" aria-label="'+L('设置类别','Settings sections')+'">'+
 groups.map(([id,cn,en,path])=>'<button type="button" data-setting-page="'+id+'" id="tab-'+id+'" role="tab" aria-controls="pane-'+id+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><span>'+L(cn,en)+'</span></button>').join('')+
 '</div><div class="settingPages">'+
 head('display',row('<select id="level">'+opts.map((x,i)=>'<option value="'+i+'" '+(i===+(readPref('level')??r.level)?'selected':'')+'>'+x+'</option>').join('')+'</select>','画质预设','Graphics preset',room?L('下次载入游戏后生效','Applies on next load'):L('修改后点击完成，自动重新载入','Select Done to reload after changing quality'))+
 row(toggle('auto',r.auto),'动态分辨率','Adaptive resolution',L('根据帧率调整场景清晰度','Scales scene resolution with performance'))+
 row(range('bob',bob,0,1,.05),'移动视角摇晃','Camera bob',L('开镜时自动收稳，调至 0 可关闭','Fades on aim. Set to 0 to disable.'))+
 row(toggle('stats',metrics),'显示性能','Performance stats',L('查看帧率、渲染比例与网络延迟','Show frame rate, scale and latency'))+
 '<div class="renderPath">'+L('图形接口','Renderer')+'<b>'+(r.stats?.gpu?'WebGPU':'WebGL 2')+(r.stats?.software?L(' · 软件渲染',' · Software'):'')+'</b></div>'+
 (r.stats?.software?'<p class="deviceHint">'+L('浏览器正在用 CPU 绘制画面。本次已启用轻量画质，原画质偏好保留。请在浏览器「设置 → 系统」中开启图形加速，重启浏览器后重试。','The browser is rendering on the CPU. Low quality is active for this session. Enable graphics acceleration in browser system settings and restart the browser.')+'</p>':
 r.stats?.steady30?'<p class="deviceHint">'+L('局内持续约 30 帧。请检查显示器刷新率、浏览器节能和驱动限帧。','Steady 30 FPS in match. Check refresh rate, power saving and driver frame limits.')+'</p>':'')+
 (playing&&link?'<div class="renderPath">'+L('往返延迟 · 近期 P95','RTT · P95')+'<b id="livePing">—</b></div>'+
 '<div class="renderPath">'+L('收包与输入确认 P95','Snapshot / Input P95')+'<b id="liveGap">—</b></div>'+
 '<div class="renderPath">'+L('帧耗时 P95 / P99','Frame P95 / P99')+'<b id="liveFrame">—</b></div>'+
 '<div class="renderPath">'+L('服务器模拟 P95','Simulation P95')+'<b id="liveSim">—</b></div>':''))+
 head('sound',row(range('volume',readPref('vol')??.65),'主音量','Master volume')+
 row(range('scoreVolume',readPref('score')??.42),'音乐','Music',L('基地背景与胜利配乐','Base theme and victory music'))+
 row(range('bed',readPref('amb')??.87),'环境音量','Ambience',L('风声与场景环境音','Wind and environmental beds'))+
 row(range('effects',readPref('fx')??.85),'音效','Effects',L('界面、脚步、枪声与装备','UI, footsteps, gunfire and gear'))) +
 head('controls',row(range('sens',sensitivity,.01,3,.01),'鼠标灵敏度','Sensitivity')+'<div id="controls"></div>')+
 head('guide','<div class="settingsGuide">'+guide.map(([keys,cn,en])=>'<div><kbd>'+keys+'</kbd>'+L(cn,en)+'</div>').join('')+'</div>')+
 (diagnostics?head('diagnostics','<div class="tuning"></div>'):'')+'</div></div>'+
 '<div class="settingActions">'+(playing?'<button id="leaveMatch" class="back">'+L('离开房间','Leave room')+'</button>':'')+
 action('done',playing?L('继续对局','Resume'):L('完成','Done'),true)+'</div>'
 const title=d.querySelector('#pane-display h3'),notice=d.querySelector('.deviceHint')
 const strip=document.createElement('div')
 strip.className='liveStats'
 strip.append(...d.querySelectorAll('#pane-display .renderPath'))
 title.after(strip)
 if(notice)strip.after(notice)
 if(playing&&link){
  const ping=strip.querySelector('#livePing'),gap=strip.querySelector('#liveGap')
  const refresh=()=>{
   if(link.samples.length)ping.textContent=link.latest+' / '+link.p95+' ms'
   if(link.gap95)gap.textContent=link.gap95+' / '+(link.ack95||'—')+' ms'
   if(r.stats?.frame95)strip.querySelector('#liveFrame').textContent=r.stats.frame95+' / '+r.stats.frame99+' ms'
   if(link.step95)strip.querySelector('#liveSim').textContent=link.step95+' ms'
  }
  refresh()
  const timer=setInterval(refresh,600)
  d.addEventListener('close',()=>clearInterval(timer),{once:true})
 }
 if(r.stats?.software)for(const id of ['level','auto']){
  const control=d.querySelector('#'+id)
  if(id==='level')control.value='0'
  control.disabled=true
 }
 for(const el of d.querySelectorAll('input[type=range]')){
  const refresh=()=>{
   el.nextElementSibling.value=el.id==='sens'?Number(el.value).toFixed(2):Math.round(el.value*100)+'%'
   el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%')
  }
  refresh();el.addEventListener('input',refresh)
 }
 const slider=d.querySelector('#sens')
 const number=document.createElement('input')
 number.type='number';number.min=slider.min;number.max=slider.max;number.step=slider.step
 number.id='sensExact';number.setAttribute('aria-label',L('精确灵敏度','Exact sensitivity'))
 number.style.cssText='width:5.4em;color:inherit;font:inherit;text-align:right;background:#101d29;border:1px solid #8291a4;padding:.3em'
 number.value=Number(slider.value).toFixed(2)
 slider.nextElementSibling.replaceWith(number)
 number.addEventListener('change',()=>{
  if(Number.isFinite(number.valueAsNumber)){
   slider.value=number.value
   slider.dispatchEvent(new Event('input',{bubbles:true}))
  }
  number.value=Number(slider.value).toFixed(2)
 })
 number.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();number.blur()}})
 const buttons=[...d.querySelectorAll('[data-setting-page]')]
 const open=(id,focus=false)=>{
  for(const button of buttons){
   const key=button.dataset.settingPage,selected=key===id
   button.tabIndex=selected?0:-1
   button.setAttribute('aria-selected',String(selected))
   d.querySelector('#pane-'+key).hidden=!selected
   if(selected&&focus)button.focus({preventScroll:true})
  }
  d.querySelector('.settingPages').scrollTop=0
 }
 buttons.forEach((button,i)=>{
  button.onclick=()=>open(button.dataset.settingPage)
  button.onkeydown=e=>{
   const dir={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key]
   if(!dir)return
   e.preventDefault();e.stopPropagation()
   open(buttons[(i+dir+buttons.length)%buttons.length].dataset.settingPage,true)
  }
 })
 open(first)
}
