// Ordered WebSocket and reliable RTCDataChannel only. Inventory is absolute.
// A peer that requests changes gets the fields changed since its own last
// transmission, with a full refresh at least every two simulation seconds.
export const wireVersion=9
const fields=['id','name','bot','online','look','air','x','y','z','yaw','pitch','hp','armor','kills','weapon','ads','pace','load','heal','travel','speed','vy','shot','place','crouch','peek','bits','drop','use','rounds','heat','forward','lateral','moveCone','melee','drawTicks']
const own=['id','mags','ammo','bag','wraps','mods','med','armor','owned','search','cd','heat','report','seq','vx','vz','vy','rack','climb','moveCone','plates','heavyPlates','lift']
const pack=(keys,obj)=>keys.map(k=>obj[k])
function expand(keys,values,skipNull=false){
 const obj={}
 for(let j=0;j<keys.length;j++)if(!skipNull||values[j]!==null)obj[keys[j]]=values[j]
 return obj
}
// Two integer bitsets cover the actor fields. Send structured values
// on every tick: the authority can update a parachute object in place.
function changes(next,previous){
 const row=[0,0]
 for(let i=0;i<next.length;i++){
  const v=next[i]
  if(v===previous[i]&&(!v||typeof v!=='object'))continue
  row[i>>5]|=1<<(i&31)
  row.push(v)
 }
 return row
}
function applyChanges(row,previous){
 if(!previous||!Array.isArray(row)||!Number.isInteger(row[0])||!Number.isInteger(row[1]))throw Error('Invalid actor change')
 const next=previous.slice()
 let cursor=2
 for(let i=0;i<fields.length;i++)if(row[i>>5]&(1<<(i&31)))next[i]=row[cursor++]
 if(cursor!==row.length)throw Error('Incomplete actor change')
 return next
}
// Shared only within this snapshot and this visibility group. Per-seat kit
// data, refresh decisions and delivery baselines stay private to each peer.
export function encodeSnapshot(base,inventory,channel,revision,shared={}){
 const {round,time,seed,items,drops,players,host,zone}=base
 const old=channel.lastWorld
 const key=!old||old.seed!==seed||old.round!==round||old.items!==items||old.revision!==revision||time<old.time||time>=old.time+2
 if(key)channel.lastWorld={seed,round,revision,time,items}
 const actors=shared.actors??=players.map(v=>pack(fields,v))
 let prefix
 if(channel.deltas&&!key&&channel.previousActors?.length===actors.length){
  const diff=actors.map((row,i)=>changes(row,channel.previousActors[i]))
  prefix=JSON.stringify({event:'frame',round,time,seed,host,zone,diff}).slice(0,-1)+',"self":'
 }else prefix=shared.prefix??=JSON.stringify({event:'frame',round,time,seed,host,zone,actors}).slice(0,-1)+',"self":'
 if(channel.deltas)channel.previousActors=actors
 const suffix=key?(shared.world??=','+JSON.stringify({items,drops}).slice(1)):'}'
 return prefix+JSON.stringify(pack(own,inventory))+suffix
}
export function decoder(){
 let world
 return msg=>{
  if(msg.event!=='frame'){
   if(msg.event==='joined'||msg.event==='state'&&msg.phase!=='play')world=null
   return msg
  }
  const {round,time,seed,host,zone,actors,self}=msg
  if(msg.items!==undefined)world={round,seed,items:msg.items,drops:msg.drops}
  if(!world||world.round!==round||world.seed!==seed)throw Error('Missing first world snapshot')
  const rows=actors??msg.diff?.map((row,i)=>applyChanges(row,world.actors?.[i]))
  if(!rows||!actors&&rows.length!==world.actors?.length)throw Error('Missing actor baseline')
  world.actors=rows
  const kit=expand(own,self)
  if(!kit.climb)delete kit.climb
  return {event:'state',round,time,seed,host,zone,phase:'play',winner:null,items:world.items,drops:world.drops,
   players:rows.map(row=>expand(fields,row,true)),...kit}
 }
}
