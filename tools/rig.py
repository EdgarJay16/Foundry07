"""Foundry crew. Section lofts in metres, skinned clothing and articulated hands.
Blender 4.3 --background --factory-startup --python rig.py -- crew | sleeves | cargo
"""
import bpy as B, math,sys,random,json
from math import pi,sin,cos,sqrt,copysign
from mathutils import Vector as V, Euler, Matrix
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake import visibility
B.ops.wm.read_factory_settings(use_empty=True)
import devcache
devcache.blender(B)
scene=B.context.scene
out=Path(__file__).resolve().parents[1]/'public'/'assets'
job=sys.argv[-1]
rng=random.Random(8891)
front=job=='sleeves'
def pt(p):return (p[0],-p[2],p[1])
def rgb(hex):
 return tuple(((int(hex[k:k+2],16)/255+.055)/1.055)**2.4 for k in [0,2,4])
swatches=[
 dict(rip='5e6558',shadow='303734',hood='363c3b',pocket='79735a',web='655d4c',hem='3e4038',thread='b4ab89',vest='545443',back='484a3a',tan='928363',glove='665c4b',pants='464d48',med='d5cdb7',pouch='666954',signal='cb662a'),
 dict(rubber='191c1d',pad='36393a',suede='423d35',strap='2a2c29',sole='242724',soft='535044',cable='171b1c',mask='262c2a',brown='645548'),
 dict(screw='9d9a8d',gun='393e40',edge='706c61',pot='746e58',amber='d5903c',steel='6b7477',buckle='43433e',brass='b89159',red='ce3927',pearl='efdfbc'),
 dict(glass='8b6f48',lens='455761',shade='101818',dial='1e3534')]
if job=='crew':
 # Desaturated textile foundation under the five existing network dye regions.
 # Reinforcement panels use the same recipe as the garment they are sewn to.
 swatches[0].update(rip='4c5047',pants='43473e',glove='4b493f',web='5d5948',pouch='555345',vest='514c3c',back='484839',pocket='6d6957',liner='323731',backing='36382d',hem='363832',yarn='8e8568',band='4d473a',net='36352b',seal='252824',tag='ded8be',shadecloth='2e3635')
 swatches[1].update(sole='20211e',welt='33342d',brown='4b4339',suede='3d3933',boot='555042',lug='232624',binding='282b2a',filter='293133',char='202724')
 swatches[2].update(gunblue='2b3538',anodized='514e40',ferrous='353c3d',steel='6b7274')
 swatches[3].update(glass='3c3028')
 swatches[0].update(braid='aea085',fleck='8a856e',seamcloth='35372e')
 swatches[2].update(latch='6e6652',burnished='504a40')
surfaces=['Ripstop','Nitrile','Ceramic','Quartz']
colors={name:(i,rgb(c)) for i,d in enumerate(swatches) for name,c in d.items()}
if job=='crew' or front:
 surfaces.append('FieldWeave')
 for name in ('rip','pants'):colors[name]=(4,colors[name][1])
materials=[]
for i,name in enumerate(surfaces):
 mat=B.data.materials.new(name)
 mat.use_nodes=True
 node=mat.node_tree.nodes.get('Principled BSDF')
 node.inputs['Base Color'].default_value=(1,1,1,1)
 node.inputs['Metallic'].default_value=[.02,.04,.5,.58,.012][i]
 node.inputs['Roughness'].default_value=[.78,.58,.41,.135,.79][i]
 materials.append(mat)
bones={}
def bone(name,a,b,parent=''):
 bones[name]=(V(a),V(b),parent)
def setup():
 global verts,weights,uvs,indices,faces,vc,recipes,module
 verts=[];weights=[];uvs=[];indices=[];faces=[];vc=[];recipes=[];module=0
setup()
def vertex(p,skin,color,uv,value=1,name='',detail=0):
 influences=skin if isinstance(skin,dict) else {skin:1}
 verts.append(pt(p));weights.append(influences)
 # The integer part records dye, body and attachment. Two binary fraction
 # bits identify the removable detail class of a complete connected patch.
 # Quarter steps up to 279.75 are represented exactly by Blender and glTF.
 body=2 if influences=={'Head':1} else 1 if 'Chest' in influences or 'Spine' in influences or 'Harness' in influences else 0
 region=0
 if name in ('rip','pants','glove','hood','liner'):region=1
 elif name in ('pocket','web','vest','pouch','back','tan','backing','band','net'):region=3 if body==2 else 2
 elif name=='pot':region=3
 elif name=='glass':region=4
 elif name=='signal':region=5
 recipes.append(region+body*8+module*64+detail*.25)
 uvs.append(uv)
 if job=='crew':
  # Long-term contact dirt collects low on the gaiters. Distressing is baked
  # before skinning so the dye, wear and the garment keep a single rest space.
  x,y,z=p
  if name in ('rip','pants','vest','back','pocket','pouch','web','boot','brown','suede','hood'):
   wave=sin(x*59.7+y*28.6+sin(z*76.2))+cos(z*55.5-y*61.1+cos(x*87))
   stain=sin(27*x+34*z-17*y+.56*wave)
   value*=max(.57,min(1.22,.949+.078*wave+.13*stain))
   if name in ('rip','pants'):
    # Darken the low points under the carrier and straps. Dirt follows
    # the fabric through flexion; the herringbone dye remains independent.
    if abs(x)<.266:
     value*=1-.2*math.exp(-((y-1.038)/.053)**2)-.13*math.exp(-((y-.9)/.041)**2)
    if y<.7:value*=1-.16*math.exp(-((y-.405)/.035)**2)
   if y<.426:value*=.81+.19*(max(0,y)/.426)+.08*sin(129*x+238*y+23*z)
   if name in ('rip','pants'):value*=.92
  elif name in ('steel','gun','pot','edge','buckle','gunblue','ferrous'):
   value*=.94+.12*cos(161*y+135*x-173*z)
 vc.append(tuple(min(1,c*value) for c in color)+(1,))
 return len(verts)-1
def grid(name,rings,skin,step=.22,shade=None,cap=True,width=1):
 # Width of a self-contained part (not of the entire garment). Sub-pixel
 # trim can be stripped by a draw range without removing any shared faces.
 detail=0 if job!='crew' else 3 if width<.009 else 2 if width<.023 else 1 if width<.052 else 0
 # Store seam UVs per loop, sharing the normal across the same position.
 mat,color=colors[name];n=len(rings[0]);base=len(verts)
 # One complete textile repeat wraps the girth. Each tailored piece
 # starts on a different part of the roll, also on mirrored limbs.
 offset=(rings[0][0].x*1.47+rings[0][0].y*1.82)%1 if mat==4 else 0
 vs=0.;prev=None
 for j,ring in enumerate(rings):
  if prev:vs+=sum((a-b).length for a,b in zip(ring,prev))/(n*step)
  prev=ring
  span=sum((p-ring[k-1]).length for k,p in enumerate(ring))
  us=0
  for k,p in enumerate(ring):
   if k:us+=(p-ring[k-1]).length/step
   value=shade(j,k) if shade else 1.
   uv=(us*step/max(span,.00001),vs*(step/.52)+offset,1.) if mat==4 else (us,vs,span/step)
   vertex(p,skin[j] if isinstance(skin,list) else skin,color,uv,value,name,detail)
   if j:
    a=base+(j-1)*n+k;b=base+(j-1)*n+(k+1)%n
    faces.append((a,b,b+n,a+n));indices.append(mat)
 if cap:
  faces.extend([tuple(base+k for k in reversed(range(n))),tuple(base+(len(rings)-1)*n+k for k in range(n))])
  indices.extend([mat,mat])
def interp(a,b,t):return V(a).lerp(V(b),t)
def loft(name,skin,profile,n=20,fold=0,shape=1,axis=None,seed=0):
 # Continuous transported frames for elbows, cuffs, fingertips, tubing and binding tape.
 rings=[];dim=[];shade=[]
 points=[V(p[:3]) for p in profile];a=V(axis or (1,0,0))
 for j,o in enumerate(points):
  t=(points[min(j+1,len(points)-1)]-points[max(j-1,0)]).normalized()
  a=a-t*t.dot(a)
  if a.length<.01:a=t.orthogonal()
  a.normalize();b=t.cross(a)
  rx=profile[j][3];rz=profile[j][4] if len(profile[j])>4 else rx
  ring=[];l=[]
  for k in range(n):
   th=k*2*pi/n
   u=cos(th);v=sin(th)
   w=sin(j*1.736+sin(th*2+seed)*1.5+cos(th*3+j*.45)+seed)
   w+=.46*cos(j*3.6+th*5+sin(th*3)*1.24)+.43*sin(th*8+j*.27)
   if job=='crew' and name in ('rip','pants','hood') and fold:
    # Transverse compression, with long diagonal pulls opposing the folds.
    a0=th+seed*.89
    pull=sin(j*1.62+1.91*sin(a0+1.24)+1.67*cos(2*a0+j*.157))
    crease=(1-abs(sin(j*.882+.917*cos(3*a0+j*.27)+1.1*cos(a0))))**3
    w=1.22*pull+1.31*crease-.63+.73*sin(6*a0+.23*j)+.38*w
   d=1+fold*w
   x=copysign(abs(u)**shape,u);z=copysign(abs(v)**shape,v)
   ring.append(o+d*(a*x*rx+b*z*rz))
   l.append(max(.42,1+fold*w*2.63))
  rings.append(ring);shade.append(l)
 width=2*max(max(row[3:]) for row in profile)
 if width>=.008 and (points[-1]-points[0]).length>.135:width=max(.031,width)
 grid(name,rings,skin,shade=lambda j,k:shade[j][k],width=width)
 return rings
def tube(m,s,points,r,n=8,**kw):
 loft(m,s,[(*p,r if isinstance(r,(float,int)) else r[i]) for i,p in enumerate(points)],n,**kw)
def line(m,s,a,b,r,n=8):
 tube(m,s,[a,b],r,n)
def plate(m,s,p,size,r=.003,tilt=(0,0,0),segments=3):
 # Moulded corners, rolled edge and broad flat centre faces.
 w,h,d=[u/2 for u in size];r=min(w*.91,h*.91,d*.91,r)
 if job=='crew' and r<.012:segments=2
 Q=Euler(tilt).to_matrix()
 rings=[]
 for sign in [-1,1]:
  for i in ((0,2) if job=='crew' else range(3)):
   a=(2-i if sign<0 else i)*pi*.247
   y=sign*(h-r+r*sin(a));ring=[]
   for j in range(4):
    sx,sz=[(1,1),(-1,1),(-1,-1),(1,-1)][j]
    for k in range(segments):
     th=pi*.5*(j+k/(segments-1))
     x=sx*(w-r)+r*cos(a)*cos(th);z=sz*(d-r)+r*cos(a)*sin(th)
     ring.append(V(p)+Q@V((x,y,-z)))
   rings.append(ring)
 grid(m,rings,s,shade=lambda j,k:1.14 if j in ((1,2) if job=='crew' else (1,4)) else .96,width=sorted(size)[1])
def bead(m,s,p,size,n=12):
 profile=[]
 for k in range(7):
  a=(k-3)*.51
  profile.append((p[0],p[1]+size[1]*sin(a),p[2],size[0]*cos(a),size[2]*cos(a)))
 loft(m,s,profile,n)
def skin_at(knots,n):
 w=[]
 for j in range(n):
  k=0
  while k+2<len(knots) and j>knots[k+1][0]:k+=1
  i,a=knots[k];l,b=knots[k+1]
  t=max(0,min(1,(j-i)/(l-i)));t=t*t*(3-2*t)
  w.append({a:1} if a==b else {a:1-t,b:t})
 return w
def attachment_ao(base):
 # Optional filters must not cast a baked shadow when the slot is empty.
 # Compute only the head neighbourhood per configuration. All other body
 # samples stay shared with the primary bake.
 for group in range(5):
  selected=[f for f in faces if (int(recipes[f[0]])>>6) in (0,group) and max(verts[v][2] for v in f)>1.325]
  if not selected:continue
  keys=sorted({v for f in selected for v in f})
  slots={v:i for i,v in enumerate(keys)}
  sample=B.data.meshes.new('Mounts'+str(group))
  sample.from_pydata([verts[k] for k in keys],[],[tuple(slots[v] for v in f) for f in selected])
  sample.update()
  local=visibility(sample,42 if group==0 else 24,.087,.00036)
  for v,z in zip(keys,local):
   if (int(recipes[v])>>6)==group and verts[v][2]>1.43:base[v]=z
  B.data.meshes.remove(sample)
