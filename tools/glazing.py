"""Procedural wired glazing. Red is dirt, green is transmission, blue is fracture reflection."""
import devcache
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from synthesize import save,clamp,noise
np.random.seed(315)
n=1024
y,x=np.indices((n,n),dtype=np.float32)
f=noise(14,n)*.63+noise(61,n)*.19+noise(238,n)*.12+noise(799,n)*.104
rain=noise(123,n,7)*.4+noise(634,n,13)*.23+noise(283,n,4)*.31
dust=np.exp(-np.minimum(np.minimum(x,n-x),np.minimum(y,n-y))/82)
grime=clamp(.38+.24*f+.23*rain+.45*dust)
grid=np.maximum(np.abs(np.cos(np.pi*(x+.436*y)/32)),np.abs(np.cos(np.pi*(x-.436*y)/32)))**150
cracks=Image.new('L',(n,n))
d=ImageDraw.Draw(cracks)
r=np.random.default_rng(89)
def fracture(p,angle,length,depth):
 x,y=p
 for j in range(int(length/12)):
  angle+=r.normal(0,.108)
  x2,y2=x+np.cos(angle)*12,y+np.sin(angle)*12
  d.line((x,y,x2,y2),fill=int(170+r.random()*85),width=1+depth//2)
  if depth and r.random()<.053:fracture((x2,y2),angle+r.choice([-1,1])*r.uniform(.46,1.18),length*r.uniform(.06,.32),depth-1)
  x,y=x2,y2
for k in range(9):fracture((741,278),k*np.pi*2/9,r.uniform(161,630),2)
c=np.asarray(cracks).astype('f')/255
frost=np.asarray(cracks.filter(ImageFilter.GaussianBlur(4))).astype('f')/255
save('pane',np.stack([grime,clamp((1-grime*.69)*(1-grid*.41)-c*.7),clamp(c+.35*frost)],axis=-1))

