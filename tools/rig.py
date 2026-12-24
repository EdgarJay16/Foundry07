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
surfaces=['Ripstop','Nitrile','Ceramic','Quartz']
colors={name:(i,rgb(c)) for i,d in enumerate(swatches) for name,c in d.items()}
materials=[]
for i,name in enumerate(surfaces):
 mat=B.data.materials.new(name)
 mat.use_nodes=True
 node=mat.node_tree.nodes.get('Principled BSDF')
 node.inputs['Base Color'].default_value=(1,1,1,1)
 node.inputs['Metallic'].default_value=[.02,.04,.5,.58][i]
 node.inputs['Roughness'].default_value=[.78,.58,.41,.135][i]
 materials.append(mat)
bones={}
def bone(name,a,b,parent=''):
 bones[name]=(V(a),V(b),parent)
def setup():
 global verts,weights,uvs,indices,faces,vc,recipes,module
 verts=[];weights=[];uvs=[];indices=[];faces=[];vc=[];recipes=[];module=0
setup()
def vertex(p,skin,color,uv,value=1,name=''):
 influences=skin if isinstance(skin,dict) else {skin:1}
 verts.append(pt(p));weights.append(influences)
 # One point attribute identifies the dye, anatomical profile and removable
 # hardware. Its integer values remain exact in the exported float accessor.
 body=2 if influences=={'Head':1} else 1 if 'Chest' in influences or 'Spine' in influences or 'Harness' in influences else 0
 region=0
 if name in ('rip','pants','glove','hood'):region=1
 elif name in ('pocket','web','vest','pouch','back','tan'):region=3 if body==2 else 2
 elif name=='pot':region=3
 elif name=='glass':region=4
 elif name=='signal':region=5
 recipes.append(region+body*8+module*64)
 uvs.append(uv)
 vc.append(tuple(min(1,c*value) for c in color)+(1,))
 return len(verts)-1
def grid(name,rings,skin,step=.22,shade=None,cap=True):
 # Store seam UVs per loop, sharing the normal across the same position.
 mat,color=colors[name];n=len(rings[0]);base=len(verts)
 vs=0.;prev=None
 for j,ring in enumerate(rings):
  if prev:vs+=sum((a-b).length for a,b in zip(ring,prev))/(n*step)
  prev=ring
  span=sum((p-ring[k-1]).length for k,p in enumerate(ring))
  us=0
  for k,p in enumerate(ring):
   if k:us+=(p-ring[k-1]).length/step
   value=shade(j,k) if shade else 1.
   vertex(p,skin[j] if isinstance(skin,list) else skin,color,(us,vs,span/step),value,name)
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
   d=1+fold*w
   x=copysign(abs(u)**shape,u);z=copysign(abs(v)**shape,v)
   ring.append(o+d*(a*x*rx+b*z*rz))
   l.append(max(.42,1+fold*w*2.63))
  rings.append(ring);shade.append(l)
 grid(name,rings,skin,shade=lambda j,k:shade[j][k])
 return rings
def tube(m,s,points,r,n=8,**kw):
 loft(m,s,[(*p,r if isinstance(r,(float,int)) else r[i]) for i,p in enumerate(points)],n,**kw)
def line(m,s,a,b,r,n=8):
 tube(m,s,[a,b],r,n)
def plate(m,s,p,size,r=.003,tilt=(0,0,0),segments=3):
 # Moulded corners, rolled edge and broad flat centre faces.
 w,h,d=[u/2 for u in size];r=min(w*.91,h*.91,d*.91,r)
 Q=Euler(tilt).to_matrix()
 rings=[]
 for sign in [-1,1]:
  for i in range(3):
   a=(2-i if sign<0 else i)*pi*.247
   y=sign*(h-r+r*sin(a));ring=[]
   for j in range(4):
    sx,sz=[(1,1),(-1,1),(-1,-1),(1,-1)][j]
    for k in range(segments):
     th=pi*.5*(j+k/(segments-1))
     x=sx*(w-r)+r*cos(a)*cos(th);z=sz*(d-r)+r*cos(a)*sin(th)
     ring.append(V(p)+Q@V((x,y,-z)))
   rings.append(ring)
 grid(m,rings,s,shade=lambda j,k:1.14 if j in [1,4] else .96)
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
  selected=[f for f in faces if (recipes[f[0]]>>6) in (0,group) and max(verts[v][2] for v in f)>1.325]
  if not selected:continue
  keys=sorted({v for f in selected for v in f})
  slots={v:i for i,v in enumerate(keys)}
  sample=B.data.meshes.new('Mounts'+str(group))
  sample.from_pydata([verts[k] for k in keys],[],[tuple(slots[v] for v in f) for f in selected])
  sample.update()
  local=visibility(sample,42 if group==0 else 24,.087,.00036)
  for v,z in zip(keys,local):
   if (recipes[v]>>6)==group and verts[v][2]>1.43:base[v]=z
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


