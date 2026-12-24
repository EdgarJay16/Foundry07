"""Offline stereo audition of the game stems. No imported recordings or browser capture.
Run Dev.cmd python tools/field-preview.py from the development branch.
"""
from field_recording import ROOT, OUT, RATE, db
import numpy as np
import wave

TARGET=ROOT/'review'/'polish'/'field-preview.wav'
TARGET.parent.mkdir(parents=True,exist_ok=True)
SECONDS=21.5
N=round(RATE*SECONDS)
rng=np.random.default_rng(70621)
mix=np.zeros((N,2),np.float32)
sends=np.zeros((2,N,2),np.float32)

def read(key):
    with wave.open(str(OUT/(key+'.wav')),'rb') as src:
        assert src.getframerate()==RATE and src.getsampwidth()==2
        data=np.frombuffer(src.readframes(src.getnframes()),'<i2').reshape(-1,src.getnchannels())
    return data.astype('f')/32767

def deposit(buffer,x,c,t,gain=1):
    j=round(t*RATE)
    n=min(N-j,len(x))
    if n>0:buffer[j:j+n,c]+=x[:n]*gain

def darken(x,cut):
    if cut>16000:return x
    # One-pole air loss and a second pass around hard obstructions.
    taps=np.exp(-2*np.pi*cut/RATE*np.arange(96)).astype('f')
    taps/=taps.sum()
    filtered=np.convolve(x,taps,'full')[:len(x)]
    if cut<2500:filtered=np.convolve(filtered,taps,'full')[:len(x)]
    return filtered

def event(key,t,gain,pan=0,metres=0,rate=1,send=.45,room=0,wall=0,shot=False):
    x=read(key)[:,0]
    if rate!=1:
        x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x).astype('f')
    ref=10 if shot else 5.25
    level=gain*min(1,ref/max(1,metres))*np.exp(-wall*(.62 if shot else .93))
    t+=metres/(343 if room else 341)
    cutoff=min((17900 if shot else 16100)*np.exp(-.0165*max(0,metres-3)),18200*np.exp(-2.22*wall))
    x=darken(x,cutoff)
    # The audition approximates the direct arrival with interaural delays
    # and a head shadow. The live game uses the browser's actual HRTF.
    for c in (0,1):
        side=pan*(2*c-1)
        opposite=max(0,-side)
        at=t+.00059*opposite
        amount=level*np.sqrt(.5+.455*side)
        direct=darken(x,18000-13700*opposite)
        deposit(mix,direct,c,at,amount)
        deposit(sends[room],direct,c,at,amount*send)
    if shot:
        taps=[(.011,-.45,6430,.103),(.023,.52,4980,.114),(.046,.56,3750,.044),(.072,-.65,2900,.033)] if room else [
            (.024,-.56,5290,.024),(.041,.61,4310,.026),(.118,.66,2190,.103),(.183,-.71,1640,.085)]
        for delay,pole,cut,tail in taps:
            y=darken(x,cut)
            for c in (0,1):deposit(mix,y,c,t+delay,level*tail*send*np.sqrt(.5+.5*pole*(2*c-1)))

def ambience(key,begin,end,vol,offset=0):
    x=read(key)
    length=round((end-begin)*RATE)
    phase=np.arange(length)
    env=np.minimum(1,np.minimum(phase,length-phase-1)/(.63*RATE)).astype('f')
    env=env*env*(3-2*env)*vol
    for side in (0,1):deposit(mix,x[(phase+offset)%len(x),side%x.shape[1]]*env,side,begin)

def footsteps(key,t,number,period,pan,metres=0,room=0,wall=0,first=0):
    for i in range(number):
        at=t+i*period
        angle=pan+.098*(-1 if i%2==0 else 1)
        level=.41 if metres else .238
        event(key+str((first+i)%6),at,level,angle,metres,.985 if i%2==0 else 1.031,.38,room,wall)
        event('gear'+str(i%4),at+.048,level*.163,angle,metres,.991,.3,room,wall)

def burst(key,t,count,interval,pan,metres=0,room=0,send=1,level=.78):
    for i in range(count):
        at=t+interval*i
        event(key+str(i%4),at,level,pan,metres,rng.uniform(.986,1.015),send,room,0,True)
        if not metres and key not in ('twin','single'):
            event('case'+str(i%4),at+rng.uniform(.3,.44),.063,.31,0,rng.uniform(.96,1.09),.32,room)

