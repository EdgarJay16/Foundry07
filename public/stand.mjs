import * as T from 'three/webgpu'
// Inspection platform in the same coordinate space as the isolated operator.
// Meshes share the firearm steel textures. Nothing is drawn during a match.
export function turntableDeck(arms,textures){
 const group=new T.Group()
 group.visible=false
 arms.add(group)
 const steel=(color,shine=.65)=>new T.MeshStandardMaterial({color,map:textures[19],normalMap:textures[20],
  normalScale:new T.Vector2(.4,.4),roughnessMap:textures[21],roughness:shine,metalness:.56})
 const edge=steel(0x686f70),drum=steel(0x303941,.82),lip=steel(0xadb0a4,.56)
 const stripe=steel(0xc99a49,.92)
 function add(g,m,y=0){
  const mesh=new T.Mesh(g,m)
  mesh.position.y=y;group.add(mesh)
  return mesh
 }
 const points=[[.609,-1.32],[.609,-.116],[.635,-.107],[.649,-.096],[.649,-.077],[.632,-.069],
  [.632,-.046],[.648,-.039],[.648,-.019],[.63,-.005],[.6,-.005],[.596,-.012],[.593,-.012],[.587,0]]
 add(new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),96),drum)
 const ring=(r,R,y,m)=>add(new T.RingGeometry(r,R,96).rotateX(-Math.PI/2),m,y)
 ring(.604,.626,-.0048,edge)
 ring(.492,.498,.0005,lip)
 ring(.497,.505,.0006,drum)
 const top=new T.CircleGeometry(.587,96).rotateX(-Math.PI/2)
 add(top,edge)
 const band=add(new T.CylinderGeometry(.633,.633,.012,96,1,true),stripe,-.055)
 const uv=band.geometry.attributes.uv
 for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*8,uv.getY(j)*.04)
 const pins=new T.InstancedMesh(new T.CylinderGeometry(.009,.012,.006,6),lip,24)
 const teeth=new T.InstancedMesh(new T.BoxGeometry(.005,.002,.028),stripe,48)
 const basis=new T.Matrix4()
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24
  if(i%2===0)pins.setMatrixAt(i/2,basis.makeRotationY(a).setPosition(.56*Math.sin(a),.002,.56*Math.cos(a)))
  teeth.setMatrixAt(i,basis.makeRotationY(a).setPosition(.526*Math.sin(a),.0011,.526*Math.cos(a)))
 }
 group.add(pins,teeth)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256
 const ctx=canvas.getContext('2d')
 const gradient=ctx.createRadialGradient(128,128,0,128,128,128)
 for(const [at,alpha] of [[0,.97],[.48,.85],[.7,.43],[1,0]])gradient.addColorStop(at,'rgba(0,0,0,'+alpha+')')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256)
 const ink=new T.CanvasTexture(canvas)
 const contact=new T.MeshBasicMaterial({map:ink,transparent:true,depthWrite:false})
 const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
 for(const s of [-1,1]){
  const pad=add(plane,contact,.002)
  pad.position.x=s*.156;pad.position.z=-.05+s*.037
  pad.scale.set(.255,1,.475)
 }
 const pool=contact.clone();pool.opacity=.54
 const ao=add(plane,pool,.0014);ao.scale.set(.967,1,.937)
 return (active,p)=>{
  group.visible=!!active&&p.z< -1.87
  if(!group.visible)return
  group.position.set(p.x,p.y,p.z)
  group.rotation.y=-p.yaw
 }
}
