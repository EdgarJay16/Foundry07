import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import cache from './devcache.cjs'
import {website} from '../public/friends.mjs'

export function browserArgs(url){
 if(url!==website&&!/^http:\/\/(localhost|127\.0\.0\.1):\d+\/(\?friends=1)?$/.test(url))throw Error('Unknown launch address')
 return ['--user-data-dir='+join(cache.root,'player'),'--disk-cache-dir='+join(cache.root,'http'),
  '--disk-cache-size=268435456','--disable-gpu-shader-disk-cache','--no-first-run','--no-default-browser-check',url]
}
export function openGame(url){
 if(process.platform!=='win32')return
 const env=process.env
 const browser=['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe']
  .flatMap(f=>[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean).map(d=>join(d,f))).find(existsSync)
 if(!browser){console.log('Chrome or Edge unavailable. Open manually:',url);return}
 // Called only by the interactive launcher. Automated tests always use Playwright headless.
 spawn(browser,browserArgs(url),{stdio:'ignore',detached:true}).unref()
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))openGame(website)
