// node tools/scene-cues.mjs
import assert from 'node:assert/strict'
import {sceneCues,sceneNotice,draftFeedback} from '../public/scene-cues.mjs'
import {evacuation,stageSeconds} from '../public/arena.mjs'

const heard=new Set()
const packet=(time,zone,stage=0)=>({id:0,round:1,time,phase:'play',zone,players:[{drop:stage?{stage}:null},{}]})
function check(map,prev,current,expected){
 const actual=sceneNotice(map,prev,current)
 assert.equal(actual,expected)
 if(actual)heard.add(actual)
 assert.equal(sceneNotice(map,current,current),undefined,'same packet emitted twice')
 assert.equal(sceneNotice(map,current,{...current,phase:'end'}),undefined)
}
for(const map of ['relay','tide']){
 const at=(cards,phase=0)=>packet(7,{ex:{phase,i:1,cards,hands:[[20,10,22],[5,4,0]]}})
 const live=at(['bm','2a'],1),chosen=at(['bm','2a'])
 check(map,at(['b','2']),at(['b','2a']))
 check(map,at(['b','2a']),chosen)
 const pick=draftFeedback(),base=at(['b','2a'])
 assert(!pick.accept(chosen,10),'timeout auto-pick is silent')
 pick.request(base,2,10);pick.reset()
 assert(!pick.accept(chosen,20),'reconnect is silent')
 pick.request(base,0,10)
 assert(!pick.accept(chosen,20),'wrong card')
 pick.request(base,2,10)
 assert(!pick.accept(chosen,1600),'input expired')
 for(const ack of [chosen,live]){
  pick.reset();pick.request({...base,time:-1},2,10)
  assert(pick.accept(ack,40))
  heard.add('fxDraftLock')
  assert(!pick.accept(ack,60))
  assert(pick.visible(live,270))
  assert(!pick.visible(live,1400))
 }
 check(map,chosen,live,map==='relay'?'fxStationClock':'fxStarbayChime')
 check(map,undefined,live)
 check(map,undefined,chosen)
 check(map,{...chosen,round:0},live)
}
const floor=t=>packet(t,evacuation([2,0,1,3],t))
check('school',floor(-.05),floor(0),'fxSchoolBell')
check('school',floor(35),floor(36),'fxRingBell')
check('school',floor(stageSeconds-1),floor(stageSeconds),'fxSchoolBell')
check('school',undefined,floor(18))
check('foundry',packet(3,{},2),packet(4,{},3),'fxCanopy')
check('foundry',packet(4,{},3),packet(5,{},3))
check('foundry',packet(64,{stage:1,closing:false}),packet(65,{stage:1,closing:true}),'fxRingBell')
check('train',packet(0,{}),packet(1,{closing:true}))
assert.equal(heard.size,6)
for(const rate of [44100,48000]){
 const bank=sceneCues(rate)
 assert.deepEqual(new Set(bank.keys()),heard)
 for(const [id,pcm] of bank){
  const peak=pcm.reduce((n,v)=>Math.max(n,Math.abs(v)),0)
  const rms=Math.sqrt(pcm.reduce((n,v)=>n+v*v,0)/pcm.length)
  assert(pcm.length<rate&&pcm.length>rate*.3,id)
  assert(peak>.7&&peak<.74&&rms>.06&&rms<.18,id)
  assert(!pcm[0]&&!pcm.at(-1),id)
 }
}
console.log('PASS 6 scene cues at 44.1/48 kHz, local draft, match phases, parachute, school and ring transitions')
