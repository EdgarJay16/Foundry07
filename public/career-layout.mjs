import {badges,goods,mapTitles,cap,threshold,levelAt,meleeSkins,renamePrice} from './career-catalog.mjs'
import {dyes,piping,lenses} from './outfit.mjs'
export const escape=value=>String(value).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const paths={
 group:'M2 20v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2 M9 3a3.5 3.5 0 1 1-.01 0 M16 4a3.25 3.25 0 0 1 0 6.5 M17 13a5 5 0 0 1 5 5v2',
 plus:'M12 4v16 M4 12h16',
 close:'M5.5 5.5l13 13 M18.5 5.5l-13 13',
 copy:'M9 9h12v12H9z M15 6V3H3v12h3',
 done:'M3 12l6 6L21 6',
 edit:'M4 15 16 3l5 5L9 20l-6 1z M13 6l5 5',
 shield:'M3 5 12 2l9 3v6q-1 7-9 11Q4 18 3 11z M8 11l3 3 5-5',
 account:'M5 21v-3a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v3 M12 3a3.5 3.5 0 1 1-.01 0',
 wallet:'M7.5 7.5h9v9h-9z M2 12 12 2l10 10-10 10z',
 leader:'M4 17 2 6l6 4 4-7 4 7 6-4-2 11z M5 21h14',
 arrow:'M3 12h17 M13 5l7 7-7 7',
 remove:'M3 12h18',
 exit:'M12 4H4v16h8 M10 12h12 M17 7l5 5-5 5',
 eye:'M1 12Q12-4 23 12 12 28 1 12Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 save:'M4 3h13l4 4v14H3V3Z M7 3v6h9V3 M7 21v-8h10v8'
}
export const icon=key=>`<svg class="cr-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
export const emblem=i=>`<svg class="cr-emblem" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${(badges[i]||badges[0])[3]}"/></svg>`
const items=new Map([...goods,...meleeSkins].map(g=>[g[0],g]))
export const frame=f=>items.get(f)?.[5]?` style="--cr-ink:${items.get(f)[5]};--cr-bg:${items.get(f)[6]}"`:''
export const btn=(op,title,extra='')=>`<button type="button" data-act="${op}" ${extra}>${title}</button>`
const target=(id,extra='')=>`data-id="${escape(id)}" ${extra}`
const pressed=on=>`aria-pressed="${!!on}"`
const hint=text=>`title="${escape(text)}" aria-label="${escape(text)}"`
const counter=n=>n?`<span class="cr-counter">${n}</span>`:''
const ratio=(k,d)=>d?(k/d).toFixed(2):'—'
const cash=n=>`<span class="cr-cash">${icon('wallet')}${n}</span>`
const thumbnail=[
 '<path d="M4 23h28v-5h4v4h59L78 33H36v5h-4v-5H4z"/><path d="M36 25h42l-6 4H36M10 25v6m6-6v6m6-6v6m6-6v6" stroke="var(--cr-bg)" stroke-width="1.6" fill="none"/>',
 '<path d="M2 27h24v-5h3v5q48 1 69-6-4 8-38 10l-31 1v5h-3v-5H2z"/><path d="m4 28 3 3 3-3 3 3 3-3 3 3 3-3" fill="none" stroke="var(--cr-bg)"/>',
 '<path d="M9 27q0-3 4-3h35a19 19 0 1 1 0 7H13q-4 0-4-4Z"/><g stroke="var(--cr-bg)" fill="none" stroke-width="2"><circle cx="67" cy="27.5" r="14"/><path d="M14 27.5h7"/></g>',
 '<path d="M6 24h53V10h-4V5h32v5h-4v34h4v5H55v-5h4V31H6z"/><path d="M60 10h22M60 44h22M60 16h22m-22 6h22m-22 6h22m-22 6h22m-76-6h8" stroke="var(--cr-bg)" stroke-width="2"/>'
]
function garment([id,,,price,d],badge){
 if(!d)return `<div class="cr-banner"${frame(id)}>${emblem(badge)}</div>`
 return `<svg viewBox="0 0 100 84" class="cr-jacket" aria-hidden="true" stroke="#0c141b" stroke-width="1.8">
 <path fill="${dyes[d[0]]}" d="M2 82l6-33 27-13h30l27 13 6 33Z"/>
 <path fill="${dyes[d[2]]}" d="M17 82l5-36 14-9 14 18 14-18 14 9 5 36Z"/>
 <path fill="${dyes[d[1]]}" d="M28 26V14L37 4h26l9 10v12L61 45H39Z"/>
 <path fill="${lenses[d[3]]}" d="M28 21h44l-7 12H35Z"/>
 <path fill="${dyes[d[0]]}" d="M27 58h46v24H27zM20 50h9v32H20zM71 50h9v32h-9z"/>
 <path fill="${piping[d[4]]}" d="M36 62h28v6H36Z"/>
 <path fill="none" d="M21 56h8m42 0h8M29 74h42M29 78h42"/></svg>`
}
export function careerLayout(L){
 const tabs=(act,selected,list)=>list.map(([id,cn,en,n])=>btn(act,L(cn,en)+counter(n),target(id,pressed(selected===id)))).join('')
 const compactTag=p=>btn('copyTag',`#${escape(p.tag)} ${icon('copy')}`,hint(L('复制好友编号','Copy friend ID')))
 function identity(p){
  const lv=levelAt(p.xp),next=lv===cap?0:threshold(lv+1),pct=next?(p.xp-threshold(lv))/(next-threshold(lv))*100:100
  return `<section class="cr-identity"${frame(p.frame)}>
   ${emblem(p.badge)}
   <div class="cr-op"><div><strong>${escape(p.nickname||L('未命名','Unnamed'))}</strong>
    ${btn('naming',icon('edit'),hint(L('修改角色名','Rename operator')))}${compactTag(p)}</div>
    <div class="cr-level"><b>Lv.${lv}</b><i style="--pct:${pct}%"></i><small>${p.xp}${next?' / '+next:''} XP</small></div>
   </div><strong>${cash(p.coins)} <small>${L('铸币','Credits')}</small></strong>
  </section>`
 }
 function careerNav(tab,p){
  const list=p?[['career','战绩','Stats'],['store','外观','Outfits'],['melee','近战','Melee'],['badges','头像','Badges'],['history','收支','Ledger'],['password','安全','Security']]:
   [['login','登录','Sign in'],['register','注册','Register'],['recover','找回账号','Recover']]
  return `<nav>${tabs('tab',tab,list)}</nav>`
 }
 function saved(code){
  return `<div class="cr-key">
   ${icon('shield')}
   <h3>${L('保存一次性恢复码','Save your recovery code')}</h3>
   <p>${L('忘记密码时用它重设。只显示这一次，请妥善保管，不要发给任何人。','Use this to reset a forgotten password. It appears only once. Keep it private.')}</p>
   <div><input class="cr-code" aria-label="${L('恢复码','Recovery code')}" readonly value="${escape(code)}">${btn('copyCode',icon('copy'),hint(L('复制恢复码','Copy recovery code')))}</div>
   ${btn('saved',icon('done')+L('已保存，继续','Saved, continue'),'class="cr-primary"')}
  </div>`
 }
 function auth(tab,practice,p){
  const field=(name,title,type,auto,min,max)=>`<label>${title}<span class="cr-input">
   <input type="${type}" name="${name}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" required minlength="${min}" maxlength="${max}">
   ${type==='password'?btn('reveal',icon('eye'),hint(L('显示或隐藏密码','Show or hide password'))):''}
   </span></label>`
  const sign=tab==='login',reset=tab==='recover',edit=tab==='password'
  const submit=edit?L('更新密码和恢复码','Change password and recovery code'):reset?L('重设密码','Reset password'):
    sign?L('登录','Sign in'):L('创建免费账号','Create free account')
  return `<form data-form="auth">
   ${edit?`<p>${L('登录账号','Login account')}　<b>${escape(p.username)}</b></p>`:field('name',L('登录账号','Username'),'text','username',3,18)}
   ${reset?field('code',L('一次性恢复码','One-time recovery code'),'text','off',24,24):''}
   ${edit?field('old',L('当前密码','Current password'),'password','current-password',10,128):''}
   ${field('pass',sign?L('密码','Password'):L('新密码 · 至少 10 个字符','New password · 10 or more characters'),'password',sign?'current-password':'new-password',10,128)}
   ${tab==='register'?`<p>${L('使用 3–18 个汉字、字母、数字或下划线。登录账号仅自己可见，注册后设置公开角色名。','Use 3–18 letters, Chinese characters, digits or underscores. Your login stays private. Choose a public name next.')}</p>`:''}
   <button class="cr-primary" type="submit">${submit}${icon('arrow')}</button>
  </form>${edit?`<div class="cr-options">${btn('revoke',L('退出其他设备','Sign out other devices'))}${btn('logout',icon('exit')+L('退出当前账号','Sign out'))}</div>`:
   `<p>${L('键位、灵敏度等设置随账号同步。此浏览器保持登录 30 天，共用设备请在使用后退出。游客进度仅存本机。','Controls and settings sync with your account. This browser stays signed in for 30 days. Sign out on shared devices. Guest progress stays local.')}</p>
   ${practice.xp?`<small>${L('本机练习','Local practice')}　Lv.${levelAt(practice.xp)}　/　${practice.xp} XP　/　${practice.coins} ${L('练习币','practice credits')}</small>`:''}`}`
 }
 function naming(p){
  const free=!p.nickname,low=!free&&p.coins<renamePrice
  return `<form data-form="rename" data-revision="${p.revision}">
   <p>${free?L('这个名字将用于房间、对局与好友列表。首次命名免费。','This is your name in rooms, matches and friends lists. Your first name is free.'):
    L('角色名会同步更新到好友列表。每次消耗 100 铸币，不限改名次数。','Friends will see your new name. Each change costs 100 credits. No limit on changes.')}</p>
   ${free?'':`<div class="cr-cost">${escape(p.nickname)}<span>${L('余额','Balance')} ${cash(p.coins)}</span></div>`}
   <label>${free?L('角色名','Operator name'):L('新角色名','New operator name')}
   <input name="nickname" required minlength="2" maxlength="14" placeholder="${L('2–14 个汉字、字母、数字或下划线','2–14 letters, digits, Chinese or _')}" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
   <button class="cr-primary" type="submit" ${low?'disabled':''}>${free?L('确定角色名','Save name'):low?L('铸币不足','Insufficient credits'):L('确认改名','Rename')+'　'+cash(renamePrice)}</button>
   ${free?btn('logout',L('退出账号','Sign out'),'class="cr-minor"'):btn('cancelName',L('返回档案','Back to profile'),'class="cr-minor"')}
  </form>`
 }
 function stats(p,scope){
  const total={games:0,wins:0,kills:0,deaths:0,pvpKills:0,pvpDeaths:0,aiDeaths:0}
  for(const a of p.stats)for(const k in total)total[k]+=a[k]
  const record=(s=total)=>{
   const k=scope==='human'?s.pvpKills:scope==='bot'?s.kills-s.pvpKills:s.kills
   const d=scope==='human'?s.pvpDeaths:scope==='bot'?s.aiDeaths:s.deaths
   return [s.wins+' / '+s.games,s.games?Math.round(100*s.wins/s.games)+'%':'—',k,d,ratio(k,d)]
  }
  const labels=[L('战区','Arena'),L('胜场 / 场次','Wins / games'),L('胜率','Win %'),L('击杀','Kills'),L('死亡','Deaths'),'K/D']
  const row=(title,s)=>`<tr>${[title,...(s?record(s):['0 / 0','—',0,0,'—'])].map(v=>`<td>${v}</td>`).join('')}</tr>`
  return `<div class="cr-options">${tabs('scope',scope,[['human','真人','PvP'],['bot','人机','Bots'],['all','全部','All']])}</div>
   <table><thead><tr>${labels.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>
   ${row(L('生涯','Career'),total)}${Object.entries(mapTitles).map(([id,title])=>row(L(...title),p.stats.find(a=>a.arena===id))).join('')}
   </tbody></table>
   <p>${L('胜场按整场累计。筛选只影响击杀、死亡和 K/D。未阵亡时显示 —，环境死亡计入全部。','Wins cover whole matches. Filters affect kills, deaths and K/D. A dash means no deaths. All includes environmental deaths.')}</p>`
 }
 function inventory(p){
  return `<div class="cr-grid">${goods.map(item=>{
   const [id,cn,en,price,d]=item,owned=p.owned.includes(id),worn=owned&&(d?p.look.startsWith(d):p.frame===id)
   return `<article ${d?`data-preview="${d}" tabindex="0"`:''}>${garment(item,p.badge)}<strong>${L(cn,en)}</strong>
    ${btn(owned?'equip':'buy',worn?L('已装备','Equipped'):owned?L('装备','Equip'):cash(price),
      target(id,worn||!owned&&p.coins<price?'disabled':''))}</article>`
  }).join('')}</div><p>${L('悬停试穿配色。名片仅在局外显示。装扮不影响战斗属性。','Hover to preview. Frames appear in menus. Cosmetics do not affect combat.')}</p>
  ${p.frame?btn('clearFrame',L('卸下名片','Remove frame')):''}`
 }
 function melee(p,index,held){
  const [item,cn,en,price]=meleeSkins[index],worn=index===(p?.melee||0),own=!index||p?.owned.includes(item),afford=p&&p.coins>=price
  const action=!p?'signin':own?'equip':'buy'
  const title=!p?L('登录后购买或装备','Sign in to customize'):worn?icon('done')+L('已装备','Equipped'):own?L('装备','Equip'):
   (afford?L('购买','Buy'):L('铸币不足','Need credits'))+'　'+cash(price)
  return `<section class="cr-armory">
   <div class="cr-cost">${btn('meleePose',held?L('查看武器','Weapon view'):L('查看手持','Equipped view'),pressed(held))}${cash(p?.coins||0)}</div>
   ${meleeSkins.map(([id,cn,en,price],i)=>btn('selectMelee',
    `<svg class="cr-outline" viewBox="0 0 100 54" aria-hidden="true" fill="currentColor">${thumbnail[i]}</svg>
      <strong>${L(cn,en)}</strong><span>${i===(p?.melee||0)?icon('done')+L('已装备','Equipped'):!price||p?.owned.includes(id)?L('已拥有','Owned'):cash(price)}</span>`,target(i,pressed(index===i)))).join('')}
   <button type="button" data-act="${action}" data-id="${item}" class="cr-primary" ${p&&(worn||!own&&!afford)?'disabled':''}>${title}</button>
   <p>${L('替换战术刀的外观和动作。伤害、攻击距离与出手时机保持一致。','Changes the knife’s look and movement. Damage, reach and timing stay the same.')}</p>
   ${btn('close',L('返回','Back'),'class="cr-minor"')}
  </section>`
 }
 function achievements(p){
  return `<div class="cr-grid cr-badges">${badges.map(([min,cn,en],i)=>{
   const locked=levelAt(p.xp)<min
   return `<article>${emblem(i)}<strong>${L(cn,en)}</strong>
    ${btn('badge',locked?'Lv.'+min:p.badge===i?L('已装备','Equipped'):L('装备','Equip'),target(i,locked||p.badge===i?'disabled':''))}</article>`
  }).join('')}</div>`
 }
 function ledger(p){
  return `<div class="cr-ledger">${p.history.map(h=>{
   const item=items.get(h.label)
   const title=h.label==='rename'?L('修改角色名','Name change'):item?L(item[1],item[2]):
    L(...mapTitles[h.label])+' · '+(h.humans?L('多人','PvP'):L('人机','Bots'))
   return `<div><small>${new Date(h.at).toLocaleDateString()}</small><b>${title}</b><span>${h.xp?'+'+h.xp+' XP':'—'}</span>
    <span>${h.coins>=0?'+':''}${h.coins}</span></div>`
  }).join('')||`<p>${L('完成对局后，在这里查看奖励。','Complete a match to see rewards here.')}</p>`}</div>
   <p>${L('厂房、教学楼、游乐园与车站按存活时间、淘汰和胜利结算。列车 1 / 10 / 30 胜制奖励 12 / 84 / 210 铸币。单人基础收益为 35%。','Survival, eliminations and victory count outside Train. Train series to 1 / 10 / 30 award 12 / 84 / 210 credits. Solo base rewards are 35%.')}</p>
   <p>${L('游乐园第 3 / 4 / 5 轮完成目标，且本人当轮获得任务分或淘汰至少 2 人，额外获得 2 / 4 / 6 铸币和 5 / 10 / 15 经验。','Complete objectives in Park rounds 3 / 4 / 5 for an extra 2 / 4 / 6 credits and 5 / 10 / 15 XP. You must also earn objective points or get 2 kills in that round.')}</p>`
 }
 function header(title,closed=false){
  return `<div class="cr-title"><h2 id="careerTitle">${title}</h2>
   ${closed?'':btn('close',icon('close'),hint(L('关闭','Close')))}</div>`
 }
 function content({p,tab,code,scope,selected,held,practice}){
  if(code)return header(L('账号安全','Account security'),true)+saved(code)
  if(tab==='rename')return header(p.nickname?L('修改角色名','Rename operator'):L('创建角色','Name your operator'),!p.nickname)+naming(p)
  if(tab==='melee')return header(L('近战收藏','Melee collection'))+melee(p,selected,held)
  const heading=p?L('干员档案','Operator record'):L('玩家账号','Player account')
  return header(heading)+(p?identity(p):'')+careerNav(tab,p)+
   (tab==='career'?stats(p,scope):tab==='store'?inventory(p):tab==='badges'?achievements(p):
   tab==='history'?ledger(p):auth(tab,practice,p))
 }
 return {content,compactTag,header,counter,hint,tabs}
}
