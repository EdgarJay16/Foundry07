"""Bake the original dispatch bay plate for the operator lobby. Blender 4.3+.
Run: blender -b --factory-startup -t 4 -P base_hangar.py -- [draft|final] [gpu]
Local drafts and caches stay outside the repository. Metric camera is shared
with base-stage.mjs. No level asset or third-party image is used.
"""
import bpy as B, bmesh, math, random, sys, os
from math import sin,cos,pi,sqrt
from mathutils import Vector as V, Euler, Matrix
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import devcache
B.ops.wm.read_factory_settings(use_empty=True)
devcache.blender(B)
cache=devcache.ROOT/'base-operator'
cache.mkdir(exist_ok=True,parents=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
final='final' in args
preview='preview' in args
dest=Path(__file__).resolve().parents[1]/'public/assets/base-hangar.jpg' if final else cache/('hangar-preview.jpg' if 'gpu' in args else 'hangar-cpu.jpg')
rnd=random.Random(1271)
uni=rnd.uniform
sc=B.context.scene
sc.render.engine='CYCLES'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.69
sc.cycles.samples=96 if final else 16 if preview else 6
sc.cycles.max_bounces=6 if final else 3
sc.cycles.diffuse_bounces=3 if final else 2
sc.cycles.glossy_bounces=3 if final else 2
sc.cycles.volume_bounces=1
sc.cycles.transparent_max_bounces=2
sc.cycles.use_denoising=True
sc.cycles.sample_clamp_indirect=4
sc.cycles.use_adaptive_sampling=True
sc.cycles.adaptive_threshold=.021 if final else .08
sc.cycles.adaptive_min_samples=16 if final else 3
sc.render.resolution_x,sc.render.resolution_y=(3240,1350) if final else (1728,720) if preview else (1152,480)
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=94 if final else 89
sc.render.filepath=str(dest)
if 'gpu' in args:
 prefs=B.context.preferences.addons['cycles'].preferences
 prefs.compute_device_type='OPTIX'
 prefs.refresh_devices()
 for device in prefs.devices:
  print('Device',device.name,device.type)
  device.use=device.type=='OPTIX'
 if any(d.use for d in prefs.devices):
  sc.cycles.device='GPU'
  sc.cycles.denoiser='OPENIMAGEDENOISE'

def object_(data,p,name='Field equipment'):
 ob=B.data.objects.new(name,data)
 sc.collection.objects.link(ob)
 ob.location=p
 return ob
def vector(value):return tuple(value)
def color(code):
 return tuple((int(code[j:j+2],16)/255)**2.2 for j in range(0,6,2))+(1,)
def point_to(o,d,axis='-Z',up='Y'):
 o.rotation_euler=V(d).to_track_quat(axis,up).to_euler()
def area(p,target,power,tint,w,h=None):
 lamp=B.data.lights.new('Strip','AREA')
 lamp.energy=power;lamp.color=color(tint)[:3]
 lamp.shape='RECTANGLE' if h else 'DISK'
 lamp.size=w
 if h:lamp.size_y=h
 o=object_(lamp,p,'Photometric')
 point_to(o,V(target)-V(p))
 return o
sc.world=B.data.worlds.new('Cloudy')
sc.world.use_nodes=True
world=sc.world.node_tree.nodes['Background']
world.inputs[0].default_value=color('adc9e0')
world.inputs[1].default_value=.87
cam=B.data.cameras.new('Bay plate')
cam.sensor_fit='VERTICAL'
cam.sensor_height=24
cam.lens=24*4/2.25
cam.dof.use_dof=True
cam.dof.focus_distance=4.18
cam.dof.aperture_fstop=1.52
cam.dof.aperture_blades=8
sc.camera=object_(cam,(0,-4,.91),'Station')
point_to(sc.camera,(0,1,0))
anchor=object_(None,(0,0,0),'Surface scale')
def node(tree,node_type,**items):
 n=tree.nodes.new(node_type)
 for k,v in items.items():
  if isinstance(v,B.types.NodeSocket):tree.links.new(v,n.inputs[k])
  else:n.inputs[k].default_value=v
 return n
def mathnode(tree,op,a,b):
 n=tree.nodes.new('ShaderNodeMath')
 n.operation=op
 for i,v in enumerate([a,b]):
  if isinstance(v,B.types.NodeSocket):tree.links.new(v,n.inputs[i])
  else:n.inputs[i].default_value=v
 return n.outputs[0]
def ramp(tree,f,values):
 n=node(tree,'ShaderNodeValToRGB',Fac=f)
 r=n.color_ramp
 while len(r.elements)>1:r.elements.remove(r.elements[-1])
 for i,(pos,col) in enumerate(values):
  el=r.elements.new(pos) if i else r.elements[0]
  el.position=pos
  el.color=col if isinstance(col,tuple) else (col,col,col,1)
 return n.outputs[0]
def base(name):
 m=B.data.materials.new(name)
 m.use_nodes=True
 t=m.node_tree;t.nodes.clear()
 out=t.nodes.new('ShaderNodeOutputMaterial')
 return m,t,out
def paint(name,c,metal=.1,r=.54,weather=.34,concrete=False,floor=False):
 m,t,out=base(name)
 n=node(t,'ShaderNodeBsdfPrincipled',Metallic=metal,Roughness=r)
 t.links.new(n.outputs[0],out.inputs['Surface'])
 coord=t.nodes.new('ShaderNodeTexCoord');coord.object=anchor
 uv=coord.outputs['Object']
 detail=node(t,'ShaderNodeTexNoise',Vector=uv,Scale=53 if concrete else 109,Detail=3.2,Roughness=.67).outputs[0]
 if concrete and not floor:
  scale=t.nodes.new('ShaderNodeVectorMath');scale.operation='MULTIPLY'
  scale.inputs[1].default_value=(1.6,1.6,.14);t.links.new(uv,scale.inputs[0]);uv=scale.outputs[0]
 streak=node(t,'ShaderNodeTexNoise',Vector=uv,Scale=1.76 if concrete else 5.8,Detail=5,Roughness=.72).outputs[0]
 mix=mathnode(t,'ADD',mathnode(t,'MULTIPLY',streak,.64),mathnode(t,'MULTIPLY',detail,.36))
 col=color(c)
 def mult(f):return tuple(v*f for v in col[:3])+(1,)
 pigment=ramp(t,mix,[(.29,mult(.13)),(.43,mult(1-weather)),(.57,mult(1+weather)),(.75,mult(1+weather*2))])
 t.links.new(pigment,n.inputs['Base Color'])
 if floor:
  pools=node(t,'ShaderNodeTexNoise',Vector=uv,Scale=.68,Detail=8,Roughness=.65).outputs[0]
  wet=mathnode(t,'ADD',mathnode(t,'MULTIPLY',pools,.82),mathnode(t,'MULTIPLY',detail,.18))
  gloss=ramp(t,wet,[(.38,.58),(.48,.37),(.55,.238),(.66,.133)])
  n.inputs['IOR'].default_value=1.56
  t.links.new(gloss,n.inputs['Roughness'])
  bump=node(t,'ShaderNodeBump',Strength=.46,Height=mix,Distance=.003)
 else:
  bump=node(t,'ShaderNodeBump',Strength=.43 if concrete else .25,Height=mix,Distance=.008 if concrete else .002)
 t.links.new(bump.outputs[0],n.inputs['Normal'])
 return m
def luminous(c,strength):
 m,t,out=base(c)
 n=node(t,'ShaderNodeEmission',Color=color(c),Strength=strength)
 t.links.new(n.outputs[0],out.inputs['Surface'])
 return m
def fog(c,density):
 m,t,out=base(c)
 scatter=node(t,'ShaderNodeVolumeScatter',Color=color(c),Density=density,Anisotropy=.46)
 t.links.new(scatter.outputs[0],out.inputs['Volume'])
 return m

concrete=paint('Weathered cement','666e72',.015,.72,.7,True)
floor=paint('Damp screed','4b5258',.015,.36,.69,True,True)
dark=paint('Parkerized steel','22292e',.63,.47)
metal=paint('Blue gunmetal','414b4e',.64,.34)
alum=paint('Powdercoat','78818a',.76,.3)
olive=paint('Forest olive','4b4f3e',.28,.58)
sage=paint('Sage webbing','686a57',.011,.69)
canvas=paint('Waxed duck cloth','484b3c',.03,.81,.59)
brown=paint('Oxide','72482c',.44,.49,.64)
oxblood=paint('Weathered vermilion','8e321d',.41,.39,.58)
black=paint('Rubber','11161b',.02,.52)
ocean=paint('Deep blue','1c3846',.33,.49,.3,True)
yellow=paint('Gantry yellow','d99521',.31,.41,.63)
cream=paint('Safety cream','b3b5ab',.06,.58,.48,True)
line=paint('Floor striping','ba751a',.09,.35,.8,True,True)
ivory=paint('Deck enamel','92958c',.06,.38,.74,True,True)
fluor=luminous('a5d9ff',13)
lamp=luminous('ffad4d',23)
red=luminous('ff300a',4.9)
clear=luminous('cee6f9',3.9)

# Data-block instancing. A real radius is cut into edges once per stock profile.
cachemesh={}
def mesh(name,v,f,m):
 d=B.data.meshes.new(name)
 d.from_pydata(v,[],f);d.update();d.materials.append(m)
 return d
def box(m,p,d,r=.007,rot=None):
 key=(m,*d,r)
 if key not in cachemesh:
  bm=bmesh.new()
  bmesh.ops.create_cube(bm,size=1)
  bmesh.ops.scale(bm,vec=V(d),verts=bm.verts)
  if r>0:
   bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(r,min(d)*.42),segments=3 if r>.023 else 2,profile=.5,affect='EDGES',clamp_overlap=True)
  bm.normal_update()
  data=B.data.meshes.new(m.name)
  bm.to_mesh(data);bm.free()
  data.materials.append(m)
  cachemesh[key]=data
 ob=object_(cachemesh[key],p)
 if rot:ob.rotation_euler=rot
 return ob