def make(name,rig=None):
 mesh=B.data.meshes.new(name+'Surface')
 mesh.from_pydata(verts,[],faces);mesh.update()
 ob=B.data.objects.new(name,mesh);scene.collection.objects.link(ob)
 for m in materials:mesh.materials.append(m)
 if rig:
  tag=mesh.attributes.new('_gear','FLOAT','POINT')
  tag.data.foreach_set('value',recipes)
 uv=mesh.uv_layers.new(name='Weave')
 col=mesh.color_attributes.new('COLOR_0','FLOAT_COLOR','POINT')
 ambient=visibility(mesh,56 if rig else 24,.08 if front else .105,.00038)
 if rig and not front:attachment_ao(ambient)
 col.data.foreach_set('color',[c*(ambient[j] if ch<3 else 1) for j,v in enumerate(vc) for ch,c in enumerate(v)])
 mesh.polygons.foreach_set('material_index',indices)
 for poly in mesh.polygons:
  poly.use_smooth=len(poly.vertices)<=4
  inds=list(poly.vertices)
  seam=len(inds)==4 and uvs[inds[1]][0]<uvs[inds[0]][0]
  for l,v in zip(poly.loop_indices,inds):
   u,y,width=uvs[v]
   if len(inds)>4:u,y=verts[v][0]*4.55,verts[v][1]*4.55
   elif seam and u==0:u=width
   uv.data[l].uv=(u,y)
 if rig:
  groups={b:ob.vertex_groups.new(name=b) for b in bones}
  for i,w in enumerate(weights):
   for b,value in w.items():
    if value>.0001:groups[b].add([i],value,'REPLACE')
  ob.parent=rig
  mod=ob.modifiers.new('Articulation','ARMATURE');mod.object=rig;mod.use_deform_preserve_volume=True
 print(name,len(verts),'vertices',len(faces),'patches')
 setup()
 return ob
def armature():
 data=B.data.armatures.new('Skeleton')
 rig=B.data.objects.new('Armature',data)
 scene.collection.objects.link(rig);B.context.view_layer.objects.active=rig;rig.select_set(True)
 B.ops.object.mode_set(mode='EDIT')
 for name,(a,b,parent) in bones.items():
  ob=data.edit_bones.new(name);ob.head=pt(a);ob.tail=pt(b)
  if parent:ob.parent=data.edit_bones[parent]
 B.ops.object.mode_set(mode='OBJECT')
 return rig


# The view glove branches at the webs. Keep vertices shared across the
# metacarpals and fingers, including the thumb saddle and the nail edges.
def glove_surface(nodes,patches,name='glove'):
 mat,color=colors[name]
 base=len(verts)
 for p,w,uv,tint in nodes:vertex(p,w,color,uv,tint,name)
 for f in patches:
  faces.append(tuple(base+k for k in f));indices.append(mat)
def glove(side,origin):
 if front:
  import viewgloves
  from types import SimpleNamespace
  return viewgloves.make(SimpleNamespace(bone=bone,grid=grid,line=line,tube=tube,surface=glove_surface),side)
 left=side<0;s='L' if left else 'R'
 hand='Palm'+s;arm='Radius'+s
 def point(x,y,z):return origin+V((x,y,z))
 wrist=(-.108,-.077,-.185) if left else (.065,-.102,.16)
 end=(-.043,-.057,-.265) if left else (.032,-.094,.053)
 bone(hand,point(*wrist),point(*end),arm)
 # Fitted palm shell. Sections are cast in weapon space so the thumb web,
 # finger sockets and wrist stay connected even in a two-handed guard.
 rows=[
  (-.114,-.083,-.158,.029,.031),(-.108,-.078,-.176,.039,.041),(-.099,-.074,-.195,.042,.043),
  (-.083,-.065,-.215,.039,.046),(-.069,-.059,-.236,.035,.046),(-.059,-.055,-.251,.03,.043),
  (-.053,-.055,-.271,.028,.038),(-.048,-.055,-.292,.025,.033),(-.043,-.06,-.306,.022,.026),
  (-.039,-.064,-.316,.016,.017),(-.037,-.065,-.32,.009,.008),(-.035,-.065,-.321,.002,.002)] if left else [
  (.065,-.106,.187,.029,.031),(.064,-.103,.165,.04,.04),(.06,-.102,.149,.041,.043),
  (.057,-.098,.128,.037,.046),(.052,-.096,.102,.032,.049),(.046,-.093,.079,.03,.052),
  (.044,-.092,.064,.027,.05),(.042,-.089,.052,.023,.042),(.039,-.081,.041,.017,.027),
  (.037,-.067,.032,.011,.017),(.036,-.062,.027,.006,.011),(.036,-.06,.024,.003,.004)]
 skin=skin_at([(0,arm),(2,hand)],len(rows))
 rings=[]
 for n,(x,y,z,w,h) in enumerate(rows):
  r=[]
  for i in range(14):
   th=pi*i/7
   u=cos(th);v=sin(th)
   # Palm narrows towards the ulnar edge and thickens at the thenar pad.
   taper=1-.094*v+.038*cos(3*th+.74*n)
   r.append(point(x+w*u*taper,y-h*v,z))
  rings.append(r)
 grid('glove',rings,skin,.113,shade=lambda j,k:1-.17*abs(sin(1.72*j+.763*k)))
 for i in ([5,9] if left else [2,12]):
  seam('hem',skin[2:10],rings[2:10],rows[2:10],i,.00146)
 # The flexible guard is bonded to the swept palm, with cross-cuts over
 # the finger hinges. No separate short cylinders at the fingertips.
 back=7 if left else 0
 for j in (3,4,5,6):
  path=[rings[j][(back+i)%14]+V((side*.001,0,0)) for i in range(-2,3)]
  loft('pad' if j<6 else 'suede',hand,[(*p,.0038,.0084) for p in path],7,.013,.62,axis=(1,0,0))
 for j in range(5):
  name=['Index','Middle','Ring','Little','Thumb'][j]+s
  if j==4:
   path=[(-.088,-.053,-.203),(-.071,-.028,-.237),(-.059,-.004,-.267),(-.04,.009,-.296),(-.026,.011,-.307)] if left else [(.036,-.069,.123),(.002,-.047,.107),(-.025,-.047,.079),(-.032,-.058,.045),(-.027,-.067,.032)]
  elif left:
   z=-.306+j*.024
   path=[(-.051,-.063,z),(-.026,-.075,z-.001),(.003,-.071,z-.005),(.029,-.055,z-.004),(.036,-.034+.005*j,z-.002)]
  else:
   y=-.061-j*.023
   path=[(.044,y,.06+j*.005),(.029,y-.003,.029+j*.004),(.013,y-.004,.015+j*.003),(-.011,y-.005,.021+j*.004),(-.024,y-.008,.047+j*.004)]
   if j==0:path=[(.043,-.056,.065),(.036,-.053,.03),(.022,-.054,.004),(.006,-.058,-.009),(-.008,-.06,-.004)]
  path=[point(*p) for p in path]
  for f in range(3):bone(name+str(f),path[f],path[f+1 if f<2 else 4],hand if not f else name+str(f-1))
  r=[.0123,.0129,.0125,.0115,.0158][j]
  # Round the end of the casting into the palm instead of capping each
  # digit on a visible plane. Add a broad thumb root in tension.
  off=(path[0]-path[1]).normalized()*r*.73
  shape=[(*(path[0]+off),r*.58,r*.61)]
  for f in range(4):
   for t in (0,.54):
    radius=r*(1-.058*f-.094*t)
    if j==4 and f==0:radius*=1.282-.1*t
    shape.append((*interp(path[f],path[f+1],t),radius,radius*.95))
  axis=(path[4]-path[3]).normalized()
  for d,w in [(-.078,.682),(.15,.47),(.269,.151)]:
   shape.append((*(path[4]+axis*d*r),r*w,r*w*.94))
  mask=skin_at([(0,hand),(2,name+'0'),(4,name+'1'),(6,name+'2')],len(shape))
  surface=loft('glove' if j==4 else 'suede',mask,shape,8,.008,.9,seed=j)
  for f in (0,1):
   a,b=path[f],path[f+1]
   lateral=V((-.63,.77,.07)) if j==4 and left else V((-.42,-.89,.18)) if left else V((.69,.19,-.71))
   axis=(b-a).normalized()
   lateral=(lateral-axis*axis.dot(lateral)).normalized()
   radius=r*(1-.074*f)
   strip=[(*(interp(a,b,t)+lateral*h*radius),radius*w,radius*d) for t,h,w,d in [(.05,.76,.23,.41),(.24,.878,.32,.57),(.68,.836,.29,.52),(.82,.691,.16,.42)]]
   loft('pad' if not f else 'brown',name+str(f),strip,6,.006,.77,axis=lateral)
  tube('binding',mask[5],surface[5]+[surface[5][0]],.00111,5)

def crew_arm(s,a,b,c,center,upper,lower):
 # Shoulder, elbow and wrist are fitted to the same bind coordinates as the
 # IK grip solver. Separate hard panels track a single bone, while the sleeve
 # and its edging bend under the elbow with matching per-ring weights.
 left=s<0;up=(b-a).normalized();fore=(c-b).normalized()
 # A flexible yoke closes the transition from clavicle to armhole, even
 # with a broad torso and a two-handed pose. Its top lies under the straps.
 yoke=[(.104,1.377,.001,.062,.081),(.147,1.382,.002,.062,.083),(.177,1.378,.008,.068,.084),(.202,1.366,.014,.067,.081),(.217,1.338,.018,.048,.068)]
 loft('rip',skin_at([(0,'Chest'),(1,'Chest'),(4,upper)],len(yoke)),
      [(s*x,y,z,w,d) for x,y,z,w,d in yoke],14,.013,.95,axis=(0,1,0),seed=1.92*s)
 def along(t):return interp(b,c,t)
 def project(n,d):return (n-d*d.dot(n)).normalized()
 def mat(x,d):return Matrix([x,-d,d.cross(x)]).transposed().to_euler()
 out=project(V((s,0,0)),up)
 across=up.cross(out);turn=mat(out,up)
 origin=interp(a,b,.39)
 def p(x,y,z):return origin+x*out-y*up+z*across
 def flap(m,x,y,z,size,r):plate(m,upper,p(x,y,z),size,r,turn,2)
 # Slope the acromion toward the neck rather than capping each arm
 # with a hemisphere. Keep the binding seam on this same surface.
 profile=[(*(a-up*t-out*offset),r,r*depth) for t,r,offset,depth in [
  (.076,.021,.011,1.2),(.071,.041,.009,1.12),(.06,.059,.004,1.06),
  (.045,.074,.002,1.03),(.026,.082,.001,1.02)]]
 # The deltoid widens into the gathered sleeve, then the surface pinches
 # before opening into stacked folds on the forearm.
 for t,r,w in [(0,.085,.086),(.068,.086,.088),(.127,.079,.082),(.18,.084,.083),(.29,.081,.086),(.37,.082,.083),(.467,.08,.083),(.543,.077,.087),(.589,.081,.08),(.653,.072,.079),(.716,.077,.082),(.766,.07,.073),(.809,.072,.074),(.856,.066,.067),(.929,.067,.068),(1,.065,.067)]:
  profile.append((*interp(a,b,t),r,w))
 for t,r,w in [(.048,.066,.066),(.109,.066,.069),(.17,.065,.067),(.212,.068,.073),(.277,.069,.077),(.354,.071,.074),(.421,.067,.073),(.489,.071,.071),(.556,.062,.066),(.592,.064,.071),(.646,.061,.064),(.717,.057,.061),(.77,.055,.058),(.833,.052,.056),(.889,.049,.052),(.948,.044,.047),(.985,.043,.043),(1.035,.029,.031)]:
  profile.append((*along(t),r,w))
 skin=skin_at([(0,upper),(17,upper),(23,lower)],len(profile))
 surface=loft('rip',skin,profile,18,.032,.926,axis=out,seed=13 if left else 23)
 for j in (5,15,25,32):
  tube('hem',skin[j],surface[j]+[surface[j][0]],.00195,5)
 for i in (4,14):
  seam('hem',skin[4:35:2],surface[4:35:2],profile[4:35:2],i,.00143)
 # Bellows pocket, hook-and-loop tape and a bound zip bag on the upper arm.
 flap('web',.071,.002,0,(.034,.165,.112),.014)
 flap('pouch',.086,-.002,0,(.018,.149,.113),.008)
 flap('backing',.095,.019,0,(.008,.076,.1),.003)
 flap('vest',.1,.019,0,(.005,.07,.094),.002)
 for j in range(3):
  flap('signal' if not j else 'tan',.103,.035-j*.016,0,(.003,.006,.061-j*.011),.001)
 for k in (-1,1):
  line('hem',upper,p(.094,-.067,k*.05),p(.094,.062,k*.05),.0021,5)
  line('yarn',upper,p(.096,-.066,k*.047),p(.096,.061,k*.047),.00073,5)
  for j in (0,1):
   y=-.023+.092*j
   line('band',upper,p(.092,y,k*.043),p(.092,y,k*.057),.003,5)
 flap('strap',.097,-.046,0,(.007,.014,.095),.002)
 for j in range(10):
  z=(j-4.5)*.008
  line('buckle',upper,p(.101,-.05,z),p(.101,-.044,z+.0015),.0013,5)
 flap('anodized',.104,-.046,.027*s,(.006,.016,.011),.002)
 tube('cable',upper,[p(.106,-.048,.028*s),p(.112,-.074,.03*s),p(.113,-.08,.02*s),p(.11,-.048,.024*s)],.00167,5)
 flap('strap',.112,-.075,.025*s,(.006,.015,.013),.003)
 # Follow the sculpted shoulder rather than bridging across the folds.
 for side in (-1,1):
  seam('band',upper,surface[1:11],profile[1:11],side*2,.0019)
  line('braid',upper,p(.097,.059,side*.047),p(.097,.047,side*.047),.0014,5)
 # Elbow cups protect the olecranon, avoiding a detached sphere on each arm.
 outside=project(V((.83*s,-.18,.53)),fore)
 across=fore.cross(outside)
 def elbow(q,u,v):return b+outside*q+fore*u+across*v
 for t in (.14,.215):
  loft('band' if t<.2 else 'hem',lower,[(*along(t+dt),r) for dt,r in [(-.027,.071),(-.018,.075),(.018,.075),(.026,.071)]],14,.008,.95)
 cast=[(-.061,.038,.014,.026),(-.046,.047,.023,.043),(-.017,.057,.03,.052),(.016,.059,.032,.055),(.048,.057,.03,.054),(.078,.056,.025,.046),(.087,.051,.018,.036),(.094,.051,.009,.019)]
 lining=loft('net',lower,[(*elbow(x,t,0),r,w) for t,x,r,w in cast],12,.007,.78,axis=outside)
 cap=[(-.041,.056,.01,.025),(-.022,.074,.014,.043),(.009,.084,.014,.048),(.037,.085,.014,.047),(.062,.078,.013,.043),(.082,.065,.01,.031)]
 loft('pad',lower,[(*elbow(x,t,0),r,w) for t,x,r,w in cap],12,.006,.81,axis=outside)
 for j in (1,6):
  tube('hem',lower,lining[j]+[lining[j][0]],.0017,5)
 for t,x in [(-.011,.093),(.017,.098),(.045,.096),(.064,.09)]:
  tube('rubber',lower,[elbow(x-.007*abs(k),t-.003*k*k,.031*k) for k in (-1,-.44,0,.44,1)],.00245,5)
 for k in (-1,1):
  line('buckle',lower,elbow(.082,.028,k*.043),elbow(.09,.028,k*.043),.0042,7)
 # The glove reaches underneath the cuff to fully cover the rotating joint.
 for name,rows in [
  ('band',[(.781,.052),(.796,.059),(.898,.057),(.915,.051)]),
  ('web',[(.81,.058),(.827,.06),(.879,.059),(.891,.055)]),
  ('strap',[(.892,.052),(.913,.054),(.975,.05),(1.002,.043),(1.014,.039)])]:
  loft(name,lower,[(*along(t),r) for t,r in rows],14,.006,.99)
 outer=project(V((s*.765,.5,.16)),fore)
 across=fore.cross(outer);rot=mat(outer,fore)
 def wrist(t,x,z=0):return along(t)+outer*x+across*z
 plate('net',lower,wrist(.847,.059),(.008,.024,.048),.003,rot)
 for j in range(3):
  x=(j-1)*.009
  line('band' if j else 'signal',lower,wrist(.828,.064,x),wrist(.868,.064,x),.00128,5)
 if left:
  # Low profile field compass on the same wrist as the first-person rig.
  loft('strap',lower,[(*along(t),r) for t,r in [(.657,.06),(.675,.064),(.758,.063),(.771,.058)]],14,.009)
  for m,d,z,r in [('anodized',.058,.068,.03),('gunblue',.067,.072,.027),('dial',.07,.073,.022)]:
   line(m,lower,wrist(.711,d),wrist(.711,z),r,14)
  axis=wrist(.711,.0735)
  for j in range(8):
   d=fore*cos(j*pi*.25)+across*sin(j*pi*.25)
   line('tag',lower,axis+d*.017,axis+d*.022,.00097,5)
  line('signal',lower,axis-fore*.009,axis+fore*.015,.0014,5)
  line('screw',lower,axis-across*.011,axis+across*.008,.0012,5)
 glove(s,center)

