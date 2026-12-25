// Public identity is deliberately separate from sign-in credentials. An old
// build can still read its v1 wallet after a rollback; new tables are additive.
import {randomBytes} from 'node:crypto'
import {levelAt,maxFriends,maxRequests,normalizeNickname,renamePrice} from '../public/career-catalog.mjs'

const fail=error=>({error})
export const contacts=new Set(['friendAdd','friendAccept','friendReject','friendCancel','friendRemove'])
export function socialStore(db,{one,all,run,tx}){
 function seed(id){
  let tag
  do{tag=randomBytes(5).toString('hex').toUpperCase()}while(one('SELECT 1 FROM identity WHERE tag=?',tag))
  run('INSERT INTO identity(who,tag) VALUES(?,?)',id,tag)
 }
 tx(()=>{
  db.exec(`
   CREATE TABLE IF NOT EXISTS identity(
    who INTEGER PRIMARY KEY REFERENCES operators(id),
    tag TEXT UNIQUE NOT NULL, nickname TEXT UNIQUE COLLATE NOCASE,
    revision INTEGER NOT NULL DEFAULT 0, melee INTEGER NOT NULL DEFAULT 0 CHECK(melee BETWEEN 0 AND 3));
   CREATE TABLE IF NOT EXISTS renames(
    who INTEGER NOT NULL REFERENCES operators(id), revision INTEGER NOT NULL, at INTEGER NOT NULL,
    price INTEGER NOT NULL, PRIMARY KEY(who,revision));
   CREATE TABLE IF NOT EXISTS friendship(
    lo INTEGER NOT NULL REFERENCES operators(id), hi INTEGER NOT NULL REFERENCES operators(id),
    sender INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','accepted','quiet')),
    at INTEGER NOT NULL, PRIMARY KEY(lo,hi), CHECK (lo<hi), CHECK (sender IN (lo,hi)));
   CREATE INDEX IF NOT EXISTS friendship_by_hi ON friendship(hi,lo);
  `)
  for(const {id} of all('SELECT id FROM operators LEFT JOIN identity ON who=id WHERE who IS NULL'))seed(id)
 })
 function rename(id,input){
  const nickname=normalizeNickname(input.nickname)
  if(!nickname)return fail('nickname')
  const who=one('SELECT nickname,revision FROM identity WHERE who=?',id)
  if(!who)return fail('expired')
  // A retry after the response was lost cannot debit twice. Stale requests
  // cannot overwrite a later change, even when names cycle from A to B to A.
  if(who.nickname===nickname)return
  if(input.before!==who.revision)return fail('stale_name')
  if(one('SELECT 1 FROM identity WHERE nickname=? AND who<>?',nickname,id))return fail('name_taken')
  if(who.revision){
   const paid=run('UPDATE operators SET coins=coins-? WHERE id=? AND coins>=?',renamePrice,id,renamePrice)
   if(!paid.changes)return fail('balance')
   run('INSERT INTO renames VALUES(?,?,?,?)',id,who.revision+1,Date.now(),renamePrice)
  }
  run('UPDATE identity SET nickname=?, revision=revision+1 WHERE who=?',nickname,id)
 }
 const directory=id=>all(`
  SELECT i.who id,i.tag,i.nickname,o.badge,o.frame,o.xp,f.state,f.sender
  FROM friendship f
  JOIN identity i ON i.who=CASE WHEN f.lo=? THEN f.hi ELSE f.lo END
  JOIN operators o ON o.id=i.who
  WHERE (f.lo=? OR f.hi=?) AND f.state<>'quiet'
  ORDER BY f.at DESC,i.tag`,id,id,id)
  .map(({id:peer,tag,nickname,badge,frame,xp,state,sender})=>({
   id:peer,tag,nickname,badge,frame,level:levelAt(xp),
   kind:state==='accepted'?'friend':sender===id?'sent':'received'
  }))
 function count(id,state,filter=''){
  return one('SELECT count(*) n FROM friendship WHERE (lo=? OR hi=?) AND state=?'+filter,
   id,id,state,...(filter?[id]:[])).n
 }
 function contact(op,id,input){
  if(!one('SELECT nickname FROM identity WHERE who=?',id)?.nickname)return fail('set_name')
  const add=op==='friendAdd'
  const key=typeof input.target==='string'?input.target.normalize('NFKC').trim():''
  // Exact public nickname or #friend tag only. Other actions always refer
  // to a stable tag so a recycled display name never targets another account.
  const other=add&&!key.startsWith('#')?
   one('SELECT who FROM identity WHERE nickname=?',normalizeNickname(key)):
   one('SELECT who FROM identity WHERE tag=? AND nickname IS NOT NULL',key.replace(/^#/,'').toUpperCase())
  if(!other)return fail('no_friend')
  const peer=other.who
  if(peer===id)return fail('self')
  const lo=Math.min(peer,id),hi=Math.max(peer,id)
  const edge=one('SELECT sender,state,at FROM friendship WHERE lo=? AND hi=?',lo,hi)
  const incoming=edge?.sender===peer,at=Date.now()
  const full=()=>count(id,'accepted')>=maxFriends||count(peer,'accepted')>=maxFriends
  if(add){
   if(edge?.state==='accepted')return fail('already_friend')
   if(edge?.state==='pending')return fail(incoming?'pending_in':'pending_out')
   if(edge?.state==='quiet'&&!incoming&&edge.at>at-86400000)return fail('quiet')
   if(full())return fail('friend_full')
   if(count(id,'pending',' AND sender=?')>=maxRequests||count(peer,'pending',' AND sender<>?')>=maxRequests)return fail('inbox_full')
   run(`INSERT INTO friendship VALUES(?,?,?,'pending',?)
    ON CONFLICT(lo,hi) DO UPDATE SET sender=excluded.sender,state='pending',at=excluded.at`,lo,hi,id,at)
   run("DELETE FROM friendship WHERE state='quiet' AND at<=?",at-86400000)
  }else if(op==='friendAccept'){
   if(!incoming||edge?.state!=='pending')return fail('stale_friend')
   if(full())return fail('friend_full')
   run("UPDATE friendship SET state='accepted',at=? WHERE lo=? AND hi=?",at,lo,hi)
  }else if(op==='friendCancel'){
   if(incoming||edge?.state!=='pending')return fail('stale_friend')
   run('DELETE FROM friendship WHERE lo=? AND hi=?',lo,hi)
  }else{
   if(op==='friendReject'&&(!incoming||edge?.state!=='pending')||
      op==='friendRemove'&&edge?.state!=='accepted')return fail('stale_friend')
   if(op!=='friendReject'&&op!=='friendRemove')return fail('invalid')
   // A removed/declined peer cannot repeatedly request access. The person
   // who declined may initiate a new request immediately.
   run("UPDATE friendship SET state='quiet',sender=?,at=? WHERE lo=? AND hi=?",peer,at,lo,hi)
  }
  return {peer}
 }
 return {seed,rename,directory,contact}
}
