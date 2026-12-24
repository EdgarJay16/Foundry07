import * as T from 'three/webgpu'
import {positionLocal,cameraWorldMatrix,vec4,attribute} from 'three/tsl'
// The lamp halos are additive and depth tested. All fixtures can share one
// transparent draw. Expand the corners along the active camera's view axes
// so that they also face the reflected camera in the rain film pass.
export function lampGlare(lamps,texture){
 const points=[],delta=[],colors=[],uvs=[],indices=[]
 const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
 function quad(x,y,z,w,h,c){
  const i=points.length/3
  for(let [u,v] of corners){
   points.push(x,y,z);delta.push(w*u,h*v);colors.push(c.r,c.g,c.b);uvs.push(u+.5,v+.5)
  }
  indices.push(i,i+1,i+2,i+2,i+3,i)
 }
 for(let [x,y,z,tint,radius] of lamps){
  const c=new T.Color(tint).multiplyScalar(2.56)
  quad(x,y,z,radius,radius,c)
  quad(x,y,z,radius*1.93,.155,c)
 }
 const g=new T.BufferGeometry()
 for(const [key,n,array] of [['position',3,points],['flareCorner',2,delta],['color',3,colors],['uv',2,uvs]])g.setAttribute(key,new T.Float32BufferAttribute(array,n))
 const normals=new Float32Array(points.length)
 for(let i=2;i<normals.length;i+=3)normals[i]=1
 g.setAttribute('normal',new T.BufferAttribute(normals,3))
 g.setIndex(indices);g.computeBoundingSphere();g.boundingSphere.radius+=6
 const mat=new T.MeshBasicNodeMaterial({map:texture,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false})
 mat.positionNode=positionLocal.add(cameraWorldMatrix.mul(vec4(attribute('flareCorner','vec2'),0,0)).xyz)
 return new T.Mesh(g,mat)
}
