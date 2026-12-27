import * as T from 'three/webgpu'

// One guarded atlas and one draw for all painted / backlit panels in a level.
// x/z are panel centres. The tangent is chosen so lettering reads from outside.
export function panelSheet(scene,lite,columns=4,rows=4){
 const canvas=document.createElement('canvas'),k=lite?.625:1
 canvas.width=columns*512*k;canvas.height=rows*128*k
 const ctx=canvas.getContext('2d',{alpha:false})
 const points=[],texels=[],index=[],colors=[]
 function paint(id,draw){
  ctx.save()
  ctx.scale(k,k);ctx.translate(512*(id%columns),128*Math.floor(id/columns))
  ctx.beginPath();ctx.rect(0,0,512,128);ctx.clip()
  draw(ctx);ctx.restore()
 }
 function face(id,x,y,z,w,h,nx,nz,power=1){
  const j=points.length/3
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
   const along=(u-.5)*w
   points.push(x+nz*along,y+(v-.5)*h,z-nx*along)
   texels.push((id%columns+.01+u*.98)/columns,1-(Math.floor(id/columns)+.965-v*.93)/rows)
   colors.push(power,power,power)
  }
  index.push(j,j+1,j+2,j,j+2,j+3)
 }
 function finish(){
  if(!index.length)return
  const sheet=new T.CanvasTexture(canvas)
  sheet.anisotropy=lite?2:6;sheet.colorSpace=T.SRGBColorSpace
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(texels,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index);g.computeVertexNormals()
  scene.add(new T.Mesh(g,new T.MeshBasicMaterial({map:sheet,vertexColors:true})))
 }
 return {paint,face,finish}
}

export function lettering(g,copy,x,y,px,color,width=478){
 g.font='900 '+px+'px "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif'
 g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
 g.fillText(copy,x,y,width)
}
