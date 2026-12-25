"""Closed profiles for the studio prop library. Coordinates are in the Y-up art grid."""
import bpy, bmesh
from math import cos, sin, pi, copysign
from mathutils import Vector

def mm(v):
    return Vector((v[0]*.001,-v[2]*.001,v[1]*.001))

def signed_power(v,k):
    return copysign(abs(v)**k,v)

def form(label,vertices,faces,paint,smooth=False,crease=None):
    """Build shell and restore outside winding for mirrored or reverse-swept sections."""
    geo=bpy.data.meshes.new(label)
    geo.from_pydata([mm(p) for p in vertices],[],faces)
    geo.update()
    if callable(paint):paint=[paint(poly.index) for poly in geo.polygons]
    if isinstance(paint,str):paint=[paint]*len(faces)
    slots={}
    for face,key in zip(geo.polygons,paint,strict=True):
        if key not in slots:
            slots[key]=len(slots)
            geo.materials.append(bpy.data.materials[key])
        face.material_index=slots[key]
        face.use_smooth=smooth
    bm=bmesh.new()
    bm.from_mesh(geo)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if crease is not None:
        for edge in bm.edges:
            edge.smooth=edge.calc_face_angle(0)<crease
    bm.to_mesh(geo)
    bm.free()
    geo.update()
    obj=bpy.data.objects.new(label,geo)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    return obj

def sweep(label,sections,finish,loop=False,smooth=False,crease=None):
    n=len(sections[0])
    assert n>=3 and len(sections)>=2 and all(len(row)==n for row in sections)
    faces=[];paint=[]
    def colour(j,i):
        return finish(j,i) if callable(finish) else finish
    for j in range(len(sections)-int(not loop)):
        nxt=(j+1)%len(sections)
        for i in range(n):
            k=(i+1)%n
            faces.append((j*n+i,j*n+k,nxt*n+k,nxt*n+i))
            paint.append(colour(j,i))
    if not loop:
        faces.extend((tuple(reversed(range(n))),tuple(range((len(sections)-1)*n,len(sections)*n))))
        paint.extend((colour(0,0),colour(len(sections)-2,0)))
    return form(label,[p for row in sections for p in row],faces,paint,smooth,crease)

def revolve(label,axis,centre,profile,paint,n=28,loop=False,phase=0,shape=1):
    """A profile station is axial distance, principal radii, and optional rim colour."""
    origin=Vector(centre)
    a=Vector(axis).normalized()
    u=Vector((0,1,0)) if abs(a.x)>.97 else Vector((1,0,0))
    v=a.cross(u).normalized()
    u=v.cross(a)
    angles=[phase+i*2*pi/n for i in range(n)]
    cs=[(signed_power(cos(i),shape),signed_power(sin(i),shape)) for i in angles]
    rows=[]
    for p in profile:
        rx=p[1]
        ry=p[2] if len(p)>2 and not isinstance(p[2],str) else rx
        rows.append([origin+a*p[0]+u*(x*rx)+v*(y*ry) for x,y in cs])
    def colour(j,k):
        if isinstance(profile[j][-1],str):return profile[j][-1]
        return paint(j,k) if callable(paint) else paint
    return sweep(label,rows,colour,loop,True,.62)

def path(label,vertices,radius,paint,n=9,closed=False):
    """Transport each cross section along the centreline without an external curve object."""
    points=[Vector(p) for p in vertices]
    rings=[]
    u=None
    for j,p in enumerate(points):
        previous=points[j-1] if j or closed else p
        following=points[(j+1)%len(points)] if j+1<len(points) or closed else p
        axis=((p-previous).normalized()+(following-p).normalized()).normalized()
        if u is None:u=axis.orthogonal().normalized()
        v=axis.cross(u).normalized()
        u=v.cross(axis)
        r=radius[j] if isinstance(radius,(tuple,list)) else radius
        rings.append([p+r*(u*cos(2*pi*k/n)+v*sin(2*pi*k/n)) for k in range(n)])
    return sweep(label,rings,paint,closed,True,.95)

def fluting(label,axis,centre,start,end,radius,teeth,paint,depth=.74):
    """Reeded bezel with a narrow polished return on each end."""
    a=Vector(axis).normalized()
    u=Vector((0,1,0)) if abs(a.x)>.9 else Vector((1,0,0))
    v=a.cross(u).normalized()
    u=v.cross(a)
    axis_w=min(abs(end-start)*.21,depth)
    if end<start:axis_w*=-1
    rows=[]
    directions=[u*cos(pi*k/teeth)+v*sin(pi*k/teeth) for k in range(2*teeth)]
    for z,h in [(start,-depth),(start+axis_w,0),(end-axis_w,0),(end,-depth)]:
        rows.append([Vector(centre)+a*z+w*(radius+h+depth*(i%2)) for i,w in enumerate(directions)])
    return sweep(label,rows,paint)
