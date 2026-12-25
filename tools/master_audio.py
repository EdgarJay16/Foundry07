"""Edit this season's dry Beatra takes, retaining original local foley.
Usage: Dev.cmd python tools/master_audio.py SOURCE PRIOR_ASSETS
SOURCE holds 24 PCM takes, named as below. PRIOR_ASSETS is the pristine
pre-season assets directory. The existing lobby score is a separate master.
"""
from pathlib import Path
import sys,wave
import numpy as np
from field_recording import DURATIONS,SHOTS,variations,RATE,OUT

def read(p):
    with wave.open(str(p),'rb') as f:
        if f.getnchannels()!=1 or f.getsampwidth()!=2:raise ValueError(str(p))
        y=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2')/32768.
        return y,f.getframerate()

def render_take(y,source_rate,start,n,pitch,low,air,highpass=38):
    # Band-limited resampling for 24k dry files, followed by two broad shelves.
    s=max(0.,start)*source_rate
    x=s+np.arange(n)*pitch*source_rate/RATE
    a=np.floor(x).astype(int)
    z=np.zeros(n)
    for k in range(-10,12):
        off=(a+k)-x
        z+=np.take(y,a+k,mode='clip')*np.sinc(off)*np.sinc(off/11)
    z[x>=len(y)]=0
    f=np.fft.rfftfreq(2*n,1/RATE)
    h=(1+low/(1+(f/208)**2))*(1+air*(f/2350)**2/(1+(f/2350)**2))
    h*=f**2/(highpass**2+f**2)
    return np.fft.irfft(np.fft.rfft(z,2*n)*h)[:n]

def unit(x):return x/max(1e-7,np.std(x))
def db(x):return 20*np.log10(max(1e-7,np.std(x)))
def master(x,level,key):
    # Taper the tails well before the loop or voice boundary. Never normalize
    # after hard clipping. Preserve a short transient for the first contact.
    t=np.arange(len(x))
    x=x*np.minimum(t/19,1)*np.minimum(t[::-1]/min(.126*RATE,.27*len(x)),1)**2
    if key in SHOTS or key in ('metal','splash','stone','quiet','tile'):
        x*=np.minimum(t[::-1]/(.048*RATE),1)**2
    aim=10**(level/20)
    g=aim/np.std(x)
    for _ in range(6):
        a=.911*np.tanh(x*g/.911)
        g*=aim/np.std(a)
    assert abs(level-db(a))<.18,(key,level,db(a))
    assert .35<a.max(initial=0) or np.max(np.abs(a))>.35
    return a

def write(p,y):
    with wave.open(str(p),'wb') as f:
        f.setparams((1,2,RATE,0,'NONE','NONE'))
        f.writeframes(np.rint(32767*y).astype('<i2').tobytes())

if __name__=='__main__':
    source,prior=map(Path,sys.argv[1:3])
    assert prior.resolve()!=OUT.parent.resolve()
    steps={'metal':[0,1,1.99,3,4,5.99],'stone':[.008,1.931,3.79,5.80,1.933,.009],'splash':[0,.99,1.99,2.99,4.001,4.99]}
    start={'pistol':.049,'pdw':.004,'blade':.823,'katana':.281,'pan':.014,'bolt':1.532,'release':1.91,'seat':1.785,'hit':.006}
    shift={'blade':1.29,'katana':1.19,'seat':1.098,'hammer':1.22,'release':1.08,'stone':1.1,'pdw':1.12,'heavy':.94,'pan':1.13}
    # Start the secondary plate clasp and seat behind the primary attack.
    second={'plate':('seat',.051,.09,.29),'bolt':('bolt',1.026,0,.33),'release':('release',.302,.065,.25),
            'pan':('knife',.822,0,.31),'hammer':('knife',.813,0,.32),'katana':('knife',.861,0,.24)}
    banks=[k for k in SHOTS if k!='quiet']+list(steps)+['bolt','release','seat','blade','katana','pan','hammer','plate','kill','hit']
    if '--melee' in sys.argv:banks=['blade','katana','pan','hammer']
    for k in banks:
        raw,rate=read(source/(('knife' if k=='blade' else k)+'.wav'))
        for i in range(1 if k=='hit' else variations(k)):
            orig='blade' if k in ['pan','hammer','katana'] else k
            name='hit.wav' if k=='hit' else 'field/'+orig+str(i)+'.wav'
            old,f=read(prior/name)
            assert f==RATE
            n=round(RATE*DURATIONS[k]) if k!='hit' else len(old)
            old=np.pad(old[:n],(0,max(0,n-len(old))))
            pitch=shift.get(k,1)*[.996,.969,1.035,1.017,.917,1.099][i]
            offset=steps[k][i] if k in steps else start.get(k,0)
            low=(.25 if k in SHOTS else -.17)+[.04,-.05,.1,0,.14,-.07][i]
            body=render_take(raw,rate,offset,n,pitch,low,[0,.18,-.07,.08,.09,.15][i],33 if k in SHOTS else 60)
            # The right palm reaches its strike at ~105 ms, not frame zero.
            # Keep the original sleeve motion audible through anticipation.
            if k in ('hammer','pan'):
                hold=round((.094 if k=='hammer' else .103)*RATE)
                body=np.pad(body[:-hold],(hold,0))
                body[hold:hold+48]*=np.linspace(0.,1.,48)
            dry=.41 if k in SHOTS else (.19 if k in second else .28)
            mix=unit(body)+dry*unit(old)
            if k in second:
                clip,at,delay,amount=second[k]
                first,sr=read(source/(clip+'.wav'))
                chunk=unit(render_take(first,sr,at,n,pitch*1.2,-.35,.16))
                gap=round(delay*RATE)
                mix[gap:]+=amount*chunk[:n-gap]
            # Preserve the timbre of the receiver across different mechanical takes.
            # Each filter uses a broad, continuous curve in octaves.
            contour={
                'rifle':[(115,3.8),(360,-2.7),(2700,2.6)],
                'single':[(78,3.2),(235,-4.3),(5800,4.3)],
                'heavy':[(57,4.6),(138,-3.3),(515,4.7),(3900,-3.5)],
                'twin':[(54,-3.2),(195,5.2),(710,-2.7),(1570,2.9)]
            }
            if k in contour:
                bins=np.fft.rfftfreq(n*2,1/RATE)+1
                spectrum=sum(gain*np.exp(-.5*(np.log2(bins/f0)/.47)**2) for f0,gain in contour[k])
                mix=np.fft.irfft(np.fft.rfft(mix,2*n)*10**(spectrum/20))[:n]
            level=min(-16.6,max(-21.7,db(old)))
            if k in ['katana','blade','pan','hammer']:level=-19
            if k=='plate':level=-22.1
            data=master(mix,level,k)
            if k in ('blade','katana','pan','hammer'):
                block=RATE//100
                rms=np.std(data[:n//block*block].reshape(-1,block),axis=1)
                assert 8<=np.argmax(rms)<=15,(k,i,np.argmax(rms))
            write((OUT/(k+str(i)+'.wav') if k!='hit' else OUT.parent/'hit.wav'),data)
        print(k,round(n/RATE,3),round(db(data),1))
