"""Object-space diffuse visibility baker shared by the two Blender mesh generators."""
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
from math import sin,cos,sqrt
import time
def visibility(mesh,steps=44,span=.109,offset=.00045):
 start=time.monotonic()
 # Equal-area spiral stratified over the unit disk gives a cosine-weighted hemisphere.
 samples=[]
 for j in range(steps):
  f=(j+.5)/steps
  samples.append(V((sqrt(f)*cos(j*2.399963),sqrt(f)*sin(j*2.399963),sqrt(1-f))))
 tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[tuple(p.vertices) for p in mesh.polygons])
 values=[]
 for vert in mesh.vertices:
  n=vert.normal.copy().normalized()
  a=n.orthogonal().normalized();b=n.cross(a)
  matrix=Matrix((a,b,n)).transposed()
  p=vert.co+offset*n
  occ=0
  for seed in samples:
   _,_,face,d=tree.ray_cast(p,matrix@seed,span)
   if face!=None:
    occ+=(1-d/span)**2
  values.append(.234+.766*(1-occ/steps)**1.57)
 # Smooth on the surface, avoiding leaks between seams or different mesh islands.
 av=values[:];degree=[1]*len(values)
 for edge in mesh.edges:
  a,b=edge.vertices
  av[a]+=values[b];av[b]+=values[a]
  degree[a]+=1;degree[b]+=1
 print('Occlusion',mesh.name,len(values)*steps,'rays',round(time.monotonic()-start,2),'seconds')
 return [v*.53+.47*av[j]/degree[j] for j,v in enumerate(values)]

