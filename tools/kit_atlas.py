"""Render the actual first-person GLBs for the loadout in a small transparent atlas."""
import bpy as b
from pathlib import Path
from mathutils import Vector, Matrix
import math,sys
b.ops.wm.read_factory_settings(use_empty=True)
sys.path.insert(0,str(Path(__file__).resolve().parent))
import devcache
devcache.blender(b)
root=Path(__file__).resolve().parents[1]
assets=root/'public'/'assets'
scene=b.context.scene
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=16
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.cycles.seed=93
weapons=['0','1','2','3','4','5','w6','w7','w8','w9','w10','w11']
parts=['Reflex','Scope','Brake','Extension','Stop','Can','Prism','Angle','Quick']
rows=len(weapons)+len(parts)
scene.render.resolution_x=576
scene.render.resolution_y=192*rows
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.color_depth='8'
cache=devcache.ROOT/'armory-atlas'
cache.mkdir(exist_ok=True)
scene.render.filepath=str(cache/'rack-native.png')
proof='--proof' in sys.argv
if proof:
    # Optional subset, e.g. --proof 4,w9. Keep the existing two sidearms
    # as the default and let only known asset keys reach the GLB loader.
    selection=sys.argv[sys.argv.index('--proof')+1:]
    keys=selection[0].split(',') if selection else ['2','w11']
    if len(keys)>6 or len(set(keys))!=len(keys) or any(key not in weapons for key in keys):
        raise ValueError('Choose one to six different weapon IDs')
    weapons=keys
    rows=len(weapons)
    scene.render.resolution_x=1644
    scene.render.resolution_y=408*rows
    scene.cycles.samples=8
    scene.render.filepath=str(root/'review/polish/armory-proof.png')
# Preserve the main camera's pixel density and all world-space lights.
# Two consecutive inventory slots fit a much smaller Cycles working set.
start,count=0,rows
fittings='--fittings' in sys.argv
if fittings:
    import json
    assert not proof and '--strip' not in sys.argv
    transforms=json.loads((devcache.ROOT/'fitting-matrices.json').read_text(encoding='utf-8'))
    rows=count=len(weapons)
    columns=2+len(parts)
    scene.render.resolution_x=480*columns
    scene.render.resolution_y=160*rows
    scene.render.filepath=str(devcache.ROOT/'fittings-render.png')
    scene.cycles.samples=8
    # glTF and Three are Y-up. Bring the runtime mounting transforms to Blender.
    basis=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
    b.ops.import_scene.gltf(filepath=str(assets/'6.glb'))
    library={o.name.split('.')[0].removeprefix('F07_'):o for o in b.context.selected_objects if o.type=='MESH'}
    assert all(id in library for id in parts)
    for o in library.values():o.hide_render=True
if '--strip' in sys.argv:
    if proof:raise ValueError('Proofs and atlas jobs have different camera ratios')
    start=int(sys.argv[sys.argv.index('--strip')+1])*2
    count=min(2,rows-start)
    if start<0 or count<1:raise ValueError('Invalid atlas interval')
    scene.render.resolution_y=192*count
    scene.render.filepath=str(cache/f'strip-{start:02d}.png')
scene.world=b.data.worlds.new('Open shade')
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.63,.72,.9,1)
sky.inputs[1].default_value=.56
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=.7
scene.view_settings.look='AgX - Medium High Contrast'
def orient(point, dest=(0,0,0)):
    return (Vector(dest)-Vector(point)).to_track_quat('-Z','Y').to_euler()
def wood_preview(mesh):
    # The game builds walnut at load time in furniture.mjs. Recreate its
    # longitudinal grain here so the icon isn't a flat, bright lacquer swatch.
    for material in {m for ob in mesh for m in ob.data.materials if m}:
        if material.name.split('.')[0]!='walnut' or not material.use_nodes:continue
        nodes=material.node_tree.nodes
        link=material.node_tree.links.new
        shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        base=shader.inputs['Base Color']
        coords=nodes.new('ShaderNodeTexCoord')
        axis=nodes.new('ShaderNodeVectorMath');axis.operation='MULTIPLY'
        axis.inputs[1].default_value=(3.2,65,1)
        link(coords.outputs['UV'],axis.inputs[0])
        pores=nodes.new('ShaderNodeTexNoise')
        pores.inputs['Scale'].default_value=1.2
        pores.inputs['Detail'].default_value=3
        pores.inputs['Distortion'].default_value=.245
        link(axis.outputs[0],pores.inputs['Vector'])
        tone=nodes.new('ShaderNodeValToRGB')
        stops=tone.color_ramp.elements
        stops[0].position=.295;stops[0].color=(.11,.079,.061,1)
        stops[1].position=.64;stops[1].color=(.95,.89,.71,1)
        stops.new(.48).color=(.41,.38,.28,1)
        link(pores.outputs['Fac'],tone.inputs['Fac'])
        paint=nodes.new('ShaderNodeMixRGB');paint.blend_type='MULTIPLY'
        paint.inputs[0].default_value=1
        if base.is_linked:link(base.links[0].from_socket,paint.inputs[1])
        else:paint.inputs[1].default_value=base.default_value
        link(tone.outputs['Color'],paint.inputs[2]);link(paint.outputs[0],base)
        shader.inputs['Roughness'].default_value=.51
