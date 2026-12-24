import assert from 'node:assert/strict'
import {parseFriend,friendSocket,joinInfo,validHost,friendPath,roomLink,linkTarget,website} from '../public/friends.mjs'
const code='CAFE07',pass='3d'.repeat(16),domain='test-only.app.lhr.life'
const invite=['F07Y1',code,domain,pass].join(':')
assert.deepEqual(joinInfo('  cafe07 '),{code})
assert.equal(joinInfo('zebra1'),null)
assert.deepEqual(joinInfo('\n'+invite.toUpperCase()+'  '),{code,invite})
assert.deepEqual(parseFriend(invite),{code,invite,pass,url:'wss://'+domain+friendPath})
assert(validHost('test-only.lhr.life'))
for(const host of [null,'127.0.0.1','www.lhr.life','-x.app.lhr.life','a.b.lhr.life',
 'x@y.lhr.life','test.lhr.life/other','test.lhr.life:443','test.lhr.life.example.com','test.lhr.life?x=1','test.lhr.life#x']){
 assert(!validHost(host))
 assert.equal(joinInfo(invite.replace(domain,String(host))),null)
}
for(const bad of [null,invite.slice(1),invite.slice(0,-1),invite+'0',invite+' '.repeat(200),invite.replace(code,'ABC00Z'),invite.replace(pass,'x'.repeat(32))])
 assert.equal(parseFriend(bad),null)
assert.throws(()=>friendSocket(invite,'ABCDEF',1),/Invalid friend invitation/)
for(const value of [code,invite]){
 const url=roomLink(value)
 assert.equal(linkTarget(url),value)
 assert.equal(url.split('#')[0],website+'/')
 assert.equal(linkTarget(url.replace(website,'https://wrong.example')),'')
 assert.equal(linkTarget(url+'%'),'')
 assert.equal(linkTarget(url.replace('#','?')),'')
}
console.log('PASS private invitations, legacy codes, invalid destinations and mismatched rooms')
