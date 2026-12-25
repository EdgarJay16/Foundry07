// Local range fixture, used only by the three targeted protocol tests. Only the exit
// points and loose ground items are fixed. Server rules and inventories are real.
import {spawns as anchors,loot} from '../public/world.mjs'
// These lanes are physical test fixtures, independent of the live flight origins.
const spawns=anchors.map((s,i)=>({...s,x:[-120,-80,-40,0,40,80,120,100,-140,-60,60,140][i]}))
export {advance} from '../public/deploy.mjs'
// Slot 3 is beside an equipment housing at x=-42. Offset the west
// edge of the fixture without moving the production spawn or its cover.
const west=s=>s.x===-40?.89:0
export const station=spawns.map(s=>[15,4,17].map((t,j)=>loot.push({...s,x:s.x+(j-1)*1.15+west(s),z:93.46,t})-1))
export const flightPlan=()=>spawns.map(s=>({...s,y:2.2,drop:{stage:3,age:1,vx:0,vz:0,left:0,ground:0}}))
flightPlan.fixed=true
// Additional nearby bench for contested individual pickups, full-rack exchanges
// and high-bit optic transactions. Keep station indices unchanged.
export const bench=spawns.map(s=>[21,22,23,18,19,20].map((t,j)=>loot.push({...s,x:s.x+(j%3-1)*1.12+west(s),z:92.62+1.68*Math.floor(j/3),t})-1))