def arms(s):
 left=s<0;side='L' if left else 'R'
 clav='Clavicle'+side;upper='Humerus'+side;lower='Radius'+side
 center=V((0,0,0)) if front else V((.092,1.371,-.338))
 a=V((-.174,-.129,.061) if left else (.18,-.13,.045)) if front else V((s*.208,1.373,.02))
 b=V((-.374,-.341,-.196) if left else (.332,-.385,.012)) if front else V((-.302,1.13,-.194) if left else (.304,1.103,-.04))
 c=center+V((-.108,-.077,-.185) if left else (.065,-.102,.16))
 bone(clav,a+V((-.11*s,0,0)),a,'' if front else 'Chest')
 bone(upper,a,b,clav);bone(lower,b,c,upper)
 if not front:return crew_arm(s,a,b,c,center,upper,lower)
 # Continuous sleeve across the elbow, with shallow diagonal tension wrinkles.
 F=64
 P=[];weightsleeve=[]
 for j in range(F+1):
  t=2*j/F
  p=interp(a,b,t) if t<=1 else interp(b,c,t-1)
  sm=min(1,max(0,(t-.78)/.42));sm=sm*sm*(3-2*sm)
  weightsleeve.append({upper:1-sm,lower:sm})
  r=.077+.016*sin(pi*min(t,1))-.013*t if t<=1 else .066+.012*sin((t-1)*3.9)-.012*(t-1)
  r+=.013*math.exp(-15*t*t)+.006*sin(19*t)
  # Compress the sleeve below the wrist instruments and binding so that folds
  # cannot break through them under forearm rotation.
  if t>1.54:
   pressure=min(1,max(0,(t-1.54)/.104))
   limit=.052-.01*min(1,max(0,(t-1.76)*8))
   r=min(r,r*(1-pressure)+limit*pressure)
  P.append((*p,r,r*1.026))
 surface=loft('rip',weightsleeve,P,36,.049,.902,seed=5 if left else 11)
 # Reinforcement follows the deformed forearm rather than a rigid sleeve.
 # Stitch along both edges and weight each sample to the same elbow blend.
 for frac in (.18,.68):
  first=int(len(surface[0])*frac)
  for k in (first,first+4):
   seam=[]
   for j in range(38,54):
    p=surface[j][k];radial=(p-V(P[j][:3])).normalized()
    seam.append(p+radial*.0006)
   tube('hem',weightsleeve[38:54],seam,.0019,5)
   for j in range(0,len(seam)-1,2):
    p=seam[j];v=seam[j+1]
    axis=(p-V(P[38+j][:3])).normalized()
    line('tan',weightsleeve[38+j],p+axis*.00152,interp(p,v,.69)+axis*.00152,.00061,5)
 # Bind piping and interrupted lock stitches directly to the sampled sleeve sections.
 for frac in [.16,.72]:
  k=int(len(surface[0])*frac)
  lo=int(F*.61)
  hi=int(F*.885)
  strip=[]
  for j in range(lo,hi):
   pos=surface[j][k];outside=pos-V(P[j][:3])
   strip.append(pos+outside.normalized()*.001)
  tube('hem',weightsleeve[lo:hi],strip,.00182,6)
  for j,(u,v) in enumerate(zip(strip,strip[1:])):
   for t in [.14,.52]:
    start_stitch=interp(u,v,t);end_stitch=interp(u,v,t+.215)
    off=(u-V(P[j+lo][:3])).normalized()*.00146
    line('tan',weightsleeve[j+lo],start_stitch+off,end_stitch+off,.00063,5)
 # Elbow reinforcement, tapered cuffs and bound hook-and-loop tabs.
 def along(t):return interp(b,c,t)
 for lo,hi,r,m in [(.02,.18,.079,'hem'),(.049,.153,.081,'strap')]:
  loft(m,lower,[(*along(k),r*v) for k,v in [(lo,.96),(lo+.005,1),(hi-.005,1),(hi,.97)]],28,.011,.96)
 from types import SimpleNamespace
 import viewgloves
 viewgloves.cuff(SimpleNamespace(grid=grid,tube=tube,line=line),s,b,c)
 bead('soft',lower,b+V((s*.026,-.013,.013)),(.077,.074,.076))
 bead('pad',lower,b+V((s*.041,-.016,.029)),(.053,.076,.069))
 if left:
  # Recessed wrist compass. Align the face with the dorsal aspect of the forearm.
  axis=V((-.61,.89,.44)).normalized()
  fore=(c-b).normalized()
  axis=(axis-axis.dot(fore)*fore).normalized()
  o=along(.722)+axis*.069
  loft('strap',lower,[(*along(k),r) for k,r in [(.646,.054),(.658,.06),(.674,.061),(.774,.061),(.791,.060),(.804,.056)]],48,0,.97)
  for k in (.679,.77):
   line('rubber',lower,along(k-.003),along(k+.003),.0618,48)
   for j in range(60):
    d=fore.cross(axis)
    def binding(t):return along(k)+.0621*(axis*cos(t)+d*sin(t))
    line('tan',lower,binding(j*pi/30),binding((j+.58)*pi/30),.00045,5)
  watch_start=len(verts)
  line('rubber',lower,o-axis*.019,o-axis*.003,.04,48)
  for factor,r,m in [(0,.042,'rubber'),(.007,.039,'gun'),(.011,.035,'edge'),(.012,.032,'dial')]:
   line(m,lower,o+axis*(factor-.004),o+axis*factor,r,44)
  u=axis.cross(V((0,0,1))).normalized();v=axis.cross(u)
  # Knurled annular bezel with a rolled lip. Keep the inner edge open to
  # the dial, avoiding coplanar watch faces and floating strokes.
  grid('gun',[[
   o+axis*h+(u*cos(i*pi/32)+v*sin(i*pi/32))*r for i in range(64)]
   for h,r in [(.001,.038),(.003,.041),(.011,.041),(.014,.039),(.014,.034),(.012,.031),(.008,.031)]],lower,cap=False)
  for k in range(48):
   d=u*cos(k*pi/24)+v*sin(k*pi/24)
   line('amber' if k==0 else 'pearl' if k%4==0 else 'screw',lower,o+d*.03+axis*.0124,o+d*(.023 if k%4==0 else .028)+axis*.0124,.00086 if k%4==0 else .00057,5)
   line('edge' if k%4==0 else 'buckle',lower,o+d*.041+axis*.005,o+d*.041+axis*.0105,.00083,5)
  for k in range(4):
   d=u*cos(k*pi/2)+v*sin(k*pi/2)
   across=axis.cross(d)
   loft('signal' if not k else 'tan',lower,[(*(o+axis*.0144+d*q),r,.00063) for q,r in [(.034,.00047),(.038,.0028),(.0387,.0024)]],8,axis=across)
  loft('amber',lower,[(*(o+axis*.0133+v*q),r,.00062) for q,r in [(-.012,.0017),(.004,.0022),(.022,.00046)]],8,axis=u)
  loft('pearl',lower,[(*(o+axis*.0147+u*q),r,.00061) for q,r in [(-.016,.00042),(-.004,.002),(.004,.0013)]],8,axis=v)
  line('steel',lower,o+axis*.012,o+axis*.016,.0032,14)
  line('rubber',lower,o+axis*.016,o+axis*.0166,.0014,9)
  for sgn in [-1,1]:
   line('steel',lower,o+u*.038+v*.009*sgn,o+u*.044+v*.009*sgn,.004,12)
  # Keep all tick marks, hands and glass on the same scaled instrument.
  # The hinge and strap stay full size and follow the lower arm.
  centre=V(pt(o))
  for k in range(watch_start,len(verts)):
   verts[k]=tuple(centre.lerp(V(verts[k]),.696))
 glove(s,center)


def seam(m,s,rings,centers,index,r=.00155,pad=.00043,n=5):
 path=[]
 for row,c in zip(rings,centers):
  v=row[index%len(row)]
  path.append(v+(v-V(c[:3])).normalized()*pad)
 tube(m,s,path,r,n)
 return path

def upright(name,skin,profile,n=18,fold=0,shape=1,seed=0):
 # Horizontal anatomical cuts. Unlike a pipe sweep, a sloping instep does
 # not rotate a broad cross-section through the tongue or the heel counter.
 rings=[];values=[]
 sign=-1 if profile[0][1]<profile[-1][1] else 1
 for j,(x,y,z,w,d) in enumerate(profile):
  ring=[];l=[]
  for k in range(n):
   th=k*2*pi/n;u=cos(th);v=sin(th)
   wrinkle=sin(th*3+sin(j*.317+seed)*2+j*1.95)*.69+cos(th*5-seed+j*.94)*.52+sin(j*2.37+seed+cos(th*2+.19*j)*1.63)*.82
   pull=sin(j*1.26+sin(th*2+seed)*1.61+.61*sin(th*3+.65*j))
   q=fold*(wrinkle+.66*pull-.43)
   h=y+fold*.083*(sin(2*th+.38*j+seed)+cos(th*4-.42*j+seed))
   ring.append(V((x+w*(1+q)*copysign(abs(u)**shape,u),h,z+sign*d*(1+q)*copysign(abs(v)**shape,v))))
   l.append(max(.6,min(1.26,1+q*3.61)))
  rings.append(ring);values.append(l)
 grid(name,rings,skin,shade=lambda j,k:values[j][k])
 return rings

