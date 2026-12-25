"""Edit the second session. No credentials or generation calls.
Dev.cmd python tools/mix_session.py TAKES PREVIOUS_ASSETS SCORE_DIR
TAKES: dry 24 kHz stereo PCM exports of this session (see take() below).
SCORE_DIR: win2-{0,1}.pcm, signed little endian 16-bit 48k stems (L,R)
decoded from the second Beatra instrumental. Work on a clean prior snapshot.
"""
import sys
from functools import lru_cache
from pathlib import Path
import wave
import numpy as np
from master_audio import read, db, master, unit, write, render_take
from field_recording import OUT, DURATIONS, SHOTS, RATE, variations

SURFACES = ('metal','grate','roof','tile','stone','splash')
EXTRA = dict(grate=.46, roof=.54, headshot=.38, shield=.32, landing=.36,
             seatSide=.24, seatShell=.26, seatLoader=.39, boltLid=.31, boltHinge=.28,
             cycleManual=.34, cyclePump=.49, vest=.43, insert=.43, wrap=.54, tape=.49)
def count(k):
    return 6 if k in SURFACES else 2 if k in EXTRA else variations(k)

def cut(x, seconds):
    return x[:round(seconds*RATE)]

def layer(dst, src, weight, delay=0):
    d=round(delay*RATE)
    take=src[:len(dst)-d]
    dst[d:d+len(take)] += unit(take)*weight

