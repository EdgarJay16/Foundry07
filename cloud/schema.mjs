// Shared wire format. Do not accept free-form reports, identifiers or URLs.
export const categories=['stutter','audio','visual','controls','collision','network','inventory','other']
export const failures=['boot','device-lost','context-lost','asset','audio-load','audio-stopped','decode','connect-failed','connection-lost','TypeError','RangeError','ReferenceError','SyntaxError','AbortError','OperationError','Error','rejection']
export const modules=['game','render','sound','world','network','wire','controls','backpack','foundry','gear','loadout','rig','deploy','wheel','scavenge','navigation','outfit','support','cover','optics','three','arena','campus','campus-render','campus-atlas','train','train-render','operations','finale','preferences','performance','acoustics','assets','other']
export const gpuPattern=/^(?:RTX [2-6]\d{3}(?: Ti| Super)?|GTX \d{3,4}(?: Ti)?|RX \d{3,4}(?: XT| XTX)?|Arc [AB]\d{3}|Apple M[1-9](?: Pro| Max| Ultra)?|Adreno \d{3}|Mali-G\d{2,3}|Intel (?:UHD|Iris)|NVIDIA|AMD|Apple|Intel|Qualcomm|ARM|Software|Unknown)$/
export const modelPattern=/^(?:Desktop|Mobile|Unknown|SM-[A-Z]\d{3}[A-Z]{0,2}|Pixel [4-9](?:a| Pro)?|Pixel 1\d(?:a| Pro)?|iPhone|iPad|Mac)$/
const common={
 os:['Windows','macOS','Linux','Android','iOS','Other'],browser:['Edge','Firefox','Safari','Chrome','Other'],
 model:modelPattern,gpu:gpuPattern,cores:[0,2,4,8,12,16,24,32],ram:[0,1,2,4,8,16,32,64],
 backend:['WebGPU','WebGL2','loading'],quality:['Low','Medium','High','Ultra','unknown'],
 screen:['720p','900p','1080p','1440p','2160p','larger'],scale:100,auto:[true,false],
 phase:['boot','menu','match','spectate']
}
const formats={
 perf:{...common,kind:['perf'],frames:40000,ms:120000,fps:1000,low:1000,p95:30000,stalls:2400,rtt:9999,gpuMs:10000,calls:50000},
 fault:{...common,kind:['fault'],code:failures,source:modules,line:200000},
 player:{...common,kind:['player'],code:categories}
}
export function accepts(obj){
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||!Object.hasOwn(obj,'kind')||typeof obj.kind!=='string'||!Object.hasOwn(formats,obj.kind))return false
 // Keep older opt-in records readable. An extended payload must include
 // the complete group and cannot add arbitrary fields.
 const scene={map:['foundry','school','train','tide','relay'],path:['full','lite','rescue']}
 const extra=obj.kind==='perf'?{...scene,rtt95:9999,loopMax:30000,slowSeconds:121}:scene
 const spec=Object.hasOwn(obj,'map')?{...formats[obj.kind],...extra}:formats[obj.kind]
 if(Object.keys(obj).length!==Object.keys(spec).length)return false
 for(const [key,rule] of Object.entries(spec)){
  if(!Object.hasOwn(obj,key))return false
  const value=obj[key]
  if(Array.isArray(rule)){if(!rule.includes(value))return false}
  else if(rule instanceof RegExp){if(typeof value!=='string'||!rule.test(value))return false}
  else if(!Number.isInteger(value)||value<0||value>rule)return false
 }
 if(obj.kind==='perf'&&(!['match','spectate'].includes(obj.phase)||!obj.frames||obj.ms<1000||Math.abs(obj.fps-1000*obj.frames/obj.ms)>1.2||obj.stalls>obj.frames))return false
 return true
}