def retention(bone,rings,profile,y,w):
 # Webbing conforms to the garment surface, including its compression folds.
 rows=[]
 for t,lift in ((.5,.0014),(.43,.0067),(-.43,.0067),(-.5,.0017)):
  h=y+t*w
  j=next(i for i,p in enumerate(profile) if p[1]<=h)
  f=(profile[j-1][1]-h)/(profile[j-1][1]-profile[j][1])
  center=interp(profile[j-1][:3],profile[j][:3],f)
  row=[]
  for a,b in zip(rings[j-1],rings[j]):
   p=interp(a,b,f)
   row.append(p+(p-center).normalized()*lift)
  rows.append(row)
 grid('strap',rows,bone,cap=False)
 for j in (1,2):
  ring=rows[j]
  tube('hem',bone,ring+[ring[0]],.00112,4)

def boot(s,foot,x):
 # Pointed anatomical last. Medial arch, thin welt, separate tread blocks,
 # toe spring and collar are one skinned article, not overlapping box soles.
 outline=[(.055,.043),(.057,-.012),(.063,-.076),(.067,-.113),(.063,-.157),(.048,-.184),(.026,-.199),(.004,-.205),(-.019,-.205),(-.043,-.196),(-.058,-.171),(-.064,-.135),(-.061,-.102),(-.052,-.059),(-.044,-.026),(-.051,.008),(-.054,.052),(-.049,.081),(-.028,.097),(-.002,.101),(.029,.097),(.049,.081)]
 if s<0:outline=[(-u,v) for u,v in reversed(outline)]
 def outsole(h,t,inflate=0):
  return [V((x+u*t,h+.012*max(0,-(z+.137)/.067)**2+.01*max(0,(z-.07)/.031)**2,z*t-.05*(1-t)+inflate)) for u,z in outline]
 for m,p in [('sole',[(.008,.953),(.014,1.008),(.029,1.014),(.031,1.006)]),('welt',[(.027,1.004),(.034,1.018),(.045,1.013),(.048,.963)])]:
  grid(m,[outsole(*row) for row in p],foot)
 for j in range(9):
  z=.067-.029*j
  width=[.091,.101,.101,.083,.096,.113,.119,.119,.087][j]
  for k in [-1,1]:
   u=x+k*(width*.265)+s*(-.004 if j==8 else .001)
   # .5 mm offset compensates for the grounded heel IK solution.
   plate('lug',foot,(u,.009,z),(.49*width,.017,.019),.003,(0,k*(.21 if j%2 else -.24),0),2)
 # Supple suede upper. The top of the instep remains under the tongue.
 profile=[(.037,-.051,.058,.144),(.048,-.051,.061,.145),(.065,-.052,.061,.144),(.081,-.049,.06,.136),(.091,-.036,.059,.116),(.103,-.016,.057,.097),(.118,-.003,.058,.088),(.139,.006,.057,.081),(.163,.011,.058,.074),(.193,.016,.059,.075),(.207,.016,.058,.072)]
 surface=upright('boot',foot,[(x,y,z,w,d) for y,z,w,d in profile],20,.011,.764)
 for j in [2,6]:
  ring=surface[j]
  tube('hem',foot,ring+[ring[0]],.00167,5)
 # Rubberised sweeping toe cap and moulded heel reinforcement.
 toe=[(.045,-.149,.055,.048),(.054,-.148,.059,.052),(.069,-.146,.059,.052),(.083,-.142,.054,.043),(.089,-.133,.041,.03),(.094,-.128,.028,.021)]
 upright('welt',foot,[(x-.005*s,y,z,w,d) for y,z,w,d in toe],16,.011,.8)
 contour=[(x+s*.013+u,y,z) for u,y,z in [(-.059,.049,-.126),(-.051,.074,-.137),(-.033,.089,-.146),(0,.096,-.145),(.032,.088,-.128),(.045,.065,-.125),(.048,.046,-.114)]]
 tube('sole',foot,contour,.0023,5)
 upright('suede',foot,[(x,.042,.046,.054,.05),(x,.058,.048,.06,.05),(x,.091,.058,.056,.038),(x,.114,.064,.045,.034)],16,.019,.68)
 # Tongue and brass lace hooks follow the sloping instep.
 eye=[(.091,-.156),(.101,-.128),(.117,-.106),(.135,-.09),(.152,-.08),(.168,-.077),(.18,-.076)]
 loft('suede',foot,[(x,y,z,.031,.0085) for y,z in eye],10,.014,.63)
 for k in [-1,1]:
  path=[V((x+.029*k,y,z+.007)) for y,z in eye]
  loft('brown',foot,[(*v,.008,.012) for v in path],8,.014,.62)
  tube('hem',foot,[v+V((.006*k,.002,-.007)) for v in path],.00152,5)
  for j in range(6):
   a=path[j]+V((0,.003,-.013))
   b=path[j+1]+V((-.058*k,.003,-.013))
   line('anodized',foot,a+V((0,-.002,.006)),a,.0048,6)
   c=interp(a,b,.5)+V((0,.001,-.0027-.0016*k))
   tube('binding',foot,[a,c,b],.00225,5)
  # Panel-seam from cleat to heel. Four-way stamped ankle reinforcement.
  p=[(x+k*u,y,z) for u,y,z in [(.045,.106,-.082),(.058,.092,-.048),(.06,.087,-.001),(.058,.103,.022),(.053,.129,.056),(.042,.138,.079)]]
  tube('welt',foot,p,.0041,6)
  tube('yarn',foot,[(u+k*.0037,v+.0007,w) for u,v,w in p],.00107,4)
  line('welt',foot,(x+k*.045,.142,.017),(x+k*.062,.142,.017),.023,10)
  line('suede',foot,(x+k*.06,.142,.017),(x+k*.063,.142,.017),.016,10)
 upright('binding',foot,[(x,y,.013,w,d) for y,w,d in [(.161,.059,.077),(.177,.063,.082),(.192,.068,.085),(.198,.064,.08)]],16,.018,.87)
 plate('band',foot,(x,.187,.096),(.029,.053,.012),.004,(-.054,0,0))
 for j in range(3):line('hem',foot,(x-.013,.181+j*.007,.102),(x+.013,.181+j*.007,.102),.00125,5)

def patella(s,bone):
 # The moulded knee cup wraps around the shin. The side wings, articulated
 # straps and front louvres follow the calf rather than the moving thigh.
 x=.132*s
 for y,z,wide in [(.414,-.045,.041),(.311,-.025,.031)]:
  plate('ferrous',bone,(x+.09*s,y,z-.016),(.02,wide*1.32,.057),.005,(.17,0,0),2)
  plate('web',bone,(x+.102*s,y,z-.014),(.006,wide*.68,.043),.003,(.17,0,0),2)
 # Continuous kneepad shape from lower wing to rolled thigh lip.
 curve=[(.351,-.124,.036,.013),(.366,-.123,.057,.019),(.407,-.122,.077,.035),(.439,-.126,.075,.037),(.47,-.128,.085,.043),(.502,-.127,.085,.042),(.533,-.126,.079,.036),(.555,-.117,.062,.033),(.571,-.112,.038,.024)]
 upright('band',bone,[(x,y,z,w,d) for y,z,w,d in curve],16,.018,.68)
 for k in (-1,1):
  path=[(x+k*w*.928,y,z-d*.56) for y,z,w,d in curve]
  tube('hem',bone,path,.0036,6)
  tube('yarn',bone,[(u+k*.0023,v,w-.002) for u,v,w in path],.00095,4)
 shield=[(.379,-.139,.031,.013),(.388,-.141,.048,.014),(.42,-.144,.067,.021),(.449,-.15,.06,.023),(.472,-.156,.071,.03),(.498,-.154,.072,.031),(.523,-.15,.064,.023),(.538,-.145,.045,.018),(.543,-.144,.022,.015)]
 upright('pad',bone,[(x,y,z,w,d) for y,z,w,d in shield],16,.002,.81)
 for y,z,r in [(.41,-.166,.044),(.438,-.174,.037),(.475,-.187,.043),(.498,-.187,.042),(.518,-.179,.039)]:
  tube('rubber',bone,[(x+k*r,y+.006*abs(k),z+.008*k*k) for k in (-1,-.56,0,.56,1)],.00275,6)
 for k in (-1,1):
  for y,z,w in [(.416,-.155,.051),(.481,-.171,.055)]:
   line('binding',bone,(x+k*w,y,z+.001),(x+k*w,y,z-.005),.0072,8)
   line('screw',bone,(x+k*w,y,z-.004),(x+k*w,y,z-.006),.00345,6)

def cargo_leg(s,thigh):
 # Drop holster on the draw side and expandable map pouch on the other.
 def p(u,y,z):return V((s*(u-.061*(y-.702)),y+.121*z,z+.191*(y-.702)-.025))
 def patch(m,u,y,z,a,b,c,rad=.006):
  plate(m,thigh,p(u,y,z),(a,b,c),rad,(.182,0,.06*s),2)
 if s<0:
  profile=[(.607,.21,.018,.045),(.622,.214,.03,.072),(.658,.215,.031,.075),(.693,.213,.027,.077),(.739,.211,.031,.079),(.79,.21,.031,.075),(.803,.207,.019,.065)]
  loft('pouch',thigh,[(*p(u,y,0),a,b) for y,u,a,b in profile],14,.031,.62)
  patch('web',.242,.751,0,.019,.094,.163,.009)
  patch('backing',.237,.668,0,.011,.087,.019,.003)
  for k in (-1,1):
   tube('hem',thigh,[p(.237,.614,.054*k),p(.241,.67,.067*k),p(.242,.721,.074*k),p(.246,.792,.071*k)],.0026,5)
   patch('band',.253,.737,.046*k,.006,.12,.022,.002)
   patch('buckle',.255,.705,.046*k,.009,.028,.027,.003)
   patch('backing',.262,.704,.046*k,.004,.014,.02,.001)
  patch('binding',.252,.777,0,.004,.009,.132,.001)
  tube('strap',thigh,[p(.254,.775,-.052),p(.265,.75,-.059),p(.262,.733,-.049),p(.256,.773,-.041)],.00235,5)
 else:
  patch('rubber',.201,.716,0,.038,.208,.159,.013)
  patch('pad',.227,.694,0,.018,.178,.109,.008)
  patch('gunblue',.248,.709,-.006,.041,.234,.068,.012)
  patch('gun',.249,.821,.039,.041,.048,.135,.012)
  patch('strap',.252,.831,.075,.048,.056,.09,.013)
  for j in range(5):patch('ferrous',.277,.831,.045+j*.012,.003,.039,.006,.001)
  patch('buckle',.272,.731,-.004,.013,.097,.084,.005)
  patch('strap',.28,.744,-.005,.014,.046,.065,.006)
  for j in [-1,1]:line('steel',thigh,p(.28,.699,.022*j),p(.284,.699,.022*j),.0048,7)
  tube('rubber',thigh,[p(.22,.775,.031),p(.233,.862,.017),p(.261,.858,.017),p(.276,.77,.023)],.006,7)

def legs(s):
 suffix='L' if s<0 else 'R'
 thigh='Thigh'+suffix;calf='Calf'+suffix;foot='Boot'+suffix
 a=(s*.102,.899,.01);b=(s*.132,.485,-.061);c=(s*.143,.109,.015)
 bone(thigh,a,b,'Hips');bone(calf,b,c,thigh);bone(foot,c,(.143*s,.046,-.156),calf)
 shape=[(.94,.093,.024,.104,.104),(.897,.092,.014,.111,.131),(.858,.093,.004,.113,.143),(.806,.099,-.006,.107,.139),(.762,.106,-.013,.112,.139),(.729,.111,-.021,.108,.133),(.696,.116,-.028,.109,.129),(.648,.121,-.037,.097,.116),(.624,.123,-.041,.098,.113),(.596,.126,-.044,.095,.113),(.577,.128,-.051,.102,.112),(.551,.13,-.053,.092,.102),(.53,.131,-.058,.094,.106),(.493,.132,-.059,.089,.094),(.464,.132,-.057,.088,.09),(.437,.134,-.052,.085,.084),(.402,.136,-.045,.086,.085),(.382,.135,-.037,.088,.092),(.363,.136,-.033,.084,.094),(.337,.136,-.022,.084,.091),(.31,.137,-.021,.082,.083),(.291,.138,-.012,.091,.089),(.265,.14,-.006,.085,.078),(.244,.14,-.002,.074,.075),(.221,.142,.001,.081,.078),(.206,.143,.005,.079,.077),(.197,.143,.008,.074,.075),(.191,.143,.01,.065,.071),(.17,.143,.011,.056,.063),(.139,.143,.015,.053,.052)]
 profile=[(s*x,y,z,w,d) for y,x,z,w,d in shape]
 skin=skin_at([(0,'Hips'),(3,thigh),(11,thigh),(15,calf)],len(shape))
 rings=upright('pants',skin,profile,21,.046,.92,seed=6*s)
 for y,w in [(.398,.039),(.314,.033)]:retention(calf,rings,profile,y,w)
 if s>0:
  for y in [.641,.772]:retention(thigh,rings,profile,y,.033)
 # Articulated seat, side seam and compressed blousing above the boot collar.
 for k in (1 if s>0 else 9,16):
  seam('hem',skin[4:27],rings[4:27],profile[4:27],k,.00147)
 # Diagonal darts above the knee break up the flat trouser front.
 for j in (9,11):
  pts=[rings[j][n] for n in range(14,20)]
  tube('seamcloth',skin[j],pts,.00174,5)
  tube('fleck',skin[j],[p+V((0,.004,-.001)) for p in pts],.00092,4)
 for j in [7,10,19,24]:
  path=rings[j]
  tube('hem',skin[j],path+[path[0]],.00155,5)
 for j in [25,26]:
  path=rings[j]
  tube('liner',calf,path+[path[0]],.0028,5)
 cargo_leg(s,thigh)
 patella(s,calf)
 boot(s,foot,.143*s)
