"""Check the audio actually written to disk, including the loop wrap sample."""
from field_recording import OUT, BEDS, SHOTS, DURATIONS, RATE, variations, db
from mix_session import EXTRA, SURFACES, count as session_count
import wave
import numpy as np

def read(key):
    with wave.open(str(OUT/(key+'.wav')),'rb') as src:
        assert src.getframerate()==RATE and src.getsampwidth()==2, key
        data=np.frombuffer(src.readframes(src.getnframes()),dtype='<i2').reshape(-1,src.getnchannels())
        return data.astype(np.float32)/32767

def fingerprint(x):
    # Broad power bands and a short-time envelope. This flags mechanical
    # regressions or copied takes, but cannot stand in for listener tests.
    a=x/max(float(np.max(abs(x))),1.e-8)
    power=np.abs(np.fft.rfft(a[:RATE//3],RATE//3))**2
    hz=np.fft.rfftfreq(RATE//3,1/RATE)
    bands=[15,42,68,96,145,210,300,420,620,835,1150,1570,2070,2830,3910,5320,7200,9220,11500,14800]
    spectrum=[10*np.log10(1e-8+power[(hz>=l)&(hz<h)].sum()/power.sum()) for l,h in zip(bands,bands[1:])]
    ms=[0,5,13,22,34,45,58,72,95,124,169,221,278,325]
    envelope=[db(a[l*48:h*48]) if l*48<len(a) else -55 for l,h in zip(ms,ms[1:])]
    return np.r_[spectrum,.46*np.maximum(-45,envelope)]

def distinguish(families):
    total=0
    for label in families:
        for i,f in enumerate(features[label]):
            def cost(other):
                members=[v for j,v in enumerate(features[other]) if label!=other or j!=i]
                return float(np.linalg.norm(f-np.mean(members,axis=0)))
            nearest=min(families,key=cost)
            assert nearest==label,(label,i,nearest)
            total+=1
    return total

steps=list(SURFACES)
features={}
count=0
for key,length in BEDS:
    x=read(key)
    assert len(x)==RATE*length, key
    seam=np.max(abs(x[0]-x[-1]))/np.std(np.diff(x,axis=0))
    quiet=min(map(db,x.reshape(-1,480,x.shape[-1])))
    assert seam<3 and quiet>-39, (key,seam,quiet)
    print(f'{key:10s} wrap {seam:.2f} x RMS difference, quietest 10ms {quiet:.2f} dB')
    count+=1
for key,length in {**DURATIONS,**EXTRA}.items():
    takes=[]
    for i in range(session_count(key)):
        x=read(key+str(i))
        assert x.shape==(round(RATE*length),1)
        assert -26<db(x)<-14 and .35<np.max(abs(x))<.93, key
        assert x[0,0]==0 and x[-1,0]==0, key
        takes.append(x[:,0])
        count+=1
    sim=np.corrcoef(takes)-np.eye(len(takes))
    assert np.max(abs(sim))<.91, (key,sim)
    if key in SHOTS or key in steps:
        features[key]=[fingerprint(x) for x in takes]
        assert all(db(x[-1440:])<-39 for x in takes),key
assert len(list(OUT.glob('*.wav')))==count
# The atlas must not leak adjacent ticks, and the brief score ends in silence.
root_clips={p.stem for p in OUT.parent.glob('*.wav')}
assert root_clips=={'click','win','victory','ring','loss','hit'}
for name in sorted(root_clips):
    x=read('../'+name)
    assert x.shape[1]==(2 if name=='victory' else 1)
    assert np.max(np.abs(x))<.95 and -30<db(x)<-12,name
    assert not x[0].any() and not x[-1].any(),name
    if name=='click':
        taps=x.reshape(5,7680)
        assert all(db(t)>-26 and t[0]==t[-1]==0 for t in taps)
        assert abs(np.corrcoef(taps)-np.eye(5)).max()<.86
    if name=='victory':
        assert RATE*8<len(x)<RATE*12 and db(x[:,0]-x[:,1])>-42
print('Five UI slices, combat notifications and stereo victory score passed')
print(count,'field assets passed')
print(distinguish(SHOTS),'reports,',distinguish(steps),'steps classified by held-out take')