def cylinder(m,a,b,r,n=20):
 delta=V(b)-V(a);h=delta.length
 key=(m,'tube',round(h,4),r,n)
 if key not in cachemesh:
  bm=bmesh.new()
  bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=n,radius1=r,radius2=r,depth=h)
  bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_length()<r*.8 and abs(e.verts[0].co.z-e.verts[1].co.z)<.0001],offset=min(.0025,h*.17,r*.13),segments=2,affect='EDGES')
  bm.normal_update()
  data=B.data.meshes.new(m.name)
  bm.to_mesh(data);bm.free()
  data.materials.append(m);cachemesh[key]=data
 ob=object_(cachemesh[key],(V(a)+V(b))*.5)
 point_to(ob,delta,'Z','Y')
 return ob
def wire(m,path,r):
 c=B.data.curves.new('Loom','CURVE')
 c.dimensions='3D';c.resolution_u=4;c.bevel_depth=r;c.bevel_resolution=2;c.use_fill_caps=True
 spline=c.splines.new('BEZIER')
 spline.bezier_points.add(len(path)-1)
 for p,v in zip(spline.bezier_points,path):
  p.co=v;p.handle_left_type=p.handle_right_type='AUTO'
 ob=object_(c,(0,0,0));ob.data.materials.append(m)
 return ob
