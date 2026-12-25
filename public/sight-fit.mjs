// Installed height is measured from the rail contact, not the gun's origin.
// The viewmodel eye can move up to the ocular without moving the world camera.
const dot={scale:.705,ocular:.033,radius:.0356,travel:.036,diameter:.188}
const scope={scale:.744,ocular:.075,radius:.0358,travel:.135,diameter:.475}
const prism={scale:.738,ocular:.056,radius:.0359,travel:.082,diameter:.301}
const slide={scale:.386,ocular:.033,radius:.0356,travel:.021,diameter:.123}
export const opticFit=(id,bits)=>bits&2?scope:bits&64?prism:bits&1?(id===2?slide:dot):null
export const railHeight=id=>id===2?.004+.046*.48:.046
export const railDepth=id=>id===2?.017:id===10?-.244:0
export function sightHeight(id,bits){
 const fit=opticFit(id,bits)
 return fit?railHeight(id)+.062*fit.scale:id===2||id===11?.039:id===3?.16:.079
}
export const aimDepth=.427
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function eyeRelief(eye,id,bits,ads){
 const fit=opticFit(id,bits)
 let zoom=1,depth=0,open=0
 if(fit&&ads>0){
  const slideIn=smooth((ads-.38)/.62)
  const distance=aimDepth-railDepth(id)-fit.ocular*fit.scale-fit.travel
  const target=fit.diameter*distance*Math.tan(eye.fov*Math.PI/360)/(fit.radius*fit.scale)
  depth=-fit.travel*slideIn
  zoom=1+(target-1)*slideIn
  open=smooth((ads-.68)/.27)
 }
 eye.position.z=depth
 if(zoom!==eye.zoom){eye.zoom=zoom;eye.updateProjectionMatrix()}
 return open
}
