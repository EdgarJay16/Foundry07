"""One submitted surface per finish and moving part, independent of paint count.

Assigning glTF materials per accent meant every brass primer, etching and
seam re-drew a whole subassembly. Paint lives on corners now. Silhouette,
UVs and hard edges are left untouched, including sharp two-tone boundaries.
"""
from math import sin, cos
import bpy

# Colour is baked into the glTF vertex stream, in linear light. Texture and
# response stay independent for the different physical classes.
coatings={
    'Cast':(.63,.455),
    'Inlay':(.79,.326),
    'GripSkin':(.034,.613),
    'Weave':(.041,.719),
    'Varnish':(.017,.29),
    'Grind':(.866,.261),
    'Bore':(.045,.941),
}

def recipe(name):
    if name=='walnut':return name
    if name in ('edge','blade','weld'):return 'Grind'
    if name in ('vinyl','banana','cream','ink'):return 'Varnish'
    if name in ('indigo','tape','cloth','bone'):return 'Weave'
    if name in ('grip','chalk','orange','oxy'):return 'GripSkin'
    if name in ('steel','brass'):return 'Inlay'
    if name=='baffle':return 'Bore'
    return 'Cast'

def surface(key):
    m=bpy.data.materials.get(key)
    if not m:
        m=bpy.data.materials.new(key)
        m.use_nodes=True
        inputs=m.node_tree.nodes['Principled BSDF'].inputs
        inputs['Base Color'].default_value=(1,1,1,1)
        inputs['Metallic'].default_value,inputs['Roughness'].default_value=coatings[key]
    return m

def consolidate(ob,*,brushed=False):
    g=ob.data
    count=len(g.vertices)
    source=list(g.materials)
    base=[m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3] for m in source]
    finish=[recipe(m.name) for m in source]
    # Preserve the original dye for wood. Both the runtime and the Cycles
    # inventory renderer lay their own grain over the sealed walnut.
    for j,key in enumerate(finish):
        if key=='walnut':base[j]=(1,1,1)
    # Difference between adjacent face normals gives a true exposure signal
    # even when a flat polygon shares points with a weighted bevel. Use only
    # convex edges and mask by AO; concave joints keep their dark finish.
    curvature=[0.0]*count
    for f in g.polygons:
        n=f.normal
        q=f.center
        for i in f.vertices:
            v=g.vertices[i]
            bend=min(1,max(0,1-n.dot(v.normal)))
            if bend>curvature[i] and (v.co-q).dot(v.normal)>.00012:
                curvature[i]=bend
    prev=g.color_attributes['COLOR_0']
    ao=[v.color[0] for v in prev.data]
    g.color_attributes.remove(prev)
    col=g.color_attributes.new('COLOR_0','FLOAT_COLOR','CORNER')
    slots={};indexes=[]
    values=[0.0]*len(g.loops)*4
    wear=[]
    polish=[]
    for v in g.vertices:
        x,y,z=v.co
        angle=min(1,4.1*curvature[v.index])
        detail=.46+.2*cos(365*x-585*y-292*z)+.25*sin(141*x+843*y+317*z)+.09*sin(366*x+1038*y-982*z)
        bloom=max(0,ao[v.index]-.39)*(.12+.63*detail)*angle
        if brushed:
            # Thin exposed lips pick up highlights, but not the protected
            # faces under the guards. The machining grain runs along the bore.
            tooth=.024*sin(1137*x+2592*z+68*y)+.018*cos(708*z-53*y+31*x)
            polish.append(.981+tooth+.072*angle*max(0,ao[v.index]-.43))
            wear.append(min(.335,bloom*bloom*1.83))
        else:
            wear.append(min(.31,bloom*bloom*1.61))
    for f in g.polygons:
        i=f.material_index
        key=finish[i]
        if key not in slots:slots[key]=len(slots)
        indexes.append(slots[key])
        metal=key=='Cast'
        gain=1.06 if key=='Cast' else .971 if key=='Inlay' else 1
        r,b,c=base[i]
        for k in f.loop_indices:
            j=g.loops[k].vertex_index
            bright=ao[j]*gain
            if brushed and metal:bright*=polish[j]
            w=wear[j] if metal else 0
            values[4*k:4*k+4]=[bright*(r+(.398-r)*w),bright*(b+(.376-b)*w),bright*(c+(.353-c)*w),1]
    col.data.foreach_set('color',values)
    g.color_attributes.active_color_index=0
    g.materials.clear()
    for key in slots:
        material=surface(key)
        if brushed and key in ('Cast','GripSkin'):
            inputs=material.node_tree.nodes['Principled BSDF'].inputs
            if key=='Cast':
                inputs['Metallic'].default_value=.691
                inputs['Roughness'].default_value=.405
            else:inputs['Roughness'].default_value=.584
        g.materials.append(material)
    g.polygons.foreach_set('material_index',indexes)
    g.update()