# XY is the camera plane. Transform the kit into a single, stable preview orientation.
R=Matrix.Rotation(.137,4,'X')@Matrix.Rotation(-.27,4,'Y')@Matrix(((0,1,0,0),(0,0,1,0),(1,0,0,0),(0,0,0,1)))
if proof:
    R=Matrix.Rotation(.35,4,'X')@Matrix.Rotation(math.pi-.49,4,'Y')@Matrix(((0,1,0,0),(0,0,1,0),(1,0,0,0),(0,0,0,1)))
def layout(objs,row):
    coords=[R@ob.matrix_world@Vector(v) for ob in objs for v in ob.bound_box]
    low=Vector([min(p[i] for p in coords) for i in range(3)])
    high=Vector([max(p[i] for p in coords) for i in range(3)])
    delta=high-low
    factor=min((3.89 if proof else 2.82 if row<len(weapons) else .91)/delta.x,.867/delta.y)
    matrix=Matrix.Translation(Vector((0,(rows-1)/2-row,0)))@Matrix.Scale(factor,4)@Matrix.Translation(-(low+high)/2)@R
    transforms={ob:matrix@ob.matrix_world for ob in objs}
    for ob,tf in transforms.items():
        ob.parent=None
        ob.matrix_world=tf
    b.context.view_layer.update()
def fitting_row(mesh,row):
    # Aligned frames keep the receiver stationary while hovering parts.
    cells=[(o,1 if o.name.split('.')[0]=='F07_Sights' else 0) for o in mesh]
    for key,values in transforms[row].items():
        ob=library[key].copy()
        b.context.collection.objects.link(ob)
        ob.parent=None
        ob.hide_render=False
        mat=Matrix([values[k:k+4] for k in range(0,16,4)]).transposed()
        ob.matrix_world=basis@mat@basis.inverted()
        cells.append((ob,2+parts.index(key)))
    b.context.view_layer.update()
    coords=[R@ob.matrix_world@Vector(v) for ob,col in cells for v in ob.bound_box]
    low=Vector([min(p[i] for p in coords) for i in range(3)])
    high=Vector([max(p[i] for p in coords) for i in range(3)])
    delta=high-low
    matrix=Matrix.Scale(min(2.87/delta.x,.925/delta.y),4)@Matrix.Translation(-(low+high)/2)@R
    poses=[(ob,Matrix.Translation(Vector((3*(col-(columns-1)/2),(rows-1)/2-row,0)))@matrix@ob.matrix_world) for ob,col in cells]
    for ob,tf in poses:
        ob.parent=None
        ob.matrix_world=tf
    b.context.view_layer.update()
for i,key in enumerate(weapons+([] if proof or fittings else ['6'])):
    if key=='6':
        if start+count<=len(weapons):continue
    elif not start<=i<start+count:continue
    b.ops.object.select_all(action='DESELECT')
    b.ops.import_scene.gltf(filepath=str(assets/(key+'.glb')))
    mesh=[o for o in b.context.selected_objects if o.type=='MESH']
    if key=='3':
        for ob in mesh:
            if ob.name.split('.')[0]!='F07_weapon':ob.hide_render=True
            else:ob.matrix_world=Matrix.Rotation(-1.41,4,'X')@ob.matrix_world
        b.context.view_layer.update()
        mesh=[ob for ob in mesh if not ob.hide_render]
    if key in ('w10','w11'):wood_preview(mesh)
    if key=='6':
        for j,label in enumerate(parts):
            row=len(weapons)+j
            group=[o for o in mesh if o.name=='F07_'+label]
            if start<=row<start+count:layout(group,row)
            else:
                for ob in group:ob.hide_render=True
    else:
        if proof and key=='2':
            b.ops.object.select_all(action='DESELECT')
            b.ops.import_scene.gltf(filepath=str(assets/'6.glb'))
            kit=['Reflex','Can']
            for ob in list(b.context.selected_objects):
                name=ob.name.split('.')[0].removeprefix('F07_')
                if name not in kit:b.data.objects.remove(ob,do_unlink=True)
                else:
                    if name=='Reflex':
                        ob.scale=(.48,)*3
                        ob.location=(0,-.017,.004)
                    else:
                        ob.scale=(.73,)*3
                        ob.location=(0,.21,.00216)
                    mesh.append(ob)
            for ob in mesh:
                if ob.name.startswith('F07_Sights'):ob.hide_render=True
            b.context.view_layer.update()
        if fittings:fitting_row(mesh,i)
        else:layout(mesh,i)
b.ops.object.camera_add(location=(0,(rows-count)/2-start,14))
camera=b.context.object
camera.rotation_euler=(0,0,0)
camera.data.type='ORTHO'
camera.data.ortho_scale=count*max(1,scene.render.resolution_x/scene.render.resolution_y)
scene.camera=camera
for direction,strength,tint in [((-1,2,1.5),4.2,(1,.87,.65)),((1,-2,1),2.6,(.57,.78,1)),((.6,1.5,-1),9,(.85,.9,1))]:
    b.ops.object.light_add(type='SUN',location=direction)
    l=b.context.object;l.rotation_euler=orient(direction)
    l.data.energy=strength;l.data.angle=.53;l.data.color=tint
for x,z,k,tint in [(2,2,310,(.8,.92,1)),(-1.8,2,333,(1,.86,.68)),(-1,-2,647,(1,.69,.38))]:
    b.ops.object.light_add(type='AREA',location=(x,0,z))
    l=b.context.object;l.rotation_euler=orient((x,0,z))
    l.data.shape='RECTANGLE';l.data.size=.9;l.data.size_y=rows+2
    l.data.energy=k*(rows+2)/14;l.data.color=tint
b.ops.render.render(write_still=True)
