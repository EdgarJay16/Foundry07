"""Render the purchasable slot 4 skins from the production first-person meshes."""
from pathlib import Path
import sys, math
import bpy as b
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import devcache
b.ops.wm.read_factory_settings(use_empty=True)
devcache.blender(b)
assets = Path(__file__).resolve().parents[1] / 'public' / 'assets'
b.ops.import_scene.gltf(filepath=str(assets / '3.glb'))
items = {o.name.removeprefix('F07_'):o for o in b.context.selected_objects if o.type=='MESH'}
for ob in items.values():
    ob.hide_render=True

scene = b.context.scene
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.cycles.seed=147
scene.render.resolution_x=624
scene.render.resolution_y=624
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.color_depth='8'
scene.render.filepath=str(assets/'melee.png')
scene.world=b.data.worlds.new('Workshop')
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.63,.72,.9,1)
sky.inputs[1].default_value=.41
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=.65
scene.view_settings.look='AgX - Medium High Contrast'
b.ops.object.camera_add(location=(0,0,6))
cam=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=3
scene.camera=cam

def layout(row,names,roll,yaw,pitch):
    meshes=[items[n] for n in names]
    pivot=Matrix(((0,1,0,0),(0,0,1,0),(1,0,0,0),(0,0,0,1)))
    orientation=Matrix.Rotation(roll-math.pi/2,4,'Z') @ Matrix.Rotation(yaw,4,'Y') @ Matrix.Rotation(pitch,4,'X') @ pivot
    bounds=[orientation @ ob.matrix_world @ v.co for ob in meshes for v in ob.data.vertices]
    low=Vector(min(p[k] for p in bounds) for k in range(3))
    high=Vector(max(p[k] for p in bounds) for k in range(3))
    size=high-low
    scale=min(2.86/size.x,.85/size.y)
    transform=Matrix.Translation((0,1-row,0)) @ Matrix.Scale(scale,4) @ Matrix.Translation(-.5*(low+high)) @ orientation
    world={ob:transform @ ob.matrix_world for ob in meshes}
    for ob,matrix in world.items():
        ob.parent=None
        ob.matrix_world=matrix
        ob.hide_render=False
    b.context.view_layer.update()

layout(0,['Sabre'],.17,-.16,.18)
layout(1,['Skillet'],-.09,-.86,.24)
layout(2,['Squeak','Pad'],.04,-1.12,.24)
for place,energy,width,tint in [((-2,3,3),174,3.8,(1,.83,.67)),((3,.6,3),118,.8,(.67,.82,1)),((.2,-1,2),62,.4,(.82,.89,1)),((-1,1,-2),255,2.5,(1,.82,.6))]:
    b.ops.object.light_add(type='AREA',location=place)
    light=b.context.object
    light.rotation_euler=(-Vector(place)).to_track_quat('-Z','Y').to_euler()
    light.data.shape='RECTANGLE'
    light.data.size=width
    light.data.size_y=4.3
    light.data.color=tint
    light.data.energy=energy
b.ops.render.render(write_still=True)
