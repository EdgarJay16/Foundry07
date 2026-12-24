// One anonymous, pinned reverse forwarding session. No user SSH config,
// identities, agent, profile changes, inbound firewall rules or shell.
import {validHost} from '../public/friends.mjs'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
const root=fileURLToPath(new URL('../',import.meta.url))
const binary=process.platform==='win32'?join(process.env.SystemRoot,'System32','OpenSSH','ssh.exe'):'/usr/bin/ssh'
export function runTunnel(port,ready,ended){
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('invalid port')
 const opts=['BatchMode=yes','IdentitiesOnly=yes','IdentityAgent=none','IdentityFile=none',
  'PreferredAuthentications=none','ForwardAgent=no','ForwardX11=no','PermitLocalCommand=no',
  'StrictHostKeyChecking=yes','HostKeyAlgorithms=ssh-ed25519','UpdateHostKeys=no',
  'UserKnownHostsFile=tools/localhost.run.pub','GlobalKnownHostsFile=none',
  'ExitOnForwardFailure=yes','ServerAliveInterval=15','ServerAliveCountMax=3','ConnectTimeout=14']
 const child=spawn(binary,['-F','none','-T',...opts.flatMap(v=>['-o',v]),'-R','80:127.0.0.1:'+port,'nokey@localhost.run','--','--output','json'],{
  cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']
 })
 let stopped=false,domain='',buffer='',reason='offline'
 const stop=()=>{if(stopped)return;stopped=true;clearTimeout(timer);child.kill()}
 const timer=setTimeout(()=>{if(!domain){reason='timeout';child.kill()}},32000)
 function handle(data){
  buffer=(buffer+data.toString()).slice(-32000)
  if(/host key verification failed|HOST IDENTIFICATION HAS CHANGED/i.test(buffer))reason='key'
  if(/permission denied/i.test(buffer))reason='denied'
  if(/too many|rate limit/i.test(buffer))reason='limited'
  const lines=buffer.split(/\r?\n/)
  buffer=lines.pop()
  for(const line of lines){
   let msg
   try{msg=JSON.parse(line)}catch{continue}
   if(msg?.type!=='run.localhost.tunnel.registered'||typeof msg.subject!=='string')continue
   const name=msg.subject.toLowerCase()
   if(!validHost(name)||stopped||domain===name)continue
   domain=name;clearTimeout(timer);ready(name)
  }
 }
 child.stdout.on('data',handle)
 child.stderr.on('data',handle)
 child.on('error',e=>{reason=e.code==='ENOENT'?'missing':'failed'})
 child.once('close',()=>{clearTimeout(timer);if(!stopped){stopped=true;ended(reason)}})
 return stop
}