def panel(m,points):
 return object_(mesh('Sheet',points,[tuple(range(len(points)))],m),(0,0,0))
def beam(m,a,b,width,depth=None):
 d=V(b)-V(a)
 ob=box(m,(V(a)+V(b))*.5,(width,depth or width,d.length))
 point_to(ob,d,'Z','Y')
 return ob
def stripe(m,x1,y1,x2,y2,w,z=.00041):
 delta=V((x2-x1,y2-y1,0));t=delta.normalized();b=V((-t.y,t.x,0))*w*.5
 v=V((x1,y1,z));u=v+delta
 panel(m,[v+b,v-b,u-b,u+b])

# Factory conversion. The floor is panel-cast, expansion joints stay dark even
# where bright portal light grazes the oil film.
box(black,(0,4,-.11),(31,24,.18))
for ix in range(-4,5):
 for iy in range(-2,7):
  box(floor,(ix*3,iy*2.85,-.058),(2.994,2.844,.116),.007)
# Worn direction arcs and split parking bays. The empty centre takes the actor.
for side in [-1,1]:
 x=side*1.48
 stripe(line,x,-3,x,6.1,.081)
 stripe(ivory,x+side*.095,-3,x+side*.095,6.1,.021)
 stripe(line,x,6.1,x+side*4.7,6.1,.081)
 for j in range(24):
  y=j*.42-2.54
  stripe(line,x+.15*side,y,x+side*.54,y+.33,.089)
 for j in range(4):
  y=-2.8+j*2.1
  stripe(ivory,x+side*.68,y,x+side*4.5,y,.053)
 for j in range(6):
  a0=j*.35+(pi if side<0 else 0)-.87
  for k in range(5):
   a=a0+k*.061
   stripe(ivory,.16+1.16*cos(a),1.16*sin(a),.16+1.16*cos(a+.061),1.16*sin(a+.061),.061)
 for s in [-1,1]:
  stripe(ivory,.16+side*.89,s*.21,.16+side*.89,s*.43,.036)
 for j in range(4):
  x=side*(2.42+.49*j)
  box(metal,(x,4.285,.001),(.486,.22,.007),.003)
  for k in range(11):box(black,(x-.205+.041*k,4.285,.006),(.023,.184,.002),0)