# The same palm and finger sections are used on the view model and the exterior rig.
def glove(side,origin):
 left=side<0;s='L' if left else 'R'
 hand='Palm'+s
 def point(v):return V(v)+V(origin)
 def pts(v):return [point(q) for q in v]
 def cover(m,p,size,r=.004,rot=(0,0,0)):plate(m,hand,point(p),size,r,rot)
 def stitch(path,r=.001,m='thread',skin=None):tube(m,skin or hand,pts(path),r,6)
 wrist=(-.108,-.077,-.185) if left else (.065,-.102,.16)
 end=(-.043,-.057,-.265) if left else (.032,-.094,.053)
 bone(hand,point(wrist),point(end),'Radius'+s)
 if left:
  Palm=[(-.121,-.086,-.166,.043,.044),(-.105,-.079,-.186,.05,.047),(-.085,-.068,-.21,.05,.049),(-.067,-.059,-.239,.045,.047),(-.048,-.054,-.268,.046,.043),(-.037,-.052,-.296,.035,.033),(-.03,-.05,-.322,.022,.024)]
 else:
  Palm=[(.065,-.106,.177,.042,.044),(.061,-.102,.156,.045,.049),(.056,-.096,.13,.038,.052),(.046,-.091,.103,.032,.054),(.041,-.09,.071,.029,.054),(.038,-.092,.044,.026,.046),(.032,-.09,.027,.021,.032)]
 nw=22 if front else 12
 loft('glove',skin_at([(0,'Radius'+s),(2,hand)],len(Palm)),[(*point(p[:3]),*p[3:]) for p in Palm],nw,.022,.88)
 if left:
  cover('suede',(-.084,-.06,-.232),(.023,.062,.083),.009,(.01,-.55,.12))
  for j in range(5):
   z=-.217-j*.012;x=-.104+.0076*j
   cover('pad',(x,-.052,z),(.018,.045,.0118),.004,(-.18,-.55,.21))
  for j in range(4):
   z=-.289+j*.019
   cover('suede',(-.074-j*.009,-.065,z),(.014,.039,.019),.006,(-.11,-.39,.15))
   cover('pad',(-.081-j*.009,-.063,z),(.011,.033,.013),.004,(-.11,-.39,.15))
  stitch([(-.11,-.039,-.185),(-.096,-.031,-.21),(-.08,-.022,-.25),(-.063,-.018,-.274)])
  if front:
   # The metacarpal guard folds at the four finger joints. Sloped segments
   # carry the same palm bind so the stitching stays with the shell.
   ridge=[(-.118,-.051,-.19),(-.115,-.043,-.207),(-.103,-.034,-.231),(-.092,-.031,-.249),(-.077,-.036,-.27)]
   stitch(ridge,.0028,'hem')
   for p,q in zip(ridge,ridge[1:]):
    for t in (.1,.56):
     edge=V((-.0021,.0014,0))
     stitch([interp(p,q,t)+edge,interp(p,q,t+.25)+edge],.00071,'thread')
   cover('rubber',(-.116,-.064,-.196),(.013,.023,.036),.003,(.13,-.45,.12))
   for i in range(3):cover('signal',(-.122+i*.003,-.063,-.191-i*.006),(.004,.012,.0021),.0008,(.06,-.47,.09))
 else:
  cover('suede',(.074,-.09,.09),(.016,.074,.07),.007,(.16,.29,.06))
  stitch([(.08,-.057,.127),(.081,-.051,.088),(.064,-.056,.043)])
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
  path=pts(path)
  for f in range(3):bone(name+str(f),path[f],path[f+1 if f<2 else 4],hand if not f else name+str(f-1))
  rad=.0168 if j==4 else .0116 if j==3 else .0127
  shape=[];mask=[]
  for f in range(4):
   for t in [0,.4,.85]:
    r=rad*(1-f*.062+.09*cos(t*6.28))
    shape.append((*interp(path[f],path[f+1],t),r,r*.95))
  axis=(path[4]-path[3]).normalized()
  for d,w in [(-.014,.683),(.193,.512),(.31,.261),(.337,.073)] if front else [(0,.55),(.162,.18)]:
   shape.append((*(path[4]+axis*d*rad),rad*w,rad*w*.97))
  mask=skin_at([(0,hand),(1,name+'0'),(5,name+'1'),(9,name+'2')],len(shape))
  loft('glove' if j==4 else 'suede',mask,shape,12 if front else 7,.014,.93)
  if front or j==4 or left:
   for f in range(3):
    a,b=path[f],path[f+1]
    if f==2:b=path[4]
    lateral=V((-.63,.77,.07)) if j==4 and left else V((-.42,-.9,0)) if left else V((.6,0,-.8))
    u=rad*lateral
    boneid=name+str(f)
    if front:
     outer=(b-a).normalized()
     lateral=(lateral-outer*lateral.dot(outer)).normalized()
     u=rad*lateral
     loft('pad',boneid,[(*(interp(a,b,t)+u*h),rad*r,rad*w) for t,h,r,w in [
      (.06,.76,.33,.42),(.16,.85,.44,.59),(.29,.89,.47,.65),(.69,.87,.41,.62),(.83,.82,.25,.47)]],
      12,.005,.72,axis=lateral)
     for t in (.28,.43,.58):
      p=interp(a,b,t)+u*1.304
      grain=outer.cross(lateral)*rad*.34
      line('strap',boneid,p-grain,p+grain,.00072,6)
    else:
     line('pad',boneid,interp(a,b,.11)+u*.74,interp(a,b,.78)+u*.72,rad*.63,10)
    line('hem',boneid,interp(a,b,.72),interp(a,b,.81),rad*(1.015-.056*f),10)
    if front:
     off=outer.cross(lateral)*rad*.51
     line('thread',boneid,interp(a,b,.19)+u*1.16+off,interp(a,b,.69)+u*1.11+off,.00056,5)
