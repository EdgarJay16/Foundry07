// Run in an expedition process with F07_MAP=tide or relay.
import assert from 'node:assert/strict'
import {tier,choices,family,combo,perks,build} from '../public/augments.mjs'
import {prepareBuild,hitScale,killProc,tickBuild,jobProc} from '../public/augment-procs.mjs'
import {choose} from '../public/expedition.mjs'
import {start} from './authority.mjs'
import {expedition} from '../public/arena.mjs'
import {freshLoadout,capacity} from '../public/loadout.mjs'
assert(expedition)
const L=(zh,en)=>en
const seen=new Set(),synergy=[0,0],focus=Array(6).fill(0)
for(let test=0;test<6000;test++)for(const policy of [0,1]){
 let deck=''
 for(let i=0;i<8;i++){
  const hand=choices(test,3,i,deck)
  assert.equal(new Set(hand).size,3)
  for(const id of hand){
   seen.add(id)
   assert.equal(id%6>>1,tier(i))
   assert(!deck.includes(id.toString(36)))
  }
  const extra=choices(test,3,i,deck,test+7,hand)[0]
  assert(!hand.includes(extra))
  const focusId=test%6
  const choice=policy?hand.concat(extra).find(id=>Math.floor(id/6)===focusId)??hand[0]:hand[0]
  deck+=choice.toString(36)
 }
 const lines=build(deck,L)
 synergy[policy]+=lines.some(x=>x.n>=3)?1:0
 if(policy&&lines.some(x=>x.name===family(test%6*6)[1]&&x.n>=3))focus[test%6]++
}
assert.equal(seen.size,perks.length)
assert(focus.every(x=>x>730&&x<940))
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
const burst=player(1,'0134')
burst.ammo[4]=90;burst.mags[4]=0
assert(fire(burst,4)>1.4)
assert.equal(burst.armor,33);assert.equal(burst.hp,75)
assert.equal(burst.mags[4],Math.ceil(.2*capacity(burst)))
assert.equal(burst.mags[4]+burst.ammo[4],90)
const close=player(2,'67b')
close.armor=90;killProc(ev,close,target)
assert.equal(close.armor,100);assert(close.hp>65)
const bow=player(2,'137ht')
bow.weapon=12;bow.mags[12]=17;bow.ammo[12]=0
fire(bow,9);killProc(ev,bow,target);jobProc(ev.time,bow)
assert.equal(bow.mags[12],17);assert.equal(bow.ammo[12],0)
const shell=player(3,'mn')
shell.armor=0;shell.hp=26
tickBuild(5,shell,5,false)
assert.equal(shell.hp,46)
shell.hp=27;tickBuild(7,shell,7,false)
assert.equal(shell.hp,27);assert.equal(shell.armor,22)
const swap=player(4,'uvwz')
swap.rack=[4];swap.ammo[4]=95;swap.mags[4]=10
fire(swap)
swap.weapon=2
assert.equal(fire(swap),1.24)
assert.equal(swap.armor,33);assert.equal(swap.aug.chain,4)
killProc(ev,swap,target)
assert.equal(swap.mags[4],capacity(swap,4))
assert.equal(swap.ammo[4]+swap.mags[4],105)
const all=player(7,Array.from(seen,n=>n.toString(36)).join(''))
for(let i=0;i<1200;i++){
 all.y=4;all.x=i%40;all.hp=i%99+1
 const f=fire(all);assert(f>=.74&&f<=1.45)
}
console.log({hands:96000,allCards:seen.size,anyTriple:synergy,focusedTriplePer1000:focus})
