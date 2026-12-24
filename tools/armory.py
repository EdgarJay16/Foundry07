"""Blender 4.3. Model in metres, in game space. Export the mechanical subassemblies separately."""
import bpy,sys,math,random,os
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake import visibility
b=bpy
b.ops.wm.read_factory_settings(use_empty=True)
import devcache
devcache.blender(b)
out=Path(__file__).resolve().parents[1]/'public'/'assets'
if os.environ.get('F07_STAGE')=='1':
    out=Path(__file__).resolve().parents[1]/'review'/'armory'
    out.mkdir(exist_ok=True)
job=sys.argv[-1]
new_gun=job in ('w6','w7','w8','w9','w10','w11')
random.seed(70)
palette={'oxy':'92372a','carbon':'212429','grip':'12171a','alloy':'484d50','steel':'878785','brass':'c79450','paint':'85745d','sand':'b4a78d','tape':'635642','coat':'414939','cloth':'353b38','orange':'ff6b24','lens':'31565b','chalk':'eeeade','baffle':'111317'}
palette.update(walnut='925135',burnished='64574a',phosphate='334247')
mats={}
for key,value in palette.items():
    m=b.data.materials.new(key);m.use_nodes=True
    node=m.node_tree.nodes['Principled BSDF']
    lift=1.085 if job!='7' and key in ('phosphate','carbon','paint','alloy','burnished','steel','coat') else 1
    node.inputs['Base Color'].default_value=[lift*(int(value[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    node.inputs['Metallic'].default_value=.69 if key in ('steel','alloy','brass','carbon','paint','burnished','phosphate') else .06
    node.inputs['Roughness'].default_value=.26 if key in ('lens','steel') else .4 if key in ('burnished','walnut') else .55
    mats[key]=m
def pt(v):return Vector((v[0],-v[2],v[1]))
def finish(mat,r=0):
    o=b.context.object;o.data.materials.append(mats[mat])
    if r:
        bevel=o.modifiers.new('Milled fillet','BEVEL');bevel.width=r;bevel.segments=3;bevel.harden_normals=True
        # A fastener and a stock shoulder should not cost the same to round.
        if job!='7':bevel.segments=1 if r<=.00125 else 2 if r<.005 else 3
        norm=o.modifiers.new('Face weights','WEIGHTED_NORMAL');norm.keep_sharp=True
    return o
def box(mat,x,y,z,w,h,d,r=.002,tilt=0):
    b.ops.mesh.primitive_cube_add(size=1,location=pt((x,y,z)))
    o=b.context.object;o.dimensions=w,d,h
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler[0]=tilt
    return finish(mat,r)
def rod(mat,p,q,r,s=None,n=20,bevel=.001):
    v=pt(q)-pt(p)
    if job!='7' and n>8:n=min(n,10 if r<.004 else 14 if r<.01 else 20 if r<.021 else 32)
    b.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if s==None else s,depth=v.length,location=(pt(p)+pt(q))*.5)
    b.context.object.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    return finish(mat,bevel)
def oval(mat,x,y,z,w,h,d):
    b.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=pt((x,y,z)))
    o=finish(mat);o.scale=(w,d,h)
    for f in o.data.polygons:f.use_smooth=True
    return o
def ring(mat,x,y,z,r,t):
    arc=48 if job=='7' else 36 if r>.033 else 28 if r>.018 else 20
    section=8 if job=='7' or t>.004 else 6
    b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=arc,minor_segments=section,location=pt((x,y,z)),rotation=(pi/2,0,0))
    return finish(mat)
def join(name,origin=(0,0,0)):
    b.ops.object.select_all(action='DESELECT')
    for ob in b.context.scene.objects:
        if ob.type=='MESH' and not ob.name.startswith('F07'):
            ob.select_set(True);b.context.view_layer.objects.active=ob
    b.ops.object.convert(target='MESH')
    b.ops.object.join()
    o=b.context.object;o.name='F07_'+name
    b.context.scene.cursor.location=pt(origin);b.ops.object.origin_set(type='ORIGIN_CURSOR')
    b.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return o
def plate(mat,width,outline,r=1.7,x=0):
    # Rolled sheet or cast side silhouette. The outline is specified as (z,y)
    # in mm in the same coordinate frame as the magazine and hand constraints.
    n=len(outline)
    if sum(z*outline[(j+1)%n][1]-y*outline[(j+1)%n][0] for j,(z,y) in enumerate(outline))>0:
        outline=outline[::-1]
    vertices=[pt(((x+offset)*.001,y*.001,z*.001)) for offset in (-width/2,width/2) for z,y in outline]
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces+=[(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
    data=b.data.meshes.new('Profile')
    data.from_pydata(vertices,[],faces);data.update()
    obj=b.data.objects.new('Press',data);b.context.scene.collection.objects.link(obj)
    b.context.view_layer.objects.active=obj
    uv=data.uv_layers.new(name='Mill grain')
    for face in data.polygons:
        for j in face.loop_indices:
            p=vertices[data.loops[j].vertex_index]
            uv.data[j].uv=((p.y+.513*p.x)*3.71,(p.z+.793*p.x)*3.71)
    return finish(mat,r*.001)
def fastener(x,y,z,r=4,side=1):
    def p(d):return (side*(x+d)*.001,y*.001,z*.001)
    rod('alloy',p(-1),p(1.55),r*.001,n=16,bevel=.00045)
    rod('baffle',p(1.4),p(1.8),r*.00053,n=6,bevel=.00006)
def shroud(rifle,prism=False):
    # Revolve a closed aluminium wall around the scope axis. The aperture stays open.
    z0,z1,r=(-.151,.076,.046) if rifle else (-.054,.034,.043)
    if prism:z0,z1,r=-.106,.054,.045
    hole=.036 if rifle else .0358
    profile=[(z0,hole+.001),(z0,hole+.004),(z0+.003,r),(z0+.009,r),(z0+.011,r-.002),(z1-.011,r-.002),(z1-.009,r),(z1-.003,r),(z1,hole+.004),(z1,hole+.001),(z1-.002,hole),(z0+.002,hole)]
    n=60
    v=[pt((radius*cos(j*pi*2/n),.108+radius*sin(j*pi*2/n),z)) for z,radius in profile for j in range(n)]
    faces=[]
    for i in range(len(profile)):
        for j in range(n):
            a=i*n+j;k=i*n+(j+1)%n
            faces.append((a,k,(k+n)%len(v),(a+n)%len(v)))
    mesh=b.data.meshes.new('Anodized optical barrel')
    mesh.from_pydata(v,[],faces);mesh.update()
    ob=b.data.objects.new('Housing',mesh);b.context.scene.collection.objects.link(ob)
    mesh.materials.append(mats['carbon']);mesh.materials.append(mats['baffle'])
    uv=mesh.uv_layers.new(name='Machining')
    for p in mesh.polygons:
        row=p.index//n;u=(p.index%n)/n
        p.use_smooth=row not in (0,8)
        p.material_index=1 if row>8 else 0
        for k,j in enumerate(p.loop_indices):uv.data[j].uv=(u+(1/n if k in (1,2) else 0),profile[(row+int(k>=2))%len(profile)][0]*4)
    for z in [z1-.004,z1-.016,z0+.004]:
        ring('alloy',0,.108,z,r,.0012)
    for k in [-1,1]:
        for j in range(2):
            x=k*.024
            rod('steel',(x,.057,-.012-.051*j),(x,.069,-.012-.051*j),.004,n=8,bevel=.00035)
    # Non-emissive stadia and a recessed adjustment drum on the elevation turret.
    if rifle:
        rod('grip',(0,.18,0),(0,.184,0),.017,n=40)
        rod('alloy',(0,.184,0),(0,.185,0),.012,n=40)
        box('grip',0,.185,0,.002,.001,.016,.0003)
        for j in range(3):
            rod('grip',(-.068,.108,0),(-.076+.002*j,.108,0),.014-.003*j,n=28)
def furniture(rifle,c):
    # Separate forged lower, deep well with rolled lip, side catch and receiver pins.
    box(c,0,-.046,-.092,.065,.045,.106,.008,.086)
    box('carbon',0,-.064,-.093,.068,.015,.108,.005,.086)
    box('grip',0,-.070,-.093,.062,.009,.103,.003,.086)
    box('alloy',0,.004,.141,.079,.067,.018,.006)
    for side in (-1,1):
        def pin(x,y,z,r):
            rod('grip',(side*x,y,z),(side*(x+.0019),y,z),r,n=16,bevel=.00035)
            rod('steel',(side*(x+.0019),y,z),(side*(x+.0025),y,z),r*.68,n=16,bevel=.00015)
            rod('carbon',(side*(x+.0025),y,z),(side*(x+.0029),y,z),r*.38,n=6,bevel=.0001)
        box('alloy',side*.0357,-.032,-.079,.005,.017,.093,.002)
        box('carbon',side*.038,-.032,-.067,.005,.012,.059,.002)
        box('grip',side*.041,-.031,-.048,.006,.015,.022,.0024)
        for j in range(4):box('alloy',side*.044,-.031,-.042-.004*j,.001,.013,.002,.0003,.14)
        pin(.0395,-.031,-.088,.0055)
        box('grip',side*.037,.016,-.066,.004,.022,.118,.0018)
        box('alloy',side*.039,.017,-.082,.0016,.015,.072,.0006)
        for j in range(4):
            box('carbon',side*.0401,.017,-.104+.005*j,.001,.012,.002,.0004,.32)
        box('alloy',side*.037,-.02,.049,.005,.039,.051,.004)
        rod('grip',(side*.038,-.021,.051),(side*.046,-.021,.051),.0115,n=24)
        box('alloy',side*.046,-.016,.064,.008,.009,.038,.003,-.36)
        pin(.05,-.021,.051,.0067)
        for j in range(4):box('carbon',side*.0502,-.014+j*.001,.069+j*.003,.001,.008,.0014,.0004,-.31)
        rod('orange',(side*.046,-.026,.049),(side*.047,-.026,.049),.0016,n=12,bevel=.0002)
        pin(.0355,-.021,.119,.006)
        pin(.0355,-.013,-.018,.005)
        # Split barrel clamps and vent liners under the detachable hand stop.
        for z in (-.152,-.405):
            box('carbon',side*.033,.004,z,.007,.064,.021,.003)
            for y in (-.017,.025):pin(.0366,y,z,.004)
        box('grip',side*.032,-.016,-.285,.006,.015,.151,.003)
        for j in range(10):
            box(c,side*.0355,-.016,-.349+.014*j,.002,.012,.006,.0008,.36)
        box('carbon',side*.032,.047,-.043,.010,.026,.104,.002)
        for z in (-.073,-.011):pin(.037,.047,z,.0066)
    box('carbon',0,.041,.103,.045,.014,.037,.004)
    box('alloy',0,.043,.138,.065,.013,.014,.002)
    for j in range(7):
        box('grip',0,.041,.122-.005*j,.039,.016,.002,.0004)
    for j in (-1,1):box('steel',j*.027,.047,.142,.005,.004,.003,.0006)
def optic(rifle):
    box('carbon',0,.061,-.021,.049,.029,.123,.006)
    for j in range(2):
        box('steel',0,.061,.018-j*.08,.052,.012,.009)
        rod('grip',(-.027,.061,.018-j*.08),(-.031,.061,.018-j*.08),.009,n=8)
    shroud(rifle)
    if rifle:
        for z in [-.149,-.144,-.138,-.132,-.1,-.06,-.022,.018,.05,.054,.059,.065,.069,.073]:
            ring('carbon',0,.108,z,.043,.007)
        for z in [-.151,-.127,.047,.076]:ring('alloy',0,.108,z,.046,.003)
        for j in range(32):
            a=j*.19635;x,y=.044*cos(a),.108+.044*sin(a)
            rod('grip',(x,y,-.13),(x,y,.05),.0048,n=6,bevel=0)
        rod('alloy',(0,.15,0),(0,.181,0),.02,n=32)
        rod('carbon',(-.045,.108,0),(-.069,.108,0),.018,n=28)
        for j in range(18):
            a=j*.349
            box('steel',.02*sin(a),.176,.02*cos(a),.002,.006,.002,.0002)
    else:
        for z in [-.052,-.045,-.039,-.032,-.024,-.017,-.009,-.001,.007,.015,.023,.03]:
            ring('carbon',0,.108,z,.041,.005)
        ring('alloy',0,.108,.033,.043,.002)
        box('carbon',-.047,.107,-.015,.018,.035,.067,.006)
        box('brass',-.049,.108,.02,.009,.012,.003)
    # A captured retaining band with recessed fasteners instead of detached highlights.
    base=.076 if rifle else .033
    rad=.045 if rifle else .042
    ring('grip',0,.108,base,rad,.0029)
    ring('alloy',0,.108,base+.0012,rad-.0026,.00115)
    for j in range(6):
        a=j*pi/3+pi/6
        x,y=rad*cos(a),.108+rad*sin(a)
        rod('alloy',(x,y,base+.001),(x,y,base+.0033),.0018,n=12,bevel=.00018)
        rod('baffle',(x,y,base+.0031),(x,y,base+.00345),.00108,n=6,bevel=0)
    # Engraved index marks follow the ring tangent and sit flush with its surface.
    for j in range(-8,9):
        a=j*pi/36
        part=box('sand' if j%4==0 else 'alloy',rad*sin(a),.108+rad*cos(a),base+.00273,.00064,.00267 if j%4==0 else .00123,.00054,.00011)
        part.rotation_euler[1]=a
    if not rifle:
        # Knurled illumination cap, recessed hex slot and captive clamp screws.
        rod('carbon',(-.051,.108,-.011),(-.061,.108,-.011),.017,n=28)
        rod('alloy',(-.060,.108,-.011),(-.062,.108,-.011),.0146,n=32)
        rod('grip',(-.061,.108,-.011),(-.0627,.108,-.011),.0127,n=24)
        box('carbon',-.0628,.108,-.011,.0009,.0024,.017,.00035)
        for j in range(22):
            a=j*2*pi/22
            y,z=.108+.0169*cos(a),-.011+.0169*sin(a)
            rod('grip',(-.056,y,z),(-.060,y,z),.00129,n=6,bevel=.00015)
        for y in (.098,.117):
            rod('alloy',(-.039,y,.017),(-.039,y,.0208),.0025,n=12,bevel=.00027)
            rod('baffle',(-.039,y,.0205),(-.039,y,.021),.00136,n=6,bevel=0)

def field_parts():
    # Compact fixed-power sight. Truncated cast wings, captive base and a
    # recessed diopter ring with a clear bore at the camera's optical axis.
    shroud(False,True)
    plate('carbon',51,[(-104,48),(25,48),(25,64),(10,72),(-84,72),(-104,61)],2.3)
    for side in (-1,1):
        plate('paint',12,[(-88,65),(-84,97),(-72,134),(-24,133),(12,105),(5,71),(-37,61)],3,side*42)
        plate('carbon',3,[(-73,92),(-65,124),(-25,124),(-11,102),(-17,86),(-59,82)],1.1,side*48)
        for z in (-.075,-.006):
            fastener(26,58,z*1000,6,side)
        for z in (-64,-24):fastener(49,93,z,3.7,side)
    for z in (.027,.032,.037,.042,.047):
        ring('grip',0,.108,z,.044,.0028)
    ring('alloy',0,.108,.054,.042,.0025)
    ring('steel',0,.108,.055,.0375,.0011)
    ring('grip',0,.108,-.095,.044,.0034)
    for j in range(24):
        a=j*pi/12
        x,y=.046*cos(a),.108+.046*sin(a)
        rod('grip',(x,y,.026),(x,y,.048),.00174,n=6,bevel=.00035)
    rod('carbon',(0,.146,-.047),(0,.163,-.047),.016,n=24)
    rod('alloy',(0,.16,-.047),(0,.165,-.047),.015,n=20)
    box('grip',0,.165,-.047,.003,.0013,.02,.00034)
    rod('carbon',(-.048,.114,-.047),(-.058,.114,-.047),.016,n=22)
    rod('alloy',(-.057,.114,-.047),(-.061,.114,-.047),.014,n=18)
    box('grip',-.061,.114,-.047,.0012,.003,.016,.00036)
    for j in range(7):
        box('sand' if j==3 else 'alloy',-.0495,.118,-.036+.003*j,.001,.007 if j==3 else .004,.0011,.0002)
    join('Prism')
    # Open triangular foregrip. Leave the two cut-outs as negative space.
    plate('carbon',47,[(-320,-31),(-184,-31),(-191,-51),(-214,-56),(-301,-53),(-320,-59)],2.7)
    plate('grip',43,[(-314,-50),(-306,-46),(-216,-76),(-205,-82),(-207,-93),(-225,-94),(-307,-65)],4)
    plate('alloy',34,[(-222,-52),(-207,-50),(-220,-85),(-234,-78)],2)
    for side in (-1,1):
        for z in (-304,-204):fastener(23, -43,z,5.2,side)
    for j in range(9):
        box('carbon',0,-.069-.00276*j,-.293+.008*j,.045,.008,.004,.0011,.33)
    box('grip',0,-.066,-.315,.051,.038,.016,.004,.12)
    join('Angle')
    # Wrapped heel with seam, contrasting index tape and a flexible pull loop.
    box('grip',0,-.212,-.104,.057,.035,.094,.006,.115)
    box('tape',0,-.208,-.104,.059,.016,.096,.003,.115)
    box('orange',0,-.211,-.104,.0596,.0024,.0965,.0005,.115)
    for end in (-1,1):
        rod('grip',(0,-.222,-.106+end*.032),(0,-.248,-.106+end*.018),.008,n=14)
        oval('grip',0,-.248,-.106+end*.018,.008,.008,.008)
    rod('grip',(0,-.248,-.124),(0,-.248,-.088),.008,n=16)
    for side in (-1,1):
        for j in range(8):
            box('sand',side*.0295,-.2068-.00103*j,-.138+.009*j,.0009,.0013,.005,.0002,.115)
    join('Quick')
def hardware():
    for rifle in [False,True]:
        optic(rifle)
        join('Scope' if rifle else 'Reflex')
    # Threaded collars with two rows of radial ports. Origin at crown.
    vented_sleeve(-.074,.031,8,[(0,0),(8,4),(22,0),(28,4),(43,0),(92,0)])
    for depth in (.013,.004,-.009,-.049,-.069):
        ring('alloy',0,.008,depth,.031,.0013)
    rod('carbon',(0,.008,-.016),(0,.008,.018),.025,n=24)
    join('Brake')
    tube(0,.008,[(-.19,.03),(-.186,.034),(-.004,.034),(.019,.033),(.024,.029),(.024,.014),(-.19,.011)],'carbon',36)
    rod('grip',(0,.008,-.006),(0,.008,-.031),.036,n=40)
    for j in range(26):
        a=pi*j/13
        x,y=.036*cos(a),.008+.036*sin(a)
        rod('alloy',(x,y,-.01),(x,y,-.029),.0016,n=6,bevel=.0002)
    for d in (-.033,-.047,-.175,-.186):ring('alloy',0,.008,d,.034,.0012)
    rod('baffle',(0,.008,-.164),(0,.008,-.161),.012,n=20)
    join('Can')
    box('grip',0,-.246,-.109,.051,.055,.087,.005,.115)
    box('alloy',0,-.271,-.112,.057,.012,.093,.003,.115)
    for k in range(4):box('carbon',0,-.238-.007*k,-.11,.054,.003,.077,.001,.115)
    join('Extension')
    box('alloy',0,-.04,-.26,.055,.024,.103,.006)
    box('grip',0,-.075,-.251,.049,.085,.059,.012,-.21)
    for k in range(6):box('carbon',0,-.056-.01*k,-.26+.002*k,.051,.005,.059,.001,-.21)
    for u in (-1,1):
        rod('carbon',(u*.026,-.043,-.226),(u*.032,-.043,-.226),.006,n=8)
    join('Stop')
    field_parts()
def compact_receiver():
    # Closed rear trunnion and two telescoping stock rods with a ribbed shoulder pad.
    for side in (-1,1):
        rod('alloy',(side*.027,-.009,.076),(side*.027,-.009,.28),.007,n=16)
        rod('carbon',(side*.027,-.009,.07),(side*.027,-.009,.185),.011,n=16)
        for j in range(4):
            rod('grip',(side*.027,-.009,.126+.01*j),(side*.027,-.009,.132+.01*j),.012,n=16)
        box('carbon',side*.034,-.012,.149,.012,.059,.026,.004)
        rod('steel',(side*.038,-.011,.143),(side*.042,-.011,.143),.006,n=8)
    box('carbon',0,-.031,.28,.073,.111,.026,.007,-.085)
    for j in range(9):box('grip',0,.01-.011*j,.296-.00094*j,.071,.005,.006,.001)
    # Drawn barrel jacket, front band and annular sight guard.
    rod('grip',(0,.004,-.157),(0,.004,-.389),.038,n=36)
    for j in range(11):ring('carbon',0,.004,-.164-.017*j,.038,.0037)
    rod('alloy',(0,.004,-.343),(0,.004,-.412),.038,n=28)
    for side in (-1,1):
        for k in range(5):
            rod('baffle',(side*.034,.007,-.353-.012*k),(side*.039,.007,-.353-.012*k),.0048,n=10)
    rod('carbon',(0,.008,-.418),(0,.008,-.471),.029,n=32)
    for j in range(4):ring('steel',0,.008,-.444-.008*j,.029,.0012)

def marksman_receiver():
    # Split handguard extension with a pair of folded bipod legs.
    box('paint',0,.004,-.465,.071,.079,.116,.011)
    for j in range(8):box('alloy',0,.047,-.419-j*.0135,.037,.009,.008,.001)
    for side in (-1,1):
        for k in range(4):
            box('grip',side*.035,.009,-.433-.022*k,.006,.015,.016,.003)
        rod('carbon',(side*.041,-.036,-.49),(side*.054,-.045,-.608),.009,n=16)
        rod('grip',(side*.054,-.045,-.594),(side*.056,-.046,-.623),.015,n=12)
        rod('alloy',(side*.033,-.034,-.49),(side*.054,-.034,-.49),.013,n=12)
        rod('steel',(side*.054,-.034,-.49),(side*.056,-.034,-.49),.007,n=6)
        box('paint',side*.039,.019,.068,.01,.032,.124,.005)
        for k in range(3):
            box('grip',side*.044,.022,.087+.01*k,.003,.019,.005,.001,.21)
        box('tape',side*.039,.017,.199,.012,.03,.069,.003)
    rod('paint',(0,.004,-.5),(0,.004,-.537),.034,n=32)

def field_blade():
    # Visual profiles in the view model's grip frame. Each row carries the
    # cutting edge, burnished shoulder, dark inset, spine and return faces.
    rows=[(.064,-.031,.031,1),(.075,-.031,.031,1),(.087,-.03,.028,1),
          (.1,-.033,.029,1),(.13,-.033,.029,.99),(.192,-.032,.029,.94),
          (.232,-.031,.028,.91),(.264,-.029,.023,.81),(.287,-.024,.016,.69),
          (.308,-.018,.007,.54),(.327,-.011,-.003,.26),(.339,-.008,-.007,.055)]
    contour=[(0,0),(.09,.0022),(.31,.0058),(.41,.0058),(.45,.0042),
             (.64,.0042),(.68,.0058),(.9,.0058),(.975,.0038),(1,.0029)]
    contour=contour+[(1,-.0029),(.975,-.0038),(.9,-.0058),(.68,-.0058),(.64,-.0042),
                     (.45,-.0042),(.41,-.0058),(.31,-.0058),(.09,-.0022)]
    count=len(contour)
    verts=[pt((x*scale,y,z+(tip-z)*u)) for y,z,tip,scale in rows for u,x in contour]
    cells=[]
    for j in range(len(rows)-1):
        for k in range(count):
            a=j*count+k;d=j*count+(k+1)%count
            cells.append((a,a+count,d+count,d))
    cells.extend([tuple(range(count)),tuple((len(rows)-1)*count+k for k in reversed(range(count)))])
    geom=b.data.meshes.new('Ground finish')
    geom.from_pydata(verts,[],cells);geom.update()
    body=b.data.objects.new('Blade',geom);b.context.scene.collection.objects.link(body)
    for mat in ['alloy','steel','carbon','baffle','chalk']:geom.materials.append(mats[mat])
    uv=geom.uv_layers.new(name='Brush')
    for p in geom.polygons:
        edge=p.index%count
        p.material_index=1 if edge in [0,1,8,9,10,17,18] else 2 if edge in [4,14] else 0
        for i in p.loop_indices:
            v=geom.vertices[geom.loops[i].vertex_index].co
            uv.data[i].uv=(v.y*3.77+v.x*.47,v.z*1.43)
    # Two-piece guard, moulded black scales, brass lanyard ring and inset pins.
    box('carbon',0,.058,.001,.037,.015,.108,.006)
    box('alloy',0,.067,.001,.032,.006,.091,.002)
    box('grip',0,-.048,0,.034,.194,.049,.014)
    for sign in [-1,1]:
        box('coat',.015*sign,-.045,0,.014,.171,.044,.006)
        for j in range(13):
            y=-.122+j*.012
            if min(abs(y-v) for v in [-.111,-.036,.027])>.009:
                box('grip',sign*.022,y,0,.003,.005,.038,.0014,.28*sign)
        for j in [-.111,-.036,.027]:
            rod('alloy',(.021*sign,j,0),(.025*sign,j,0),.0067,n=12)
            rod('grip',(.025*sign,j,0),(.0258*sign,j,0),.0036,n=6,bevel=0)
    box('carbon',0,.042,0,.039,.027,.052,.005)
    box('orange',0,.045,0,.042,.004,.053,.0014)
    box('carbon',0,-.146,.001,.042,.021,.054,.008)
    rod('brass',(-.022,-.145,.008),(.022,-.145,.008),.0068,n=14)
    rod('baffle',(-.023,-.145,.008),(.023,-.145,.008),.0045,n=12)
    for j in range(7):
        box('steel',0,.104+j*.006,.0276,.0064,.0038,.0051,.001)

def new_magazine(i):
    # The transform pivot stays at the grip datum. Reload IK, quick pulls
    # and extended heels all travel with the same removable mesh.
    if i==7:
        plate('cloth',102,[(-154,-59),(-48,-59),(-40,-128),(-43,-209),(-61,-220),(-145,-220),(-164,-202),(-164,-95)],11)
        box('alloy',0,-.068,-.101,.106,.03,.123,.005)
        box('carbon',0,-.083,-.101,.108,.014,.126,.004)
        for z in (-.142,-.063):
            box('coat',0,-.149,z,.108,.139,.018,.006)
            box('grip',0,-.099,z,.112,.018,.023,.004)
            box('steel',0,-.1,z,.113,.004,.016,.001)
        for s in (-1,1):
            box('tape',s*.052,-.139,-.102,.003,.043,.05,.001)
            for k in range(6):
                box('sand',s*.0535,-.155,-.119+k*.0067,.001,.0014,.004,.0002)
        # Linked rounds curl out of a sleeve and into the feed tray.
        for j in range(8):
            a=(.5+j)*pi/15
            x=-.038-.042*cos(a);y=-.063+.067*sin(a)
            rod('brass',(x,y,-.065),(x,y,-.116),.0069,.0063,n=12,bevel=.0006)
            rod('brass',(x,y,-.116),(x,y,-.135),.0053,.0016,n=12,bevel=.0005)
            rod('steel',(x,y,-.065),(x,y,-.062),.0068,n=12,bevel=.0004)
            rod('carbon',(x,y,-.084),(x,y,-.101),.0081,n=12,bevel=.00045)
        box('coat',-.062,-.059,-.099,.049,.027,.094,.008)
    elif i==6:
        plate('alloy',48,[(-130,-40),(-58,-40),(-61,-133),(-67,-212),(-141,-218),(-138,-103)],4)
        for s in (-1,1):
            plate('carbon',3,[(-122,-68),(-66,-64),(-74,-197),(-133,-201)],1.2,s*24)
            for j in range(3):
                box('alloy',s*.0265,-.133,-.117+j*.018,.004,.113,.009,.0016,.077)
            for j in range(5):
                fastener(26,-92-j*18,-98-(j-2)*1.4,2.9,s)
        box('grip',0,-.216,-.104,.054,.016,.086,.004,.09)
    else:
        plate('grip',38,[(-119,-37),(-73,-39),(-78,-128),(-84,-219),(-128,-219)],4)
        for s in (-1,1):
            plate('tape',3,[(-111,-62),(-80,-62),(-88,-207),(-120,-207)],1.1,s*19)
            for j in range(8):
                y=-.085-.014*j;z=-.096-.0009*j
                box('baffle',s*.0206,y,z,.0016,.008,.022,.0007)
                box('brass',s*.021,y,z+.002,.0016,.004,.017,.0007)
            for z in (-.117,-.083):
                box('grip',s*.02,-.135,z,.004,.124,.005,.001,.061)
        box('carbon',0,-.216,-.106,.044,.015,.056,.003,.041)
    join('Magazine')
def new_bolt(i):
    if i==6:
        rod('alloy',(0,.01,.011),(0,.01,.159),.024,n=24)
        rod('carbon',(0,.01,.13),(0,.01,.167),.026,.019,n=24)
        rod('steel',(0,.01,.167),(0,.01,.169),.011,n=20)
        rod('orange',(0,.01,.169),(0,.01,.17),.004,n=12,bevel=.00024)
        rod('alloy',(.014,.01,.072),(.06,.004,.096),.012,.009,n=12)
        rod('carbon',(.059,.004,.095),(.078,-.022,.101),.009,.013,n=14)
        for j in range(5):
            rod('grip',(.074+.003*j,-.016-.0043*j,.1),(.077+.003*j,-.02-.0043*j,.1),.016,n=18)
    elif i==7:
        box('carbon',-.044,-.011,.033,.009,.024,.105,.003)
        rod('steel',(-.046,-.012,.071),(-.081,-.012,.071),.007,n=16)
        box('alloy',-.083,-.013,.071,.013,.027,.049,.004)
        for k in range(5):box('grip',-.09,-.013,.057+.007*k,.003,.022,.004,.001,.11)
    else:
        plate('alloy',8,[(-41,6),(53,6),(68,22),(-41,22)],1.7,-34)
        rod('steel',(-.037,.014,.041),(-.061,.014,.041),.005,n=14)
        plate('carbon',15,[(27,25),(37,26),(64,17),(58,3),(27,3)],3,-67)
        for j in range(5):box('alloy',-.075,.014,.031+j*.005,.002,.014,.002,.0006,.27)
    join('Bolt')
def new_sights(i,front):
    # Stable front post below the 79 mm iron line. No per-pixel depth
    # tricks: the open rear and front cut-outs are true geometry.
    box('carbon',0,.054,front,.043,.015,.022,.003)
    box('grip',0,.065,front,.005,.021,.009,.0014)
    box('orange',0,.073,front+.005,.003,.004,.0016,.0004)
    box('alloy',0,.055,.081,.045,.012,.024,.0023)
    for s in (-1,1):
        box('carbon',.016*s,.07,front,.006,.031,.012,.0016)
        plate('carbon',9,[(64,54),(100,54),(93,79),(77,82)],1.9,s*17)
        box('chalk',s*.016,.074,.094,.004,.004,.003,.0009)
        fastener(21,64,84,6,s)
    if i==6:
        ring('carbon',0,.079,.086,.016,.0032)
        ring('alloy',0,.079,.089,.016,.0013)
        rod('grip',(-.019,.064,.082),(-.034,.064,.082),.009,n=16)
        fastener(34,64,82,5,-1)
    elif i==7:
        ring('alloy',0,.079,front,.017,.0027)
        rod('alloy',(.021,.065,.081),(.03,.065,.081),.01,n=18)
        for j in range(3):
            box('sand',.028,.074,.078+.004*j,.002,.0015,.0014,.0003)
    join('Sights')
def lower(i,c):
    # Common hand span, sloping backstrap, undercut guard and selector.
    plate('grip',43,[(20,-24),(77,-22),(70,-69),(99,-155),(95,-171),(48,-174),(24,-72)],7)
    plate('carbon',47,[(45,-158),(98,-154),(102,-168),(48,-176)],3)
    plate('alloy',17,[(-42,-35),(-29,-35),(-30,-67),(30,-67),(35,-79),(-36,-79),(-43,-72)],2)
    plate('carbon',9,[(11,-31),(18,-31),(7,-54),(11,-64),(3,-60),(0,-55)],1.3)
    for s in (-1,1):
        plate(c,4,[(31,-64),(66,-61),(90,-146),(52,-149)],1.8,s*21)
        for j in range(8):
            box('grip',.023*s,-.077-.009*j,.051+.0026*j,.003,.004,.031,.001,-.17)
        fastener(23,-143,67,4,s)
        rod('carbon',(.032*s,-.022,.05),(.044*s,-.022,.05),.01,n=18)
        plate('alloy',6,[(43,-26),(53,-26),(77,-17),(75,-9),(50,-14)],2,s*45)
        fastener(48,-20,50,5,s)
        rod('orange',(.048*s,-.015,.068),(.0488*s,-.015,.068),.0015,n=10,bevel=.00016)
        for k in range(3):
            a=.63*k+.15
            # Stop markings. No fake lettering stamped on the receiver.
            offset={6:.035,7:.043,8:.031,9:.0355}[i]
            box('sand' if k==2 else 'alloy',s*offset,-.022+.014*sin(a),.05+.014*cos(a),.004,.003,.0014,.00035,-a)
    if i!=7:
        span=64 if i in (6,9) else 51
        plate(c,span,[(-144,-22),(-39,-22),(-42,-57),(-58,-67),(-144,-71)],4)
        box('carbon',0,-.068,-.096,(span+3)*.001,.012,.094,.003,.057)
        for s in (-1,1):
            box('grip',s*span*.0005,-.047,-.069,.01,.018,.032,.003)
            for k in range(4):box('alloy',s*(.005+span*.0005),-.047,-.059-.005*k,.002,.013,.002,.0005,.24)
def rail(end):
    # Continuous dovetail and splined top face. Each rib has a bevel.
    box('carbon',0,.039,(.114+end)/2,.043,.013,.114-end,.002)
    for j in range(int((.113-end)/.0135)):
        box('alloy',0,.047,.107-.0135*j,.037,.009,.008,.00095)
def vented_sleeve(end,radius,count,profile,cap=True):
    # Revolve both walls, omit selected cells and return the port lips.
    # A black disk painted on the end face still looked solid at close range.
    n=count*8
    rows=len(profile)
    v=[pt((r*cos(j*2*pi/n),.008+r*sin(j*2*pi/n),end+z*.001))
       for z,opening in profile for r in (radius,radius-.007) for j in range(n)]
    def index(i,j,inside=0):return (2*i+inside)*n+j%n
    cells=[]
    for i,(_,opening) in enumerate(profile):
        for j in range(n):
            a=index(i,j);c=index(i,j+1)
            if i==0:cells.append((a+n,c+n,c,a))
            if i==rows-1:
                cells.append((a,c,c+n,a+n))
                continue
            h=a+2*n;d=c+2*n
            if j%8>=opening:
                cells.extend([(a,c,d,h),(a+n,h+n,d+n,c+n)])
            else:
                cells.extend([(a,c,c+n,a+n),(h+n,d+n,d,h)])
                if j%8==0:cells.append((a,a+n,h+n,h))
                if j%8==opening-1:cells.append((c,d,d+n,c+n))
    data=b.data.meshes.new('Ported collar')
    data.from_pydata(v,[],cells);data.update()
    obj=b.data.objects.new('Crown',data);b.context.scene.collection.objects.link(obj)
    b.context.view_layer.objects.active=obj
    uv=data.uv_layers.new(name='Turned grain')
    for face in data.polygons:
        seam=max(q%n for q in face.vertices)==n-1 and min(q%n for q in face.vertices)==0
        face.use_smooth=abs(face.normal.y)<.1 and abs(face.normal.dot(data.vertices[face.vertices[0]].co.normalized()))>.004
        for k in face.loop_indices:
            j=data.loops[k].vertex_index
            u=1 if seam and j%n==0 else j%n/n
            uv.data[k].uv=(u+.021*((j//n)%2),.0037*profile[j//(2*n)][0]+.031*((j//n)%2))
    finish('carbon',.00072)
    if cap:rod('baffle',(0,.008,end+.053),(0,.008,end+.081),radius-.0071,n=24)
def crown(end,base,width):
    rod('alloy',(0,.008,base),(0,.008,end+.045),width,width*.85,n=22)
    if job=='w6':
        radius=.028
        vented_sleeve(end,radius,4,[(0,0),(9,5),(21,0),(27,5),(38,0),(44,5),(55,0),(78,0)])
    elif job=='w7':
        radius=.025
        vented_sleeve(end,radius,6,[(0,0),(10,4),(46,0),(77,0)])
    else:
        radius=.022
        vented_sleeve(end,radius,8,[(0,0),(7,4),(21,0),(28,4),(41,0),(77,0)])
    for z in (.069,.061,.004):
        ring('alloy',0,.008,end+z,radius,.0014)
def bolt_action():
    # Long split chassis with a thumbhole stock and adjustable cheek rest.
    plate('paint',70,[(-198,-31),(-182,29),(-128,34),(27,31),(39,8),(108,8),(148,-13),(158,-41),(109,-50),(74,-40),(32,-56),(-12,-35)],5)
    plate('carbon',62,[(-185,12),(-68,11),(-40,30),(113,31),(110,39),(-183,39)],3)
    for s in (-1,1):
        plate('tape',7,[(-173,-28),(-168,4),(-80,2),(-34,-12),(-44,-29)],1.7,s*35)
        for z in (-156,-51,3,128):fastener(38 if z<0 else 35,-17,z,5,s)
        box('carbon',s*.035,-.004,-.121,.01,.015,.06,.0023)
        for j in range(6):box('alloy',s*.04,-.004,-.142+j*.009,.002,.012,.003,.00052,.38)
    # Release paddle, a protected bolt stop and the port opposite it.
    plate('tape',6,[(-8,-12),(6,18),(19,23),(92,22),(123,-18),(103,-22),(81,1),(34,2),(17,-9)],2,-35)
    plate('carbon',6,[(18,9),(24,19),(85,19),(95,6),(78,4),(34,6)],1.7,-39)
    box('alloy',-.044,.012,.077,.007,.016,.025,.002)
    for j in range(5):box('grip',-.047,.012,.069+j*.004,.002,.011,.0015,.0004,.19)
    for z in (24,102):fastener(39,12 if z==24 else -7,z,4,-1)
    plate('carbon',5,[(-121,8),(-112,26),(-29,26),(-16,13),(-27,5)],1.6,35)
    plate('alloy',3,[(-106,12),(-104,21),(-33,21),(-30,11)],1.1,38)
    for z in (-94,-89,-84,-79):box('grip',.04,.015,z*.001,.0016,.007,.002,.00045,.24)
    # Second rail cap ties the rear receiver into the cheek riser.
    plate('carbon',34,[(79,-14),(152,-23),(151,-7),(136,-2),(91,0)],2)
    plate('paint',59,[(128,-20),(144,2),(221,-5),(283,7),(299,-9),(296,-99),(268,-107),(258,-32),(159,-41)],5)
    plate('carbon',32,[(69,-127),(83,-155),(276,-100),(275,-84),(217,-98),(119,-123)],4)
    for z in (.191,.247):
        rod('steel',(0,-.011,z),(0,.018,z),.008,n=14)
    plate('grip',72,[(164,7),(176,27),(259,31),(279,24),(274,5)],6)
    plate('grip',73,[(285,8),(305,6),(321,-115),(297,-113)],5)
    for j in range(9):
        box('carbon',0,-.006-j*.011,.305+j*.00148,.069,.005,.005,.001)
    for s in (-1,1):
        for z in (189,247):fastener(29,-19,z,7,s)
        box('tape',s*.036,.018,.237,.004,.018,.044,.002)
        for j in range(5):box('sand',s*.038,.013,.222+.007*j,.001,.0015,.004,.00025)
        box('alloy',s*.033,-.067,.281,.009,.05,.013,.002,-.17)
    # Open vents reveal a heat shield and the tapered barrel underneath.
    rod('alloy',(0,.008,-.159),(0,.008,-.648),.026,.021,n=24)
    plate('paint',62,[(-584,-28),(-578,-12),(-190,-14),(-171,-36),(-556,-39)],3)
    plate('carbon',53,[(-565,21),(-564,32),(-156,37),(-166,19)],2)
    for s in (-1,1):
        for j in range(12):
            z=-.191-.031*j
            plate('paint',9,[(z*1000-17,-26),(z*1000-2,27),(z*1000+13,27),(z*1000-4,-24)],1.6,29*s)
        box('tape',s*.031,-.024,-.283,.006,.017,.126,.002)
        for j in range(7):
            box('carbon',s*.034,-.024,-.336+.017*j,.003,.009,.011,.0015,.29)
        for z in (-.181,-.394,-.551):
            box('paint',s*.03,.002,z,.013,.071,.025,.003)
            for y in (-21,22):fastener(36,y,1000*z,4,s)
        # Bipod swivel, steel leg extension and a serrated rubber shoe.
        rod('alloy',(s*.026,-.023,-.51),(s*.055,-.023,-.51),.015,n=16)
        fastener(55,-23,-510,7,s)
        rod('carbon',(s*.046,-.024,-.513),(s*.054,-.034,-.662),.011,.008,n=14)
        rod('steel',(s*.054,-.034,-.661),(s*.057,-.036,-.708),.0068,n=14)
        for j in range(3):
            rod('grip',(s*.057,-.036,-.697-.008*j),(s*.057,-.036,-.705-.008*j),.011+j*.0013,n=10)
    rod('carbon',(0,.008,-.558),(0,.008,-.603),.029,.026,n=20)
    ring('alloy',0,.008,-.596,.026,.0016)
    crown(-.864,-.59,.02)
    rail(-.555)
def belt_fed():
    # Riveted receiver, pressed feed cover and an asymmetric feed ramp.
    plate('carbon',87,[(-195,-32),(-184,24),(-166,34),(119,32),(155,17),(159,-33),(132,-44),(94,-46),(15,-34),(-28,-33),(-44,-65),(-154,-67),(-166,-46)],5)
    plate('coat',91,[(-175,12),(-165,31),(-142,40),(99,40),(137,24),(126,11)],4)
    box('alloy',0,.012,-.071,.096,.007,.193,.0017)
    box('alloy',-.054,.005,-.099,.029,.009,.102,.002)
    box('carbon',-.056,.017,-.099,.036,.022,.104,.004)
    box('coat',-.065,.025,-.099,.021,.012,.11,.003)
    rod('carbon',(-.052,.017,-.16),(.052,.017,-.16),.012,n=22)
    for s in (-1,1):
        for j in range(6):
            box('carbon',s*.046,.025,-.036+.022*j,.004,.017,.011,.0018,-.32)
        for z in (-160,115):fastener(52 if z<0 else 45,17,z,7,s)
        for z in (-127,-64,-15,94,135):fastener(43,-27,z,4,s)
        box('alloy',.044*s,-.048,-.099,.009,.022,.028,.003)
        box('grip',.049*s,-.048,-.099,.004,.015,.019,.0015)
        for j in range(4):box('alloy',.051*s,-.048,-.105+.004*j,.002,.012,.0018,.0004)
    # Carry loop folds along the left cheek so it never crosses the iron line.
    rod('alloy',(-.059,.024,-.184),(-.058,.049,-.206),.008,n=16)
    rod('alloy',(-.058,.049,-.206),(-.058,.052,-.327),.008,n=16)
    rod('alloy',(-.058,.052,-.327),(-.04,.027,-.344),.008,n=16)
    rod('grip',(-.058,.05,-.214),(-.058,.052,-.324),.012,n=20)
    for j in range(9):ring('carbon',-.058,.05+.00025*j,-.221-.011*j,.012,.0012)
    rod('alloy',(-.065,.024,-.184),(.04,.024,-.184),.011,n=16)
    fastener(65,24,-184,6,-1)
    # Ribbed gas block, exposed twin tubes and pressed metal half-shells.
    rod('carbon',(0,.008,-.167),(0,.008,-.589),.032,.021,n=22)
    rod('alloy',(0,-.027,-.182),(0,-.027,-.568),.016,n=16)
    plate('coat',76,[(-474,-36),(-438,-18),(-163,-18),(-173,-44),(-391,-48),(-453,-44)],4)
    for s in (-1,1):
        for k in range(9):
            z=-.206-.03*k
            box('coat',s*.035,.006,z,.008,.055,.012,.002,.16)
            box('carbon',s*.038,-.029,z,.007,.022,.012,.0016,.16)
        box('coat',s*.034,.025,-.317,.014,.022,.281,.003)
        for z in (-.194,-.343,-.45):
            box('alloy',s*.036,.003,z,.012,.073,.017,.003)
            fastener(42,21,z*1000,4,s)
            fastener(42,-17,z*1000,4,s)
    for k in range(6):ring('alloy',0,.008,-.467-k*.012,.025,.0027)
    # Pressed cooling louvers slope away from the sight picture.
    box('carbon',0,.034,-.31,.069,.009,.299,.0022)
    for j in range(11):
        z=-.433+j*.022
        box('grip',0,.038,z,.045,.003,.013,.001)
        box('alloy',0,.039,z-.004,.042,.004,.009,.001,.26)
    for s in (-1,1):
        box('alloy',s*.028,.038,-.318,.004,.004,.261,.0012)
        for z in (-.43,-.207):
            rod('steel',(s*.028,.039,z),(s*.028,.042,z),.0039,n=12,bevel=.00045)
            rod('grip',(s*.028,.041,z),(s*.028,.0423,z),.0021,n=6,bevel=.0001)
    box('carbon',0,.004,-.553,.061,.083,.045,.007)
    box('alloy',0,.042,-.553,.051,.014,.034,.003)
    for s in (-1,1):
        for y in (-23,17):fastener(30,y,-553,5,s)
        box('alloy',s*.031,-.002,-.553,.003,.008,.035,.0011)
        box('carbon',s*.038,-.044,.222,.009,.023,.045,.003,.19)
        for k in range(5):box('alloy',s*.0425,-.044,.21+.006*k,.0016,.017,.003,.00044,.19)
    rod('steel',(0,-.026,-.552),(0,-.026,-.594),.014,n=18)
    ring('carbon',0,-.026,-.592,.014,.002)
    crown(-.718,-.56,.022)
    rail(-.166)
    plate('coat',71,[(137,13),(162,24),(272,23),(306,3),(314,-103),(281,-98),(252,-69),(168,-50),(146,-30)],8)
    plate('grip',76,[(151,8),(176,31),(266,30),(284,12),(261,4),(158,2)],4)
    plate('grip',81,[(292,8),(313,7),(327,-110),(308,-110)],5)
    for s in (-1,1):
        plate('carbon',6,[(166,-10),(268,-5),(286,-76),(219,-45),(178,-40)],2,s*35)
        plate('coat',5,[(178,-16),(256,-12),(271,-57),(209,-36),(184,-34)],2,s*38)
        for z in (194,243):fastener(40,-23,z,5,s)
    for j in range(8):
        box('carbon',0,-.005-.013*j,.313+.00156*j,.073,.006,.005,.0012)
def compact_carbine():
    # Compact monocoque and parallelogram stock. The open center and the
    # slanted receiver sweep read differently even at the distant LOD.
    plate('alloy',63,[(-219,-29),(-190,38),(109,38),(135,16),(130,-25),(72,-43),(39,-44),(6,-31),(-121,-35)],6)
    plate('carbon',68,[(-201,23),(-182,36),(111,36),(120,28),(96,21),(-67,18)],3)
    for s in (-1,1):
        plate('carbon',7,[(-179,3),(-162,20),(-68,14),(-44,-11),(-59,-27),(-164,-24)],2.5,s*31)
        plate('alloy',4,[(-155,-17),(-153,8),(-83,8),(-71,-3),(-82,-17)],1.4,s*34)
        for k in range(5):
            box('grip',s*.036,-.004,-.14+.011*k,.003,.021,.007,.0015,.32)
        fastener(35,-10,-164,5,s)
        fastener(35,-13,-62,4,s)
        fastener(31,-5,95,6,s)
        for k in range(7):
            box('grip',s*.032,-.006,.007+.007*k,.002,.014,.003,.0007,-.35)
        plate('tape',3,[(80,2),(93,17),(118,17),(103,2)],1,s*32)
        for j in range(3):
            box('sand',s*.034,.009,.091+.005*j,.0015,.008,.0015,.00035,.35)
    # Floating stock rails are guided by a rear clevis and locking pin.
    box('carbon',0,-.001,.128,.069,.071,.035,.006)
    for s in (-1,1):
        plate('alloy',12,[(114,23),(218,21),(238,2),(223,-6),(204,7),(114,9)],2,s*21)
        plate('carbon',12,[(114,-12),(224,-68),(227,-83),(111,-28)],2,s*21)
        box('alloy',s*.031,-.004,.131,.014,.05,.016,.003)
        fastener(38,-4,131,6,s)
        for j in range(4):fastener(27,15,157+j*14,3.2,s)
    plate('grip',64,[(209,20),(233,18),(246,-88),(219,-92)],6)
    box('carbon',0,.024,.173,.057,.019,.1,.005)
    for j in range(8):
        box('grip',0,.033,.145+j*.009,.05,.002,.004,.0007)
    for j in range(6):
        box('carbon',0,.002-j*.014,.235+.00173*j,.062,.005,.006,.0015)
    rod('carbon',(0,.008,-.143),(0,.008,-.415),.027,.021,n=24)
    plate('grip',61,[(-393,-26),(-168,-14),(-169,-42),(-365,-42)],4)
    plate('carbon',57,[(-398,18),(-174,16),(-172,37),(-376,37)],2.5)
    for s in (-1,1):
        for j in range(7):
            z=-.207-.026*j
            box('alloy',s*.028,0,z,.009,.064,.01,.002,-.34)
            box('carbon',s*.03,-.027,z,.009,.023,.012,.002,-.34)
        for z in (-.196,-.378):
            box('carbon',s*.029,.003,z,.013,.061,.021,.003)
            fastener(35,14,z*1000,4,s)
            fastener(35,-13,z*1000,4,s)
    rod('alloy',(0,.008,-.379),(0,.008,-.417),.032,.026,n=24)
    ring('orange',0,.008,-.388,.031,.0011)
    crown(-.482,-.376,.021)
    rail(-.385)
def battle_rifle():
    # Cold-hammered phosphate upper, bronze lower and a swept metal box.
    # The magazine heel remains at the universal extension datum.
    plate('phosphate',47,[(-136,-33),(-60,-33),(-59,-87),(-62,-144),(-69,-212),(-145,-217),(-138,-141),(-136,-83)],4)
    box('carbon',0,-.216,-.105,.054,.015,.086,.003,.055)
    for s in (-1,1):
        plate('grip',3,[(-131,-81),(-67,-81),(-69,-137),(-76,-202),(-137,-205),(-131,-132)],1,s*23)
        for j in range(4):
            z=-125+16*j
            plate('alloy',4,[(z,-85),(z+9,-85),(z+7,-144),(z+1,-198),(z-7,-198),(z-1,-140)],1.2,s*25)
        for j in range(3):
            fastener(27,-102-32*j,-90-2*j,2.6,s)
    join('Magazine')
    plate('alloy',7,[(-33,15),(48,14),(68,22),(54,30),(-33,30)],1.6,-40)
    rod('steel',(-.043,.022,.048),(-.069,.019,.055),.006,n=12)
    plate('grip',17,[(40,31),(63,30),(74,21),(65,8),(38,13)],2.7,-73)
    for k in range(5):box('alloy',-.081,.02,.046+.0046*k,.002,.012,.0018,.00045,-.12)
    join('Bolt')
    new_sights(9,-.451)
    lower(9,'burnished')
    plate('burnished',71,[(-180,8),(122,7),(148,-7),(138,-23),(92,-28),(74,-56),(26,-48),(6,-35),(-143,-39),(-181,-24)],4)
    plate('phosphate',79,[(-188,-1),(-186,26),(-167,39),(108,38),(149,24),(143,-3),(59,-6),(-92,-4)],4.5)
    box('carbon',0,.035,.134,.063,.014,.026,.002)
    for s in (-1,1):
        plate('carbon',5,[(-143,5),(-129,25),(-39,26),(-18,6)],2,39*s)
        plate('alloy',3,[(-133,9),(-126,21),(-49,22),(-43,9)],1.3,42*s)
        plate('phosphate',4,[(-146,-26),(-145,-13),(-59,-12),(-44,-19),(-55,-27)],1.5,36*s)
        for z in (-124,-66):
            fastener(38,-20,z,4,s)
        for z in (-159,92,126):
            fastener(39,12,z,5.6,s)
        box('carbon',s*.037,-.029,-.039,.009,.021,.023,.0024)
        for k in range(4):box('steel',s*.042,-.029,-.046+.0041*k,.0015,.012,.0016,.00035,.21)
        for k in range(5):box('grip',s*.04,.014,.085-.004*k,.0016,.014,.002,.00045,.23)
        # Upper return rail and stock hinge.
        rod('carbon',(s*.021,-.024,.15),(s*.021,.032,.15),.015,n=16)
        rod('steel',(s*.021,.03,.15),(s*.021,.035,.15),.008,n=12)
    rod('phosphate',(0,.008,-.17),(0,.008,-.576),.023,.017,n=24)
    # Cut-through polygonal jacket. Vent openings are genuine negative space.
    windows=[(0,0)]
    for k in range(7):windows.extend([(10+35*k,5),(34+35*k,0)])
    windows.append((268,0))
    vented_sleeve(-.449,.035,5,windows,False)
    for z in (-.186,-.309,-.441):
        rod('burnished',(0,.008,z-.008),(0,.008,z+.008),.038,n=12)
        for s in (-1,1):fastener(37,8,1000*z,4.4,s)
    plate('phosphate',44,[(-462,-17),(-163,-17),(-177,-44),(-376,-43),(-451,-36)],3)
    for s in (-1,1):
        box('grip',s*.023,-.032,-.294,.009,.017,.189,.002)
        for k in range(10):box('alloy',s*.027,-.033,-.373+.017*k,.003,.012,.007,.001,.33)
    box('carbon',0,.034,-.3,.037,.016,.337,.002)
    box('carbon',0,.006,-.451,.057,.076,.027,.005)
    rail(-.46)
    rod('burnished',(0,.008,-.46),(0,.008,-.504),.024,.022,n=16)
    crown(-.654,-.491,.019)
    # Adjustable cheek comb rides on a skeletonised triangular butt.
    plate('phosphate',57,[(145,15),(157,29),(283,27),(308,-91),(271,-83),(254,-17),(165,-25),(145,-9)],4)
    plate('carbon',38,[(151,-14),(159,-36),(274,-89),(288,-77),(207,-39)],4)
    plate('grip',69,[(163,9),(179,34),(267,33),(281,14),(276,5)],6)
    plate('grip',73,[(278,26),(299,27),(326,-103),(303,-99)],4)
    for s in (-1,1):
        plate('tape',4,[(183,18),(194,31),(248,30),(258,12),(188,11)],1.2,s*34)
        for z in (186,245):fastener(28,-6,z,4.7,s)
        box('burnished',s*.026,-.065,.281,.012,.041,.017,.003,-.25)
    for j in range(8):box('carbon',0,.012-.014*j,.303+.00294*j,.067,.005,.006,.001)

def tube(x,y,profile,mat='phosphate',n=28):
    # Closed lathe profile around a longitudinal axis. Concave return wall
    # preserves the actual bore, including at inspection distance.
    verts=[pt((x+r*cos(t*2*pi/n),y+r*sin(t*2*pi/n),z)) for z,r in profile for t in range(n)]
    faces=[]
    for i in range(len(profile)):
        for j in range(n):
            a=i*n+j;c=i*n+(j+1)%n
            faces.append((a,c,(c+n)%len(verts),(a+n)%len(verts)))
    mesh=b.data.meshes.new('Rim and bore')
    mesh.from_pydata(verts,[],faces);mesh.update()
    ob=b.data.objects.new('Tube',mesh);b.context.scene.collection.objects.link(ob)
    mesh.materials.append(mats[mat]);mesh.materials.append(mats['baffle'])
    uv=mesh.uv_layers.new(name='Hone')
    for face in mesh.polygons:
        i,j=divmod(face.index,n)
        face.use_smooth=abs(face.normal.y)<.72
        face.material_index=int(i==len(profile)-2)
        for k,loop in enumerate(face.loop_indices):
            uv.data[loop].uv=(profile[(i+(k>=2))%len(profile)][0]*4.21,(j+(k in (1,2)))/n)

def twin_shotgun():
    # Removable matched pair. The brass rim and inset primer remain visible
    # as the breech opens. The animation rotates about the fore-end pin.
    for s in (-1,1):
        x=.023*s
        rod('oxy',(x,.008,-.221),(x,.008,-.156),.0157,n=20)
        rod('brass',(x,.008,-.169),(x,.008,-.147),.016,n=20)
        rod('brass',(x,.008,-.15),(x,.008,-.145),.0187,n=20)
        rod('steel',(x,.008,-.145),(x,.008,-.144),.0053,n=16,bevel=.00031)
        for k in range(5):ring('grip',x,.008,-.186-.006*k,.0155,.00062)
    join('Magazine')
    # Top lever is an independent rotating release, not a reciprocating bolt.
    plate('carbon',20,[(-96,29),(-87,38),(-8,39),(0,32),(-21,29)],2)
    rod('alloy',(0,.029,-.083),(0,.044,-.083),.014,n=22)
    rod('brass',(0,.044,-.083),(0,.045,-.083),.006,n=12,bevel=.0004)
    for k in range(5):box('alloy',0,.039,-.036+.0054*k,.017,.003,.002,.00055)
    join('Bolt',(0,.031,-.083))
    # Open notch rear blade, dipped brass bead and paired guards.
    box('phosphate',0,.05,-.18,.042,.014,.026,.002)
    for s in (-1,1):
        plate('carbon',9,[(-193,49),(-185,73),(-169,78),(-166,51)],2,s*14)
        box('chalk',s*.014,.071,-.169,.004,.003,.003,.0005)
    box('carbon',0,.048,-.559,.024,.029,.013,.002)
    rod('alloy',(0,.057,-.559),(0,.072,-.559),.003,n=12)
    oval('brass',0,.073,-.559,.0035,.0035,.0035)
    join('Sights')
    for s in (-1,1):
        x=.023*s
        tube(x,.008,[(-.593,.0187),(-.591,.0203),(-.577,.0203),(-.575,.0189),
            (-.381,.0197),(-.21,.022),(-.153,.0228),(-.149,.0212),(-.149,.0165),(-.593,.016)])
        ring('steel',x,.008,-.59,.02,.00087)
        ring('burnished',x,.008,-.574,.0198,.0012)
        # Deep inset excludes the opposite rim from the muzzle.
        rod('baffle',(x,.008,-.531),(x,.008,-.524),.0166,n=22)
    box('phosphate',0,.021,-.385,.024,.03,.4,.004)
    box('carbon',0,.035,-.468,.013,.006,.225,.001)
    for k in range(9):
        box('alloy',0,.038,-.566+.023*k,.015,.003,.006,.0006)
    plate('phosphate',42,[(-365,23),(-352,42),(-158,42),(-151,20)],2)
    for k in range(14):box('carbon',0,.046,-.17-.013*k,.039,.009,.008,.0007)
    plate('walnut',79,[(-453,-7),(-442,3),(-242,1),(-203,-18),(-216,-45),(-399,-43),(-443,-32)],6)
    for s in (-1,1):
        plate('burnished',4,[(-431,-13),(-419,-6),(-247,-7),(-232,-21),(-252,-35),(-409,-34)],1.7,39*s)
        for k in range(12):box('walnut',s*.041,-.021,-.407+.014*k,.004,.024,.007,.001,.26)
        for z in (-420,-244):fastener(41,-20,z,4,s)
    plate('phosphate',65,[(-246,-12),(-193,-10),(-179,-28),(-201,-49),(-227,-45)],4)
    rod('alloy',(-.045,-.028,-.209),(.045,-.028,-.209),.014,n=20)
    join('Barrels',(0,-.028,-.209))
    # Blued steel receiver, double trigger and scalloped oiled stock.
    plate('phosphate',85,[(-144,-31),(-144,24),(-128,33),(-42,30),(67,12),(78,-23),(46,-41),(-92,-39)],5)
    plate('carbon',58,[(-217,-39),(-214,-20),(-134,-6),(-99,-26),(-126,-43)],3)
    for s in (-1,1):
        plate('burnished',6,[(-139,-24),(-139,13),(-115,23),(-76,23),(-42,11),(-9,-19),(-38,-28)],2.8,s*42)
        plate('phosphate',3,[(-118,-16),(-122,3),(-99,16),(-68,14),(-41,0),(-36,-15),(-73,-22)],1.4,s*45)
        for z in (-127,-37):fastener(45,-9,z,4.9,s)
        fastener(47,-1,-84,7,s)
        rod('brass',(s*.045,-.004,-.069),(s*.048,-.004,-.069),.0026,n=12,bevel=.00036)
    plate('phosphate',19,[(-66,-34),(-55,-34),(-45,-64),(23,-66),(23,-78),(-57,-75)],2)
    for z in (-31,-8):
        plate('burnished',9,[(z,-30),(z+9,-30),(z+7,-55),(z+1,-61),(z-2,-56)],1.6)
    plate('walnut',59,[(32,-17),(58,11),(155,26),(232,28),(291,15),(309,-96),(264,-82),(199,-59),(110,-47),(83,-72),(105,-143),(45,-146),(21,-56)],7)
    plate('grip',68,[(286,17),(307,12),(327,-109),(301,-102)],4)
    plate('burnished',64,[(36,-131),(101,-130),(104,-146),(42,-151)],3)
    for s in (-1,1):
        plate('carbon',4,[(119,-14),(140,15),(242,17),(269,6),(270,-32),(212,-17)],2,29*s)
        plate('walnut',5,[(129,-10),(146,10),(239,12),(261,1),(263,-26),(211,-12)],2,31*s)
        for j in range(8):box('burnished',s*.03,-.072-.007*j,.054+.002*j,.003,.003,.034,.0008,-.17)
        fastener(30,-122,69,4,s)
        fastener(33,-4,158,4,s)
    for k in range(8):box('carbon',0,-.002-.013*k,.31+.0021*k,.065,.005,.005,.001)

def revolver():
    # R-6: six-shot wheel gun. Top bore shares its centre with the barrel.
    # Each object origin is a rig pivot in game space, exported via glTF.
    y0,z0=-.013,-.008
    # Hammer spur and knurled pad.
    plate('alloy',12,[(63,-20),(69,7),(77,16),(100,21),(103,16),(86,10),(81,-13)],1.5)
    for j in range(6):
        box('phosphate',0,.018+.00078*j,.083+.00345*j,.015,.0024,.0015,.00042,-.22)
    join('Hammer',(0,-.011,.073))
    # Fluted cylinder. Cut scallops directly into longitudinal rings to
    # preserve highlights without boolean seams or sub-pixel trim decals.
    N=96
    sections=[(-.049,.029,0),(-.047,.0322,0),(-.044,.033,1),(.008,.033,1),(.014,.033,.4),(.017,.033,0),(.027,.033,0),(.029,.032,0),(.031,.030,0)]
    verts=[]
    for z,r,fade in sections:
        for i in range(N):
            a=2*pi*i/N
            d=r-.0038*fade*max(0,-cos(6*a))**2
            verts.append(pt((d*sin(a),y0+d*cos(a),z)))
    faces=[]
    for j in range(len(sections)-1):
        for i in range(N):
            k=j*N+i;l=j*N+(i+1)%N
            faces.append((k,k+N,l+N,l))
    faces.extend([tuple(range(N)),tuple(reversed(range(len(verts)-N,len(verts))))])
    mesh=b.data.meshes.new('Scalloped drum')
    mesh.from_pydata(verts,[],faces);mesh.update()
    ob=b.data.objects.new('Drum',mesh);b.context.scene.collection.objects.link(ob)
    mesh.materials.append(mats['phosphate'])
    uv=mesh.uv_layers.new(name='Turning')
    for f in mesh.polygons:
        f.use_smooth=len(f.vertices)==4
        for k in f.loop_indices:
            j,i=divmod(mesh.loops[k].vertex_index,N)
            uv.data[k].uv=(.38*sections[j][0],i/N)
    for j in range(6):
        a=j*pi/3
        x,y=.021*sin(a),y0+.021*cos(a)
        for z,d in [(-.049,-1),(.031,1)]:
            rod('baffle',(x,y,z-d*.0004),(x,y,z+d*.0003),.009,n=16,bevel=.00015)
            ring('alloy',x,y,z,.009,.00056)
        rod('alloy',(x*.42,y0+(y-y0)*.42,.031),(x*.42,y0+(y-y0)*.42,.034),.0028,n=6)
        # Rear lock cuts.
        box('carbon',.0326*sin(a),y0+.0326*cos(a),.022,.006,.0017,.007,.0005).rotation_euler[1]=-a
    rod('burnished',(0,y0,.027),(0,y0,.037),.007,n=16)
    ring('alloy',0,y0,-.042,.032,.00085)
    join('Drum',(0,y0,z0))
    # Crane pin sits below the cylinder. The ejector rod follows the yoke.
    rod('alloy',(0,y0,-.115),(0,y0,-.046),.005,n=16)
    rod('phosphate',(0,y0,-.056),(-.019,-.049,-.056),.0064,n=16)
    rod('alloy',(-.019,-.049,-.059),(-.019,-.049,-.031),.007,n=16)
    join('Crane',(-.019,-.049,z0))
    # Six rimmed shells, individual primer pockets and a sprung extractor.
    for j in range(6):
        a=j*pi/3
        x,y=.021*sin(a),y0+.021*cos(a)
        rod('brass',(x,y,-.024),(x,y,.031),.0079,n=16,bevel=.0005)
        rod('brass',(x,y,.03),(x,y,.0336),.0088,n=20,bevel=.00048)
        rod('burnished',(x,y,.0335),(x,y,.0339),.0037,n=12,bevel=.00012)
        rod('steel',(x,y,.0337),(x,y,.0342),.0026,n=12,bevel=.00012)
    join('Magazine',(0,y0,z0))
    # Low notch and high contrast front bead.
    for s in (-1,1):
        box('carbon',s*.010,.033,.061,.012,.012,.029,.0014)
        box('chalk',s*.009,.035,.075,.0029,.0029,.002,.0005)
    box('carbon',0,.033,-.252,.006,.010,.029,.0014)
    box('orange',0,.035,-.237,.004,.005,.0017,.0004)
    join('Sights')
    # Full underlug, vent rib and recessed muzzle crown.
    tube(0,.008,[(-.281,.015),(-.279,.016),(-.072,.016),(-.054,.022),(-.05,.022),(-.05,.009),(-.281,.009)],'phosphate',32)
    rod('baffle',(0,.008,-.243),(0,.008,-.229),.0096,n=18)
    ring('steel',0,.008,-.281,.012,.00079)
    plate('phosphate',26,[(-278,5),(-273,-17),(-265,-23),(-72,-23),(-59,-26),(-54,5)],3.8)
    plate('alloy',19,[(-278,23),(-272,32),(-50,32),(-50,29),(-273,29)],1.0)
    for j in range(7):
        box('phosphate',0,.026,-.257+j*.033,.018,.011,.010,.0015,.23)
    # Frame wraps the drum without filling the open window.
    plate('phosphate',39,[(-73,-12),(-70,18),(-56,29),(61,29),(78,19),(79,-15),(36,-18),(36,21),(-49,21),(-50,-16)],2.1)
    plate('carbon',41,[(36,11),(71,8),(86,-16),(99,-31),(89,-43),(72,-56),(103,-151),(45,-165),(16,-63),(1,-47),(35,-47)],3.8)
    plate('phosphate',30,[(-64,-18),(-49,-14),(-48,-46),(53,-46),(42,-59),(-46,-57),(-56,-46)],2)
    # Trigger bow and curved trigger.
    plate('phosphate',14,[(-44,-55),(-36,-54),(-33,-74),(-24,-82),(18,-82),(24,-76),(28,-73),(28,-83),(18,-89),(-27,-89),(-39,-81)],1.7)
    plate('burnished',10,[(-12,-54),(2,-53),(-2,-66),(3,-76),(-4,-74),(-12,-66)],1.7)
    plate('grip',40,[(19,-65),(71,-52),(105,-144),(102,-166),(45,-174),(40,-150)],4)
    for s in (-1,1):
        # Tapered walnut scales, oval escutcheon, milled cross-hatching.
        plate('walnut',12,[(24,-69),(40,-57),(64,-62),(97,-144),(94,-164),(48,-169),(43,-146)],4.6,s*19)
        plate('burnished',3,[(33,-80),(54,-71),(84,-141),(57,-149)],1.2,s*24)
        for j in range(9):
            z=.042+.003*j
            box('walnut',s*.025,-.088-.0064*j,z+.006,.002,.002,.023,.00056,.25)
        for y,z,r in [(-18,56,4),(-39,45,3),(-53,8,3),(-29,73,3)]:
            fastener(20,y,z,r,s)
        fastener(25,-116,61,4,s)
        rod('brass',(s*.023,-.075,.048),(s*.026,-.075,.048),.008,n=16)
        rod('burnished',(s*.026,-.075,.048),(s*.0268,-.075,.048),.0056,n=6)
        rod('alloy',(s*.017,-.012,-.057),(s*.024,-.012,-.057),.0068,n=16)
        # Ribbed cylinder release under the thumb.
        box('phosphate',s*.022,.000,.052,.009,.017,.024,.003)
        for k in range(5):box('alloy',s*.026,.000,.043+k*.004,.002,.012,.0015,.0004,.21)
    for j in range(8):box('carbon',0,.0291,-.02+j*.008,.022,.0016,.003,.0006)

def new_weapon(i):
    if i==11:return revolver()
    if i==9:return battle_rifle()
    if i==10:return twin_shotgun()
    new_magazine(i)
    new_bolt(i)
    new_sights(i,{6:-.542,7:-.553,8:-.373}[i])
    lower(i,{6:'paint',7:'coat',8:'alloy'}[i])
    {6:bolt_action,7:belt_fed,8:compact_carbine}[i]()
def sidearm():
    # A milled slide, open ejection recess, low three-dot sight set and a
    # tapered backstrap. The slide cycles separately over the barrel jacket.
    plate('phosphate',33,[(25,-49),(75,-46),(100,-171),(52,-177)],3)
    plate('grip',47,[(39,-165),(102,-161),(111,-176),(46,-184)],3)
    for s in (-1,1):
        box('burnished',s*.019,-.161,.076,.005,.014,.042,.001)
        for k in range(5):fastener(16,-76-16*k,58+3*k,2.9,s)
    join('Magazine')
    plate('phosphate',46,[(-175,-5),(-173,18),(-157,27),(87,27),(103,16),(102,-7),(-102,-9)],3)
    plate('carbon',38,[(-167,17),(-152,27),(-63,29),(-60,20)],2)
    for s in (-1,1):
        for z,n in ((-143,5),(49,8)):
            for j in range(n):
                box('grip',s*.023,.009,.001*(z+6*j),.003,.025,.003,.00076,-.31)
        plate('alloy',4,[(-98,7),(-83,23),(-30,23),(-18,9)],1.6,s*23)
        plate('carbon',12,[(71,21),(74,36),(93,37),(98,24)],1,s*14)
        box('chalk',s*.014,.032,.095,.0034,.0034,.002,.0004)
    box('carbon',0,.029,-.143,.008,.014,.011,.001)
    box('orange',0,.033,-.137,.004,.005,.002,.00036)
    box('steel',0,.026,-.058,.031,.005,.048,.0016)
    box('carbon',0,.011,.101,.028,.022,.006,.0015)
    for j in range(4):box('alloy',0,.004+.004*j,.104,.02,.002,.0014,.0004)
    join('Bolt')
    tube(0,.008,[(-.21,.015),(-.208,.017),(-.163,.017),(-.109,.012),(-.109,.009),(-.21,.009)])
    rod('baffle',(0,.008,-.177),(0,.008,-.165),.0095,n=18)
    for k in range(4):ring('alloy',0,.008,-.203+k*.006,.017,.00065)
    plate('carbon',40,[(-144,-8),(93,-5),(110,-14),(87,-36),(74,-53),(106,-152),(45,-166),(16,-57),(-8,-34),(-95,-27),(-133,-25)],4)
    plate('grip',19,[(-61,-21),(-42,-29),(-35,-62),(29,-65),(26,-75),(-38,-74),(-52,-57)],2)
    plate('alloy',9,[(-17,-29),(-2,-28),(2,-51),(10,-62),(1,-61),(-11,-51)],1.4)
    for s in (-1,1):
        plate('grip',6,[(30,-58),(66,-46),(96,-144),(52,-155)],2.4,s*20)
        plate('burnished',3,[(37,-68),(60,-57),(89,-139),(57,-146)],1.2,s*23)
        for j in range(9):box('carbon',s*.024,-.076-.007*j,.055+.0023*j,.0025,.0034,.024,.00082,.22)
        box('alloy',s*.022,-.019,.031,.006,.013,.039,.002)
        for j in range(5):box('carbon',s*.025,-.019,.019+.005*j,.002,.01,.002,.00045,-.22)
        fastener(20,-22,-9,4,s)
        fastener(20,-20,77,4,s)
        fastener(24,-133,69,4,s)
        rod('grip',(s*.019,-.042,.029),(s*.027,-.042,.029),.0068,n=12)
        for j in range(4):box('alloy',s*.027,-.042,.026+.002*j,.001,.007,.001,.00027)
    for j in range(4):box('grip',0,-.026,-.126+.009*j,.029,.005,.005,.0008)

def gun(i):
    if i==3:return field_blade()
    if i==2:return sidearm()
    rifle=i==0
    c={0:'paint',4:'coat',5:'alloy'}.get(i,'carbon')
    length=[.69,.47,.202,0,.568,.73][i]
    box('grip',0,-.102,.063,.04,.14,.066,.009,-.22)
    for j in range(10):box('carbon',0,-.054-.009*j,.052+.002*j,.042,.004,.066,.001,-.22)
    box('alloy',0,-.075,-.001,.019,.009,.075)
    box('grip',0,-.055,-.036,.018,.043,.009)
    box('carbon',0,-.052,.003,.007,.034,.01,.003,.4)
    box(c,0,0,.01,.071,.087,.29,.008)
    box('alloy',0,.017,.002,.074,.023,.266,.003)
    furniture(rifle,c)
    if rifle:marksman_receiver()
    if i==1:compact_receiver()
    # Join the mag by itself, for a movable, seated magazine well.
    keep=[ob for ob in b.context.scene.objects if ob.type=='MESH']
    for ob in keep:ob.name='F07_Frame'
    box('grip',0,-.124,-.095,.046,.19,.083,.007,.115)
    for j in [-1,0,1]:box('alloy',0,-.127,-.093+.021*j,.048,.135,.008,.002,.115)
    box('carbon',0,-.216,-.105,.054,.016,.09,.004,.115)
    for side in [-1,1]:
        for j in range(5):
            z=-.102-.002*j
            box('tape',.024*side,-.088-.018*j,z,.002,.004,.04,.0006)
        box('brass',side*.018,-.038,-.095,.003,.007,.057,.001)
    join('Magazine')
    for ob in keep:ob.name='Frame'
    if i!=1:
        rod('carbon',(0,0,.15),(0,0,.30),.029)
        box('grip',0,.011,.219,.076,.051,.144,.014)
    rod('alloy',(0,.008,-.125),(0,.008,-length),.014)
    # The return wall and recessed throat stay visible in the turntable.
    bore=.0175 if i==5 else .0108
    tube(0,.008,[(-length-.02,.024),(-length-.017,.027),(-length+.124,.027),
                 (-length+.13,.024),(-length+.13,bore),(-length-.02,bore)],'carbon',28)
    rod('baffle',(0,.008,-length-.003),(0,.008,-length+.001),bore+.0005,n=20)
    for j in range(6):ring('alloy',0,.008,-length+j*.009,.027,.0014)
    if i==4:
        # Lightweight green upper, long vented handguard and angled ambidextrous release.
        box(c,0,.005,-.315,.066,.078,.374,.011)
        for side in (-1,1):
            for k in range(12):
                box('grip',side*.033,.01,-.191-k*.025,.005,.033,.014,.003,.43)
                rod('alloy',(side*.031,-.022,-.194-k*.025),(side*.036,-.022,-.194-k*.025),.003,n=10)
            box(c,side*.04,.01,.2,.014,.053,.119,.007,-.11)
            box('sand',side*.048,.018,.181,.002,.008,.045,.0006)
        box('carbon',0,.032,-.466,.073,.019,.062,.005)
        for k in range(6):box('alloy',0,.047,-.419-k*.013,.038,.009,.008,.001)
    elif i==5:
        # Box-fed 12 gauge, ventilated barrel rib, knurled forearm and shell saddle.
        rod('carbon',(0,.008,-.139),(0,.008,-length),.026,n=32)
        rod('alloy',(0,-.036,-.13),(0,-.036,-.61),.022,n=24)
        rod('grip',(0,-.02,-.156),(0,-.02,-.432),.043,n=32)
        for j in range(17):
            ring('carbon',0,-.02,-.174-j*.015,.043,.003)
        for k in range(9):
            box('carbon',0,.037,-.145-.059*k,.015,.015,.015)
        box('alloy',0,.045,-.389,.016,.006,.52,.001)
        for side in (-1,1):
            box('grip',side*.044,.008,-.079,.018,.055,.124,.006)
            for j in range(4):
                x=side*.055;z=-.124+.03*j
                rod('oxy',(x,-.028,z),(x,.041,z),.012,n=16)
                rod('brass',(x,.036,z),(x,.045,z),.013,n=20)
                rod('steel',(x,.045,z),(x,.046,z),.005,n=12)
                rod('carbon',(x,-.018,z),(x,.006,z),.014,n=16)
    elif i!=1:box(c,0,.004,-.277,.066,.078,.315,.012)
    for j in range(0 if i in (1,4,5) else 11):
        for y in [0,.022]:box('grip',0,y,-.163-j*.023,.0676,.012,.018,.004)
        box('alloy',0,-.025,-.15-j*.025,.071,.013,.01)
    for j in range(19 if i==1 else 39):box('alloy',0,.047,.107-j*.0135,.037,.009,.008,.001)
    keep=[ob for ob in b.context.scene.objects if ob.type=='MESH' and not ob.name.startswith('F07')]
    for ob in keep:ob.name='F07_Frame'
    if i==1:
        ring('alloy',0,.078,-.391,.022,.0036)
        for side in (-1,1):
            box('carbon',side*.012,.048,-.391,.007,.033,.02,.002)
        # Recessed aperture and split drum. Keep a clear optical axis at y=79 mm.
        ring('carbon',0,.079,.071,.017,.0049)
        ring('alloy',0,.079,.078,.0165,.0017)
        for side in (-1,1):
            box('carbon',side*.019,.065,.07,.012,.036,.039,.003)
            rod('alloy',(side*.023,.064,.071),(side*.031,.064,.071),.013,n=18)
            rod('grip',(side*.031,.064,.071),(side*.032,.064,.071),.0055,n=6)
            box('chalk',side*.019,.078,.09,.003,.003,.0016,.0005)
    if rifle:
        # Elevation tang and rounded rear sight ears.
        for k in range(11):
            a=pi*k/10
            rod('grip',(-.013*cos(a),.051+.013*sin(a),.059),(-.013*cos(a),.051+.013*sin(a),.09),.0024,n=8)
        for side in (-1,1):
            rod('carbon',(side*.014,.068,.083),(side*.027,.068,.083),.011,n=24)
            rod('alloy',(side*.026,.068,.083),(side*.032,.068,.083),.009,n=16)
            box('steel',side*.022,.079,.082,.002,.002,.007,.0004)
    # Paired rear blades and guarded front post for the base line of sight.
    for side in (-1,1):
        if i!=1:box('carbon',side*.017,.065,.086,.008,.031,.014,.002)
        box('alloy',side*.017,.065,-.393,.007,.029,.012,.002)
        if i!=1:box('chalk',side*.017,.073,.0935,.003,.003,.002,.0005)
    box('grip',0,.06,-.393,.006,.022,.011,.001)
    box('orange',0,.072,-.388,.004,.006,.002,.0005)
    join('Sights')
    for ob in keep:ob.name='Frame'
    for j in range(7):box('chalk',-.022,.033,.003+j*.008,.004,.001,.003,.0002)
    for j in range(12):box('steel',-.0378,.02,.033+j*.004,.0017,.007,.001,.0002)
    for side in [-1,1]:
        for j in (0,3,5):
            x=side*.035
            rod('alloy',(x,.004,.125-j*.047),(x+side*.004,.004,.125-j*.047),.004,n=10)
            rod('grip',(x+side*.004,.004,.125-j*.047),(x+side*.005,.004,.125-j*.047),.002,n=6,bevel=0)
        if i==1:continue
        # Moulded polymer stock channels and sling clips
        box('grip',side*.038,.004,.211,.006,.045,.12,.002)
        for j in range(9):box('alloy',side*.041,.004,.165+j*.012,.002,.029,.002,.0004,-.39)
    if i!=1:box('grip',0,.002,.286,.072,.079,.016,.006)
    if i!=1:box('tape',0,.022,.265,.08,.044,.021,.002)
    if i!=1:box('carbon',0,.023,.256,.082,.041,.006,.001)
    keep=[ob for ob in b.context.scene.objects if ob.type=='MESH' and not ob.name.startswith('F07')]
    for ob in keep:ob.name='F07_Frame'
    box('grip',-.043,.016,.021,.014,.014,.104)
    rod('grip',(-.038,.013,.057),(-.08,.013,.057),.008)
    box('grip',-.078,.013,.058,.02,.024,.045,.005)
    for j in range(6):box('grip',-.079,.014,.041+j*.006,.021,.024,.002,.0006)
    join('Bolt')
    for ob in keep:ob.name='Frame'
def aid():
    # Twin rolls, narrow adhesive spools, webbing and a pull tab.
    for side in (-1,1):
        x=side*.057
        rod('chalk',(x,.056,-.079),(x,.056,.079),.054,n=28,bevel=.004)
        for end in (-1,1):
            z=end*.079
            for radius in (.016,.032,.045):ring('sand',x,.056,z,radius,.0016)
            rod('tape',(x,.056,z),(x,.056,z+end*.002),.013,n=14,bevel=0)
        rod('sand',(x,.056,-.034),(x,.056,.034),.055,n=32)
    box('oxy',0,.056,0,.23,.115,.042,.02)
    box('chalk',0,.115,.002,.067,.003,.012,.001)
    box('chalk',0,.115,0,.012,.0033,.034,.001)
    box('tape',.113,.077,0,.059,.01,.034,.004)
    join('Wrap')
    # Gasketed armour spares case with latch, stiffeners and a recessed grip.
    box('coat',0,.058,0,.344,.112,.258,.024)
    box('grip',0,.073,0,.349,.012,.261,.006)
    for side in (-1,1):
        for j in (0,1):
            x=side*(.11+.036*j)
            box('coat',x,.061,0,.019,.12,.26,.007)
        x=side*.094
        box('alloy',x,.072,.131,.047,.055,.012,.004)
        box('carbon',x,.065,.139,.034,.039,.007)
        rod('steel',(x-.021,.086,.143),(x+.021,.086,.143),.005,n=10)
        box('grip',side*.057,.061,.146,.017,.026,.054,.006)
        box('alloy',x,.074,-.131,.057,.029,.012,.003)
    box('grip',0,.061,.172,.122,.026,.021,.008)
    for j in range(5):box('cloth',(j-2)*.017,.061,.172,.006,.028,.022,.002)
    box('cloth',0,.114,0,.17,.004,.17,.002)
    for j in (-1,0,1):
        box('orange',0,.117,j*.032,.098-abs(j)*.021,.003,.016,.001)
    join('Repair')
def gun_finish(mesh,occ):
    # Blender's join retained a separate UV set for every named tool profile.
    # The runtime samples channel zero only, leaving some castings at (0,0).
    # Pack the authored parts into a single physical-scale chart. All three
    # projections use the same length axis for consistent machining direction.
    while len(mesh.uv_layers)>1:mesh.uv_layers.remove(mesh.uv_layers[-1])
    uv=mesh.uv_layers[0] if mesh.uv_layers else mesh.uv_layers.new(name='Machined')
    uv.name='Machined'
    material=['']*len(mesh.vertices)
    names=[m.name for m in mesh.materials]
    for face in mesh.polygons:
        name=names[face.material_index]
        nx,ny,nz=map(abs,face.normal)
        scale=3.43 if name=='walnut' else 4.54545
        axis=0 if nx>=max(ny,nz) else 1 if ny>nz else 2
        for k in face.loop_indices:
            j=mesh.loops[k].vertex_index
            material[j]=name
            x,y,z=mesh.vertices[j].co
            u,v=(y,z) if axis==0 else (x,z) if axis==1 else (y,x)
            uv.data[k].uv=(u*scale+.134,v*scale+.362)
    colors=[]
    for vertex,name,ao in zip(mesh.vertices,material,occ):
        # A fine layer of oxidised paint is rubbed thinner along exposed
        # radii. Keep glass and luminous sight markings at nominal colour.
        x,y,z=vertex.co
        if name in ('steel','alloy','carbon','phosphate','burnished','paint','coat'):
            radius=1-max(map(abs,vertex.normal))
            wear=min(1,radius*5.4)*(.78+.22*sin(x*149+y*376+z*463))
            film=.873+.024*sin(x*108+y*89-z*81)+.019*sin(y*323+x*175+z*463)
            ao=min(1,ao*(film+.174*wear))
        colors.extend((ao,ao,ao,1))
    return colors

i=int(job[1:] if new_gun else job)
if new_gun:
    new_weapon(i)
    join('weapon')
elif i==7:aid()
elif i==6:hardware()
else:
    gun(i)
    join('weapon')
for ob in list(b.context.scene.objects):
    mesh=ob.data
    occ=visibility(mesh,32,.039,.00022)
    values=gun_finish(mesh,occ) if job!='7' else [c for v in occ for c in (v,v,v,1)]
    col=mesh.color_attributes.new('COLOR_0','FLOAT_COLOR','POINT')
    col.data.foreach_set('color',values)
b.context.scene.frame_end=1
b.ops.export_scene.gltf(filepath=str(out/(job+'.glb')),export_format='GLB',export_yup=True,export_animations=True,export_force_sampling=True,export_apply=True,export_vertex_color='ACTIVE')
# One material per subassembly for remote weapons. Bake the original base colors before decimation.
if new_gun or i not in (3,7):
    for ob in list(b.context.scene.objects):
        mesh=ob.data
        mat=mesh.materials
        palette=[m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:] for m in mat]
        color=mesh.color_attributes['COLOR_0']
        cell=[0]*len(mesh.vertices)
        for f in mesh.polygons:
            for v in f.vertices:cell[v]=f.material_index
        for j,p in enumerate(cell):
            c=palette[p];a=color.data[j].color[0]
            color.data[j].color=(a*c[0],a*c[1],a*c[2],1)
        mat.clear()
        near=b.data.materials.new('Lacquer');near.use_nodes=True
        p=near.node_tree.nodes['Principled BSDF']
        p.inputs['Base Color'].default_value=(1,1,1,1)
        p.inputs['Metallic'].default_value=.57
        p.inputs['Roughness'].default_value=.51
        mat.append(near)
        shrink=ob.modifiers.new('Distance geometry','DECIMATE')
        shrink.ratio=.31 if i==2 else .157
        shrink.use_collapse_triangulate=True
    b.ops.export_scene.gltf(filepath=str(out/(job+'-far.glb')),export_format='GLB',export_yup=True,export_animations=False,export_apply=True,export_vertex_color='ACTIVE')