def arms(s):
 left=s<0;side='L' if left else 'R'
 clav='Clavicle'+side;upper='Humerus'+side;lower='Radius'+side
 center=V((0,0,0)) if front else V((.092,1.371,-.338))
 a=V((-.174,-.129,.061) if left else (.18,-.13,.045)) if front else V((s*.208,1.373,.02))
 b=V((-.374,-.341,-.196) if left else (.332,-.385,.012)) if front else V((-.302,1.13,-.194) if left else (.304,1.103,-.04))
 c=center+V((-.108,-.077,-.185) if left else (.065,-.102,.16))
 bone(clav,a+V((-.11*s,0,0)),a,'' if front else 'Chest')
 bone(upper,a,b,clav);bone(lower,b,c,upper)
 # Continuous sleeve across the elbow, with shallow diagonal tension wrinkles.
 F=64 if front else 38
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
  if front and t>1.54:
   pressure=min(1,max(0,(t-1.54)/.104))
   limit=.052-.01*min(1,max(0,(t-1.76)*8))
   r=min(r,r*(1-pressure)+limit*pressure)
  P.append((*p,r,r*1.026))
 if not front:
  # Close the shoulder with continuous sleeve sections. A spherical cap over
  # a flat sleeve cut used to give the deltoid two intersecting silhouettes.
  d=(b-a).normalized()
  P[:0]=[(*(a-d*t),w,w*1.04) for t,w in [(.093,.008),(.089,.032),(.075,.055),(.056,.072),(.028,.086)]]
  weightsleeve[:0]=[{upper:1}]*5
 surface=loft('rip',weightsleeve,P,36 if front else 28,.049 if front else .043,.902,seed=5 if left else 11)
 # Reinforcement follows the deformed forearm rather than a rigid sleeve.
 # Stitch along both edges and weight each sample to the same elbow blend.
 if front:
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
 for frac in ([.16,.72] if front else [.02,.23,.79]):
  k=int(len(surface[0])*frac)
  lo=int(F*.61) if front else 4
  hi=int(F*.885)+(0 if front else 5)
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
 # The wrist closure has two layers of compressed tape just behind the glove.
 # Reinforcement extends around the elbow, double bound cuff and pull tab.
 def along(t):return interp(b,c,t)
 for lo,hi,r,m in [(.02,.18,.079,'hem'),(.049,.153,.081,'strap'),(.806,.98,.062,'hem'),(.839,.951,.064,'web'),(.868,.88,.0646,'thread'),(.937,.947,.0646,'hem'),(.986,1.024,.054,'strap')]:
  loft(m,lower,[(*along(k),r*v) for k,v in [(lo,.96),(lo+.005,1),(hi-.005,1),(hi,.97)]],28 if front else 16,.011,.96)
 if front:
  # Hook-and-loop wrist tab with a compressed foundation under its pull loop.
  d=(c-b).normalized();normal=V((-.88,.31,.32) if left else (.91,.29,.25))
  normal=(normal-d*normal.dot(d)).normalized()
  transverse=d.cross(normal)
  def tab(t,w,h=.0645):
   return along(t)+(normal*cos(w)+transverse*sin(w))*h
  for t in (.85,.936):
   tube('hem',lower,[tab(t,j*.14) for j in range(-5,5)],.0016,6)
   for j in range(-4,4):line('tan',lower,tab(t,j*.14,.06584),tab(t,(j+.64)*.14,.06584),.00062,5)
  for t in (.854,.909):
   tube('strap',lower,[tab(t,k*.17,.0658) for k in range(-3,3)],.005,8)
  for j in range(-3,3):
   line('rubber',lower,tab(.841,j*.151,.068),tab(.924,j*.151,.068),.0018,6)
 bead('soft',lower,b+V((s*.026,-.013,.013)),(.077,.074,.076))
 bead('pad',lower,b+V((s*.041,-.016,.029)),(.053,.076,.069))
 if not front:
  for j in range(3):
   plate('strap',lower,b+V((s*.088,.024*j-.038,.02)),(.021,.014,.077),.005,(0,.09*s,.03))
 if not front:
  # Index the pocket to the actual arm angle so its top, bottom and zip pull
  # sit against the cloth even when the left arm reaches for the fore-end.
  down=(b-a).normalized();outward=V((s,0,0))
  outward=(outward-down*outward.dot(down)).normalized()
  across=down.cross(outward);turn=Matrix([outward,-down,across]).transposed().to_euler()
  anchor=interp(a,b,.395)
  def pad(x,y,z):return anchor+x*outward-y*down+z*across
  def flap(m,x,y,z,size,r):plate(m,upper,pad(x,y,z),size,r,turn)
  flap('web',.079,0,0,(.033,.164,.126),.014)
  flap('pouch',.094,-.004,0,(.021,.153,.118),.009)
  flap('shadow',.104,.017,0,(.007,.079,.096),.003)
  flap('vest',.108,.017,0,(.005,.071,.09),.002)
  # Individual bound strips, not markings painted into the albedo.
  for j in range(3):
   flap('signal' if j==0 else 'tan',.111,.033-j*.016,0,(.003,.006,.059-j*.009),.001)
  for k in [-1,1]:
   line('hem',upper,pad(.104,-.069,k*.05),pad(.104,.062,k*.05),.0022,6)
   line('thread',upper,pad(.105,-.069,k*.047),pad(.105,.062,k*.047),.00063,5)
  flap('strap',.105,-.047,0,(.007,.014,.095),.002)
  for j in range(15):
   z=.0057*(j-7)
   line('buckle',upper,pad(.109,-.05,z),pad(.109,-.044,z+.001),.00144,5)
  flap('steel',.111,-.047,.028*s,(.006,.016,.011),.002)
  tube('cable',upper,[pad(.113,-.048,.029*s),pad(.117,-.075,.03*s),pad(.119,-.081,.022*s),pad(.115,-.048,.025*s)],.00165,6)
  flap('strap',.118,-.077,.026*s,(.006,.016,.012),.003)
  # Bias binding and lock stitches follow the exact authored shoulder seam.
  for index in (4,8):
   seam=surface[index]+[surface[index][0]]
   tube('hem',upper,seam,.00235,6)
   for p,q in zip(seam,seam[1:]):
    n=(p-V(P[index][:3])).normalized()*.0021
    line('tan',upper,interp(p,q,.08)+n,interp(p,q,.79)+n,.00068,5)
 elif left:
  # Recessed wrist compass. Align the face with the dorsal aspect of the forearm.
  axis=V((-.61,.89,.44)).normalized()
  fore=(c-b).normalized()
  axis=(axis-axis.dot(fore)*fore).normalized()
  o=along(.722)+axis*.074
  loft('strap',lower,[(*along(k),r) for k,r in [(.632,.063),(.638,.066),(.649,.067),(.79,.067),(.8,.066),(.806,.063)]],48,0,.97)
  for k in (.651,.785):
   line('rubber',lower,along(k-.003),along(k+.003),.0685,48)
   for j in range(60):
    d=fore.cross(axis)
    def binding(t):return along(k)+.0688*(axis*cos(t)+d*sin(t))
    line('tan',lower,binding(j*pi/30),binding((j+.58)*pi/30),.00045,5)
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
 glove(s,center)


