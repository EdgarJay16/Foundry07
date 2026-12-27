"""Bake local contact darkening, asphalt repairs and fixture irradiance in the XZ plane."""
import devcache
import subprocess,json,os,sys
from PIL import Image,ImageDraw,ImageFilter
import numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
# Always bake the production Foundry layout, even from a school/train test shell.
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {blocks,lamps} from './public/world.mjs';console.log(JSON.stringify({blocks,lamps}))"],cwd=root,env={**os.environ,'F07_MAP':'foundry'}))
s=12
size=(300*s,200*s)
mask=Image.new('L',size);pat=Image.new('L',size)
g=ImageDraw.Draw(mask)
for b in data['blocks']:
    if b['lo']<.3 and b['hi']>.1:
        rect=((150+b['l'])*s,(100+b['n'])*s,(150+b['r'])*s,(100+b['s'])*s)
        if 'angle' in b:
            u,v=np.cos(b['angle']),np.sin(b['angle'])
            g.polygon([((150+b['x']+x*u-z*v)*s,(100+b['z']+x*v+z*u)*s) for x,z in [(-.596,-1.312),(.596,-1.312),(.596,1.312),(-.596,1.312)]],255)
        elif 'radius' in b:g.ellipse(rect,255)
        else:g.rectangle(rect,255)
ao=np.ones(size[::-1],'f')
for rad,d in [(1,.65),(4,.44),(17,.26),(54,.26)]:ao-=np.asarray(mask.filter(ImageFilter.GaussianBlur(rad)))*(d/255)
l=np.zeros_like(ao)
for b in data['lamps']:
    if b['y']!=0 or b['cyan']:continue
    x,z=[int((k+b[u])*s) for k,u in [(150,'x'),(100,'z')]]
    r=10*s
    i,j=max(z-r,0),max(x-r,0)
    q=l[i:z+r,j:x+r]
    Y,X=np.ogrid[:q.shape[0],:q.shape[1]]
    q+=np.exp(-((Y+i-z)**2+(X+j-x)**2)/(s*4.1)**2)
rng=np.random.default_rng(780)
def f(n):
    return np.asarray(Image.fromarray(rng.random((n,n)).astype('f')).resize(size,Image.Resampling.BICUBIC))
d=ImageDraw.Draw(pat)
for lane in [-110,-70,-30,10,50,90,130]:
    x=(lane+150)*s
    for z in range(113,197,4):
        d.rectangle((x,z*s,x+2,(z+2.6)*s),180)
for z in [25,46,50,58,62,69,96,-28]:
    for side in [-1,1]:d.line((0,(100+z)*s+side*3,size[0],(100+z)*s+side*3),210,2)
for i in range(260):
    x,z=rng.integers([0,0],size)
    for k in range(11):
        u,v=x+rng.integers(-10,9),z+rng.integers(-4,16)
        d.line((x,z,u,v),25);x,z=u,v
paint=np.asarray(pat)*np.float32(1/255)*f(1300)
wet=f(48)*.45+f(110)*.29+f(260)*.19+f(520)*.07
# Rain reaches open bays from exposed edges. Leave a damp but less mirror-like
# film under workshop roofs, preserving the worn tracks through each doorway.
shelter=Image.new('L',size)
for b in data['blocks']:
    if b.get('tag')=='shopRoof':
        ImageDraw.Draw(shelter).rectangle(((b['l']+150)*s,(b['n']+100)*s,(b['r']+150)*s,(b['s']+100)*s),255)
wet*=1-np.asarray(shelter.filter(ImageFilter.GaussianBlur(s*1.68)),dtype='f')*(.235/255)
# Worn forklift tracks, drainage joints and aggregate variation in lamp pools.
wear=Image.new('L',size)
pen=ImageDraw.Draw(wear)
for _ in range(124):
    X=rng.uniform(-141,141)
    Z=rng.choice([45,70,76,83,-38,-52,-25,7,21])
    points=np.linspace(0,rng.uniform(8,23),68)
    angle=rng.uniform(-1.7,1.7)
    curve=rng.uniform(-.067,.067)
    dx=points*np.cos(angle+points*curve)
    dz=points*np.sin(angle+points*curve)
    for k in (-.78,.78):
        a=(X+dx-k*np.sin(angle+points*curve)+150)*s
        b=(Z+dz+k*np.cos(angle+points*curve)+100)*s
        pen.line(list(zip(a,b)),78,3)
        for j in range(0,len(a)-1,3):
            pen.line((a[j],b[j],a[j+1],b[j+1]),130,2)
scuffs=np.asarray(wear.filter(ImageFilter.GaussianBlur(.81))) * np.float32(1/255)
erosion=(1-scuffs*(.38+.32*f(1430)))*(.86+f(811)*.23)
# The red channel also modulates the albedo. Preserve indirect light under
# projecting edges; AO should not punch opaque holes into the floor.
dry=np.maximum(.36,(.27+.73*np.clip(ao,0,1))*(.52+f(56)*.24+wet*.47)*erosion)
pool=l*ao*(.28+.54*erosion+.15*f(130))
arr=np.stack([(np.clip(v,0,1)*255).astype('uint8') for v in (dry,pool,paint,wet*.95+.029*erosion)],-1)
Image.fromarray(arr).save(root/'public/assets/yard.png')
# The browser prefers this packed variant on medium and high presets.
subprocess.run([sys.executable,root/'tools/stream-textures.py','--yard'],check=True)
