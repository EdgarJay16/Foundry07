import {family,perks} from './augments.mjs'
export const notes=[
 ['二连 · 回甲','Chain · armor'],['破阵 · 回甲','Rush · armor'],['鹰眼 · 标记','Eagle · marked'],
 ['余烬 · 回甲','Ember · regen'],['接力 · 回甲','Relay · armor'],['接战 · 回填','Pivot · feed'],
 ['回火 · 甲 +32','Reforge · +32 armor'],['复燃 · 血 +32','Phoenix · +32 HP'],
 ...perks.map(([zh,en])=>[zh,en]),
 ['连锁 · 过载','Chain · overload'],['破阵 · 护身','Rush · ward'],['鹰眼 · 追击','Eagle · pursuit'],
 ['余烬 · 护身','Ember · ward'],['接力 · 强攻','Relay · surge'],['接战 · 交叉火力','Pivot · crossfire']
]
export const cueSchool=code=>code<6?code:code<8?3:code<44?Math.floor((code-8)/6):code-44
let latest=-1,animation
export function augmentCue(L,state,me,play){
 const box=document.getElementById('expCue')
 if(!box)return
 const code=me.hp>0&&state.zone.ex.phase===1?state.report?.cue:null
 if(!Number.isInteger(code)||!notes[code]){
  latest=-1;box.hidden=true;animation?.cancel();animation=null;return
 }
 if(latest===code&&!box.hidden)return
 latest=code
 animation?.cancel();animation=null
 box.style.setProperty('--tone',family(cueSchool(code)*6)[2])
 box.textContent=(code>=44?'◆◆  ':'◆  ')+L(...notes[code])
 box.hidden=false
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  animation=box.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0',offset:.13},{opacity:1,offset:.72},{opacity:0}],{duration:1100,fill:'forwards'})
 play('click',code>=44?.18:.13,null,false,0,code===6||code===7?.86:code>=44?1.29:1.17)
}
