"""Offline, seeded surface, environment and 48 kHz foley synthesis."""
import devcache
import numpy as np, wave, os
from multiprocessing import Pool
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
out=Path(__file__).resolve().parents[1]/'public'/'assets'
def clamp(x):return np.clip(x,0,1)
def save(name,x):Image.fromarray((clamp(x)*255+.5).astype('uint8')).save(out/(name+'.png'),compress_level=3)
def noise(n,s,h=None):
    a=np.random.randn(h or n,n).astype('f')
    return np.asarray(Image.fromarray(np.pad(a,2,'wrap')).resize((s,s),Image.Resampling.BICUBIC,box=(2,2,n+2,(h or n)+2)))
def surface(i):
    np.random.seed(130+i)
    s=1024
    N=lambda n,h=None:noise(n,s,h)
    patches=N(6)*.53+N(15)*.25+N(33)*.17+N(75)*.14+N(164)*.1+N(325)*.08
    grit=N(s)
    y,x=np.indices((s,s),dtype='f')
    streaks=N(96,3)*.4+N(350,5)*.25+N(800,16)*.19
    pits=clamp((N(200)*.55+grit*.23-.66)*2.8)
    damage=Image.new('L',(s,s))
    pen=ImageDraw.Draw(damage)
    for j in range(550):
        X,Y=np.random.randint(s,size=2)
        a=np.random.rand()*6.28
        for k in range(8 if i==0 else 2):
            a+=np.random.randn()*.5
            l=np.random.exponential(8 if i==0 else 14)
            u,v=X+np.cos(a)*l,Y+np.sin(a)*l
            pen.line((X,Y,u,v),np.random.randint(50,220),1+int(i==0 and j<30))
            X,Y=u,v
    cut=np.asarray(damage).astype('f')/255
    rust=clamp((patches+streaks*.23+.16*grit-.69)*3)
    if i==0:
        seam=clamp(2.1-np.minimum(abs((x+256)%512-256),abs((y+256)%512-256))+grit*.4)
        h=.42+patches*.115+N(105)*.042+grit*.041-pits*.12-cut*.31-seam*.46
        c=.47+patches*.075+grit*.053-pits*.097-cut*.16-seam*.21+N(32)*.021
        wet=clamp((-patches-N(12)*.16+grit*.018-.32)*12)
        r=.68-wet*.59+.065*grit
        c*=1-wet*.22
        metal=.015+wet*.14
        t=np.stack([c*.97,c,c*1.024],-1)
    elif i==1:
        h=.54+patches*.035+grit*.014-cut*.32-rust*.14+pits*.027
        c=.78+patches*.09+streaks*.082+grit*.048+cut*.22
        t=c[...,None]*(1-rust[...,None])+(rust*(1+grit*.25))[...,None]*np.array([.56,.28,.115])
        r=.41+.10*patches+.22*rust+.055*grit+.048*streaks
        metal=.54-rust*.38+cut*.43
    elif i==2:
        mort=clamp(2.5-np.minimum(abs((x+32+32*(y//32%2))%64-32),abs((y+16)%32-16))+grit*.53)
        h=.56+patches*.08+grit*.046-mort*.32-pits*.09
        c=.69+.107*patches+.104*streaks+grit*.046+pits*.06-mort*.19
        r=.71+grit*.086
        t=np.stack([c,c*.91,c*.85],-1)
        metal=c*0
    else:
        twill=np.sin(x*1.57)*np.sin(y*1.57)
        h=.5+.034*twill+.012*grit+.04*patches
        c=.756+.052*patches+grit*.037+twill*.065
        t=np.stack([c,c,c],-1)
        r=.8+.1*twill
        metal=c*0
    dx,dy=[(np.roll(h,1,a)-np.roll(h,-1,a))*2.7 for a in [1,0]]
    v=np.stack([dx,-dy,np.ones_like(h)],-1)
    save('c%d'%i,t)
    save('n%d'%i,.5+.5*v/np.linalg.norm(v,axis=-1,keepdims=True))
    save('m%d'%i,np.stack([clamp(.75+h*.4),r,metal,h],-1))
def front():
    """Two independent periodic advection fields for the incoming smoke front."""
    np.random.seed(711)
    s=256
    def field(falloff):
        f=sum(noise(4<<i,s)*falloff**i for i in range(6))
        return clamp(.5+(f-f.mean())*(.183/f.std()))
    save('front',np.stack((field(.59),field(.72),field(.47)),-1))

def daylight(campus=False):
    np.random.seed(259)
    size=1024 if campus else 1536
    field=sum(noise(4*2**j,size)*(.58**j) for j in range(10))
    def sample(x,y):
        x=(x*320+500)*size/2048;y=(y*320+800)*size/2048
        ix,iy=np.floor(x).astype(int),np.floor(y).astype(int)
        fx,fy=x-ix,y-iy
        def col(y):return field[y%size,ix%size]*(1-fx)+field[y%size,(ix+1)%size]*fx
        return col(iy)*(1-fy)+col(iy+1)*fy
    frames=[]
    for j in range(0,size,64):
        y,x=np.mgrid[j:j+64,0:size*2].astype('f')
        a=(x/size-1)*np.pi
        b=(.5-y/size)*np.pi
        v=np.sin(b);u=np.cos(a)*np.cos(b);w=np.sin(a)*np.cos(b)
        sun=np.array([-.42,.53,1] if campus else [-65,36,-143])
        su,sv,sw=sun/np.linalg.norm(sun)
        d=np.sqrt((u-su)**2+(w-sw)**2+(v-sv)**2)
        k=1/(np.maximum(v,0)+.082)
        t=sample(u*k,w*k*.69)
        cloud=clamp((t-.015)*1.62)*clamp(v*8)
        tuft=clamp((sample(u*k+.055,w*k*.69+.02)-.04)*1.45)
        # Thin marine haze below the broken cloud deck. Keep highlights
        # behind the light vector so the sky and surface reflections agree.
        band=np.exp(-abs(v-.035)*(4.1 if campus else 5.85))
        def rgb(f,c):return f[...,None]*np.array(c,dtype='f')
        blue=rgb(1-band,[.22,.49,.76] if campus else [.228,.421,.642])
        blue+=rgb(band,[.86,.917,.973] if campus else [1,.817,.64])
        scatter=np.exp(-2.52*d)
        blue+=rgb(scatter,[.45,.4,.31] if campus else [.69,.45,.233])
        grey=rgb(1-v*.18,[.60,.715,.82] if campus else [.425,.505,.635])
        grey+=rgb(band,[.20,.167,.114])+rgb(scatter,[.32,.22,.146])
        grey+=rgb((1-tuft)*(.45+scatter)*np.exp(-.7*v),[.646,.534,.377])
        cloud*=.76 if campus else .93
        sky=blue*(1-cloud[...,None])+grey*cloud[...,None]+rgb(np.exp(-13*d),[.77,.67,.485])+rgb(clamp((.012-d)*330),[2,2,2])
        frames.append(np.where((v<0)[...,None],rgb(1+v*.6,[.43,.438,.46]),sky).astype('f'))
    Image.fromarray((clamp(np.vstack(frames))*255).astype('uint8')).save(out/('campus-day.jpg' if campus else 'sky.jpg'),quality=96,subsampling=0)
def sky():
    daylight(True)
    daylight()
    f=noise(8,256)+noise(16,256)*.5+noise(45,256)*.19
    y,x=np.mgrid[-1:1:256j,-1:1:256j]
    save('vapor',clamp(1-x*x-y*y)**2*clamp(.52+.2*f))
    save('halo',np.exp(-np.sqrt(x*x+y*y)*6)*clamp(1-x*x-y*y))
def audio():
    np.random.seed(7)
    for name,l in dict(rifle=1.7,smg=.88,pistol=1.1,blade=.3,metal=.48,stone=.32,splash=.39,click=.12,load=.73,wind=8,turbine=5,steam=5,groan=4,hum=2,win=4,loss=3,ring=2,hit=.19).items():
        t=np.arange(int(48000*l))/48000
        n=np.random.randn(len(t))
        def air(k):return np.convolve(n,np.hanning(k)/np.sqrt(k),mode='same')
        def tone(h):return np.sin(t*2*np.pi*h)
        def tail(k):return np.exp(-t*k)
        if name in ['rifle','smg','pistol']:
            p=dict(rifle=66,smg=107,pistol=87)[name]
            s=(tone(p+105*tail(40))*1.3+air(90)*2)*tail(25)+n*tail(65)+air(16)*tail(14)+air(240)*tail(5)*.42
            s=np.tanh(s*1.65)
            for q in [.078,.147,.323]:s[int(q*48000):]+=.26*s[:-int(q*48000)]
        elif name in ['metal','stone','splash']:
            s=(air(77)+.27*air(12)+tone(125)*.43)*tail(24)
            if name=='metal':s+=(.5*tone(561)+.31*tone(1830)+tone(252)*.46)*tail(13)
            if name=='splash':s+=n*tail(13)*(.5+.45*tone(34))
        elif name=='blade':s=air(45)*np.sin(t/l*np.pi)**4
        elif name in ['click','hit','load']:
            s=(n+.6*tone(1680)+tone(430))*tail(83)
            if name=='hit':s+=tone(1950-t*3400)*tail(21)
            if name=='load':
                for d in [.16,.42,.48,.63]:s+=np.roll(s*tail(50),int(d*48000))
        elif name=='wind':s=air(710)*(.62+.26*tone(.25))+.072*air(48)
        elif name=='turbine':s=tone(48)+tone(96)*.24+.26*tone(97)+.4*air(270)
        elif name=='steam':s=n+air(22)*.44
        elif name=='groan':s=(tone(107+tone(.5))+tone(161.5)+air(100)*.6)*np.sin(t/l*np.pi)**3
        elif name=='hum':s=tone(100)+.34*tone(200)+.05*n
        else:
            s=air(200)*.25*tail(2)
            for j,h in enumerate(dict(win=[73,110,146,220,294,349],loss=[73,69,55,54],ring=[220,220,165])[name]):
                s+=np.roll((tone(h)+.3*tone(h*2.01)+.12*tone(h*3))*tail(2.3)*clamp(t*48),int(j*11200))
        with wave.open(str(out/(name+'.wav')),'wb') as f:
            f.setparams((1,2,48000,0,'NONE',''))
            f.writeframes((s*clamp((l-t)*15)/max(abs(s))*30000).astype('<i2').tobytes())
if __name__=='__main__':
    with Pool(6) as p:
        jobs=[p.apply_async(surface,[i]) for i in range(4)]+[p.apply_async(sky),p.apply_async(audio),p.apply_async(front)]
        for job in jobs:job.get()