# Side walls and cladding.
for s in [-1,1]:
 x=s*9
 box(concrete,(x,3,3.25),(.44,23,6.5))
 for j in range(14):
  y=10.15-j*1.33
  box(ocean,(s*8.77,y,1.18),(.05,1.315,2.39))
  for k in range(8):
   box(metal,(s*8.73,y-.63+k*.166,3.34),(.037,.077,1.82))
  box(yellow,(s*8.705,y,.92),(.018,1.318,.093))
box(concrete,(0,4.4,6.85),(18.2,22,.34))
box(concrete,(-6.7,9.42,3.25),(4.6,.45,6.5))
box(concrete,(5.01,9.42,3.25),(8.42,.45,6.5))
box(concrete,(-1.8,9.42,5.74),(5.2,.45,2.43))
# Sliding insulated sectional door, retracted above a cold service courtyard.
for i in range(14):
 box(metal,(-1.8,9.17,4.92-i*.097),(5.35,.142,.094),.01)
 box(alum,(-1.8,9.09,4.884-i*.097),(5.3,.02,.016),.003)
box(yellow,(-1.8,9.11,3.552),(5.24,.18,.085))
for x in [-4.5,.88]:
 box(metal,(x,9.095,2.42),(.29,.47,4.84),.035)
 box(alum,(x,8.84,2.36),(.116,.084,4.72))
 for j in range(7):
  box(yellow if j%2==0 else black,(x,8.792,.12+j*.237),(.176,.04,.245))
box(floor,(-1,19,-.138),(42,18.1,.25))
# Silhouetted vessel under pressure, long pipe bridge and tower beyond the portal.
for x,y,w,h in [(-5,26,1,8),(-7.42,28,1.54,6.21),(-2.45,31,.64,12),(1.14,39,.84,15.6)]:
 cylinder(metal,(x,y,0),(x,y,h),w,40)
 for z in range(1,int(h)):
  cylinder(olive,(x,y,z),(x,y,z+.075),w+.043,44)
 for k in [-1,1]:
  cylinder(alum,(x+k*.22,y-w-.084,.1),(x+k*.22,y-w-.084,h),.029)
 for z in range(1,int(h*3)):
  cylinder(alum,(x-.224,y-w-.084,z/3),(x+.224,y-w-.084,z/3),.029)
for z in [1.9,2.5]:
 cylinder(metal,(-13,16,z),(3.9,16,z),.187)
 for k in range(-9,4):cylinder(metal,(k,16,z),(k+.116,16,z),.234)
for x in [-7.7,-2,.42]:
 for z in [2.72,.02]:
  box(dark,(x,16,z),(.65,.74,.116))
 box(dark,(x,16,1.36),(.21,.33,2.71))
for x in [-5.97,-.1,.35]:
 box(dark,(x,11.9,.39),(.96,1.11,.78))
 cylinder(alum,(x,11.9,0),(x,11.9,5),.067)
# Working inspection platform above the yard piping. A safety railing
# catches the cold sky through the open service door.
box(dark,(-5.27,16.342,2.973),(5.91,1.537,.176))
for z in (3.576,4.129):
 cylinder(yellow,(-8.236,15.62,z),(-2.297,15.62,z),.032,12)
for k in range(7):
 x=-8.201+.981*k
 cylinder(yellow,(x,15.62,2.998),(x,15.62,4.14),.034,12)
 beam(metal,(x,15.64,2.9),(x+.423,16.3,2.372),.076,.069)
for x in (-5.714,-4.885):
 cylinder(alum,(x,15.39,.002),(x,15.39,4.17),.034,12)
 for z in (.31,1.947,2.91):beam(metal,(x,15.385,z),(x,15.786,z),.053,.054)
for k in range(13):
 z=.217+k*.315
 cylinder(alum,(-5.71,15.39,z),(-4.892,15.39,z),.025,12)
