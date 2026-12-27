// Draft order is common to all seats. A row holds two cards per rarity.
// One base-36 character per pick keeps the full build in a reconnect snapshot.
const schools=[
 ['连锁','Chain','#77dcff',['二连回甲 4','2 hits · +4 armor'],['四连增伤 15%','4 hits · +15% damage']],
 ['破阵','Rush','#ff916d',['近距淘汰回甲 14','Close kill · +14 armor'],['近距减伤 16% / 4秒','First close hit −16%']],
 ['鹰眼','Eagle','#ced08a',['远距首击回甲 7','Long opener · +7 armor'],['远距二连增伤 13%','Long follow-up +13%']],
 ['余烬','Ember','#f3a3ce',['满血脱战回甲 2/秒','Excess regen → armor'],['濒危时燃甲回血','Low · armor → HP']],
 ['接力','Relay','#7eeaca',['互动完成回甲 12','Task · +12 armor'],['携带者击杀回复 24','Carry kill · +24 HP']],
 ['接战','Pivot','#dab1ff',['换枪命中回甲 8','Swap hit · +8 armor'],['交替命中 +14% 伤害','Swap hit +14%']]
]
export const perks=[
 ['鼓点','Beat','二连命中 +8% 伤害','2nd hit +8% damage'],
 ['弹链','Belt','三连命中回填 20% 弹匣','3 hits · feed 20% mag'],
 ['追电','Arc','连续命中窗口延长至 4 秒','Chain window 4s'],
 ['余波','Ripple','三连命中回复 10 血','3 hits · +10 HP'],
 ['雷暴','Storm','每第四次连击 +28% 伤害','Every 4th hit +28%'],
 ['穿梭','Weave','淘汰后 4 秒内首击直接三连','Kill · start at 3 hits for 4s'],
 ['尖锋','Breach','10 米内伤害 +7%','≤10 m · +7% damage'],
 ['冲撞','Bash','近距淘汰回填 30% 弹匣','Close kill · feed 30% mag'],
 ['裂纹','Crack','对无甲目标增伤 10%','Unarmored · +10% damage'],
 ['热身','Rush','近距命中回 7 血，间隔 3 秒','Close hit · +7 HP / 3s'],
 ['反扑','Counter','半血以下近距增伤 22%','Below 50 HP · close +22%'],
 ['夺甲','Plunder','近距淘汰 +22 甲，超额转回复','Close kill · +22 armor, excess heals'],
 ['校准','Zero','20 米外伤害 +7%','≥20 m · +7% damage'],
 ['高台','Perch','高差优势 2 米以上增伤 9%','2 m above target · +9%'],
 ['掩护','Cover','20 米外受击减伤 10%','Long hits taken −10%'],
 ['折返','Turn','远距淘汰回 18 血','Long kill · +18 HP'],
 ['静默','Still','3 秒未命中后首击增伤 16%','First hit after 3s +16%'],
 ['长风','Tailwind','远距命中回填 1 发，间隔 2 秒','Long hit · feed 1 round / 2s'],
 ['慢燃','Kindle','脱战 6 秒后每秒回 3 血','After 6s safe · +3 HP/s'],
 ['陶瓷','Shell','部署额外 +20 甲','Spawn +20 armor'],
 ['急救','Aid','淘汰后回 16 血','Kill · +16 HP'],
 ['护心','Guard','半血以下减伤 12%','Below 50 HP · −12% taken'],
 ['回火','Reforge','破甲后 2 秒回 22 甲，冷却 18 秒','Break · +22 armor after 2s / 18s'],
 ['复燃','Phoenix','每次部署首次降至 30 血回 20 血','Once per life ≤30 HP · +20 HP'],
 ['快手','Deft','目标互动提速 32%','Tasks 32% faster'],
 ['行囊','Pack','每 28 秒补一匣备弹与小甲','Ammo and plate every 28s'],
 ['哨兵','Sentry','对携带者及精英增伤 12%','Carrier or elite · +12%'],
 ['信使','Porter','携带期间减伤 10%','Carrying · −10% taken'],
 ['顺风','Gale','互动成功后 6 秒增伤 15%','Task · +15% damage for 6s'],
 ['补给线','Lifeline','互动成功回 22 血并回填弹匣','Task · +22 HP and fill mag'],
 ['短打','Sidekick','手枪增伤 10%','Sidearm +10% damage'],
 ['备份','Backup','副武器淘汰填满主弹匣','Sidearm kill · feed primary'],
 ['游击','Skirmish','移动命中回 4 血，间隔 2 秒','Moving hit · +4 HP / 2s'],
 ['掠影','Slip','换枪命中后 3 秒内减伤 9%','Swap hit · 9% ward for 3s'],
 ['绝响','Finale','弹匣末发增伤 20%','Last round +20% damage'],
 ['接棒','Baton','换枪命中将连击推至第四段','Swap hit · jump to 4 hits']
]
export const tier=i=>[0,0,1,0,1,2,1,2][i]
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
// Spread the three slots across playstyles. A full set reduces the weight\n// of extras, leaving space for a second combo. No duplicates
// within a hand, no stacking identical cards. Reroll salt stays at the referee.
export function choices(seed,id,index,deck='',salt=0,exclude=[]){
 const random=draw(seed^Math.imul(index+1,73489)^Math.imul(id+9,7919)^salt)
 const pool=perks.map((_,n)=>n).filter(n=>(n%6>>1)===tier(index)&&!deck.includes(n.toString(36))&&!exclude.includes(n))
 const hand=[]
 for(let j=0;j<3&&pool.length;j++){
  const seen=new Set(hand.map(n=>Math.floor(n/6)))
  const weights=pool.map(n=>{
   const g=Math.floor(n/6),links=count(deck,g)
   return (seen.has(g)?.14:1)*(links===1?1.05:links===2?.61:links>=3?.55:1)
  })
  let roll=random()*weights.reduce((a,b)=>a+b,0)
  const k=weights.findIndex(w=>(roll-=w)<=0)
  hand.push(pool.splice(k,1)[0])
 }
 return hand
}
