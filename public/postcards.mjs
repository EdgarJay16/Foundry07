// The atlas is built by tools/sector-atlas.mjs. All cards share a single
// image request. A room never preloads a different arena's 3D assets.
export function landmark(id){
 if(id==='tide'||id==='relay'){
  const src=globalThis.f07Asset?.(id+'.jpg')||'assets/'+id+'.jpg'
  return '<i aria-hidden="true" style="background-image:url('+src+');background-size:cover;background-position:center"></i>'
 }
 const position={foundry:0,school:50,train:100}[id]
 const sheet=globalThis.f07Asset?.('sectors.jpg')||'assets/sectors.jpg'
 return '<i aria-hidden="true" style="background-image:url('+sheet+');background-position:'+position+'% center"></i>'
}