def utility_belt(h):
 # Rigid buckle on a contoured outer belt over an elastic body sock.
 sections=[(.928,.178,.135),(.934,.197,.151),(.949,.201,.152),(.992,.191,.146),(1.004,.181,.137)]
 rings=upright('strap',h,[(0,y,.009,x,z) for y,x,z in sections],24,.004,.87)
 for j in (1,3):
  tube('hem',h,rings[j]+[rings[j][0]],.0021,5)
 plate('gunblue',h,(0,.966,-.146),(.097,.055,.019),.007)
 for k in (-1,1):
  plate('anodized',h,(.024*k,.966,-.157),(.047,.041,.012),.004)
  plate('rubber',h,(.031*k,.966,-.164),(.017,.028,.003),.001)
  for sign in (-1,1):
   plate('brass',h,(.011*k,.966+sign*.018,-.164),(.012,.011,.007),.002,(0,0,.21*k*sign))
  for x,z,r in [(.069,-.136,.19),(.158,.115,2.19)]:
   plate('web',h,(x*k,.966,z),(.027,.073,.012),.003,(0,-k*r,0))
 plate('strap',h,(0,.966,-.163),(.004,.048,.003),.001)
 # Tear-away first aid kit faces obliquely away from the belt buckle.
 def patch(m,u,y,v,w,d,t,r=.004):
  p=V((-.174,.951,-.029))+rot@V((u,y,v))
  plate(m,h,p,(w,d,t),r,(0,angle,0))
 angle=1.08;rot=Euler((0,angle,0)).to_matrix()
 patch('backing',0,0,0,.142,.119,.083,.019)
 patch('pouch',0,0,-.025,.132,.127,.073,.017)
 patch('web',0,.022,-.066,.139,.072,.012)
 patch('hem',0,.019,-.073,.055,.048,.004,.0015)
 for w,d,v in [(.038,.012,-.075),(.012,.037,-.076)]:
  patch('med',0,.019,v,w,d,.002,.0006)
 for k in (-1,1):
  patch('band',k*.047,0,-.067,.019,.115,.009,.001)
  patch('pad',k*.047,-.026,-.074,.023,.026,.008,.002)
 # Two narrow opposing pouches. Lift the release flap on the working side.
 angle=-1.05;rot=Euler((0,angle,0)).to_matrix()
 for j in (0,1):
  p=V((.169,.95,-.042))+rot@V((j*.061-.03,.014*j,.011*j))
  plate('pouch',h,p,(.062,.13,.071),.016,(0,angle,0))
  plate('backing',h,p+rot@V((0,.039,-.009)),(.052,.073,.085),.008,(0,angle,0))
  plate('web',h,p+rot@V((0,.002,-.049)),(.025,.08,.009),.004,(0,angle,0))
  line('buckle',h,p+rot@V((0,-.023,-.052)),p+rot@V((0,-.023,-.057)),.0055,7)
 # Folded dump pouch with compression strap below the pack.
 plate('net',h,(.025,.952,.148),(.194,.115,.067),.026,(.087,-.087,-.062))
 plate('pocket',h,(.025,.966,.18),(.191,.073,.024),.011,(.087,-.087,-.062))
 for k in (-1,1):
  plate('band',h,(.025+k*.057,.953,.193+k*.005),(.028,.099,.009),.004,(.087,-.087,-.062))

def patrol_magazines(b):
 # The inserts, pull tabs and cord keepers inherit one rigid transform. The
 # base of each soft pocket sits in the same local frame as its magazine.
 for k in (-1,0,1):
  yaw=-.32*k
  rot=Euler((.015,yaw,.035*k)).to_matrix()
  o=V((.097*k,1.133+.003*k,-.183+.016*abs(k)))
  def p(x,y,z):return o+rot@V((x,y,z))
  def patch(m,x,y,z,w,d,t,r=.003):
   plate(m,b,p(x,y,z),(w,d,t),r,(.015,yaw,.035*k),2)
  patch('gunblue',0,.041,0,.073,.148,.045,.007)
  patch('pad',0,.104,0,.079,.019,.051,.004)
  patch('rubber',0,.118,0,.081,.01,.054,.003)
  for i in [-1,0,1]:
   patch('ferrous',i*.016,.081,-.024,.006,.037,.004,.0015)
  # Sweep the folded sides over a radiused base. Super-elliptical sections
  # leave room for the adjacent pouches when they are turned on the rig.
  rows=[(-.095,.034,.026),(-.089,.042,.032),(-.076,.044,.034),(-.045,.042,.034),(-.011,.046,.033),(.024,.043,.032),(.056,.042,.034),(.064,.044,.036),(.069,.043,.033)]
  shell=loft('pocket' if k==-1 else 'pouch',b,[(*p(0,y,0),w,d) for y,w,d in rows],12,.026,.52,axis=rot@V((1,0,0)),seed=k+1)
  for j in (1,7):tube('hem',b,shell[j]+[shell[j][0]],.0022,5)
  # Webbing rows share the pouch's local slant.
  for y in (-.049,-.008,.034):
   patch('band' if k==-1 else 'web',0,y,-.033,.083,.026,.008,.002)
   for sign in (-1,1):line('hem',b,p(.026*sign,y-.013,-.037),p(.026*sign,y+.013,-.037),.00116,5)
  for sign in (-1,1):
   tube('binding',b,[p(.026*sign,.025,-.037),p(.027*sign,.066,-.041),p(.016*sign,.121,-.026),p(.009*sign,.125,-.01),p(.011*sign,.121,.023),p(.02*sign,.062,.035)],.0032,6)
  for side in (-1,1):
   x=.0365*side
   # Box stitches and their return at the webbing edge.
   tube('seamcloth',b,[p(x,-.074,-.027),p(x,-.011,-.034),p(x,.058,-.029)],.00154,5)
   for h in (-.049,-.008,.034):
    line('fleck',b,p(x,h-.008,-.037),p(x,h+.008,-.037),.00084,4)
  if k==1:
   patch('signal',.007,.034,-.038,.037,.012,.002,.001)
   patch('binding',.022,.034,-.04,.004,.012,.002,.001)
  patch('backing',0,.117,-.031,.033,.035,.014,.0025)
  patch('tan',0,.108,-.038,.029,.009,.003,.0012)
  line('buckle',b,p(0,-.08,-.032),p(0,-.08,-.038),.0057,8)
  line('rubber',b,p(0,-.08,-.037),p(0,-.08,-.04),.0033,6)

def plate_carrier(b,s):
 # The plate floats on a padded spacer. Avoid skinning the magazine inserts
 # through the ribs while allowing the flexible side closures to compress.
 sections=[(1.027,.152,.126),(1.037,.18,.137),(1.071,.183,.143),(1.152,.192,.143),(1.21,.204,.15),(1.268,.199,.153),(1.301,.171,.153),(1.354,.138,.138),(1.395,.122,.12)]
 weights=skin_at([(0,b),(1,b),(6,s)],len(sections))
 rings=upright('back',weights,[(0,y,.003,w,d) for y,w,d in sections],24,.017,.68)
 for j in (1,7):tube('hem',weights[j],rings[j]+[rings[j][0]],.0025,5)
 # Tapered shooter cut and reinforced bound perimeter.
 cut=[(1.031,-.127,.134,.013),(1.044,-.122,.162,.032),(1.094,-.12,.163,.036),(1.21,-.126,.166,.036),(1.276,-.13,.163,.035),(1.352,-.127,.121,.031),(1.379,-.125,.108,.026),(1.386,-.123,.097,.018)]
 weights=skin_at([(0,b),(4,s)],len(cut))
 rings=upright('vest',weights,[(0,y,z,w,d) for y,z,w,d in cut],20,.009,.57)
 # Follow the natural arrises on both sides, then across the shoulders.
 for i in (2,8):
  path=[r[i] for r in rings]
  tube('hem',weights,path,.0036,5)
 tube('hem',s,rings[-2]+[rings[-2][0]],.0034,5)
 for j in range(3):
  y=1.053+j*.047
  r=.19+j*.005
  a=skin_at([(0,b),(2,s)],6)[j]
  upright('band' if j==1 else 'web',a,[(0,v,.003,r,.144+.003*j) for v in (y,y+.031)],22,.006,.65)
 for k in (-1,1):
  # Cummerbund. Webbing and quick-release cable run over the three rows.
  for z,x,r in [(-.089,.187,.35),(.01,.202,-.03),(.097,.181,-.41)]:
   plate('band',{'Spine':.82,'Chest':.18},(k*x,1.118,z),(.011,.144,.023),.002,(.09*k,r*k,0))
  plate('strap',b,(k*.166,1.12,-.129),(.034,.132,.045),.008,(0,-.99*k,0))
  for j in (0,1,2):
   plate('buckle',b,(k*.183,1.076+j*.043,-.14),(.012,.028,.038),.003,(0,-.85*k,0))
  tube('cable',b,[(k*.173,1.07,-.141),(k*.188,1.041,-.136),(k*.2,1.041,-.13),(k*.193,1.083,-.124)],.0026,5)
 # Front name tape and cloth IFF marking, double bound at the edges.
 plate('net',s,(-.022,1.304,-.162),(.185,.067,.011),.005)
 plate('web',s,(-.026,1.303,-.169),(.164,.052,.006),.002)
 for k in (-1,1):
  for j in range(9):
   x=-.102+j*.017;y=1.303+k*.022
   line('yarn',s,(x,y,-.172),(x+.012,y,-.172),.00079,5)
 for j in range(3):
  plate('signal',s,(-.088+.016*j,1.303,-.173),(.009,.027,.003),.001,(0,0,-.218))
 # Stencilled callsign 07, with the counters knocked out of the print.
 for x in (.036,.015):line('tag',s,(x,1.291,-.173),(x,1.315,-.173),.00245,5)
 for y in (1.29,1.316):line('tag',s,(.035,y,-.173),(.016,y,-.173),.00245,5)
 tube('tag',s,[(.004,1.316,-.173),(-.019,1.316,-.173),(-.005,1.289,-.173)],.0026,5)
 for k in (-1,1):
  # Curved pads and load lifters bridge the shoulders beneath the collar.
  points=[(k*x,y,z,.034,.014) for x,y,z in [(.114,1.273,-.146),(.111,1.334,-.139),(.123,1.384,-.114),(.136,1.428,-.082),(.139,1.455,-.034),(.14,1.457,.021),(.141,1.436,.079),(.133,1.388,.116),(.121,1.328,.15)]]
  path=loft('web',s,points,12,.017,.52,seed=k)
  for j in (1,3,6):
   tube('hem',s,path[j]+[path[j][0]],.0021,5)
  for i in (0,6):
   seam('hem',s,path,points,i,.0021)
  plate('buckle',s,(k*.116,1.36,-.151),(.067,.051,.023),.006,(.47,-.12*k,-.09*k))
  plate('net',s,(k*.116,1.36,-.163),(.048,.043,.012),.004,(.47,-.12*k,-.09*k))
  plate('anodized',s,(k*.116,1.357,-.171),(.055,.009,.009),.002,(.47,-.12*k,-.09*k))
  line('rubber',s,(.091*k,1.347,-.176),(.096*k,1.35,-.18),.004,7)
 # Side release cable and deliberately uneven grip tabs.
 tube('cable',s,[(.084,1.282,-.166),(.079,1.327,-.166),(.097,1.376,-.153),(.098,1.416,-.094),(.105,1.455,-.046),(.11,1.461,.016),(.103,1.444,.082),(.098,1.38,.142)],.0035,6)
 plate('net',s,(.098,1.299,-.173),(.049,.065,.018),.006,(0,-.18,-.03))
 plate('hem',s,(.098,1.299,-.182),(.032,.022,.009),.003,(0,-.18,-.03))
 # Shoulder release toggles, differential webbing tension and paired
 # stitch lines run from underneath the buckle to the tops of the straps.
 for k in (-1,1):
  for off in (-.017,.017):
   x=k*(.125+off)
   tube('yarn',s,[(x,1.383,-.13),(x+.004*k,1.405,-.112),(x+.009*k,1.429,-.089),(x+.012*k,1.451,-.049)],.0011,5)
  line('burnished',s,(k*.097,1.366,-.167),(k*.135,1.366,-.166),.0028,6)
  for j in (0,1):
   line('latch',s,(k*(.099+j*.033),1.365,-.171),(k*(.099+j*.033),1.37,-.165),.0034,6)
 # Tension straps run under the inserts, covering the lower edge of the carrier.
 for k in (-1,1):
  x=.116*k
  plate('band',b,(x,1.018,-.125),(.039,.064,.013),.004,(.18,-.21*k,.04*k))
  plate('latch',b,(x,1.015,-.134),(.04,.016,.008),.003,(.16,-.21*k,.02*k))
  plate('net',b,(x,1.016,-.139),(.027,.008,.004),.001,(.16,-.21*k,.02*k))
 patrol_magazines({'Spine':.65,'Chest':.35})

