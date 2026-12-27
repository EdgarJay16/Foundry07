import {family} from './augments.mjs'
const notes=[
 ['四连爆发','Chain burst'],['破阵回甲','Rush shield'],['远击回甲','Longshot shield'],
 ['余烬转化','Ember convert'],['接力回甲','Relay shield'],['换枪连击','Pivot chain'],
 ['回火','Reforge'],['复燃','Phoenix']
]
let latest=-1
export function augmentCue(L,state,me,play){
 const box=document.getElementById('expCue')
 if(!box)return
 const code=me.hp>0&&state.zone.ex.phase===1?state.report?.cue:null
 if(!notes[code]){latest=-1;box.hidden=true;return}
 if(latest===code&&!box.hidden)return
 latest=code
 box.style.setProperty('--tone',family((code>5?3:code)*6)[2])
 box.textContent='◆  '+L(...notes[code])
 box.hidden=false
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  box.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0',offset:.13},{opacity:1,offset:.72},{opacity:0}],{duration:1050,fill:'forwards'})
 play('click',.13,null,false,0,code===6||code===7?.86:1.17)
}