def legs(s):
 tag='L' if s<0 else 'R'
 thigh='Thigh'+tag;calf='Calf'+tag;foot='Boot'+tag
 a=(s*.102,.899,.01);b=(s*.132,.485,-.061);c=(s*.143,.109,.015)
 bone(thigh,a,b,'Hips');bone(calf,b,c,thigh);bone(foot,c,(.143*s,.046,-.156),calf)
 profile=[]
 for i in range(25):
  f=i/12
  p=interp(a,b,f) if f<1 else interp(b,c,f-1)
  r=(.099+.012*sin(f*4)-.016*f if f<=1 else .079+.009*sin((f-1)*6.1)-.019*(f-1))
  profile.append((*p,r,r*(1.19-.13*f)))
 loft('pants',skin_at([(0,'Hips'),(3,thigh),(10,thigh),(14,calf)],25),profile,20,.064,.92,seed=s)
 # Combat boot, heel counter, toe cap, hooked laces and tread.
 x=s*.143
 loft('brown',foot,[(x,y,z,w,d) for y,z,w,d in [(.022,-.046,.067,.149),(.044,-.047,.076,.154),(.064,-.046,.072,.149),(.084,-.044,.071,.141),(.105,-.009,.065,.103),(.148,.009,.068,.081),(.189,.015,.071,.075),(.199,.015,.067,.071)]],18,.024,.74)
 plate('sole',foot,(x,.024,-.05),(.154,.044,.312),.02)
 plate('rubber',foot,(x,.059,-.154),(.147,.066,.106),.029,(-.14,0,0))
 for j in range(9):plate('pad',foot,(x,.015,.08-j*.032),(.154,.029,.016),.005,segments=2)
 for j in range(5):
  for k in [-1,1]:line('strap',foot,(x-.036*k,.095+j*.018,-.118+j*.012),(x+.036*k,.104+j*.018,-.112+j*.012),.004,6)
 # Articulated shin guard, patella cup and retaining straps.
 for j in [0,1]:
  p=interp(b,c,.105+j*.227)
  line('strap',calf,p,p+V((0,-.032,.006)),.088,16)
 plate('soft',calf,(.133*s,.46,-.14),(.15,.217,.061),.027,(-.17,0,0))
 plate('pad',calf,(.133*s,.482,-.163),(.13,.166,.057),.026,(-.17,0,0))
 for j in range(3):plate('rubber',calf,(.133*s,.456+j*.027,-.194-j*.002),(.095,.009,.009),.003,(-.15,0,0),2)
 for k in [-1,1]:
  for j in [-1,1]:line('screw',calf,(.133*s+.049*k,.483+.052*j,-.182),(.133*s+.049*k,.483+.052*j,-.193),.005,7)
 # Asymmetric holster and cargo pocket.
 plate('web' if s<0 else 'strap',thigh,(s*.212,.707,-.019),(.071,.208,.154),.022,(.19,.05,.041*s))
 plate('pocket' if s<0 else 'gun',thigh,(s*.245,.749,-.024),(.027,.096,.158),.012,(.19,.05,.041*s))
 for j in [-1,1]:
  plate('hem',thigh,(s*.256,.749,.047*j-.024),(.014,.103,.021),.005,(.19,.05,.041*s))
  line('buckle',thigh,(s*.26,.728,.047*j-.024),(s*.266,.728,.047*j-.024),.007)
