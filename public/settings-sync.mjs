import {bindPreferences,legacyPreferences,validPreferences} from './player-settings.mjs'

// Persist only edits awaiting acknowledgement, scoped by public player tag.
// A delayed request cannot follow a shared browser cookie to a new account.
export function settingsSync(call,changed,renew,announce,update){
 let current
 function state(){
  if(!current)return ''
  if(current.retry)return 'retry'
  return !current.version||Object.keys(current.dirty).length?'pending':'saved'
 }
 const pendingKey=tag=>'f07.edits.'+tag
 function remember(s){
  try{
   if(Object.keys(s.dirty).length)localStorage.setItem(pendingKey(s.tag),JSON.stringify(s.dirty))
   else localStorage.removeItem(pendingKey(s.tag))
  }catch{}
 }
 function merge(s,row){
  if(row&&row.version>s.version){
   s.version=row.version
   const previous=s.values
   s.values={...row.values,...s.dirty}
   if(Object.keys({...previous,...s.values}).some(k=>previous[k]!==s.values[k]))changed()
  }
 }
 function schedule(s,delay){
  clearTimeout(s.timer)
  s.timer=setTimeout(()=>flush(s),delay)
 }
 async function flush(s=current){
  if(!s||s!==current)return
  clearTimeout(s.timer)
  if(s.saving){
   const saved=await s.saving
   if(saved&&current===s&&Object.keys(s.dirty).length)return flush(s)
   return saved
  }
  const initial=!s.version
  if(!initial&&!Object.keys(s.dirty).length)return
  const values={...(initial?s.values:s.dirty)}
  s.saving=call('settings',{tag:s.tag,values,initial}).then(({settings})=>{
   if(current!==s)return
   for(const [k,v] of Object.entries(values)){
    if(s.dirty[k]===v&&settings.values[k]===v)delete s.dirty[k]
   }
   remember(s)
   s.retry=false
   merge(s,settings)
   update()
   if(!initial)announce()
   if(Object.keys(s.dirty).length)schedule(s,50)
   return true
  }).catch(error=>{
   if(current!==s)return
   s.retry=true
   update()
   if(error.message==='expired')renew()
   else schedule(s,error.message==='rate'?60000:10000)
  }).finally(()=>{s.saving=null})
  return s.saving
 }
 function select(profile){
  if(current?.tag===profile?.tag){
   if(current)merge(current,profile.settings)
   return
  }
  if(current)clearTimeout(current.timer)
  current=null
  if(profile){
   const {tag,settings}=profile
   let dirty={}
   try{
    const saved=JSON.parse(localStorage.getItem(pendingKey(tag)))
    if(validPreferences(saved))dirty=saved
   }catch{}
   const s=current={tag,version:settings?.version||0,dirty,values:{...(settings?.values??legacyPreferences()),...dirty},
    change(k,v){
     s.values[k]=s.dirty[k]=v
     remember(s)
     update()
     schedule(s,250)
    }}
  }
  bindPreferences(current)
  changed(true)
  if(current)flush()
 }
 window.addEventListener('online',()=>flush())
 window.addEventListener('pagehide',()=>flush())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 document.getElementById('settings')?.addEventListener('close',()=>flush())
 return {select,flush,state}
}