def assault_pack(s):
 # Short-day patrol pack suspended from the load lifters. The radio lives on
 # the left, with the hydration tube routed around the opposite shoulder.
 a='Harness'
 bone(a,(0,1.387,.163),(0,1.114,.21),s)
 main=[(1.011,.174,.105,.046),(1.025,.184,.148,.068),(1.043,.19,.166,.081),(1.091,.19,.163,.084),(1.169,.192,.16,.082),(1.211,.193,.164,.085),(1.268,.191,.161,.083),(1.332,.187,.157,.084),(1.374,.18,.151,.078),(1.403,.172,.134,.066),(1.417,.175,.107,.049),(1.422,.17,.072,.026)]
 body=[(0,y,z,w,d) for y,z,w,d in main]
 shell=upright('back',a,body,20,.023,.65,seed=19)
 for j in (2,7,9):
  tube('hem',a,shell[j]+[shell[j][0]],.0025,5)
 for i in (2,8,12,18):
  seam('hem',a,shell,body,i,.0027)
 # Padded carry loop and two-way top zipper.
 loft('band',a,[(x,y,z,.011,.005) for x,y,z in [(-.06,1.406,.189),(-.052,1.443,.186),(-.029,1.454,.189),(.031,1.451,.186),(.054,1.439,.183),(.06,1.4,.184)]],8,.017,.59,axis=(0,0,1))
 for k in (-1,1):
  zipline=[(x*k,y,z) for x,y,z in [(.163,1.201,.213),(.164,1.321,.21),(.153,1.376,.208),(.133,1.401,.205),(.091,1.418,.195),(.045,1.421,.191),(0,1.42,.191)]]
  tube('hem',a,zipline,.0052,6)
  tube('tan',a,[(x*1.016,y+.003,z+.0026) for x,y,z in zipline],.0013,5)
  plate('gunblue',a,(.162*k,1.342,.213),(.014,.028,.021),.003)
  tube('rubber',a,[(.164*k,1.346,.215),(.169*k,1.319,.229),(.173*k,1.279,.226),(.17*k,1.285,.216),(.166*k,1.343,.209)],.0027,5)
  plate('binding',a,(.172*k,1.29,.223),(.011,.021,.018),.003)
  # Side pocket, bound channel and webbing retainers.
  pocket=[(.156*k,y,.185,w,d) for y,w,d in [(1.048,.021,.038),(1.064,.037,.047),(1.107,.034,.054),(1.169,.039,.052),(1.216,.04,.052),(1.246,.038,.057),(1.255,.034,.056)]]
  side=upright('pouch',a,pocket,12,.031,.62,k*7)
  for j in (2,4,5):
   tube('hem',a,side[j]+[side[j][0]],.003,5)
  for j in (1,5):seam('web',a,side,pocket,j,.003)
  plate('band',a,(.195*k,1.149,.188),(.012,.029,.112),.003)
  plate('buckle',a,(.203*k,1.149,.179),(.011,.039,.043),.003)
  plate('rubber',a,(.209*k,1.149,.179),(.004,.019,.026),.001)
 # External cargo and its diagonal tension line. Curve the relief webbing
 # around the pouch rather than laying bars across a flat face.
 shell=upright('pouch',a,[(0,y,z,w,d) for y,z,w,d in [(1.061,.257,.098,.042),(1.075,.261,.134,.056),(1.129,.264,.141,.061),(1.183,.262,.141,.056),(1.228,.263,.137,.061),(1.254,.262,.128,.057),(1.273,.258,.118,.052),(1.29,.257,.084,.044)]],18,.018,.58)
 for j in (1,6):tube('hem',a,shell[j]+[shell[j][0]],.0028,5)
 for j in range(3):
  y=1.104+j*.046
  loft('band',a,[(x,y,z,.013,.0038) for x,z in [(-.111,.295),(-.086,.318),(-.048,.324),(0,.326),(.046,.324),(.085,.32),(.108,.292)]],8,.004,.48,axis=(0,1,0))
  for k in (-2,-1,0,1,2):
   z=.329-.0016*k*k
   line('hem',a,(k*.029,y-.013,z),(k*.029,y+.013,z),.0015,5)
 for k in (-1,1):
  path=[(.104*k,1.043,.228),(.108*k,1.073,.301),(.112*k,1.109,.314),(.111*k,1.178,.313),(.112*k,1.234,.305),(.113*k,1.29,.274),(.11*k,1.346,.238),(.096*k,1.397,.214)]
  loft('web',a,[(*p,.014,.007) for p in path],8,.009,.47)
  plate('buckle',a,(.112*k,1.183,.32),(.038,.061,.018),.005,(-.11,.17*k,.01))
  plate('rubber',a,(.114*k,1.184,.329),(.025,.042,.009),.002,(-.11,.17*k,.01))
  plate('band',a,(.114*k,1.181,.335),(.032,.013,.006),.002,(-.11,.17*k,.01))
  line('anodized',a,(.112*k,1.11,.313),(.112*k,1.11,.325),.0083,8)
  tube('cable',a,[(.112*k,1.11,.319),(.056*k,1.174,.342),(-.046*k,1.282,.33),(-.109*k,1.323,.275),(-.106*k,1.33,.258)],.0032,6)
 # Hydration reservoir and handheld radio. The coiled line ends inside the
 # radio well, so pack motion and the shoulder rig can move independently.
 line('strap',a,(.153,1.196,.189),(.153,1.262,.189),.036,12)
 line('buckle',a,(.153,1.252,.189),(.153,1.28,.189),.027,12)
 line('rubber',a,(.153,1.277,.189),(.153,1.289,.189),.023,12)
 plate('gunblue',a,(-.147,1.298,.183),(.077,.176,.069),.009)
 plate('pad',a,(-.149,1.373,.183),(.083,.054,.072),.006)
 for i in range(4):plate('buckle',a,(-.187,1.282+i*.014,.186),(.009,.006,.057),.002)
 line('rubber',a,(-.133,1.389,.179),(-.133,1.416,.179),.012,9)
 line('brass',a,(-.167,1.393,.18),(-.167,1.409,.18),.009,9)
 tube('rubber',a,[(-.167,1.406,.18),(-.168,1.447,.184),(-.172,1.469,.188),(-.18,1.61,.207),(-.184,1.681,.22)],[.011,.009,.005,.004,.003],8)
 tube('cable',s,[(-.157,1.312,.174),(-.153,1.416,.115),(-.151,1.46,.066),(-.148,1.469,-.015),(-.147,1.449,-.064),(-.153,1.407,-.123),(-.165,1.35,-.158),(-.149,1.304,-.157)],.0061,7)
 plate('pad',s,(-.146,1.307,-.166),(.063,.071,.037),.011,(.05,.24,-.083))
 plate('gunblue',s,(-.149,1.311,-.184),(.046,.046,.008),.004,(.05,.24,-.083))
 for j in range(4):plate('edge',s,(-.149,1.297+j*.008,-.189),(.032,.003,.003),.001,(.05,.24,-.083),2)
 line('signal',s,(-.173,1.287,-.175),(-.177,1.287,-.179),.0055,8)

def trunk():
 bone('Hips',(0,.9,0),(0,1.012,0))
 bone('Spine',(0,1.012,0),(0,1.18,0),'Hips')
 bone('Chest',(0,1.18,0),(0,1.437,0),'Spine')
 bone('Neck',(0,1.437,0),(0,1.526,-.029),'Chest')
 bone('Head',(0,1.526,-.029),(0,1.729,-.056),'Neck')
 s='Chest';h='Hips';b='Spine'
 # Continuous pelvis blends into the pant legs, with extra cloth gathered
 # over the trouser fly. The utility belt carries no spine deformation.
 seat=[(.809,.008,.059,.054),(.832,.003,.141,.117),(.857,.006,.174,.129),(.884,.013,.193,.141),(.913,.014,.198,.144),(.946,.012,.189,.139),(.975,.011,.177,.131)]
 upright('pants',h,[(0,y,z,w,d) for y,z,w,d in seat],20,.025,.89)
 tube('hem',h,[(-.014,.931,-.126),(-.015,.89,-.129),(-.013,.857,-.124),(0,.83,-.105)],.0025,5)
 shoulders=[(.948,.018,.166,.129),(.99,.014,.173,.133),(1.012,.006,.181,.146),(1.039,.004,.174,.131),(1.074,.004,.167,.129),(1.12,.008,.164,.117),(1.15,.008,.172,.119),(1.21,.004,.183,.13),(1.253,-.002,.189,.131),(1.291,-.006,.198,.133),(1.324,-.009,.207,.134),(1.353,-.005,.219,.131),(1.385,.001,.226,.114),(1.409,.002,.206,.109),(1.428,.002,.167,.103),(1.455,-.002,.094,.086)]
 upright('rip',skin_at([(0,h),(1,h),(4,b),(10,s)],len(shoulders)),[(0,y,z,w,d) for y,z,w,d in shoulders],22,.028,.89)
 utility_belt(h)
 plate_carrier(b,s)
 assault_pack(s)

def visor(s):
 # Ballistic single-piece polycarbonate lens. The front and rear walls
 # sweep together so the seal follows the nose bridge and brow relief.
 def pos(u,v,w,h,z):
  q=abs(u)
  bridge=.032*math.exp(-51*u*u)*(1-v)**2.28
  brow=1.604+h*(v-.5)+bridge+.013*q*q*(1-v)+(.003-.006*q*q)*v
  return V((u*w*(1-.076*abs(2*v-1)**5),brow,z+.069*q**2.16+.011*(v-.56)**2))
 for name,w,h,z,t,n in [('rubber',.121,.096,-.207,.044,5),('glass',.115,.077,-.216,.011,8)]:
  rings=[]
  for j in range(n):
   v=j/(n-1)
   front=[pos(1-i/14,v,w,h,z) for i in range(29)]
   rings.append(front+[p+V((0,0,t)) for p in reversed(front)])
  tint=[.17,.28,.47,.88,.83,.61,.36,.19] if name=='glass' else [.8,1,1,1,.9]
  grid(name,rings,s,.17,shade=lambda j,k:tint[j]*(1-.29*abs(1-min(k,57-k)/14)**2))
 for v in (0.,1.):
  path=[pos(1-i/14,v,.116,.083,-.216) for i in range(29)]
  tube('binding',s,path,.0043,6)
  for k in (-1,1):
   tube('gunblue',s,[pos(k*(.26+j*.134),v,.116,.079,-.22) for j in range(6)],.00152,5)
 for k in (-1,1):
  tube('binding',s,[pos(k,v*.25,.117,.082,-.217) for v in range(5)],.004,6)
  plate('strap',s,(k*.111,1.607,-.103),(.03,.046,.113),.008,(.05,-.062*k,.12*k))
  plate('anodized',s,(k*.118,1.602,-.136),(.025,.052,.029),.008,(.05,-.26*k,.02*k))
  plate('char',s,(k*.13,1.602,-.133),(.005,.033,.015),.002,(.05,-.26*k,.02*k))
  line('screw',s,(k*.126,1.599,-.136),(k*.135,1.599,-.139),.0037,8)
  for j in range(5):
   u=k*(.35+j*.096)
   # Recessed brow vents sit just above the polycarbonate edge.
   d=pos(u,1,.116,.084,-.216)
   line('char',s,d+V((0,.001,-.0007)),d+V((k*.006,.001,.0017)),.002,5)
  for j in range(3):
   u=k*(.83+j*.041)
   line('steel',s,pos(u,.201,.119,.077,-.217),pos(u,.28,.119,.077,-.217),.00091,5)

