// Run in an expedition process with F07_MAP=tide or relay.
import assert from 'node:assert/strict'
import {tier,choices,family,combo,perks,build} from '../public/augments.mjs'
import {prepareBuild,hitScale,killProc,tickBuild,jobProc,taskSpeed} from '../public/augment-procs.mjs'
import {choose} from '../public/expedition.mjs'
import {start} from './authority.mjs'
import {expedition} from '../public/arena.mjs'
import {freshLoadout,capacity} from '../public/loadout.mjs'
import {augmentCue,notes,cueSchool} from '../public/augment-cue.mjs'
assert(expedition)
const L=(zh,en)=>en
const seen=new Set(),synergy=[0,0],focus=Array(6).fill(0)
const school=id=>Math.floor(id/6)
const unique=hand=>assert.equal(new Set(hand.map(school)).size,3)
assert.equal(perks.length,36)
assert.deepEqual([0,1,2,3,4].map(tier),[2,1,0,1,2])
let hands=0,redraws=0
for(let test=0;test<2000;test++)for(const policy of [0,1]){
 let deck='',first
 for(let i=0;i<5;i++){
  const hand=choices(test,3,i,deck)
  hands++;unique(hand)
  assert.deepEqual(hand,choices(test,3,i,deck))
  for(const id of hand){
   seen.add(id)
   assert.equal(id%6>>1,tier(i))
   assert(!deck.includes(id.toString(36)))
  }
  if(i===0)first=school(hand[0])
  if(deck)assert(hand.some(n=>deck.split('').some(c=>school(parseInt(c,36))===school(n))))
  const aim=n=>school(n)===first
  if(policy&&i<3)assert(hand.some(aim))
  if(policy&&i===4)assert(hand.some(n=>combo(deck,n,L)))
  for(let j=0;j<3;j++){
   const [next]=choices(test,3,i,deck,test+7,hand,j)
   redraws++
   assert.equal(next%6>>1,tier(i))
   assert(!hand.includes(next)&&!deck.includes(next.toString(36)))
   const after=hand.slice();after[j]=next;unique(after)
   if(policy&&i<3&&i>0)assert(after.some(aim))
  }
  const choice=policy&&i<3?hand.find(aim):policy&&i===3?hand.find(n=>!aim(n)):policy?hand.find(n=>combo(deck,n,L)):hand[0]
  deck+=choice.toString(36)
  if(policy&&i===2){assert.equal(build(deck,L)[0].n,3);focus[first]++}
 }
 const lines=build(deck,L)
 synergy[policy]+=lines.some(x=>x.n>=3)?1:0
 if(policy)assert.deepEqual(lines.map(v=>v.n).sort(),[2,3])
}
assert.equal(seen.size,perks.length)
assert(focus.every(x=>x>250&&x<420))
assert(combo('0',1,L)&&combo('01',2,L)&&!combo('01',6,L))
const r={players:[{id:0,ws:{readyState:0},bot:false,last:Date.now()}]}
start(r)
const p=r.players[0],old=p.hand.slice()
assert(!choose(r,p,1,1))
assert(!choose(r,p,0,1,4))
assert(!choose(r,p,0,1,2,1))
assert(choose(r,p,0,undefined,undefined,1))
assert(!choose(r,p,0,undefined,undefined,2))
assert(!old.includes(p.hand[1]))
assert.equal(old[0],p.hand[0]);assert.equal(old[2],p.hand[2])
assert(choose(r,p,0,1,2))
assert.equal(p.weapon,r.ex.guns[2])
assert.equal(p.cards,p.hand[1].toString(36))
assert(!choose(r,p,0,2))
const player=(id,cards)=>{const q={...freshLoadout(),id,x:0,y:0,z:0,weapon:4,hp:65,armor:25,shot:0,cards,underFire:-99}
 prepareBuild(q);return q}