box(dark,(-3.268,15.493,3.469),(.219,.26,.681))
cylinder(metal,(-3.268,15.49,3.796),(-3.268,15.49,3.875),.131,20)
cylinder(lamp,(-3.268,15.49,3.874),(-3.268,15.49,4.036),.091,20)
cylinder(metal,(-3.268,15.49,4.036),(-3.268,15.49,4.056),.112,20)
# Inset back wall, insulated green-grey blast panels.
for k in range(13):
 x=1.42+k*.59
 box(ocean,(x,9.115,1.27),(.588,.18,2.53),.005)
 for z in [.22,1.28,2.25]:
  for a in [-.221,.221]:cylinder(alum,(x+a,9.01,z),(x+a,9.018,z),.018,8)
 box(yellow,(x,9.012,.856),(.59,.029,.139))
for k in range(63):
 x=1.21+k*.124
 box(metal if k%4 else dark,(x,9.155,4.22),(.073,.151,3.22),.016)
for x in [1.5,3.9,6.34]:
 for j in range(4):
  for v in range(3):
   box(clear if (j*7+v+int(x))%5 else fluor,(x+.29+j*.53,9.04,3.4+.455*v),(.484,.07,.407))
 box(dark,(x+1.08,8.94,3.146),(2.45,.19,.094))
# Painted bay number with breaks in the stencil at web supports.
def bay_number(x,y,z,scale):
 def paint_stroke(vertices):
  panel(cream,[(x+u*scale,y,z+v*scale) for u,v in vertices])
 for k in [-1,1]:
  c=-.377
  outline=[(.276,.038),(.276,.38),(.16,.5),(.024,.5),(.024,.323),(.088,.323),(.102,.3),(.102,.038)]
  paint_stroke([(c+k*u,v) for u,v in outline])
  paint_stroke([(c+k*u,-v) for u,v in outline])
 paint_stroke([(.005,.5),(.616,.5),(.616,.321),(.005,.321)])
 paint_stroke([(.413,.283),(.611,.283),(.284,-.5),(.079,-.5)])
box(concrete,(3.67,8.74,1.77),(2.89,.57,3.54),.025)
box(ocean,(3.67,8.424,2.064),(2.613,.097,2.856),.02)
box(yellow,(3.67,8.371,1.017),(2.598,.026,.103))
bay_number(3.73,8.372,2.26,1.64)
for side in [-1,1]:
 x=3.67+1.367*side
 box(metal,(x,8.38,1.815),(.09,.094,3.63))
 for z in range(9):cylinder(alum,(x,8.327,.2+z*.4),(x,8.341,.2+z*.4),.026,8)
# Ceiling structure and I-beams. Behind the first two trusses the bulkheads
# and adjacent depot remain visible through the haze.
def column(x,y,h=6.6):
 box(dark,(x,y,.39),(.618,.677,.78),.039)
 box(concrete,(x,y,.093),(.744,.799,.186),.029)
 box(alum,(x,y,.769),(.626,.68,.061))
 box(metal,(x,y,h*.5),(.086,.401,h))
 for s in [-1,1]:
  box(metal,(x,y+s*.196,h*.5),(.426,.061,h))
 for i in range(14):
  for j in [-1,1]:
   cylinder(dark,(x+.15*j,y-.251,.85+i*.353),(x+.15*j,y-.213,.85+i*.353),.024,8)
 box(black,(x,y-.24,1.48),(.332,.035,1.21))
 for k in range(5):
  box(yellow,(x,y-.261,1.01+k*.23),(.347,.012,.114),.003,(0,-.26,0))
 box(dark,(x,y-.249,3.19),(.317,.08,.47))
 for j in range(3):
  box(alum,(x,y-.29,3.06+j*.13),(.24,.022,.031))
for y in (-2.07,2.86,7.75):
 for s in [-1,1]:
  x=5.36*s
  column(x,y)
  beam(metal,(x,y,2.68),(s*3.1,y,4.381),.235,.19)
  beam(yellow,(x,y-.11,2.68),(s*3.1,y-.11,4.381),.11,.052)
 box(metal,(0,y,4.64),(17.6,.134,.645))
 for z in [4.334,4.94]:box(dark,(0,y,z),(17.6,.39,.055))
 for k in range(25):
  x=k*.695-8.34
  beam(dark,(x-.28,y-.12,4.355),(x+.28,y-.12,4.894),.083)
# Overhead hoist on rails.
for s in [-1,1]:
 x=3.84*s
 box(yellow,(x,2,4.164),(.176,14,.473))
 for z in [3.947,4.38]:box(metal,(x,2,z),(.444,14,.049))
