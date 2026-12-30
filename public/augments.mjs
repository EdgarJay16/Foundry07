// One base-36 character per pick keeps the whole build in a reconnect snapshot.
// Two cards per tier in each school. IDs are also used by the offline client.
const schools=[
 ['连锁','Chain','#77dcff',['每两连回甲 6','Every 2 hits · +6 armor'],['三连过载 2 秒，增伤 22%','3 hits · +22% for 2s']],
 ['破阵','Rush','#ff916d',['近击回甲 14，间隔 4 秒','Close hit · +14 armor / 4s'],['破阵后 2 秒减伤 25%','Breach · −25% taken for 2s']],
 ['鹰眼','Eagle','#ced08a',['远击标记 4 秒，回甲 10','Long hit · mark 4s, +10 armor'],['追击标记增伤 24%，回填一发','Marked · +24%, feed 1']],
 ['余烬','Ember','#f3a3ce',['脱战 4 秒，每秒回 4 甲','Safe 4s · +4 armor/s'],['首次低于半血，回甲 30 并护身 3 秒','First low · +30 armor & ward 3s']],
 ['接力','Relay','#7eeaca',['目标或淘汰回甲 18，淘汰间隔 8 秒','Task or kill (8s) · +18 armor'],['接力后 6 秒增伤 20% 并减伤 15%','Relay · +20% damage, −15% taken 6s']],
 ['接战','Pivot','#dab1ff',['换枪追击，收起的枪回填半匣','Swap hit · feed ½ stowed mag'],['追击回甲 14，增伤 25%','Swap hit · +14 armor, +25%']]
]
export const perks=[
 ['鼓点','Beat','每两连增伤 16%','Every 2nd hit +16%'],
 ['弹链','Belt','三连回填 35% 弹匣','3 hits · feed 35% mag'],
 ['追电','Arc','连击延至 5 秒，换目标不断连','5s chain across targets'],
 ['余波','Ripple','每三连回 14 血','3 hits · +14 HP'],
 ['雷暴','Storm','每三连增伤 35%','Every 3rd hit +35%'],
 ['穿梭','Weave','淘汰后 6 秒，首击直接三连并增伤 30%','Kill · next hit starts at 3, +30% / 6s'],
 ['尖锋','Breach','10 米内增伤 14%','≤10 m · +14% damage'],
 ['冲撞','Bash','近距淘汰回填半匣','Close kill · feed ½ mag'],
 ['裂纹','Crack','对无甲目标增伤 18%','Unarmored · +18% damage'],
 ['热身','Rush','近击回 12 血，间隔 3 秒','Close hit · +12 HP / 3s'],
 ['反扑','Counter','近击增伤 15%，自身半血下翻倍','Close +15%, doubled below half HP'],
 ['夺甲','Plunder','近距淘汰回甲 35，超额回血','Close kill · +35 armor, excess heals'],
 ['校准','Zero','16 米外增伤 14%','≥16 m · +14% damage'],
 ['高台','Perch','高出目标 2 米增伤 18%','2 m above target · +18%'],
 ['掩护','Cover','16 米外受击减伤 18%','Long hits taken −18%'],
 ['折返','Turn','远距淘汰回 26 血','Long kill · +26 HP'],
 ['静默','Still','3 秒未命中，首击增伤 25%','First hit after 3s +25%'],
 ['长风','Tailwind','远击回 12 血并回填一发，间隔 2 秒','Long hit · +12 HP, feed 1 / 2s'],
 ['慢燃','Kindle','脱战 4 秒，每秒回 5 血','Safe 4s · +5 HP/s'],
 ['陶瓷','Shell','部署额外 +20 甲','Spawn +20 armor'],
 ['急救','Aid','淘汰回 24 血','Kill · +24 HP'],
 ['护心','Guard','半血以下减伤 20%','Below 50 HP · −20% taken'],
 ['回火','Reforge','破甲 1 秒后回甲 32，冷却 14 秒','Break · +32 armor after 1s / 14s'],
 ['复燃','Phoenix','每次部署首次降至 30 血回 32 血','Once per life ≤30 HP · +32 HP'],
 ['快手','Deft','目标互动提速 50%，接力回 12 血','Tasks +50%, relay +12 HP'],
 ['行囊','Pack','每 18 秒补一匣备弹和一块小甲','Ammo and plate every 18s'],
 ['哨兵','Sentry','对携带者、精英及半血目标增伤 18%','Carrier, elite or low HP · +18%'],
 ['信使','Porter','携带中或接力后 6 秒减伤 18%','Carry or relay · −18% taken 6s'],
 ['顺风','Gale','目标或淘汰（间隔 8 秒）增伤 25% 持续 6 秒','Task or kill (8s) · +25% damage 6s'],
 ['补给线','Lifeline','目标或淘汰（间隔 8 秒）回 26 血并填匣','Task or kill (8s) · +26 HP, fill mag'],
 ['短打','Sidekick','手枪增伤 18%','Sidearm +18% damage'],
 ['备份','Backup','手枪淘汰回 18 血并填满主弹匣','Sidearm kill · +18 HP, feed primary'],
 ['游击','Skirmish','移动命中回 8 血，间隔 2 秒','Moving hit · +8 HP / 2s'],
 ['掠影','Slip','换枪追击后 3 秒减伤 18%','Swap hit · −18% taken 3s'],
 ['绝响','Finale','弹匣首发和末发增伤 25%','First and last round +25%'],
 ['接棒','Baton','换枪追击直接三连，增伤 30%','Swap hit · jump to 3, +30%']
]
// A signature effect at spawn, then two links and a second build.
export const tier=i=>[2,1,0,1,2][i]
export const family=id=>schools[Math.floor(id/6)]
const count=(deck,group)=>Array.from(deck).reduce((s,c)=>s+(Math.floor(parseInt(c,36)/6)===group),0)
export function combo(deck,id,L){
 const g=Math.floor(id/6),n=count(deck,g)
 return n===1||n===2?L(...schools[g][n+2]):''
}
export function build(deck,L){
 const lines=[]
 for(let g=0;g<schools.length;g++){
  const n=count(deck,g),s=schools[g]
  if(n)lines.push({name:L(s[0],s[1]),tint:s[2],n,bonus:s.slice(3,2+Math.min(3,n)).map(pair=>L(...pair))})
 }
 return lines
}
function draw(seed){
 let t=seed|0
 return ()=>{
  t=t+0x6D2B79F5|0
  let x=Math.imul(t^t>>>15,t|1)
  x^=x+Math.imul(x^x>>>7,x|61)
  return ((x^x>>>14)>>>0)/4294967296
 }
}
const group=id=>Math.floor(id/6)
export function choices(seed,id,index,deck='',salt=0,exclude=[],reroll=-1){
 const random=draw(seed^Math.imul(index+1,73489)^Math.imul(id+9,7919)^salt)
 const pick=items=>items[Math.floor(random()*items.length)]
 const owned=schools.map((_,g)=>count(deck,g))
 const blocked=exclude.filter((_,slot)=>slot!==reroll).map(group)
 const pool=schools.map((_,g)=>{
  const first=6*g+tier(index)*2
  return [first,first+1].filter(n=>!deck.includes(n.toString(36))&&!exclude.includes(n))
 })
 const open=pool.map((_,g)=>g).filter(g=>pool[g].length&&!blocked.includes(g))
 // Prefer completing a triple, then building a pair. If the linked slot is
 // rerolled, preserve its link when possible. Never repeat a retained school.
 const link=n=>open.filter(g=>owned[g]===n)
 const best=[2,1,3,4].find(n=>link(n).length||blocked.some(g=>owned[g]===n))
 const forced=best&&!blocked.some(g=>owned[g]===best)?pick(link(best)):null
 const hand=[]
 while(open.length&&hand.length<3){
  const g=!hand.length&&forced!==null?forced:pick(open)
  open.splice(open.indexOf(g),1)
  hand.push(pick(pool[g]))
 }
 // Rerolls consume the first draw. Regular offers shuffle the guaranteed
 // link so that a timer auto-pick cannot always complete a perfect build.
 if(!exclude.length)for(let i=hand.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[hand[i],hand[j]]=[hand[j],hand[i]]
 }
 return hand
}