# Coastal morning. Steel footsteps, a near battle rifle, return fire from
# the left, a confirmed pass, manual bolt travel and the puddle crossing.
ambience('draught',0,6.39,.234,61488)
ambience('surf',0,6.32,.193,9427)
ambience('roomtone',0,6.33,.053)
event('wren1',.17,.097,.46,8.4,1.01,.09)
footsteps('metal',.47,3,.377,.01,first=2)
burst('heavy',1.687,3,.143,.06,send=1.07)
burst('belt',2.352,6,.094,-.76,26,send=.87,level=.694)
event('passby1',2.689,.229,-.54,1.25,1.047,.16)
burst('rifle',3.116,1,.33,.81,39,send=1.07)
burst('single',3.925,1,1,.02,send=1.25,level=.814)
event('cycle0',4.208,.33,.18,0,.93)
event('bolt1',4.473,.39,.16,0,.856)
event('case2',4.713,.079,.32,0,.95)
footsteps('splash',5.112,2,.412,0)

# The same listener enters a four-storey school. A footfall overhead is
# occluded by concrete, then the open gallery carries the approaching steps.
ambience('atrium',5.548,SECONDS,.17,51837)
ambience('roomtone',5.61,SECONDS,.176,72331)
ambience('draught',5.7,SECONDS,.057)
footsteps('tile',5.826,3,.309,-.4,3.6,1,1.33,first=1)
footsteps('tile',6.918,3,.326,.55,4.45,1,first=3)
burst('quiet',8.048,5,.084,-.12,room=1,send=.23,level=.423)
burst('twin',9.064,2,.205,.018,room=1,send=1.13)
# TW-2 break action, twin shell ejection and reload.
for i,(progress,key,amount,left,rate) in enumerate([
    (.028,'rustle',.19,-.05,1),(.102,'release',.67,.08,.82),(.172,'strip',.55,.04,.71),
    (.264,'release',.48,-.12,1.12),(.283,'release',.41,.12,1.16),
    (.399,'husk',.24,-.33,.86),(.424,'husk',.21,.32,.95),(.468,'gear',.24,-.22,1),
    (.51,'seat',.52,-.13,1.16),(.619,'seat',.56,.05,1.11),
    (.735,'strip',.32,-.09,.94),(.816,'bolt',.97,.07,.73),(.871,'release',.46,.061,.85)]):
    event(key+str(i%(2 if key in ('rustle','husk') else 4)),9.596+2.04*progress,.57*amount,left,0,rate*.93,.48,1)
burst('pdw',11.981,5,.071,-.63,12.3,1,.61,.676)
burst('pistol',12.774,2,.199,.04,0,1,.72,.705)

# The added train section crosses from the cabin onto the roof.
ambience('rolling',14.15,21.5,.16,81731)
ambience('draught',16.53,21.5,.22,62598)
footsteps('metal',14.65,4,.282,.01,room=1)
burst('pdw',15.86,3,.071,.1,0,1,.62,.63)
footsteps('metal',16.86,3,.359,-.55,4.4)
burst('belt',18.1,3,.093,.5,9,0,.52,.59)
burst('single',19.11,1,.5,.01,0,0,.56,.73)

# Two decoupled diffuse rooms. Convolve in the frequency domain so the
# audition produces no feedback loops or duplicated room impulse tails.
for room in (0,1):
    n=round(RATE*(.87 if room else 1.35))
    t=np.arange(n)/RATE
    onset,decay=(.012,8.5) if room else (.024,5.7)
    envelope=np.exp(-decay*t)*np.clip((t-onset)*54,0,1)
    for c in (0,1):
        ir=np.convolve(rng.standard_normal(n),[.34,.21,.19,.16,.10],mode='same')*envelope
        ir=ir/(np.linalg.norm(ir)+1.e-8)
        size=1<<(N+n-1).bit_length()
        bins=np.fft.rfft(sends[room,:,c],size)
        bins*=np.fft.rfft(ir,size)
        tail=np.fft.irfft(bins,size)[:N]
        mix[:,c]+=tail*(.124 if room else .088)
        del bins,tail
mix=np.tanh(mix*1.74)
mix*=.882/np.max(abs(mix))
mix[:1440]*=np.sin(np.linspace(0,np.pi/2,1440))[:,None]**2
mix[-7200:]*=np.cos(np.linspace(0,np.pi/2,7200))[:,None]**2
assert np.isfinite(mix).all() and np.max(abs(mix))<.91
assert np.max(abs(mix[0]))<1.e-6 and np.max(abs(mix[-1]))<1.e-6
assert -30<db(mix)<-14
assert TARGET.parent.is_dir()
with wave.open(str(TARGET),'wb') as dst:
    dst.setparams((2,2,RATE,0,'NONE',''))
    dst.writeframes(np.rint(mix*32767).astype('<i2').tobytes())
print(TARGET.name,SECONDS,'seconds',RATE,'Hz stereo',round(db(mix),2),'dB RMS',TARGET.stat().st_size,'bytes')
