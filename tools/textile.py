"""Tiled fibre / coated fabric and blued metal, physical tile size 22cm."""
from synthesize import noise,save,clamp,np,Pool
from PIL import Image,ImageDraw
def make(i):
 np.random.seed(i*83)
 n=1024
 y,x=np.indices((n,n),dtype=np.float32)
 N=lambda f:noise(f,n)
 g=N(n);macro=N(4)+.63*N(9)+.47*N(18)+.29*N(37)+.19*N(79)+.077*N(224)
 micro=N(280)
 if i==4:
  u=x+N(12)*.49;v=y+N(13)*.58
  weave=np.sin(u*np.pi*.25)*np.sin(v*np.pi*.25)
  rib=np.maximum(np.abs(np.cos(u*np.pi/32)),np.abs(np.cos(v*np.pi/32)))**39
  h=.49+weave*.082+rib*.059+macro*.033+g*.026
  c=.86+.074*macro+.034*g+weave*.05-rib*.047
  r=.84+.032*g+.038*macro;metal=x*0
 elif i==5:
  pores=clamp((micro+g*.28-.82)*1.7)
  h=.42+N(93)*.041+pores*.057+macro*.038+g*.015
  c=.83+.058*macro+.034*micro+.03*g-.043*pores
  r=.75+macro*.072+pores*.083+.039*g;metal=x*0+.03
 else:
  damage=Image.new('L',(n,n));pen=ImageDraw.Draw(damage)
  for j in range(930):
   xx,yy=np.random.randint(n,size=2)
   a=np.random.normal(.18,.74)
   d=1+np.random.exponential(9)
   for X in [xx,xx+n,xx-n]:
    for Y in [yy,yy+n,yy-n]:
     pen.line((X,Y,X+d*np.cos(a),Y+d*np.sin(a)),int(70+np.random.rand()*180))
  cut=np.asarray(damage,dtype=np.float32)/255
  brushing=noise(19,n,960)*.035+noise(888,n,9)*.014
  oil=clamp((macro-.67)*1.36)
  h=.53+.016*macro+.009*g+brushing*.43-cut*.18
  c=.864+macro*.046+brushing+g*.025+cut*.34
  r=.61+.092*macro+.033*micro+.032*g-.17*oil+.07*cut;metal=.71+.2*cut-.18*oil+.04*g
 dx,dy=[(np.roll(h,1,a)-np.roll(h,-1,a))*2.3 for a in [1,0]]
 v=np.stack([dx,-dy,np.ones_like(h)],-1)
 save('c%d'%i,np.stack([c,c*.997,c*.989],-1))
 save('n%d'%i,.5+.5*v/np.linalg.norm(v,axis=-1,keepdims=True))
 save('m%d'%i,np.stack([clamp(.72+h*.49),r,metal,h],-1))
if __name__=='__main__':
 with Pool(3) as p:p.map(make,[4,5,6])

