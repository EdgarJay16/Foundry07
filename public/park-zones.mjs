// One quadrant convention for the ride kit, paving, lighting and footfalls.
// NW carousel, SW speedway, NE theatre, SE confectionery.
export const galleryWidth=4,galleryHeight=3.28
const sat=x=>Math.max(0,Math.min(1,x))
// The transition starts just before the threshold for a gradual light and
// ambience change, with no reverb or exposure jump when crossing the sill.
export function underArch(x,y,z){
 return sat(galleryHeight-y)*sat((6.12-Math.abs(Math.abs(x)-46))*.74)*sat(galleryWidth/2+.59-Math.abs(Math.abs(z)-28))
}
export function quarter(x,z){return (x>0?2:0)+(z>0?1:0)}
export function promenade(x,z){return Math.abs(x)<4.25||Math.abs(z)<4.25||x*x+z*z<14*14}
