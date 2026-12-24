import * as T from 'three/webgpu'
const V=(x,y,z)=>new T.Vector3(x,y,z)
let wing
// Nine pressurised cells on an arched span. Top and underside join at the
// trailing edge. Paired bridle lines meet at the shoulder risers.
export function canopy(map){
 if(wing)return wing.clone()
 const positions=[],uv=[],colors=[],indices=[],lines=[]
 const point=(u,v,side=1)=>{
  const arch=Math.cos(1.23*u),bulge=Math.abs(Math.sin(Math.PI*4.5*(u+1)))
  const foil=Math.sqrt(Math.max(0,1-v))*(.102+.106*bulge)
  return V(3.86*u,4.12+arch*1.58+.28*Math.sin(v*3.5)+side*foil,-1.38+v*2.66+.42*u*u)
 }
 const samples=54,steps=12
 for(const side of [1,-1]){
  const offset=positions.length/3
  for(let i=0;i<=samples;i++)for(let j=0;j<=steps;j++){
   const u=i/samples*2-1,v=j/steps
   positions.push(...point(u,v,side).toArray());uv.push(i/9,j/5)
   const c=new T.Color(i<6||i>48?0x292d2b:i>=12&&i<=17?0xd39a48:0x66674b)
   c.multiplyScalar(i%6===0?.63:1)
   colors.push(...c.toArray())
   if(i&&j){
    const b=offset+i*(steps+1)+j,a=b-steps-1
    indices.push(...(side===1?[a-1,a,b,b,b-1,a-1]:[b,a,a-1,a-1,b-1,b]))
   }
   if((i===0||i===samples)&&side<0&&j){let a=offset+i*(steps+1)+j,b=a-offset;indices.push(a-1,b-1,b,a-1,b,a)}
  }
 }
 for(let i=0;i<=9;i++)for(let v of [.09,.78]){
  let u=2*i/9-1,s=Math.sign(u)
  lines.push(V(.26*s,1.43,-.04),V(.37*s,1.94,-.16),V(.37*s,1.94,-.16),point(u,v,-1))
 }
 const g=new T.BufferGeometry()
 for(let [name,values,n] of [['position',positions,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(values,n))
 g.setIndex(indices);g.computeVertexNormals()
 wing=new T.Mesh(g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.91,side:T.DoubleSide}))
 wing.castShadow=true
 wing.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(lines),new T.LineBasicMaterial({color:0x2b2820})))
 return wing
}