def trunk():
 bone('Hips',(0,.9,0),(0,1.012,0))
 bone('Spine',(0,1.012,0),(0,1.18,0),'Hips')
 bone('Chest',(0,1.18,0),(0,1.437,0),'Spine')
 bone('Neck',(0,1.437,0),(0,1.526,-.029),'Chest')
 bone('Head',(0,1.526,-.029),(0,1.729,-.056),'Neck')
 s='Chest';h='Hips';b='Spine'
 profile=[(.809,.132,.108),(.852,.172,.123),(.89,.179,.141),(.929,.171,.142),(.964,.16,.132),(1.03,.155,.124),(1.08,.155,.118),(1.15,.163,.118),(1.256,.192,.132),(1.33,.213,.13),(1.395,.231,.125),(1.424,.183,.104),(1.46,.105,.091)]
 loft('rip',skin_at([(0,h),(4,h),(6,b),(9,s)],len(profile)),[(0,y,.008,w,d) for y,w,d in profile],28,.027,.89)
 # Double panel carrier. Plate, side closure and cummerbund have independent contours.
 loft('vest',skin_at([(0,b),(4,s)],7),[(0,y,z,w,d) for y,z,w,d in [(1.026,0,.181,.154),(1.051,0,.2,.166),(1.098,.001,.196,.167),(1.19,0,.209,.173),(1.274,0,.214,.173),(1.366,0,.157,.152),(1.405,.005,.14,.137)]],28,.013,.68)
 for j in range(3):loft('web',b,[(0,y+j*.04,0,.202,.168) for y in [1.054,1.081]],24,.011,.66)
 for j in range(2):
  y=1.265+j*.033
  plate('web',s,(0,y,-.174),(.279,.024,.011),.004)
  for i in range(-4,5):plate('hem',s,(i*.03,y,-.181),(.003,.025,.002),.0007,segments=2)
 # Bound name-tape panel with the same physical marker as the sleeve.
 plate('hem',s,(-.046,1.304,-.183),(.139,.052,.009),.004)
 plate('pouch',s,(-.046,1.304,-.188),(.131,.045,.005),.002)
 for side in (-1,1):
  for j in range(12):
   x=-.106+j*.0103;y=1.304+side*.0195
   line('tan',s,(x,y,-.1906),(x+.006,y,-.1906),.00082,5)
 for j in range(3):
  plate('signal',s,(-.089+.017*j,1.304,-.192),(.009,.026,.003),.001,(0,0,-.216))
 for k in [-1,1]:
  # Dense PALS shoulder loops with adjustment buckles.
  points=[(k*x,y,z,.037,.018) for x,y,z in [(.103,1.299,-.151),(.112,1.364,-.124),(.128,1.436,-.096),(.133,1.454,-.039),(.135,1.459,.015),(.138,1.431,.089),(.133,1.365,.139),(.128,1.293,.153)]]
  loft('web',s,points,12,.01,.56)
  plate('buckle',s,(.111*k,1.368,-.141),(.075,.064,.027),.009,(-.41,.14*k,0))
  plate('tan',s,(.111*k,1.37,-.158),(.051,.042,.015),.004,(-.41,.14*k,0))
  plate('strap',s,(.111*k,1.37,-.166),(.059,.011,.01),.003,(-.41,.14*k,0))
  for j in [0,1]:
   x=(.047+.094*j)*k;z=-.192+.024*j
   plate('pocket',b,(x,1.136,z),(.09,.183,.085),.013,(0,-k*.18,0))
   plate('strap',b,(x,1.232,z),(.07,.034,.068),.005,(0,-k*.18,0))
   plate('web',b,(x,1.18,z-.041),(.089,.073,.015),.006,(0,-k*.18,0))
   for g in [-1,1]:line('hem',b,(x+.023*g,1.219,z-.05),(x+.025*g,1.062,z-.043),.0032)
   tube('strap',b,[(x-.016,1.185,z-.05),(x-.023,1.247,z-.037),(x,1.267,z),(x+.023,1.247,z+.033)],.0038)
   # Offset the sewn pull tab into the elastic keeper. Indexed tension lines
   # terminate below it and stay attached as the wearer ducks.
   plate('hem',b,(x-.016,1.205,z-.051),(.025,.037,.006),.002,(.11,-k*.18,-.14))
   for row in (0,1,2):
    line('tan',b,(x-.025,1.197+row*.008,z-.055),(x-.007,1.199+row*.008,z-.055),.00091,5)
   line('buckle',b,(x,1.108,z-.041),(x,1.108,z-.046),.0066,10)
   line('rubber',b,(x,1.108,z-.046),(x,1.108,z-.048),.0035,8)
  plate('back',h,(.189*k,.965,0),(.105,.136,.135),.021)
  plate('web',h,(.19*k,.987,-.068),(.102,.052,.015),.006)
 loft('strap',h,[(0,.944,.008,.185,.15),(0,.965,.008,.192,.155),(0,1.006,.008,.188,.146)],24,.006,.76)
 plate('buckle',h,(0,.976,-.149),(.103,.059,.023),.007)
 plate('gun',h,(0,.976,-.163),(.05,.042,.008))
 for k in [-1,1]:plate('amber',h,(k*.033,.976,-.163),(.009,.024,.005))
 pack='Harness'
 bone(pack,(0,1.387,.163),(0,1.114,.21),s)
 plate('back',pack,(0,1.23,.198),(.346,.377,.158),.067)
 plate('web',pack,(0,1.192,.274),(.297,.232,.098),.043)
 for k in [-1,1]:
  x=k*.118
  plate('hem',pack,(x,1.219,.316),(.032,.229,.017),.008)
  plate('pad',pack,(x,1.186,.327),(.043,.057,.021),.007)
  plate('pouch',pack,(k*.172,1.186,.2),(.075,.212,.115),.027)
 for j in range(4):plate('pocket',pack,(0,1.119+j*.036,.324),(.17,.021,.009),.004)
 # The pack zip follows the arc of the top notch, with a tethered slider.
 for k in (-1,1):
  route=[(.146*k,1.123,.292),(.146*k,1.202,.292),(.136*k,1.273,.3),(.112*k,1.298,.304),(.084*k,1.304,.304),(0,1.304,.304)]
  tube('hem',pack,route,.0051,7)
  tube('tan',pack,[(x,y,z+.0046) for x,y,z in route],.0011,5)
  plate('buckle',pack,(k*.029,1.304,.314),(.028,.017,.016),.004)
  tube('strap',pack,[(k*.03,1.306,.317),(k*.046,1.296,.332),(k*.053,1.26,.339),(k*.046,1.256,.339),(k*.026,1.295,.323)],.0028,6)
  plate('rubber',pack,(k*.047,1.266,.338),(.019,.021,.009),.003,(0,0,k*.25))
 plate('gun',pack,(-.156,1.344,.185),(.091,.148,.077),.009)
 tube('rubber',pack,[(-.175,1.389,.191),(-.173,1.467,.189),(-.182,1.641,.214),(-.187,1.692,.224)],[.011,.006,.004,.003],8)
 tube('cable',s,[(.152,1.27,.203),(.145,1.448,.103),(.15,1.48,.051),(.154,1.469,-.035),(.143,1.403,-.14),(.154,1.317,-.162)],.0077)
 plate('pad',s,(.146,1.288,-.173),(.066,.074,.045),.011)
 for j in range(5):plate('edge',s,(.146,1.27+j*.009,-.196),(.044,.003,.003),.001,segments=2)