for y in (6.26,6.96):
 box(yellow,(0,y,3.863),(8.296,.207,.523),.029)
 for z in (3.64,4.094):box(dark,(0,y,z),(8.44,.32,.062))
 for j in range(16):
  x=j*.517-3.88
  box(brown,(x,y-.109,3.865),(.023,.037,.409))
  cylinder(metal,(x,y-.15,3.958),(x,y-.11,3.958),.029,8)
for x in [-3.64,.76]:
 box(metal,(x,6.56,3.636),(.813,1.367,.364),.032)
 cylinder(dark,(x,6.19,3.428),(x,6.83,3.428),.212)
 for k in [-1,1]:
  cylinder(black,(x+k*.093,6.18,3.44),(x+k*.047,6.18,2.859),.017)
 box(yellow,(x,6.18,2.831),(.201,.163,.164),.022)
 wire(dark,[(x,6.18,2.79),(x-.06,6.18,2.72),(x-.04,6.18,2.62),(x+.07,6.18,2.628),(x+.069,6.18,2.674)],.032)
# Suspended work lights, cable saddles and a pressure manifold.
def fixture(p,w,hot,power):
 x,y,z=p
 box(dark,(x,y,z),(w+.181,.213,.143),.026)
 box(alum,(x,y-.069,z-.042),(w+.099,.151,.096),.014)
 box(lamp if hot else fluor,(x,y-.152,z-.059),(w,.034,.061),.015)
 box(lamp if hot else fluor,(x,y,z-.104),(w,.171,.024),.009)
 for k in [-1,1]:box(black,(x+w*.461*k,y-.042,z-.018),(.03,.224,.144))
 if power:area((x,y-.16,z-.14),(x,y-.28,.1),power,'ffaf5a' if hot else 'aad7ff',w,.216)
fixture((3.61,8.16,3.498),1.669,True,108)
fixture((-2.205,6.108,3.587),1.55,False,85)
fixture((2.52,6.108,3.587),1.55,False,80)
for s in [-1,1]:
 for j in range(3):
  x=5.7*s;y=3.06+j*2.46
  fixture((x,y,2.37),1.86,True,152)
  for k in [-1,1]:cylinder(metal,(x+.633*k,y,2.44),(x+.633*k,y,4.61),.018)
 for j in range(5):
  x=(5.57+.223*j)*s
  cylinder(brown if j==0 else metal,(x,-1,3.49),(x,8.74,3.49),.104)
  cylinder(brown if j==0 else metal,(x,8.74,3.49),(x,8.74,.12),.104)
  for k in range(8):
   cylinder(dark,(x,.85+k,3.49),(x,.95+k,3.49),.128)
 for k in range(7):
  a=.17*k
  sag=.36 if s<0 else .182
  wire(black,[(1.14*s,6.31,3.9),(2.89*s,6.27-a*.337,3.34-a*sag),(4.58*s,6.16-a*.23,3.66+a*.107),(5.43*s,7.62,3.06-a*.18)],.012+k*.0012)

# Rotomoulded transit chests, forklift pallets, field repair benches and cable.
def chest(x,y,z,side=1,shade=olive,w=1.15,d=.63,h=.484):
 box(black,(x,y,z+.057),(w-.099,d-.126,.124),.028)
 box(shade,(x,y,z+.486*h),(w-.034,d-.028,.73*h),.047)
 box(black,(x,y,z+.843*h),(w,d,.033),.009)
 box(shade,(x,y,z+.93*h),(w+.009,d+.006,.139*h),.019)
 for a in [-1,1]:
  for j in [-1,1]:
   box(dark,(x+a*(w*.5-.067),y+j*(d*.5-.052),z+h*.481),(.126,.114,.782*h),.019)
   box(metal,(x+a*(w*.5-.067),y+j*(d*.5-.052),z+h*.938),(.14,.113,.141*h),.014)
  body=x+a*w*.234
  box(metal,(body,y-.5*d,z+.733*h),(.095,.042,.152),.015)
  box(alum,(body,y-.5*d-.024,z+.734*h),(.061,.025,.101))
  box(dark,(body,y-.5*d-.035,z+.735*h),(.029,.01,.039))
  for j in range(2):
   box(shade,(x+a*w*(.175-.056*j),y-.493*d,z+.445*h),(.038,.046,.529*h),.016)
  box(dark,(x+a*w*.341,y,z+.499*h),(.043,d+.048,h*.984),.013)
  box(metal,(x+a*w*.343,y-.517*d,z+.701*h),(.07,.032,.123))
 box(dark,(x,y-.489*d,z+h*.586),(.253,.022,.116),.012)
 box(black,(x,y-.493*d,z+h*.59),(.208,.018,.086))
 wire(metal,[(x-.109,y-.522*d,z+.633*h),(x-.091,y-.571*d,z+.543*h),(x+.091,y-.571*d,z+.543*h),(x+.109,y-.522*d,z+.633*h)],.013)
 for j in range(7):box(shade,(x+(j-3)*w*.114,y,z+h),(.044,d*.7,.039))
 if side>0:
  box(cream,(x,y-.499*d,z+h*.322),(.158,.012,.061))
  for i in range(13):
   box(black,(x-.062+.01*i,y-.499*d-.0067,z+h*.322),(.002*(1+i%3),.003,.042))
