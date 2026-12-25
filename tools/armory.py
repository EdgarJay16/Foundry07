"""Blender 4.3. Model in metres, in game space. Export the mechanical subassemblies separately."""
import bpy,sys,math,random,os
from mathutils import Vector
from pathlib import Path
from types import SimpleNamespace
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
palette.update(walnut='81503a',burnished='64574a',phosphate='334247')
palette.update(iron='46403b',edge='dacbaf',weld='a5a6a8',blade='6e7881',bone='cec4a4',indigo='1d2a3b',
               banana='ffb712',cream='fff1d8',vinyl='ed392f',ink='143799')
# The bolt rifle has a muted oxide band, distinct from the shotgun hulls.
if job=='w6':palette['oxy']='693c32'
mats={}
for key,value in palette.items():
    m=b.data.materials.new(key);m.use_nodes=True
    node=m.node_tree.nodes['Principled BSDF']
    lift=1.085 if job!='7' and key in ('phosphate','carbon','paint','alloy','burnished','steel','coat') else 1
    node.inputs['Base Color'].default_value=[lift*(int(value[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    node.inputs['Metallic'].default_value=.69 if key in ('steel','alloy','brass','carbon','paint','burnished','phosphate') else .06
    node.inputs['Roughness'].default_value=.26 if key in ('lens','steel') else .4 if key in ('burnished','walnut') else .55
    if key in ('iron','blade','weld','edge'):
        node.inputs['Metallic'].default_value=.84
        node.inputs['Roughness'].default_value={'iron':.52,'blade':.305,'weld':.224,'edge':.188}[key]
    if key in ('vinyl','banana','cream','ink'):node.inputs['Roughness'].default_value=.277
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
api=SimpleNamespace(plate=plate,join=join)
if i in (2,11):
    import handguns
    (handguns.pistol if i==2 else handguns.wheel)(api)
elif new_gun:
    import longguns
    longguns.make(api,i)
elif i==3:
    import melee_props
    melee_props.make(api)
elif i==7:aid()
elif i==6:
    import attachments
    attachments.make(api)
else:
    import receivers
    receivers.make(api,i)
    join('weapon')
for ob in list(b.context.scene.objects):
    mesh=ob.data
    occ=visibility(mesh,32,.039,.00022)
    values=gun_finish(mesh,occ) if job!='7' else [c for v in occ for c in (v,v,v,1)]
    col=mesh.color_attributes.new('COLOR_0','FLOAT_COLOR','POINT')
    col.data.foreach_set('color',values)
b.context.scene.frame_end=1
def lightweight(ob,ratio):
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
    far=b.data.materials.get('Lacquer') or b.data.materials.new('Lacquer')
    far.use_nodes=True
    p=far.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=(1,1,1,1)
    p.inputs['Metallic'].default_value=.57
    p.inputs['Roughness'].default_value=.51
    mat.append(far)
    mesh.uv_layers.active.name='Machined'
    shrink=ob.modifiers.new('Distance geometry','DECIMATE')
    shrink.ratio=ratio
    shrink.use_collapse_triangulate=True

def clear_islands():
    """Discard detached flecks left by collapse at the remote LOD.

    Test the assembled surfaces in world space so the sights and moving
    parts can contact the receiver without combining their draw matrices.
    Preserve UVs and baked corner colours on every surviving face.
    """
    import bmesh
    from mathutils.bvhtree import BVHTree
    parts=list(b.context.scene.objects)
    graph=b.context.evaluated_depsgraph_get()
    reduced=[b.data.meshes.new_from_object(ob.evaluated_get(graph),
              preserve_all_data_layers=True,depsgraph=graph) for ob in parts]
    points=[];triangles=[];starts=[]
    for ob,mesh in zip(parts,reduced):
        start=len(points)
        starts.append(start)
        points.extend(ob.matrix_world@v.co for v in mesh.vertices)
        mesh.calc_loop_triangles()
        triangles.extend(tuple(start+i for i in f.vertices) for f in mesh.loop_triangles)
    parent=list(range(len(points)))
    weight=[1]*len(points)
    def find(i):
        while i!=parent[i]:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    def union(i,j):
        a,b=find(i),find(j)
        if a==b:return
        if weight[b]>weight[a]:a,b=b,a
        parent[b]=a
        weight[a]+=weight[b]
    for i,j,k in triangles:
        union(i,j);union(i,k)
    tree=BVHTree.FromPolygons(points,triangles,all_triangles=True)
    for i,j in tree.overlap(tree):
        union(triangles[i][0],triangles[j][0])
    main=max(range(len(points)),key=weight.__getitem__)
    removed=0
    for ob,mesh,start in zip(parts,reduced,starts):
        ob.modifiers.clear()
        ob.data=mesh
        bm=bmesh.new()
        bm.from_mesh(mesh)
        debris=[v for v in bm.verts if find(start+v.index)!=main]
        removed+=len(debris)
        if debris:
            bmesh.ops.delete(bm,geom=debris,context='VERTS')
            if not bm.faces:raise ValueError('Detached moving part '+ob.name)
            bm.to_mesh(mesh)
            mesh.update()
        bm.free()
    print('Remote LOD removed',removed,'of',len(points),'vertices')

if job=='3':
    # The four cosmetics occupy a single GLB and stay resident across maps.
    # One draw per remote item; the mallet's soft head moves separately.
    for ob in list(b.context.scene.objects):
        other=ob.copy()
        other.data=ob.data.copy()
        other.name=ob.name+'_LOD'
        b.context.scene.collection.objects.link(other)
        lightweight(other,.17)
source={}
if job!='7':
    import patina
    for ob in list(b.context.scene.objects):
        if ob.name.endswith('_LOD'):continue
        # The TW-2 extractor uses the split material index sets of its pair.
        if job=='w10' and ob.name=='F07_Magazine':continue
        source[ob.name]=ob.data.copy()
        patina.consolidate(ob,brushed=job=='w9')
b.ops.export_scene.gltf(filepath=str(out/(job+'.glb')),export_format='GLB',export_yup=True,export_animations=True,export_force_sampling=True,export_apply=True,export_vertex_color='ACTIVE')
# One material per subassembly for remote weapons. Bake the original base colors before decimation.
if new_gun or i not in (3,7):
    for ob in list(b.context.scene.objects):
        if ob.name in source:ob.data=source[ob.name]
        lightweight(ob,.31 if i==2 else .157)
    if job in ('0','1','4','w6','w8'):clear_islands()
    b.ops.export_scene.gltf(filepath=str(out/(job+'-far.glb')),export_format='GLB',export_yup=True,export_animations=False,export_apply=True,export_vertex_color='ACTIVE')
