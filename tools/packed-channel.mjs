// Six separate module realms use the unmodified HTML game referee and
// portable adapter. This is a simulated signaling/data channel, not WebRTC.
import {openSync,readSync,closeSync,fstatSync} from 'node:fs'
import vm from 'node:vm'
import {EventEmitter} from 'node:events'
import {createHash} from 'node:crypto'
import {resolve,basename} from 'node:path'
const rooms=new Map(),pages=new Map()
const fd=openSync(resolve('..',basename(process.cwd())+'.html'),'r')
const bytes=Buffer.alloc(4200000)
readSync(fd,bytes,0,bytes.length,fstatSync(fd).size-bytes.length);closeSync(fd)
const src=JSON.parse(bytes.toString('utf8').split('id="source">')[1].split('</script>')[0])
export const packedBuild=createHash('sha256').update(JSON.stringify(src)).digest('hex').slice(0,12)
// Only the referee and transport execute in these protocol-only realms.
// Drop unrelated renderer source strings after computing the build identity.
for(const name in src)if(name.startsWith('vendor/'))delete src[name]
class Link extends EventEmitter{
 dataChannel={bufferedAmount:0}
 open=false
 send(data){
  queueMicrotask(()=>{if(this.open)this.other.emit('data',data)})
 }
 close(){
  if(!this.open)return
  this.open=this.other.open=false
  this.emit('close');this.other.emit('close')
 }
}
class Peer extends EventEmitter{
 links=new Set()
 constructor(id){
  super();this.id=id;rooms.set(id,this)
  queueMicrotask(()=>{if(!this.destroyed)this.emit('open',id)})
 }
 connect(id){
  const host=rooms.get(id)
  if(!host)throw Error('Missing signaling entry')
  const a=new Link(),b=new Link()
  a.other=b;b.other=a;this.links.add(a);host.links.add(b)
  a.on('close',()=>this.links.delete(a));b.on('close',()=>host.links.delete(b))
  queueMicrotask(()=>{
   host.emit('connection',b);a.open=b.open=true;b.emit('open');a.emit('open')
  })
  return a
 }
 destroy(){
  if(this.destroyed)return
  this.destroyed=true;rooms.delete(this.id);for(const l of this.links)l.close()
 }
}
async function createPage(){
 const ctx=vm.createContext({Peer,document:{getElementById:()=>({dataset:{}})},sessionStorage:{},console,performance,crypto,queueMicrotask,setTimeout,clearTimeout,setInterval,clearInterval})
 const table=new Map()
 const mod=name=>{
  if(!table.has(name)){
   const s=src[name.slice(4)]
   if(!s)throw Error('Missing '+name)
   table.set(name,new vm.SourceTextModule(s,{context:ctx,identifier:name}))
  }
  return table.get(name)
 }
 const entry=mod('f07/portable.mjs')
 await entry.link(mod);await entry.evaluate()
 return entry.namespace
}
export async function connectLocal(index,data){
 if(!pages.has(index))pages.set(index,await createPage())
 return pages.get(index).openRoom(data,()=>{},(cn,en)=>en)
}