class Session:
    def __init__(self, raw, prior):
        self.raw, self.prior = raw, prior
        self.used=set()
        assert prior.resolve()!=OUT.parent.resolve()

    @lru_cache(None)
    def take(self,key):
        # This batch's RIFF header says mono, but its payload contains
        # interleaved stereo (2 x 24k frames/sec). Check before folding.
        buf,rate=read(self.raw/(key+'.wav'))
        assert rate==24000 and len(buf)%2==0
        self.used.add(key)
        return buf.reshape(-1,2).mean(axis=1)

    def edit(self,k,start,length,rate=1,low=0,air=0,hp=39):
        s=render_take(self.take(k),24000,start,round(length*RATE),rate,low,air,hp)
        t=np.arange(len(s))
        s*=np.minimum(t/17,1)*np.minimum(t[::-1]/(.21*len(s)),1)**2
        assert np.max(abs(s))>1e-5,k
        return s

    def old(self,k,i):
        return read(self.prior/'field'/f'{k}{i}.wav')[0]

    def print_take(self,key,i,x,level):
        out=master(x,level,key)
        assert abs(out).max()<.92
        write(OUT/f'{key}{i}.wav',out)

    def shots(self):
        # Two distinct metal contacts, not another explosion. The hammer is
        # at frame zero, then the muzzle and the action on their own clocks.
        # Pre-mixing avoids three extra HRTF paths per automatic shot.
        profiles={
          # trim, strike, return, action time, body gain, RMS target
          'rifle':(0,'clack','cycle',.085,.5,-18.5),
          'pistol':(0,'hammer','slide',.061,1.44,-18.7),
          'carbine':(0,'striker','cycle',.059,.83,-18.2),
          'smg':(0,'striker','slide',.041,1.72,-18.4),
          'scatter':(.009,'hammer','clack',.117,1.04,-18.2),
          'quiet':(0,'striker','cycle',.051,1.23,-20.4),
          'single':(0,'clack','striker',.137,.55,-18.1),
          'belt':(0,'clack','feed',.074,1.91,-18.4),
          'pdw':(0,'striker','slide',.043,1.46,-18.9),
          'heavy':(.007,'clack','cycle',.098,1.13,-18.3),
          'twin':(0,'hammer','hinge',.115,.66,-18.1),
          'revolver':(0,'hammer','cylinder',.087,1.15,-18.3)}
        marks={'striker':0,'clack':.005,'slide':.717,'hammer':.088,'feed':.061,
               'cycle':.381,'cylinder':.885,'hinge':.232}
        assert set(profiles)==set(SHOTS)
        for k,(start,strike,action,at,boost,target) in profiles.items():
            for i,pitch in enumerate([.932,1.062,.986,1.026]):
                x=self.old(k,i)
                # Retain each weapon's distinct, previously approved tails.
                body=render_take(x,RATE,0,len(x),1,boost*.71,.15,32)
                mix=unit(body)*.83
                shot=self.edit(k,start,len(x)/RATE,pitch,boost,.08,32)
                layer(mix,shot,.93,.006+i*.00048)
                layer(mix,self.edit(strike,marks[strike],.08,pitch,.32,.57),.98,0)
                layer(mix,self.edit(action,marks[action],.118,1/pitch,.21,.42),.6,at*pitch)
                # Keep sub-bass out of the limiter and preserve the upper crack.
                f=np.fft.rfftfreq(len(x)*2,1/RATE)
                h=np.interp(f,[0,27,50,87,150,220,490,1800,3200,7000,15000,24000],
                                [0,.34,1.03,1.36,1.18,1,.93,1.12,1.17,1,.94,.36])
                mix=np.fft.irfft(np.fft.rfft(mix,len(x)*2)*h)[:len(x)]
                self.print_take(k,i,mix,target)

    def shoes(self):
        # Hand-marked heel onsets. Mix footwear, load-bearing structure and
        # scuffs separately. No second footfall in the same event.
        floors={
         'metal':('metal',[0,.986,1.99,2.99,.999,2.995],'plate',[0,.47,.96,1.435,1.96,2.94]),
         'grate':('grid',[2.001,.49,.981,1.434,3.477,2.96],'grate',[2.442,.47,.99,1.49,3.465,3.01]),
         'roof':('rail',[0,.985,1.983,2.98,1.991,1.004],'roof',[.007,1.027,2.019,3.071,.011,2.036]),
         'stone':('pave',[.085,.736,1.39,2.03,2.69,3.34],'stone',[.566,1.22,1.825,2.45,3.115,.596]),
         'tile':('tile',[.063,.558,1.047,1.547,2.067,3.05],'hall',[.014,.992,1.98,2.96,1.001,.011]),
         'splash':('water',[0,.465,.97,1.48,1.976,2.98],'splash',[.005,.49,.99,1.45,1.962,2.5])}
        for k,(a,starts,b,ends) in floors.items():
            dur=EXTRA.get(k,DURATIONS.get(k))
            for i,rate in enumerate([1.01,.945,1.053,.992,.908,1.11]):
                old=self.old(k if k in DURATIONS else 'metal',i)
                mix=np.zeros(round(dur*RATE))
                if k=='grate':
                    old=self.edit('grate',.013,.35,.8*rate)
                    layer(mix,self.edit('steel',1.735,.37,rate*1.12,.12,.5),.79,.026)
                layer(mix,old,.59 if k in ('stone','splash','tile') else .39)
                layer(mix,self.edit(a,starts[i],min(dur,.39),rate,.07,.41),.92)
                layer(mix,self.edit(b,ends[i],min(dur,.42),1.01/rate,.03,.4),
                      .29 if k=='stone' else .66,.026+i*.002)
                if k in ('metal','grate','roof'):
                    extra,off,w={
                      'metal':('stairs',[.006,1.039,2.04,3.01,1.042,2.017],.85),
                      'grate':('mesh',[1.984,.482,.962,1.49,2.979,2.503],.93),
                      'roof':('steel',[.022,.636,1.216,1.737,2.318,2.886],.46)}[k]
                    layer(mix,self.edit(extra,off[i],.33,rate,.05,.46),w,.041+i*.0013)
                # Use the recorded resonance of the large panels for a short
                # decay behind the shoe. The mesh has no solid backing.
                if k=='metal':
                    layer(mix,self.edit('roof',.111,.39,.781+.009*i,.02,.11),.23,.049)
                if k in ('metal','grate','tile','roof'):
                    # Shape the body resonances of the four hard floors.
                    hz=np.fft.rfftfreq(2*len(mix),1/RATE)
                    curve={'metal':[.7,1.25,1.45,1.35,.71,.83,1.16,.84,.65],
                           'grate':[.82,1.07,.83,.86,1.21,1.43,.81,1.18,1.04],
                           'roof':[1.07,1.2,.94,.82,1.51,.87,.78,.61,.44],
                           'tile':[1.12,1.36,.85,1.03,.75,.78,1.03,1.35,.69]}[k]
                    h=np.interp(hz,[28,108,244,510,910,1450,2600,5400,10800],curve)
                    mix=np.fft.irfft(np.fft.rfft(mix,len(mix)*2)*h)[:len(mix)]
                self.print_take(k,i,mix,-21 if k!='splash' else -21.7)

    def details(self):
        # Trim the two halves of a mechanism independently where the action
        # rig drives separate events. Each tuple is (take, in, strength).
        cues={
          'release':[('release',.473,1.07),('release',.093,.42)],
          'seat':[('seat',1.018,1.13)],'strip':[('strip',.498,1.12)],
          'bolt':[('bolt',.189,1.18)],'cycle':[('cycle',.113,.85)],
          'feed':[('feed',.044,.93)],'seatSide':[('handgun',.026,1)],
          'seatShell':[('shell',.685,1)],'seatLoader':[('loader',.199,1)],
          'boltLid':[('beltlid',.343,1)],'boltHinge':[('hinge',.001,1)],
          'cycleManual':[('manual',1.034,1)],'cyclePump':[('pump',.163,1)],
          'landing':[('land',2.957,1)],'headshot':[('headshot',.023,1)],
          'shield':[('shield',.077,1)],'crack':[('crack',0,1.18)],
          'thud':[('thud',.049,1)],'kill':[('kill',0,1.36),('shield',.093,.47)],
          'passby':[('passby',0,1)],'vest':[('vest',1.395,1)],
          'insert':[('insert',.312,1)],'wrap':[('wrap',1.665,1)],
          'tape':[('tape',1.105,1)],'plate':[('vest',1.251,.61)],
          'heal':[('wrap',.703,.63),('tape',.414,.42)]}
        for k,cuts in cues.items():
            dur=EXTRA.get(k,DURATIONS.get(k))
            for i in range(count(k)):
                pitch=[.947,1.047,.995,1.096][i]
                mix=np.zeros(round(dur*RATE))
                if k not in EXTRA:layer(mix,self.old(k,i),.81)
                for j,(name,start,weight) in enumerate(cuts):
                    sec=min(dur,{'kill':.121,'seat':.26,'release':.21}.get(name,dur))
                    layer(mix,self.edit(name,start,sec,pitch,.28,.22),weight,.029*j)
                self.print_take(k,i,mix,-21.5 if dur<.6 else -22.5)
        # A single tiny lobby request, with five 160ms slices.
        clicks=[]
        for k,at,tempo in [('tap',.02,1),('nav',.019,1.13),('confirm',.222,1.1),
                           ('back',.006,1.02),('toggle',.082,1.02)]:
            clicks.append(master(self.edit(k,at,.16,tempo),-24,k))
        write(OUT.parent/'click.wav',np.concatenate(clicks))
        old,_=read(self.prior/'hit.wav')
        mix=unit(old)*.67
        layer(mix,self.edit('hit',.04,.112,1.05),1.34)
        write(OUT.parent/'hit.wav',master(mix,-22,'hit'))
        mix=self.edit('win',.018,1.62,.977,.4,.12)
        mix=unit(mix)
        layer(mix,self.edit('sweep',.107,.95,1,.02,.29),.53,.099)
        write(OUT.parent/'win.wav',master(mix,-22,'win'))

        # De-click and trim the original warnings. The loss cue keeps its
        # low impact, now with an audible midrange on laptop speakers.
        for key,extra,g in [('loss','thud',.79),('ring','sweep',.48)]:
            prior,_=read(self.prior/(key+'.wav'))
            mix=unit(prior)
            layer(mix,self.edit(extra,.04 if key=='loss' else .175,.55,.82 if key=='loss' else 1.11),g)
            write(OUT.parent/(key+'.wav'),master(mix,-19.8,key))

        # Preserve some air and resonance from the earlier foley, but
        # replace the dominant synthetic clicks with dry material contacts.
        for key,old,parts in [
            ('gear',.23,[('vest',.928,.63),('strip',.462,.47)]),
            ('rustle',.21,[('vest',.557,.74),('tape',.756,.39)]),
            ('case',.18,[('loader',.28,.9),('cylinder',.678,.51)]),
            ('husk',.22,[('shell',.673,.87),('back',.008,.31)]),
            ('kit',.21,[('strip',.504,.62),('vest',1.368,.7)]),
            ('drip',.055,[('splash',1.573,.83),('splash',2.631,.27)])]:
            for i in range(count(key)):
                mix=unit(self.old(key,i))*old
                rate=[1.11,.89,.975,1.053][i]
                for j,(name,start,w) in enumerate(parts):
                    length=min(DURATIONS[key],.287 if key=='drip' else .328)
                    layer(mix,self.edit(name,start+i*.005,length,rate,.16,.14,760 if key=='drip' else 42),w,j*(.041+.008*i))
                self.print_take(key,i,mix,-23.4 if key in ('case','drip') else -21.8)

    def score(self,stems):
        # Keep the real ending, including its final chord and reverb decay.
        x=np.stack([np.fromfile(stems/f'win2-{c}.pcm',dtype='<i2') for c in (0,1)],axis=1)
        x=x[round(53.85*RATE):].astype(float)/32768.
        assert 9*RATE<len(x)<10*RATE
        t=np.arange(len(x))/RATE
        x*=np.minimum(t/.25,1)[:,None]*np.minimum(t[::-1]/.31,1)[:,None]
        x*=min(.91/np.abs(x).max(),.105/np.std(x))
        with wave.open(str(OUT.parent/'victory.wav'),'wb') as f:
            f.setparams((2,2,RATE,0,'NONE','NONE'))
            f.writeframes(np.rint(x*32767).astype('<i2').tobytes())

if __name__=='__main__':
    takes, prior, stems=map(Path,sys.argv[1:])
    studio=Session(takes,prior)
    studio.shots()
    studio.shoes()
    studio.details()
    studio.score(stems)
    assert len(studio.used)==64, set(p.stem for p in takes.glob('*.wav'))-studio.used
    print('64 distinct takes, 1 licensed session score excerpt')