def headgear(s):
 # Accessories share a fitted shell and stay on the same head bind as the
 # visor. Group numbers match the compact indices in public/outfit.mjs.
 global module
 def barrel(start,end,stations,n=16):
  a,b=V(start),V(end);d=(b-a).normalized()
  ax=d.orthogonal().normalized()
  for mat,profile in stations:
   loft(mat,s,[(*interp(a,b,t),r) for t,r in profile],n,axis=ax)
 module=1
 # Folded binocular bridge. The two eyepieces pivot about the transverse
 # axle, with rubber bellows below and serrated focus rings near the caps.
 plate('gun',s,(0,1.703,-.255),(.042,.043,.024),.006,(.2,0,0))
 line('buckle',s,(-.066,1.717,-.25),(.066,1.717,-.25),.014,16)
 for k in (-1,1):
  line('steel',s,(.012*k,1.718,-.251),(.019*k,1.718,-.251),.016,12)
  plate('gun',s,(.022*k,1.739,-.241),(.014,.054,.019),.005,(.22,0,-.12*k))
  line('brass',s,(k*.058,1.717,-.25),(k*.07,1.717,-.25),.007,10)
  line('char',s,(k*.068,1.717,-.25),(k*.072,1.717,-.25),.0033,8)
  a=V((.057*k,1.681,-.249));b=V((.057*k,1.835,-.196))
  barrel(a,b,[
   ('rubber',[(-.008,.024),(.02,.029),(.066,.026),(.094,.021),(.117,.024),(.146,.021)]),
   ('gun',[(.121,.02),(.18,.027),(.306,.027),(.35,.021),(.59,.021),(.631,.023),(.793,.023),(.841,.026),(.98,.026),(.996,.023)]),
   ('strap',[(.428,.022),(.447,.0235),(.567,.0235),(.583,.022)]),
   ('edge',[(.61,.023),(.631,.0245),(.669,.0245),(.672,.023)]),
   ('pot',[(.695,.023),(.704,.0245),(.85,.0245),(.877,.023)]),
   ('rubber',[(.889,.026),(.897,.027),(.956,.027),(.969,.026)]),
   ('lens',[(.996,.019),(1.001,.018),(1.008,.007)])],18)
  tangent=(b-a).normalized();u=V((1,0,0));v=tangent.cross(u)
  for j in range(12):
   radial=u*cos(j*pi/6)+v*sin(j*pi/6)
   line('edge',s,interp(a,b,.721)+radial*.0243,interp(a,b,.84)+radial*.0243,.00123,5)
  line('screw',s,(k*.076,1.715,-.239),(k*.085,1.715,-.239),.006,8)
  tube('cable',s,[(k*.042,1.769,-.207),(k*.037,1.787,-.192),(k*.024,1.777,-.172),(k*.012,1.752,-.19),(0,1.74,-.23)],.0027,6)
 plate('buckle',s,(0,1.761,-.236),(.102,.023,.021),.005,(.28,0,0))
 plate('signal',s,(0,1.763,-.247),(.022,.006,.004),.001)
 module=2
 # Detachable shoulder switch and weather-sealed head lamp, unlit in combat.
 for z in (-.073,-.028):
  plate('gun',s,(.165,1.693,z),(.032,.028,.025),.005,(0,0,.16))
  line('screw',s,(.174,1.686,z),(.182,1.686,z),.0042,8)
 a=V((.184,1.706,-.154));b=V((.184,1.706,.027))
 barrel(a,b,[
  ('gun',[(.008,.022),(.023,.025),(.15,.025),(.192,.018),(.32,.017),(.87,.017),(.914,.015)]),
  ('edge',[(.019,.025),(.043,.026),(.06,.025)]),
  ('lens',[(0,.018),(.006,.021),(.011,.02)]),
  ('strap',[(.312,.017),(.354,.018),(.69,.018),(.73,.017)]),
  ('pot',[(.785,.017),(.805,.0185),(.893,.0185),(.909,.016)]),
  ('rubber',[(.91,.016),(.95,.015),(.995,.01)])],20)
 # Waterproof switch collar and an inset reflector inside the existing lamp.
 line('latch',s,(.184,1.706,-.152),(.184,1.706,-.155),.018,14)
 line('lens',s,(.184,1.706,-.155),(.184,1.706,-.156),.0155,14)
 line('steel',s,(.184,1.706,-.156),(.184,1.706,-.157),.0058,10)
 for j in range(4):
  t=.205+j*.024
  line('pad',s,interp(a,b,t),interp(a,b,t+.012),.0198,16)
 tube('cable',s,[b,(.179,1.711,.055),(.156,1.724,.083),(.121,1.693,.071),(.089,1.682,.097),(.056,1.673,.112),(.043,1.654,.117)],.0026,6)
 module=3
 # Threaded twin filters with a raised seal, crimp band and louvred grille.
 for k in (-1,1):
  line('char',s,(k*.047,1.53,-.147),(k*.077,1.521,-.18),.026,12)
  a=V((k*.071,1.523,-.173));b=V((k*.118,1.505,-.222))
  barrel(a,b,[
   ('rubber',[(0,.022),(.19,.028),(.347,.026),(.41,.03)]),
   ('pot',[(.362,.03),(.408,.035),(.467,.035),(.508,.034),(.86,.034),(.961,.032),(.982,.029)]),
   ('edge',[(.522,.034),(.557,.035),(.588,.035),(.604,.034)]),
   ('strap',[(.815,.034),(.839,.035),(.874,.035),(.888,.034)]),
   ('rubber',[(.975,.026),(1,.026)])],18)
  axis=(b-a).normalized();v=axis.cross(V((0,1,0))).normalized();u=v.cross(axis).normalized()
  for j in range(-4,5):
   p=b+u*j*.0052+axis*.00037
   r=sqrt(.0245**2-(.0052*j)**2)
   line('gun',s,p-v*r,p+v*r,.0016,6)
  line('edge',s,b-u*.023+axis*.002,b+u*.023+axis*.002,.0015,6)
  for i in range(6):
   pin=b+(u*sin(i*pi/3)+v*cos(i*pi/3))*.029
   line('latch',s,pin-axis*.003,pin+axis*.0004,.0019,5)
 module=4
 # Moulded jaw protection, following the strap back to the ear defenders.
 jaw=[(-.099,1.551,-.108),(-.101,1.528,-.131),(-.093,1.499,-.17),(-.072,1.489,-.193),(-.048,1.481,-.21),(0,1.478,-.219)]
 jaw.extend([(-x,y,z) for x,y,z in reversed(jaw[:-1])])
 loft('strap',s,[(*p,.022,.011) for p in jaw],12,.006,.66,axis=(0,1,0))
 loft('pot',s,[(x*1.055,y,z-.006,.016,.009) for x,y,z in jaw],12,.006,.66,axis=(0,1,0))
 for k in (-1,1):
  line('screw',s,(k*.108,1.529,-.136),(k*.116,1.529,-.136),.0045,8)
  plate('rubber',s,(k*.061,1.487,-.214),(.032,.014,.008),.002,(-.07,-.41*k,.21*k))
  for j in range(3):
   x=.052+.009*j
   line('edge',s,(k*x,1.483,-.222+.004*j),(k*x,1.493,-.221+.004*j),.0013,5)
 module=0
def balaclava(s):
 # Continuous brow, cheekbone, nose and jaw. The fabric gathers at the throat
 # and along the two diagonal darts below the eyes, taut over the bridge.
 rows=[(1.473,-.085,.045,.054,.000),(1.483,-.088,.065,.076,.000),(1.49,-.085,.072,.092,.000),(1.508,-.074,.082,.104,.003),(1.523,-.066,.087,.118,.004),(1.536,-.062,.089,.123,.004),(1.549,-.058,.09,.125,.011),(1.563,-.056,.094,.126,.015),(1.575,-.052,.098,.128,.017),(1.586,-.05,.098,.126,.011),(1.611,-.047,.101,.125,.005),(1.649,-.044,.099,.125,0),(1.705,-.04,.089,.112,0),(1.744,-.038,.062,.082,0),(1.768,-.034,.04,.051,0)]
 rings=[];shade=[]
 for j,(y,z,w,d,b) in enumerate(rows):
  ring=[];val=[]
  for i in range(28):
   th=2*pi*i/28;u=cos(th);v=sin(th)
   # Slightly fuller malar arch and two tension creases at each cheek.
   f=(.00184*sin(2.34*j+5.22*th+.38)+.0014*cos(1.08*j-10*th))*max(0,min(1,(9-j)/3))
   yv=y-.008*u*u*(1 if j<=5 else .36)+.0013*cos(j*1.32+th*4)
   nose=b*max(0,v)**30
   ring.append(V((u*(w+f),yv,z-(d+f)*copysign(abs(v)**.74,v)-nose)))
   val.append(1+f*101+nose*11)
  shade.append(val);rings.append(ring)
 grid('hood',rings,s,.128,shade=lambda j,k:shade[j][k]*.58)
 for k in (-1,1):
  arc=[r[7+k*4] for r in rings[1:10]]
  tube('hem',s,arc,.00134,5)
  # Bound outside seam and compact quick release.
  strip=[(k*.105,1.6,-.089),(k*.101,1.56,-.093),(k*.09,1.53,-.103),(k*.079,1.51,-.108),(k*.062,1.484,-.119),(k*.032,1.477,-.136)]
  loft('web',s,[(*p,.011,.005) for p in strip],8,.015,.61,axis=(0,0,1))
  plate('binding',s,(k*.082,1.511,-.106),(.012,.032,.027),.003,(.11,-.33*k,-.51*k))
  line('anodized',s,(k*.082,1.515,-.105),(k*.09,1.513,-.11),.0049,7)
 # Textile mesh panel and subdued breathing vents. These follow the jaw as
 # different facial profiles and protective inserts are fitted.
 tube('shadow',s,[(x,1.488+abs(x)*.27,-.183+x*x*4.3) for x in (-.064,-.046,-.024,0,.024,.046,.064)],.00154,5)
 for j in range(4):
  for k in range(-3,4):
   x=k*.0072+.0032*(j%2)
   y=1.509+.0075*j
   z=-.183-.0022*j+x*x*4.8
   line('seal',s,(x,y,z+.002),(x,y,z-.001),.00163,5)

def helmet_shell(s):
 # High-cut shell with an occipital sweep, temple relief, overhanging
 # forward peak and a rolled polymer welt. Radial lines match the cover.
 n=36
 def ring(xr,zr,y0,blend):
  ring=[]
  for i in range(n):
   a=2*pi*i/n;u=cos(a);v=sin(a)
   rim=.014*u*u-.081*max(0,-v)**.94+.008*v*v
   y=y0+blend*rim
   z=-.037-zr*v-.009*max(v,0)**3*blend
   x=xr*u*(1-.069*v*v)
   ring.append(V((x,y,z)))
  return ring
 lower=[ring(*r) for r in [(.121,.151,1.626,1),(.129,.157,1.63,1),(.131,.159,1.642,1)]]
 grid('rubber',lower,s,cap=False)
 # The inner rim is closed by the main shell. The seam runs continuously
 # round the nape, avoiding a planar cap across the complex high-cut line.
 sections=[(.127,.157,1.638,1),(.136,.161,1.642,1),(.137,.164,1.651,.99),(.137,.164,1.663,.94),(.136,.161,1.682,.88),(.132,.154,1.706,.77),(.124,.144,1.731,.56),(.107,.128,1.756,.41),(.085,.101,1.778,.26),(.058,.071,1.792,.13),(.03,.037,1.8,.03),(.006,.007,1.802,0)]
 shell=[ring(*r) for r in sections]
 grid('pocket',shell,s,.174,shade=lambda j,k:(1.19 if j==2 else .74 if j<2 else 1)+.064*sin(1.31*j+cos(2.1*k))+.067*cos(j*.57-k*2.78),cap=False)
 line('pocket',s,(0,1.8,-.037),(0,1.802,-.037),.009,12)
 grid('hood',[ring(.118,.15,1.628,1),ring(.108,.135,1.664,.76),ring(.013,.012,1.698,.5)],s,cap=False)
 tube('pot',s,shell[2]+[shell[2][0]],.0032,6)
 tube('hem',s,shell[4]+[shell[4][0]],.00152,5)
 # Bound gores and a pair of fabric helmet-cover channels. The relief and
 # sliders follow the curved surface, not floating planar patches.
 def point(j,i,offset=0):
  v=shell[j][i%n]
  return v+(v-V((0,1.655,-.039))).normalized()*offset
 for i in (2,6,12,16,21,25,29,33):
  tube('band',s,[point(j,i,.0004) for j in range(4,12)],.00183,5)
 for sign in (-1,1):
  idx=0 if sign>0 else 18
  for j in (6,7):
   groove=[point(j,idx+sign*k,.0016) for k in range(-5,6)]
   loft('web',s,[(*p,.009,.002) for p in groove],8,.009,.53,axis=(0,1,0))
  for i in (2,5,32):
   col=i if sign>0 else 18-i
   d=point(8,col,.0004)
   u=(d-V((0,1.661,-.037))).normalized()
   line('pot',s,d-u*.002,d+u*.003,.0058,8)
   line('buckle',s,d+u*.002,d+u*.0042,.0027,6)
 # Pair of soft shock cords pass over the crown to the rear adjuster.
 for k in (-1,1):
  sy=.001*k
  path=[(k*x,y+sy,z) for x,y,z in [(.052,1.669,-.2),(.066,1.718,-.169),(.059,1.766,-.122),(.041,1.794,-.061),(.039,1.796,-.014),(.044,1.769,.064),(.052,1.706,.091),(.057,1.633,.106)]]
  tube('strap',s,path,.00264,6)
 # Rear battery strap and grommets hang below the shell line.
 plate('band',s,(0,1.65,.117),(.121,.065,.029),.012,(-.17,0,0))
 plate('char',s,(0,1.652,.13),(.083,.044,.017),.007,(-.17,0,0))
 plate('anodized',s,(0,1.65,.139),(.041,.027,.006),.002,(-.17,0,0))
 plate('signal',s,(0,1.65,.143),(.025,.009,.003),.001,(-.17,0,0))
 # Night optic saddle with chamfered strap lock and two-sided barrel latch.
 for k in (-1,1):
  tube('binding',s,[(k*.085,1.719,-.145),(k*.051,1.749,-.157),(k*.026,1.761,-.161),(k*.019,1.732,-.188)],.0027,6)
 plate('gunblue',s,(0,1.687,-.205),(.073,.073,.031),.01,(.31,0,0))
 plate('anodized',s,(0,1.69,-.22),(.057,.059,.024),.007,(.31,0,0))
 plate('char',s,(0,1.69,-.233),(.038,.036,.007),.003,(.31,0,0))
 for j in range(3):
  plate('burnished',s,(0,1.68+j*.008,-.241+j*.0025),(.028,.0027,.003),.001,(.31,0,0))
 line('latch',s,(-.016,1.708,-.232),(.016,1.708,-.232),.003,7)
 line('steel',s,(-.009,1.708,-.233),(.009,1.708,-.233),.0032,7)
 for k in (-1,1):
  plate('edge',s,(k*.023,1.692,-.234),(.007,.036,.011),.003,(.31,0,.03*k))
  plate('buckle',s,(k*.04,1.685,-.207),(.018,.048,.018),.004,(.31,-.13*k,-.25*k))
  line('screw',s,(k*.039,1.68,-.212),(k*.041,1.68,-.222),.0043,8)
  line('rubber',s,(k*.041,1.68,-.221),(k*.041,1.68,-.224),.002,6)
  tube('binding',s,[(k*.041,1.68,-.209),(k*.073,1.691,-.184),(k*.103,1.684,-.147),(k*.12,1.674,-.114)],.0033,6)
  # Rails span front retention anchors, ear yoke and headlamp shoe.
  rail=[(k*x,y,z) for x,y,z in [(.105,1.669,-.147),(.127,1.678,-.119),(.135,1.685,-.077),(.141,1.682,-.029),(.136,1.666,.019),(.129,1.647,.052),(.109,1.621,.074)]]
  loft('pad',s,[(*p,.015,.012) for p in rail],10,0,.57,axis=(0,1,0))
  loft('pot',s,[(x+k*.009,y,z,.01,.007) for x,y,z in rail],8,.003,.61,axis=(0,1,0))
  for j,(x,y,z) in enumerate(rail[1:-1]):
   line('rubber',s,(x+k*.012,y,z),(x+k*.018,y,z),.0059,7)
   if j in (0,3):
    line('screw',s,(x+k*.017,y,z),(x+k*.019,y,z),.0035,6)
  for z in (-.078,-.047):
   plate('gunblue',s,(k*.153,1.687,z),(.015,.029,.024),.003,(0,.014*k,.05*k))

