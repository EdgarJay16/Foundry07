// Lazy web assets. Each module is text, loaded relative to the mounted game.
// Decode fresh buffers because decodeAudioData can detach its input.
export async function mediaBytes(group,key,attempt=0){
 if(!/^(mesh|sound|music)$/.test(group)||!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(key))throw Error('Invalid media path')
 const {default:data,gzip}=await import('./assets/'+group+'/'+key+'.js'+(attempt?'?retry='+attempt:''))
 let bytes
 if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(data)
 else{
  const raw=atob(data)
  bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 }
 if(!gzip)return bytes.buffer
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream).arrayBuffer()
}
export async function loadHosted(loader,file,retry=false){
 if(!file.endsWith('.glb'))return loader.loadAsync('assets/'+file+(retry?'?retry':''))
 return loader.parseAsync(await mediaBytes('mesh',file.slice(0,-4),Number(retry)),'')
}
