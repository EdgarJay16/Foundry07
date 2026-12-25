// Lobby-only reservations. No team identifiers survive into AI, damage,
// rewards, visibility or victory logic. Never accept an invite from client JSON.
import {randomBytes} from 'node:crypto'

export function creationError(ws,capacity){
 const party=ws.party
 if(!party)return
 if(party.leader!==ws.account)return 'party_leader'
 if(party.occupied)return 'party_busy'
 if(party.ids.length>capacity)return 'party_capacity'
}
export function reserveGroup(room,ws){
 const team=ws.party
 if(!team)return
 room.trip={key:team.key,leader:team.leader,expected:team.ids.filter(id=>id!==ws.account),
  until:Date.now()+60000,serial:randomBytes(12).toString('hex')}
}
function missing(room){
 const trip=room.trip
 if(!trip)return []
 const captain=room.players[room.host]
 // A transient disconnect before the first passenger arrives must not
 // silently release a reserved seat. Voluntary departures clear the token.
 if(room.phase==='lobby'&&trip.until>Date.now()&&captain?.account===trip.leader&&
    !captain.ws&&captain.token&&Date.now()-captain.left<=12000)return trip.expected
 const party=captain?.ws?.party
 if(room.phase!=='lobby'||room.warm||trip.until<=Date.now()||captain?.account!==trip.leader||
    party?.key!==trip.key||party.leader!==trip.leader){
  room.trip=null
  return []
 }
 // Once a passenger reaches this room, the existing seat/token logic owns
 // reconnects. Leaving voluntarily won't make the party hold the seat again.
 trip.expected=trip.expected.filter(id=>party.ids.includes(id)&&!room.players.some(p=>p.account===id))
 if(!trip.expected.length)room.trip=null
 return trip.expected
}
export function reservedElsewhere(room,ws,capacity){
 const left=missing(room)
 return !!left.length&&!left.includes(ws.account)&&capacity-room.players.length<=left.length
}
export const boardingCount=room=>missing(room).length
export function announceRoom(room){
 const waiting=room.trip?boardingCount(room):0
 for(const p of room.players){
  const ws=p.ws
  if(!p.account||!ws?.roomPresence)continue
  const trip=room.trip?.leader===p.account?room.trip:null
  // Only lobby/match transitions cross the worker bridge, never tick data.
  if(ws.reported===room.phase&&ws.held===(trip?.expected.length||0))continue
  ws.reported=room.phase
  ws.held=trip?.expected.length||0
  ws.roomPresence({code:room.code,phase:room.phase,trip:trip&&{...trip,expected:[...trip.expected]}})
 }
 return waiting
}