def earsets(s):
 for k in (-1,1):
  # A tilted ear seal, outer shell and asymmetric earcup cover share a pivot.
  def pad(name,sections):
   loft(name,s,[(k*x,1.579-y,-.035-z,h,w) for x,y,z,h,w in sections],16,.003,.79,axis=(0,.97,.24))
  pad('rubber',[(.081,0,0,.043,.03),(.101,0,0,.056,.044),(.114,0,0,.061,.048),(.121,0,0,.058,.043)])
  pad('pot',[(.111,0,0,.052,.041),(.123,.001,0,.054,.042),(.134,.003,.001,.053,.043),(.145,.004,.001,.041,.033),(.149,.002,.001,.023,.017)])
  # Recess a low-glare earcup dial inside a rubber guard.
  line('binding',s,(k*.143,1.567,-.037),(k*.154,1.567,-.037),.017,12)
  line('pad',s,(k*.152,1.567,-.037),(k*.156,1.567,-.037),.013,11)
  line('anodized',s,(k*.155,1.567,-.037),(k*.157,1.567,-.037),.005,7)
  for j in (-1,0,1):
   line('rubber',s,(k*.156,1.566+j*.006,-.046),(k*.156,1.569+j*.006,-.028),.0014,5)
  for j in (-1,1):
   tube('cable',s,[(k*.143,1.578,-.036+j*.026),(k*.148,1.606,-.031+j*.026),(k*.144,1.639,-.028+j*.015),(k*.146,1.674,-.026)],.00315,6)
   line('gunblue',s,(k*.135,1.578,-.036+j*.026),(k*.148,1.578,-.036+j*.026),.0061,8)
   line('screw',s,(k*.146,1.578,-.036+j*.026),(k*.151,1.578,-.036+j*.026),.0031,7)
  plate('strap',s,(k*.144,1.65,-.025),(.014,.037,.031),.004,(.04,.04*k,0))
  tube('cable',s,[(k*.087,1.668,.071),(k*.111,1.658,.064),(k*.134,1.646,.037),(k*.146,1.611,.014),(k*.138,1.57,.001)],.0033,6)
 line('pad',s,(-.119,1.544,-.067),(-.14,1.544,-.067),.015,11)
 tube('binding',s,[(-.134,1.544,-.063),(-.139,1.542,-.102),(-.13,1.53,-.14),(-.111,1.521,-.181),(-.084,1.515,-.206),(-.055,1.514,-.218)],.004,7)
 bead('rubber',s,(-.049,1.514,-.22),(.019,.011,.013),10)
 for j in (-1,0,1):
  line('strap',s,(-.049+j*.005,1.509,-.231),(-.049+j*.005,1.519,-.231),.0013,5)

def helmet():
 s='Head';neck='Neck'
 # Low collar, sculpted throat and two tension cuffs blend into the hood.
 skin=skin_at([(0,'Chest'),(4,neck),(7,s)],9)
 rows=[(1.391,-.012,.106,.105),(1.425,-.01,.092,.095),(1.447,-.013,.093,.098),(1.475,-.017,.086,.092),(1.498,-.022,.078,.09),(1.516,-.026,.073,.086),(1.538,-.037,.079,.097),(1.563,-.042,.089,.102),(1.589,-.045,.09,.107)]
 upright('shadow',skin,[(0,y,z,w,d) for y,z,w,d in rows],20,.038,.96)
 collect=[(1.389,.113,.128),(1.404,.121,.132),(1.424,.119,.129),(1.431,.106,.123),(1.442,.114,.126),(1.455,.11,.119),(1.461,.095,.114),(1.477,.103,.114),(1.487,.089,.105),(1.494,.081,.096)]
 # Taper the gaiter into the chin; use the exact same sample weights
 # for the bound edge and zipper to avoid separation during a lean.
 cloth=skin_at([(0,'Chest'),(5,neck),(9,neck)],10)
 shell=upright('liner',cloth,[(0,y,-.025,w*(1-.009*i),d*(1-.006*i)) for i,(y,w,d) in enumerate(collect)],22,.036,.89,seed=9)
 for j in (5,8):tube('hem',cloth[j],shell[j]+[shell[j][0]],.00173,5)
 placket=[interp(row[5],row[6],.29)+V((0,0,-.002)) for row in shell]
 tube('seamcloth',cloth,placket,.0063,6)
 tube('braid',cloth,[(x+.002,y,z-.005) for x,y,z in placket],.00116,5)
 tab=placket[5]
 line('latch',neck,tab,tab+V((0,0,-.009)),.006,7)
 tube('binding',neck,[tab+V(p) for p in [(0,0,-.008),(-.012,-.016,-.015),(-.018,-.021,-.016),(-.007,-.021,-.014),(0,0,-.006)]],.0021,5)
 start_head=len(verts)
 balaclava(s)
 visor(s)
 helmet_shell(s)
 earsets(s)
 headgear(s)
 # Calibrate the fitted shell against the measured helmet silhouette:
 # taper the temples, keep the optics centred at eye height, and draw
 # the occiput in. All selectable components share the same rest space.
 for v in range(start_head,len(verts)):
  if weights[v]=={s:1}:
   x,z,y=verts[v]
   temple=.846-.023*math.exp(-((y-1.574)/.048)**2)
   verts[v]=(x*temple,.051+(z-.051)*.888,1.604+(y-1.604)*.94)

def fit_crew():
 # Fit each surface in bone space, so hard holsters, bound edges and
 # shell layers move together. Preserve bind lengths, grips and sole height.
 def fade(t):
  t=min(1.,max(0.,t))
  return t*t*(3-2*t)
 for i,(x,d,y) in enumerate(verts):
  w=weights[i]
  joint=max(w,key=w.get)
  if joint.startswith(('Thigh','Calf','Humerus','Radius')):
   base,end,_=bones[joint]
   axis=end-base
   p=V((x,y,-d))
   t=(p-base).dot(axis)/axis.length_squared
   pivot=base+t*axis
   if joint.startswith('Thigh'):
    f=.058+.018*fade(t)
   elif joint.startswith('Calf'):
    f=.076*(1-fade((t-.61)/.24))
   elif joint.startswith('Humerus'):
    f=.074+.017*fade(t)
   else:
    f=.091*(1-fade((t-.51)/.27))
   verts[i]=pt(p.lerp(pivot,f))
  elif joint in ('Hips','Spine','Chest','Harness'):
   # A lightly tapered waist under the carrier, snug pack to avoid
   # clipping through walls when the operator leans back against cover.
   waist=math.exp(-((y-1.015)/.165)**2)
   verts[i]=(x*(1-.049*waist),d*(1-.049*waist-.13*fade((-d-.125)/.125)),y)


def animate(rig):
 scene.frame_start=1;scene.frame_end=65;scene.render.fps=24
 # Sample a breathing and grip cycle in the bind rig. Locomotion and IK override the outer limb chains.
 for j in range(1,66,4):
  u=2*pi*(j-1)/64
  for key,amount in [('Spine',.009),('Chest',.014),('Neck',-.011),('Head',-.009),('IndexR1',.053),('MiddleL1',.065),('ThumbL1',.044),('Harness',-.02)]:
   b=rig.pose.bones.get(key)
   if not b:continue
   b.rotation_mode='XYZ';b.rotation_euler.x=amount*sin(u+(.8 if key=='Harness' else 0))
   b.keyframe_insert(data_path='rotation_euler',frame=j)
 rig.animation_data.action.name='Breathing'
 scene.frame_set(1)
def export():
 if job=='cargo':cargo()
 else:
  if not front:trunk();helmet()
  for k in (-1,1):
   arms(k)
   if not front:legs(k)
  if not front:fit_crew()
  rig=armature()
  make('Outerwear' if front else 'Operator',rig)
  animate(rig)
 B.ops.export_scene.gltf(filepath=str(out/(job+'.glb')),export_format='GLB',export_yup=True,export_animations=True,export_force_sampling=True,export_apply=False,export_attributes=True,export_all_vertex_colors=True,export_active_vertex_color_when_no_material=True,export_vertex_color='ACTIVE')


def cargo():
 # Original equipment meshes, packed into one GLB for reuse by all pickup points.
 s='static'
 for i,name in enumerate(['Ammo','Plate','Aid','Ruck']):
  w,h,d=[(.42,.21,.254),(.262,.326,.078),(.336,.197,.209),(.421,.235,.565)][i]
  m=['pot','strap','med','rip'][i]
  if i==1:
   loft('strap',s,[(0,y,0,w*f,d*f) for y,f in [(0,.39),(.014,.492),(.215,.5),(.29,.39),(.315,.324)]],16,.014,.33)
   plate('pad',s,(0,.144,0),(.238,.192,.088),.016)
   for k in [-1,1]:
    plate('web',s,(0,.203,k*.045),(.217,.047,.01))
    for j in range(3):plate('tan',s,(-.044+j*.042,.204,.05*k),(.022,.012,.007))
  elif i==3:
   plate('rip',s,(0,h*.46,0),(w,h*.92,d),.086)
   plate('web',s,(0,h*.9,.074),(w*.82,h*.56,d*.57),.05)
   for k in [-1,1]:
    plate('vest',s,(k*.195,.103,0),(.107,.17,.31),.044)
    plate('strap',s,(k*.118,.143,.079),(.039,.291,.323),.016)
    plate('buckle',s,(k*.118,.293,.102),(.061,.032,.058),.007)
    tube('web',s,[(k*.14,.041,-.173),(k*.116,.103,-.287),(k*.057,.125,-.312),(0,.138,-.314)],.016)
  else:
   plate(m,s,(0,h*.5,0),(w,h,d),.018 if not i else .032)
   plate('rubber',s,(0,h*.762,0),(w+.008,.022,d+.008),.005)
   plate(m,s,(0,h*.9,0),(w+.01,.041,d+.01),.014)
   for k in [-1,1]:
    plate('web' if i==0 else 'red',s,(w*.336*k,h*.51,0),(.038,h+.014,d+.02),.013)
    for side in [-1,1]:
     plate('buckle',s,(w*.336*k,h*.68,side*(d*.5+.018)),(.049,.078,.022),.006)
     plate('steel',s,(w*.336*k,h*.65,side*(d*.5+.03)),(.029,.043,.009))
     plate('red' if i==2 else 'amber',s,(0,h*.4,side*(d*.5+.004)),(.103,.026,.011))
     if i==2:plate('red',s,(0,h*.4,side*(d*.5+.005)),(.027,.103,.011))
    for j in [-1,0,1]:plate('edge',s,(k*(w*.5+.004),.075,j*d*.19),(.008,.107,.018))
   tube('gun',s,[(-.079,h,0),(-.072,h+.037,0),(-.055,h+.046,0),(.055,h+.046,0),(.072,h+.037,0),(.079,h,0)],.011,10)
   line('rubber',s,(-.056,h+.045,0),(.056,h+.045,0),.014,12)
  make(name)
export()