const target=player(4,''),ev={time:5,ex:{owner:-1,elite:-1}}
const fire=(k,n=1)=>{let scale
 for(let i=0;i<n;i++){
  ev.time+=.4;k.shot++
  scale=hitScale(ev,target,k)
  const before=[k.hp,k.armor,k.mags[4],k.aug.chain]
  for(let j=0;j<10;j++)assert.equal(hitScale(ev,target,k),scale)
  assert.deepEqual([k.hp,k.armor,k.mags[4],k.aug.chain],before)
 }
 return scale
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`)
const burst=player(1,'134')
burst.ammo[4]=90;burst.mags[4]=0
near(fire(burst,3),1.45)
assert.equal(burst.aug.cue,44)
near(fire(burst),1.22)
assert.equal(burst.armor,37);assert.equal(burst.hp,79)
assert.equal(burst.mags[4],Math.ceil(.35*capacity(burst)))
assert.equal(burst.mags[4]+burst.ammo[4],90)
const other=player(17,'')
const saved=[burst.armor,burst.hp,burst.aug.chain]
const sameScale=hitScale(ev,target,burst)
hitScale(ev,other,burst)
assert.equal(hitScale(ev,target,burst),sameScale)
assert.deepEqual([burst.armor,burst.hp,burst.aug.chain],saved)
assert.equal(burst.aug.target,target.id)
const chase=player(1,'25')
fire(chase);ev.time+=4;chase.shot++;hitScale(ev,other,chase)
assert.equal(chase.aug.chain,2)
killProc(ev,chase,other)
near(fire(chase),1.30)
assert.equal(chase.aug.chain,3)
const close=player(2,'69b')
near(fire(close),1.14)
assert.equal(close.armor,39);assert.equal(close.hp,77)
assert.equal(close.aug.cue,45)
near(hitScale(ev,close,other),.75)
fire(close);assert.equal(close.armor,39)
close.armor=90;killProc(ev,close,target)
assert.equal(close.armor,100);assert.equal(close.hp,100)
const far=player(2,'cfh')
far.ammo[4]=90;far.mags[4]=0;far.x=24
near(fire(far),1.14)
assert.equal(far.armor,35);assert.equal(far.hp,77)
near(fire(far),1.38);assert.equal(far.aug.cue,46)
assert.equal(far.mags[4],2);assert.equal(far.ammo[4],88)
far.shot++
near(hitScale(ev,other,far),1.14)
assert.equal(far.armor,35)
ev.time+=5;near(fire(far),1.14)
const bow=player(2,'137ht')
bow.weapon=12;bow.mags[12]=17;bow.ammo[12]=0
fire(bow,9);killProc(ev,bow,target);jobProc(ev.time,bow)
assert.equal(bow.mags[12],17);assert.equal(bow.ammo[12],0)
const arrow={i:12,serial:100,from:[35,1.5,0]}
bow.weapon=4;bow.ammo[4]=30;bow.mags[4]=0
ev.time+=9;hitScale(ev,target,bow,arrow);killProc(ev,bow,target,arrow)
assert.equal(bow.mags[4],0);assert.equal(bow.ammo[4],30)
const shell=player(3,'mn')
shell.armor=0;shell.hp=26
tickBuild(5,shell,5,false)
assert.equal(shell.hp,58);assert.equal(shell.aug.cue,7)
shell.hp=27;tickBuild(6,shell,6,false)
assert.equal(shell.hp,27);assert.equal(shell.armor,32)
shell.armor=0;tickBuild(7,shell,7,false);tickBuild(8,shell,8,false)
assert.equal(shell.armor,0)
const ember=player(5,'ikn')
ember.hp=36;ember.underFire=ev.time
tickBuild(ev.time,ember,1,true)
assert.equal(ember.armor,55);assert.equal(ember.aug.cue,47)
other.shot++;near(hitScale(ev,ember,other),.74)
ev.time+=4
for(let repeat=0;repeat<3;repeat++)tickBuild(ev.time,ember,5,true)
assert.equal(ember.armor,59);assert.equal(ember.hp,41)
ember.hp=0;tickBuild(ev.time+1,ember,6,true)
assert.equal(ember.hp,0)
const runner=player(6,'ort')
assert.equal(taskSpeed(runner),.5)
runner.ammo[4]=90;runner.mags[4]=1
jobProc(ev.time,runner)
assert.equal(runner.armor,43);assert.equal(runner.hp,100);assert.equal(runner.aug.cue,48)
assert.equal(runner.mags[4],capacity(runner));assert.equal(runner.ammo[4]+runner.mags[4],91)
near(fire(runner),1.20)
killProc(ev,runner,target);jobProc(ev.time,runner)
assert.equal(runner.armor,43)
ev.time+=2;killProc(ev,runner,target);jobProc(ev.time,runner)
assert.equal(runner.armor,43)
ev.time+=8;killProc(ev,runner,target);assert.equal(runner.armor,61)
let refills=0
const pack=player(6,'p')
for(const sec of [0,17,18,18,19,36])tickBuild(sec,pack,sec,true,()=>refills++)
assert.equal(refills,2)
const swap=player(7,'uvz')
swap.rack=[4];swap.ammo[4]=95;swap.mags[4]=1
fire(swap)
swap.weapon=2
near(fire(swap),1.45)
assert.equal(swap.armor,39);assert.equal(swap.aug.chain,3);assert.equal(swap.aug.cue,49)
assert.equal(swap.mags[4],1+Math.ceil(.5*capacity(swap,4)))
killProc(ev,swap,target)
assert.equal(swap.hp,83)
assert.equal(swap.mags[4],capacity(swap,4))
assert.equal(swap.ammo[4]+swap.mags[4],96)
swap.hp=25;swap.rack[0]=12;swap.mags[12]=7;swap.ammo[12]=0
killProc(ev,swap,other)
assert.equal(swap.hp,43);assert.equal(swap.mags[12],7)
const all=player(7,Array.from(seen,n=>n.toString(36)).join(''))
for(let i=0;i<1200;i++){
 all.y=4;all.x=i%40;all.hp=i%99+1
 const f=fire(all);assert(f>=.74&&f<=1.45)
 assert(all.hp<=100&&all.armor<=100)
}
// Each visible code has localized text and its own school tint. A repeated
// snapshot never starts a second animation or replays a cue.
let tone,plays=0,animated=0
const box={style:{setProperty:(k,v)=>{tone=v}},animate:()=>{animated++;return {cancel(){}}}}
globalThis.document={getElementById:()=>box}
globalThis.matchMedia=()=>({matches:false})
const visit=(cue,hp=1,phase=1)=>augmentCue(L,{report:{cue},zone:{ex:{phase}}},{hp},()=>plays++)
for(let cue=0;cue<50;cue++){
 visit(cue);visit(cue)
 assert.equal(tone,family(cueSchool(cue)*6)[2])
 assert(box.textContent.includes(notes[cue][1])&&!box.hidden)
}
assert.equal(plays,50);assert.equal(animated,50)
visit(0,0);assert(box.hidden);visit(0,1,2);assert(box.hidden)
visit(-1);assert(box.hidden)
console.log({hands,redraws,allCards:seen.size,anyTriple:synergy,focusedRoundThree:focus,cues:plays})
