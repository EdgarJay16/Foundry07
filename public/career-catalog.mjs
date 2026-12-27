import {arenaSeats} from './seats.mjs'
// Only the server selects the final reward and grants ownership.
export const cap=20
export const renamePrice=100
export const maxFriends=80
export const maxParty=Math.max(...Object.values(arenaSeats))
export const maxRequests=24
// The array index is also the third-person replica's melee appearance.
export function meleeTitle(L,id){
 const entry=meleeSkins[id]||meleeSkins[0]
 return L(entry[1],entry[2])
}
export const meleeSkins=[
 ['knife','战术刀','Combat knife',0],
 ['katana','武士刀','Katana',380],
 ['pan','平底锅','Frying pan',180],
 ['hammer','玩具充气锤','Inflatable hammer',260]
]
export const normalizeNickname=value=>{
 if(typeof value!=='string')return ''
 const text=value.normalize('NFKC').trim()
 return /^[a-zA-Z0-9_\u4e00-\u9fff]{2,14}$/.test(text)&&/[^_]/.test(text)?text:''
}
export const threshold=level=>Math.round((level-1)*(140+10*level))
export function levelAt(xp){
 let level=1
 while(level<cap&&xp>=threshold(level+1))level++
 return level
}
export const badges=[
 [1,'新兵','Recruit','M4 10 16 3l12 7-12 7zM4 16l12 7 12-7M4 22l12 7 12-7'],
 [3,'瞭望','Lookout','M3 16Q16-3 29 16Q16 35 3 16ZM16 11a5 5 0 1 1-.1 0Z'],
 [5,'锋刃','Vanguard','M4 27 18 7l10-3-3 10L4 27Zm5-13 9 9M4 23l5 5'],
 [10,'夜枭','Night owl','M3 5l13 6 13-6-4 18-9 5-9-5ZM8 13l5 3m11-3-5 3m-6 4 3 4 3-4'],
 [15,'破浪','Breaker','M2 22q4-4 8 0t8 0t10 0M5 17 22 4l-3 13ZM4 27h24'],
 [20,'熔铸','Foundry','M16 2 4 14l12 16 12-16ZM16 9l-5 6 5 8 5-8ZM3 7l4-4m18 0 4 4']
]
export const goods=[
 ['mist','港湾晨雾','Harbor mist',240,'36510'],
 ['cinder','余烬','Cinders',260,'64030'],
 ['reed','风芦','Reed',260,'20111'],
 ['ores','矿脉','Ore',300,'41620'],
 ['coast','浅滩','Shallows',300,'73121'],
 ['coal','冷煤','Cold coal',340,'62643'],
 ['dusk','落日','Sunset',360,'51302'],
 ['dune','沙海','Dune',380,'17450'],
 ['tidal','潮汐','Tides',120,null,'#62ced4','#17334b'],
 ['signal','信号','Signal',160,null,'#ffb858','#4b2216'],
 ['vector','向量','Vector',200,null,'#d4d59a','#303a27'],
 ['violet','极光','Aurora',240,null,'#c2a0ec','#292746']
]
export const mapTitles={tide:['星湾游乐园','Starbay Park'],relay:['星港总站','Starport Central'],foundry:['铸造厂 07','Foundry 07'],school:['白桦教学楼','Birch Academy'],train:['海峡特快','Strait Express']}
// Only finishSeries supplies the durable wallet inputs. The browser uses
// the same schedule for local practice, which can never fund an account.
export const duelPayout=Object.freeze({1:12,10:84,30:210})
export function estimateReward(valid,human,won,round){
 const scale=valid?(human?1:.35):0
 // Preserve receipts already in the journal when upgrading a running host.
 let value=won?48:40
 if(round?.arena==='train'){
  const target=Number(round.target)
  value=duelPayout[target]??duelPayout[1]
 }else if(round?.arena==='tide'||round?.arena==='relay'){
  value=22+Math.floor(Math.min(1320,Math.max(0,round.survival||0))/15)+Math.min(40,Math.max(0,round.kills||0))*2+(won?30:0)
 }else if(round?.arena==='foundry'||round?.arena==='school'){
  const school=round.arena==='school'
  const time=Math.min(school?240:420,Math.max(0,Math.floor(round.survival)||0))
  const kills=Math.min(school?3:11,Math.max(0,Math.floor(round.kills)||0))
  value=school?10+Math.floor(time/8)+7*kills+(won?8:0):
   12+Math.floor(time/10)+5*kills+(won?10:0)
 }
 // The three personal finale bonuses are flat additions after scaling.
 // Old receipts lack the field. Invalid, abandoned or rate-limited series
 // never receive a bonus, even if a stage was completed before leaving.
 const late=valid&&round?.arena==='tide'&&Number.isInteger(round.late)&&
  round.late>0&&round.late<=12&&round.late%2===0?round.late:0
 return {xp:Math.round(value*2.5*scale)+late*2.5,coins:Math.round(value*scale)+late}
}