def pallet(x,y):
 for j in [-1,0,1]:
  box(brown,(x+j*.65,y,.069),(.095,1.26,.136),.008)
  box(brown,(x,y+j*.524,.019),(1.468,.146,.038))
 for j in range(7):box(brown,(x,y+j*.184-.553,.157),(1.49,.167,.047))
def shroud(x,y,z,w,d,h):
 # Hand-shaped tarpaulin, pulled down around the rim, tied at its lower edge.
 n=96;layers=33
 v=[];f=[]
 for j in range(layers):
  t=j/(layers-1)
  cap=min(t/.338,1)
  drop=max((t-.338)/.662,0)
  for k in range(n):
   a=k*2*pi/n
   t1=cos(a);t2=sin(a)
   pleat=sin(31*a+1.7*drop+.62*sin(14*a+.74*drop))
   pleat+=.34*sin(71*a+drop*3.2)+.5*sin(12*a-.45*drop)
   r=cap*(1+.035*pleat*(drop+.1)+.07*drop)
   corner=lambda u:math.copysign(abs(u)**.357,u)
   v.append((x+r*corner(t1)*w*.5,y+r*corner(t2)*d*.5,z+h*(1-drop)+.036*math.sin(a*5)*t+.101*drop*sin(3.7*a+.742)+.009*pleat*t+.013*sin(t*51+a*14)))
   if j:
    idx=(j-1)*n+k;b=(j-1)*n+(k+1)%n
    f.append((idx,idx+n,b+n,b))
 cloth=mesh('Tied canvas',v,f,canvas)
 for face in cloth.polygons:face.use_smooth=True
 object_(cloth,(0,0,0))
 wire(olive,v[-n:]+[v[-n]],.012)
 wire(sage,v[-6*n:-5*n]+[v[-6*n]],.019)
for s in [-1,1]:
 for row in range(3):
  x=s*(4.69-.08*row)
  y=3.841+1.8*row
  pallet(x,y)
  for j in [-1,1]:
   count=rnd.choice([1,2,3])
   for k in range(count):
    chest(x+uni(-.068,.068),y+j*.32,.185+k*.507,s,olive if s<0 else metal)
 for k in range(6):
  x=s*6.613
  y=1.44+k*1.156
  box(metal,(x,y,.064),(.72,1.07,.127))
  box(dark,(x,y,1.66),(.67,1.016,3.04))
  for j in range(8):
   box(ocean,(x-s*.334,y,.354+j*.367),(.053,1.007,.337))
   box(alum,(x-s*.36,y,.41+j*.367),(.032,.189,.05))
   for h in (-1,1):box(metal,(x-s*.403,y+h*.247,.35+j*.367),(.026,.111,.024))
 for y in [-1.37,.88,2.25]:
  x=4.63*s
  chest(x,y,.005,-1,metal)
  chest(x+.052,y,.513,-1,olive)
  shroud(x,y,.315,1.23,.699,.75)
chest(-2.772,1.863,.005,1,metal,1.344,.816,.512)
chest(-2.846,1.851,.541,-1,olive,1.213,.761,.45)
chest(-2.038,1.176,.005,1,olive,.904,.492,.372)
chest(3.467,1.613,.005,-1,metal,1.345,.646,.651)
shroud(3.46,1.61,.159,1.414,.72,.572)
# Service leads travel along the floor without crossing the central aisle.
for side in [-1,1]:
 for i in range(3 if side<0 else 2):
  delta=.559 if side>0 else -.151
  wire(black,[(side*(x+.091*i),y-.137*i+delta,.022) for x,y in [(5.96,2.14),(4.19,1.45),(3.679,.43),(2.246,.097),(1.89,-.34),(2.062,-.747),(3.286,-.86)]],.022)
 for j in range(5 if side<0 else 4):
  x=-2.261 if side<0 else 2.582
  y=(3.194 if side<0 else 2.705)+j*.014
  wire(black,[(x+(.382+.016*sin(i))*cos(i*.4),y+.348*sin(i*.4),.014+.027*j) for i in range(17)],.014)