def visor(s):
 # A pressure-formed wraparound lens. Model both skins and the perimeter seal.
 # The lower edge rises over the nose while the outer edge wraps around the temples.
 def pos(u,v,w,h,depth):
  q=abs(u)
  bridge=.024*math.exp(-52*u*u)*(1-v)**1.65
  brow=1.608+h*(v-.5)+bridge+(.004-.013*q*q)*v
  return V((u*w*(1-.066*(2*v-1)**4),brow,depth+.071*q**2.15+.011*(v-.53)**2))
 for m,w,h,z,thick in [('rubber',.127,.095,-.211,.044),('gun',.122,.086,-.216,.012),('glass',.115,.071,-.221,.009)]:
  rings=[]
  for j in range(11):
   v=j/10
   front=[pos(1-i/24,v,w,h,z) for i in range(49)]
   rings.append(front+[p+V((0,0,thick)) for p in reversed(front)])
  grid(m,rings,s,.17,shade=lambda j,k:1-.31*abs(1-j*.2)**3)
 for v in [0.,1.]:
  tube('edge',s,[pos(1-i/18,v,.118,.073,-.222) for i in range(37)],.0016,5)
 for k in (-1,1):
  for j in range(4):
   u=k*(.832+j*.037)
   line('steel',s,pos(u,.23,.119,.072,-.2215),pos(u,.32,.119,.072,-.2215),.0012,5)
  # Cheek intake, perforated cover, earcup pivot and flexible lead.
  plate('strap',s,(k*.061,1.519,-.181),(.043,.048,.02),.007,(.1,-k*.61,0))
  for j in range(4):
   plate('gun',s,(k*.062,1.506+j*.008,-.192),(.033,.004,.006),.001,(.1,-k*.61,0))
  tube('cable',s,[(k*.087,1.672,.08),(k*.115,1.68,.065),(k*.15,1.677,.03),(k*.162,1.644,.003),(k*.164,1.608,-.015)],.0041,8)
  line('steel',s,(k*.16,1.604,-.023),(k*.169,1.604,-.023),.011,12)
  line('rubber',s,(k*.169,1.604,-.023),(k*.17,1.604,-.023),.006,8)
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
 for j in range(4):
  t=.205+j*.024
  line('pad',s,interp(a,b,t),interp(a,b,t+.012),.0198,16)
 tube('cable',s,[b,(.179,1.711,.055),(.156,1.724,.083),(.121,1.722,.09),(.068,1.718,.115),(.038,1.722,.127)],.0026,6)
 module=3
 # Threaded twin filters with a raised seal, crimp band and louvred grille.
 for k in (-1,1):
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
def helmet():
 s='Head';neck='Neck'
 loft('hood',skin_at([(0,'Chest'),(3,neck),(5,s)],6),[(0,1.372,-.011,.112,.119),(0,1.432,-.018,.097,.09),(0,1.471,-.013,.099,.105),(0,1.52,-.028,.076,.089),(0,1.552,-.034,.091,.091),(0,1.59,-.041,.095,.103)],24,.058,.92)
 start_head=len(verts)
 # Head form from mandible to crown, with separately fitted face protection.
 loft('mask',s,[(0,y,z,w,d) for y,z,w,d in [(1.467,-.102,.044,.049),(1.489,-.084,.084,.096),(1.535,-.065,.095,.12),(1.574,-.061,.098,.127),(1.612,-.053,.102,.123),(1.655,-.05,.104,.126),(1.706,-.044,.095,.114),(1.749,-.039,.076,.084),(1.772,-.034,.041,.051)]],28,.018,.86)
 # Padded neck seal and breathing mask.
 for j in range(4):
  y=1.413+j*.019;r=.124-j*.006
  loft('hood' if j!=2 else 'shadow',neck,[(0,y-.011,-.028,r-.012,r),(0,y,-.029,r,r+.012),(0,y+.019,-.026,r-.003,r)],24,.042,.92,seed=j)
 loft('pad',s,[(0,1.475,-.141,.038,.038),(0,1.488,-.147,.066,.055),(0,1.523,-.152,.072,.057),(0,1.551,-.157,.06,.062),(0,1.581,-.169,.035,.04),(0,1.608,-.156,.022,.026)],20,0,.72)
 for j in range(5):plate('rubber',s,(0,1.496+j*.012,-.206-j*.0024),(.059-abs(j-2)*.006,.006,.012),.0025,(-.12,0,0))
 visor(s)
 for k in [-1,1]:
  line('edge',s,(.099*k,1.577,-.171),(.115*k,1.583,-.155),.004)
  plate('strap',s,(k*.103,1.6,-.104),(.029,.041,.125),.008,(0,-.081*k,-.11*k))
  # Curved gasket, side clamp and pin above the goggle rim.
  tube('rubber',s,[(k*.011,1.639,-.207),(k*.047,1.645,-.209),(k*.086,1.643,-.193),(k*.115,1.629,-.144)],.006)
  plate('strap',s,(k*.106,1.611,-.142),(.029,.052,.026),.007,(.09,-.19*k,.08))
  line('steel',s,(k*.116,1.613,-.147),(k*.126,1.613,-.153),.0046,10)
  # Dual comms ear defenders, offset pivot and articulated boom.
  plate('rubber',s,(k*.117,1.593,-.023),(.051,.134,.095),.022,(-.21,.05*k,.14*k))
  plate('pot',s,(k*.141,1.593,-.022),(.045,.119,.084),.021,(-.21,.05*k,.14*k))
  plate('edge',s,(k*.161,1.604,-.024),(.012,.062,.045),.005,(-.21,.05*k,.14*k))
  for j in [-1,1]:
   tube('cable',s,[(k*.166,1.594,-.024+j*.029),(k*.157,1.643,-.012+j*.031),(k*.143,1.685,-.03)],.0044)
   line('screw',s,(k*.162,1.59,-.023+j*.028),(k*.172,1.59,-.023+j*.028),.006)
  line('buckle',s,(k*.05,1.518,-.166),(k*.079,1.521,-.184),.026,16)
  line('rubber',s,(k*.078,1.521,-.184),(k*.088,1.523,-.191),.02,18)
  for j in range(-2,3):line('edge',s,(k*.077,1.523+.006*j,-.202),(k*.098,1.523+.006*j,-.18),.0017)
 tube('cable',s,[(-.147,1.563,-.057),(-.162,1.521,-.098),(-.156,1.481,-.149),(-.134,1.458,-.191),(-.099,1.463,-.223),(-.05,1.483,-.244)],.0047)
 bead('rubber',s,(-.039,1.486,-.244),(.023,.013,.014))
 for j in (-1,0,1):
  line('strap',s,(-.039+j*.005,1.48,-.256),(-.039+j*.005,1.492,-.256),.0013,6)
 # Layered cover, rim, hook-and-loop strips, rails, stowed optical bracket.
 for m,y,w,d in [('rubber',1.648,.142,.178),('pot',1.66,.144,.182)]:
  loft(m,s,[(0,y,-.042,w*.966,d*.977),(0,y+.007,-.045,w,d),(0,y+.016,-.044,w,d)],36,0,.9)
 crown=loft('pocket',s,[(0,y,-.039,w,d) for y,w,d in [(1.666,.143,.177),(1.696,.144,.168),(1.738,.129,.151),(1.769,.102,.119),(1.789,.069,.083),(1.799,.038,.043),(1.802,.006,.008)]],36,.011,.87)
 # Recessed crown seams and alternating locked stitches follow the fabric
 # itself, including its irregular tension folds.
 for j in (1,3):
  band=crown[j]+[crown[j][0]]
  tube('hem',s,band,.0022,6)
  for p,q in zip(band,band[1:]):
   n=(p-V((0,1.66,-.039))).normalized()*.0019
   line('tan',s,interp(p,q,.09)+n,interp(p,q,.73)+n,.00069,5)
 for k in (2,6,12,16,21,33):
  profile=[row[k] for row in crown[:6]]
  tube('hem',s,profile,.00225,6)
 for k in [-1,1]:
  plate('web',s,(k*.091,1.753,-.05),(.084,.017,.161),.007,(.04,.03,k*-.63))
  plate('pad',s,(k*.138,1.687,-.033),(.019,.04,.21),.008,(-.047,.025*k,-.12*k))
  plate('pot',s,(k*.148,1.687,-.033),(.011,.023,.186),.004,(-.047,.025*k,-.12*k))
  for j in range(7):
   z=-.111+j*.025
   line('rubber',s,(k*.152,1.687,z),(k*.159,1.687,z),.006,8)
   if j%3==0:line('screw',s,(k*.158,1.687,z),(k*.161,1.687,z),.004,6)
  tube('strap',s,[(k*.089,1.66,-.191),(k*.065,1.722,-.181),(k*.052,1.768,-.14),(k*.045,1.797,-.046),(k*.052,1.771,.053),(k*.083,1.702,.105)],.0036)
 plate('gun',s,(0,1.692,-.214),(.086,.084,.028),.011,(.28,0,0))
 plate('edge',s,(0,1.7,-.231),(.059,.051,.023),.006,(.28,0,0))
 plate('rubber',s,(0,1.699,-.244),(.036,.031,.011),.004,(.28,0,0))
 for k in [-1,1]:
  line('screw',s,(k*.029,1.669,-.214),(k*.029,1.669,-.237),.005,7)
 for k in [-1,1]:
  tube('hem',s,[(k*.046,1.671,-.213),(k*.061,1.704,-.194),(k*.113,1.702,-.146),(k*.137,1.679,-.118)],.0034)
  # Retention webbing over the temple, with pick stitches and twin steel press studs.
  strip=[(k*.119,1.643,-.116),(k*.123,1.609,-.117),(k*.11,1.566,-.117),(k*.085,1.513,-.105),(k*.049,1.483,-.121)]
  loft('web',s,[(*p,.013,.005) for p in strip],10,.026,.59,axis=(0,0,1))
  for j,(u,v) in enumerate(zip(strip,strip[1:])):
   for f in [.04,.32,.6,.88]:
    off=V((k*.005,0,.008))
    line('thread',s,interp(u,v,f)+off,interp(u,v,min(1,f+.098))+off,.00066,4)
  for j in [-1,1]:
   line('screw',s,(k*.123,1.58+j*.013,-.109),(k*.128,1.58+j*.013,-.109),.0029,7)
  for j in range(4):
   a=1.671+j*.009
   plate('strap',s,(k*.083,a,-.185+j*.003),(.029,.003,.004),.001,(.25,-k*.391,0))
 plate('strap',s,(0,1.726,.116),(.096,.063,.058),.01,(-.36,0,0))
 plate('amber',s,(0,1.733,.143),(.057,.009,.013),.004,(-.36,0,0))
 headgear(s)
 # Keep the eye-line and crown height fixed and fit the outer shell to the
 # padded occipital ring. Do not rescale the cloth neck or the armature.
 for v in range(start_head,len(verts)):
  if weights[v]=={s:1}:
   x,z,y=verts[v]
   verts[v]=(x*.912,.051+(z-.051)*.952,y)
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
