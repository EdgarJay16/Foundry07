import {actions,bindings,preferences} from './controls.mjs'

// Keep the browser's existing string representation. Never copy diagnostics
// consent, room credentials, identity, purchases or practice progress.
const decimal=(v,min,max)=>/^(?:0|[1-3])(?:\.\d{1,6})?$/.test(v)&&+v>=min&&+v<=max
const unit=v=>decimal(v,0,1)
const bit=v=>v==='0'||v==='1'
const fields={
 sens:v=>decimal(v,.01,3),bob:unit,vol:unit,amb:unit,fx:unit,score:unit,
 entry:v=>v==='air'||v==='ground',lang:v=>v==='zh'||v==='en',
 stats:bit,auto:bit,level:v=>/^[0-3]$/.test(v),
 controls:v=>{
  try{
   const c=JSON.parse(v)
   return !!c&&Object.keys(c).length===actions.length+4&&actions.every(k=>bindings.includes(c[k]))&&
    new Set(actions.map(k=>c[k])).size===actions.length&&[0,.07,.15].includes(c.tilt)&&
    c.shortCrouchVersion===1&&typeof c.toggle==='boolean'&&typeof c.ctrl==='boolean'
  }catch{return false}
 }
}
export function validPreferences(values){
 return !!values&&typeof values==='object'&&!Array.isArray(values)&&Object.entries(values).every(([k,v])=>
  Object.hasOwn(fields,k)&&typeof v==='string'&&v.length<=320&&fields[k](v))
}

let active
export function bindPreferences(scope){active=scope}
export function readPref(k){
 if(active)return active.values[k]
 try{return localStorage.getItem('f07'+k)??undefined}catch{}
}
export function putPref(k,value){
 const v=String(value)
 if(!validPreferences({[k]:v})||readPref(k)===v)return
 if(active)active.change(k,v)
 else try{localStorage.setItem('f07'+k,v)}catch{}
}
export function legacyPreferences(){
 const values={}
 for(const k of Object.keys(fields)){
  let value
  try{value=localStorage.getItem('f07'+k)}catch{break}
  if(value==null)continue
  if(k==='controls')value=JSON.stringify(preferences(value))
  if(validPreferences({[k]:value}))values[k]=value
 }
 return values
}