# Two chained pressure bottles, regulatory colour at the shoulder, brass
# shutoff valves, a pressure gauge and a hanging bleed hose on the trolley.
box(dark,(2.539,5.163,.088),(.85,.537,.148),.034)
for x in (2.228,2.848):
 cylinder(black,(x,4.929,.108),(x,5.126,.108),.108,24)
 cylinder(alum,(x,4.921,.108),(x,4.971,.108),.053,12)
 beam(metal,(x,5.31,.116),(x,5.36,1.269),.044,.051)
beam(metal,(2.228,5.36,1.268),(2.848,5.36,1.268),.047,.051)
for j in (0,1):
 x=2.366+j*.334
 y=5.096
 h=1.021-.182*j
 enamel=oxblood if not j else ocean
 cylinder(enamel,(x,y,.159),(x,y,h),.146,32)
 for k in range(6):
  r=.146*cos(k*pi/14)
  cylinder(enamel,(x,y,h+.142*sin(k*pi/14)),(x,y,h+.142*sin((k+1)*pi/14)),r,30)
 cylinder(alum,(x,y,h+.126),(x,y,h+.173),.068)
 cylinder(yellow,(x,y,h+.168),(x,y,h+.259),.032)
 cylinder(dark,(x,y,h+.235),(x,y,h+.258),.076)
 cylinder(metal,(x,y-.089,h+.201),(x,y,h+.201),.041)
 cylinder(cream,(x,y-.094,h+.201),(x,y-.084,h+.201),.035)
 cylinder(black,(x,y,.166),(x,y,.224),.159)
 cylinder(cream,(x,y,h-.135),(x,y,h-.066),.148)
 cylinder(enamel,(x,y,h-.128),(x,y,h-.115),.149)
 wire(black,[(x,y,h+.2),(x+.124,y-.136,h+.23),(x+.178,y-.164,.801),(x+.046,y-.194,.531),(x-.077,y-.19,.646)],.013)
for z in (.343,.689):
 wire(sage,[(2.226,5.301,z),(2.182,5.009,z),(2.298,4.94,z),(2.781,4.94,z),(2.866,5.021,z),(2.851,5.341,z)],.018)
 box(alum,(2.382,4.921,z),(.067,.027,.058),.007)
for x in [-3.9,.13]:
 for j in range(3):
  p=x-.24+j*.27
  cylinder(black,(p,8.13,.008),(p,8.13,.11),.134)
  cylinder(yellow,(p,8.13,.033),(p,8.13,1.031),.098)
  for k in range(3):cylinder(dark,(p,8.13,.416+.209*k),(p,8.13,.503+.209*k),.099)
  cylinder(alum,(p,8.13,1.03),(p,8.13,1.053),.097)
# Ambient bay haze and the cold portal. A warm edge light from the workshop
# side catches small latches and pulls a reflection along the wet left lane.
box(fog('bccde1',.012),(0,12,6),(25,45,18),0)
area((-1.78,10.36,2.64),(.123,0,1.13),571,'bcdeff',5,3)
area((5.611,7.83,4.199),(1.479,2.153,.761),480,'9ecbff',3.87,1.66)
area((-5.21,2.63,2.112),(-2.63,1.061,.13),210,'ffb263',2.3,1.8)
area((1.875,-2.35,3.521),(.44,-.039,.063),163,'a7c8dd',3.21,2.205)
area((-1.85,-1.38,3.234),(-.96,.021,.041),185,'f4d1a2',2.6,1.3)
# Restrained optical scatter from actual emissive fixtures.
sc.use_nodes=True
t=sc.node_tree;t.nodes.clear()
r=t.nodes.new('CompositorNodeRLayers')
glare=t.nodes.new('CompositorNodeGlare')
glare.glare_type='FOG_GLOW';glare.size=7 if final else 6
glare.threshold=1.27;glare.mix=-.51;glare.quality='HIGH'
t.links.new(r.outputs['Image'],glare.inputs['Image'])
composite=t.nodes.new('CompositorNodeComposite')
t.links.new(glare.outputs['Image'],composite.inputs['Image'])
print(len(sc.objects),'elements,',len(B.data.meshes),'mesh templates, output',dest)
B.ops.render.render(write_still=True)
