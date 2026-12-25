"""Synthesize the sound palette at 48 kHz. All excitation, resonators and recordings are generated here."""
from pathlib import Path
import devcache
from multiprocessing import Pool
import json, os, sys, wave, numpy as np
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/field'
RATE=48000
TAU=np.pi*2
# Diameter of the pressure front, transient brightness and breech rhythm vary
# independently. "bolt" is the existing short mechanical click layer. BR-9
# uses "single" so a magazine change never loads a rifle report by mistake.
# seconds, body Hz, sweep Hz, body decay, crack edge Hz, metal Hz, lock seconds
SHOTS={
    'rifle': (.58,71,108,.088,12100,1120,.063),
    'smg':   (.304,118,113,.038,7900,1740,.042),
    'pistol':(.418,94,143,.046,11500,2150,.047),
    'carbine':(.406,83,121,.061,13300,1600,.051),
    'scatter':(.773,57,91,.129,7700,780,.143),
    'quiet': (.291,152,134,.033,3600,2110,.048),
    'single':(.914,54,132,.145,13200,934,None),
    'belt':  (.435,73,81,.061,9700,1240,.064),
    'pdw':   (.264,144,127,.032,12100,2750,.037),
    'heavy': (.603,63,94,.102,10200,915,.080),
    'twin':  (.685,60,73,.121,7200,681,None),
    'revolver':(.551,76,156,.067,12500,1390,None),
}
DURATIONS={k:v[0] for k,v in SHOTS.items()}
DURATIONS.update(metal=.53,splash=.48,stone=.36,tile=.383,gear=.316,drip=.74,bolt=.202,release=.293,
                 seat=.313,crack=.27,groan=4.8,case=.532,thud=.4,rustle=.36,heal=1.57,
                 kit=.33,katana=.54,pan=.63,hammer=.46,plate=.67,kill=.62,blade=.48,passby=.23,feed=.443,strip=.33,cycle=.34,
                 husk=.427,wren=1.33)
BEDS=[('surf',17),('draught',16),('roomtone',12),('duct',9),('vapor',7),('buzz',5),('atrium',11),('rolling',10)]
def variations(key):
    if key in ('metal','stone','splash','tile'):return 6
    if key in SHOTS or key in ('gear','drip','bolt','release','seat','case','feed','strip','cycle'):return 4
    return 2
def db(x):
    return float(10*np.log10(max(np.mean(x*x),1e-15)))
def noise(n,low,high,rng,slope=.0):
    # Circularly band-limited random process. The FFT bin frequencies have integer
    # cycles over the file so both ends of a loop are adjacent samples in time.
    f=np.fft.rfftfreq(n,1/RATE)
    f[0]=1.e-5
    env=(1+(low/f)**6)**-.5*(1+(f/high)**8)**-.5*f**(-slope)
    env[0]=0
    buf=np.fft.irfft(np.fft.rfft(rng.standard_normal(n))*env,n)
    return buf/(np.std(buf)+1.e-9)
def tone(t,hz,phase=0):return np.sin(TAU*t*hz+phase)
def periodic(t,length,hz,p=0):return tone(t,int(round(length*hz))/length,p)
def soft(t,start,life,attack=.0008):
    u=(t-start).clip(min=0)
    return np.exp(-u/life)*(1-np.exp(-u/attack))
def add_at(data,src,offset):
    a=round(RATE*offset);n=min(len(data)-a,len(src))
    if n>0:data[a:a+n]+=src[:n]
def ring(data,freq,at,level,length,phase=0):
    t=np.arange(round(RATE*min(length*9,3)))/RATE
    add_at(data,tone(t,freq,phase)*soft(t,0,length)*level,at)
def wav(name,data,level,loop=False):
    data=data/10**(db(data)/20)*10**(level/20)
    pk=float(np.max(abs(data)))
    if pk>.92:data=.92*data/pk
    if not loop:
        end=min(len(data)//5,int(.018*RATE))
        data[-end:]*=np.cos(np.linspace(0,np.pi/2,end))**2
        # Suppress a digital step without rounding off pressure transients.
        data[:12]*=np.sin(np.linspace(0,np.pi/2,12))**2
    with wave.open(str(OUT/(name+'.wav')),'wb') as f:
        f.setparams((1 if data.ndim==1 else data.shape[1],2,RATE,0,'NONE',''))
        f.writeframes(np.rint(data*32767).astype('<i2').tobytes())
    record={'name':name,'seconds':round(len(data)/RATE,3),'rms_db':round(db(data),2),'peak':round(float(abs(data).max()),4),'loop':loop}
    if loop:
        x=data.reshape(len(data)//480,480,-1)
        rms=10*np.log10(1e-15+np.mean(x**2,axis=(1,2)))
        jump=abs(data[0]-data[-1])
        record.update({'seam_step':round(float(np.max(jump)),5),'jump_vs_rms_derivative':round(float(np.max(jump)/np.std(np.diff(data,axis=0))),3),'last_10ms_db':round(db(data[-480:]),2),'min_10ms_db':round(float(rms.min()),2)})
    return record
def bed(pair):
    (name,l),seed=pair
    rng=np.random.default_rng(7207+seed);t=np.arange(l*RATE)/RATE
    def pad(f,p=0):return periodic(t,l,f,p)
    def air(a,b,c=.4):return noise(len(t),a,b,rng,c)
    def mod(freq,p=0):return .5+.5*pad(freq,p)
    if name=='rolling':
        # Four 48 m bridge spans at 19.2 m/s. Each pair of axles hits
        # the same rail joint 2.16 m apart. Wheel and carriage resonances
        # are distinct from the boot impact and from the weapons' tails.
        rumble=air(42,125,.35)*.88+.36*air(127,339)
        traction=pad(114.8)*.103+pad(229.6,1)*.069+pad(344.4,.46)*.037
        common=traction+rumble*(.77+.094*pad(6.8)+.074*pad(.4,.25))
        def side(sign):
            wheel=air(130,695,.5)
            fast=air(645,4180,.21)
            bed=common+wheel*.24+fast*.038+air(40,308,.57)*.32
            flange=(pad(1390.6,sign)+pad(1716.4,.52*sign))*.024
            bed+=flange*mod(.3)*mod(.7,sign*.13)
            for j in range(8):
                arrival=.107+1.25*j+sign*.0014
                for axle,d in enumerate((0,.1125,.728,.8405)):
                    at=arrival+d
                    force=rng.uniform(.85,1.09)*(1 if axle<2 else .592)
                    bed+=wheel*soft(t,at,.031)*force*1.1
                    bed+=fast*soft(t,at+.003,.012)*force*.51
                    for freq,level in [(94,.71),(248,.59),(573,.28),(980,.155),(2362,.042)]:
                        ring(bed,freq*(1+.0012*sign),at,force*level,.038,.92)
                    ring(bed,52.4,at+.008,force*.86,.041)
            # A passing gantry disturbs the slipstream, alternating sides.
            for j in range(4):
                time=(t-j*2.5-1.04-.019*sign+5)%10-5
                bed+=(wheel*.58+fast*.18)*np.exp(-np.square(time/.11))
            return bed
        data=np.stack((side(-1),side(1)),1)
    elif name=='surf':
        swell=.394+.28*mod(.13,1)+.14*mod(.24)+.08*mod(.055,2)
        base=.8*air(42,174,.72)+.34*air(120,465)
        def side(p):
            wash=air(440,3270,.68)*.23*(.47+mod(.177,p)*.24+mod(.39,p)*.47)
            return swell*(base+air(75,700)*.61)+wash+air(1900,8540)*.028
        data=np.stack((side(.2),side(2.1)),1)
    elif name=='atrium':
        # Soft daylight through the ventilation transoms. Diffuse filtered
        # traffic passes behind the glass without sounding like footsteps.
        courtyard=air(99,577,.66)*(.48+.16*mod(.115)+.18*mod(.28))
        roof=air(54,171,.56)*.49+.039*pad(146.2,.71)+.014*pad(220.35,.78)
        def side(p):
            leaves=air(603,3230,.47)*(.042+.078*mod(.29,p)*mod(.61,2*p))
            return courtyard+roof+leaves+air(178,956,.72)*.18
        data=np.stack((side(1),side(4)),1)
    elif name=='draught':
        gust=.66+.24*mod(.11)+.09*pad(.294,2)
        airshaft=air(79,320)*.56+air(125,620,.32)*.12
        def side(p):
            curl=.12*air(200,959,.55)+.043*air(800,3740,.68)
            wire=.078*np.sin(TAU*t*(round(213.3*l)/l)+.83*pad(.058,p)+.51*pad(.35))+.03*pad(448.4,p)
            return gust*(air(34,390)*.47+airshaft)+curl+wire*mod(.153,p)
        data=np.stack((side(1),side(4)),1)
    elif name=='roomtone':
        motor=.17*pad(49.77)+.086*pad(50.12,1)+.123*pad(99.75,3)+.031*pad(249.1)
        mid=motor+air(34,141,.6)*.41+air(205,620)*.17
        def side(p):return mid+.28*air(66,363)+air(711,3111,.7)*.057*(.6+.4*mod(.21,p))+.037*pad(317,p)
        data=np.stack((side(1),side(2)),1)
    elif name=='duct':
        data=air(72,210,.54)*.59+air(90,114)*.047+.14*pad(63.3)+.08*pad(127.6,2)+air(113,1370)*.125+.063*pad(192.6,1)*mod(.33)
    elif name=='vapor':
        data=(air(1100,7900,.8)*.55+air(490,1700,.5)*.17)*(.73+.14*pad(.36)+.06*pad(.632))+.012*pad(1251.53,1)
    else:
        data=air(50,257)*.07+.32*pad(100.03)+.08*pad(200)+.14*pad(299.9,1.48)+.104*pad(399.8,2.53)+.15*air(680,1150,.68)*mod(.33)+.056*air(2200,4700)
    return wav(name,data,-19.5,True)
def event(params):
    key,i=params
    rng=np.random.default_rng(1107+sum(ord(x)*(51+j*31) for j,x in enumerate(key))+i*577)
    l=DURATIONS
    n=round(RATE*l[key]);t=np.arange(n)/RATE
    data=np.zeros(n)
    def air(lo,hi,p=.5):return noise(n,lo,hi,rng,p)
    def pulse(start,life,a=.0004):return soft(t,start,life,a)
    if key in SHOTS:
        length,base,sweep,life,edge,metal,lock=SHOTS[key]
        shift=rng.uniform(.973,1.027)
        # Short pressure step followed by a much slower rarefaction.
        # Zero-mean excitation leaves room for bass in rapid bursts.
        u=t*rng.uniform(.91,1.06)*edge*.22
        pressure=u*np.exp(-u)*(2-u)
        wavefront=.38*air(5400,14900,.17)*pulse(.00041,.0027,.00021)
        shock2=(1-.32*shift)*air(112,720,.32)*pulse(.0027,.016,.0011)
        shock=TAU*(base*shift*t+sweep*(1-np.exp(-t*54))/54)
        # Damped barrel, receiver and propellant occupy different bands.
        # The low partial broadens into turbulent air instead of ringing out
        # as a pitched oscillator over consecutive automatic fire.
        chest=(np.sin(shock)*.49+air(base*.67,base*3.24,.47)*.64)*pulse(.0007,life,.0018)
        crack=air(179,2030,.28)*pulse(.0002,.016,.00013)*.91
        crack+=air(1520,edge,.19)*pulse(.0001,.0088,.00008)*.71
        crack+=pressure*2.42+wavefront+shock2
        body=air(116,1460,.63)*pulse(.006,life*.81,.003)*.61
        for ratio,energy,tau in ((.24,.204,.032),(.51,.104,.013),(1.07,.066,.0053)):
            ring(data,metal*shift*ratio,rng.uniform(.0009,.004),energy,tau,phase=rng.random()*TAU)
        if key=='quiet':
            # Supersonic edge is masked, action is still close to the ear.
            crack=np.convolve(crack,np.hanning(39)/19,mode='same')*.36
            body*=.39
            chest*=.51
        elif key=='single':
            crack+=air(3570,13500,.21)*pulse(.003,.015,.00019)*.67
            chest+=air(41,99,.21)*pulse(.022,.108,.009)*.46
            body+=air(190,630,.33)*pulse(.064,.072,.014)*.44
        elif key in ('scatter','twin'):
            for dt in (.005,.013,.022,.038):
                crack+=air(106,4800,.42)*pulse(dt,.044)*.52
            if key=='scatter':
                for dt in (.191,.305):
                    body+=air(457,5100,.48)*pulse(dt,.023)*.36
                    ring(data,756*shift,dt,.12,.02)
            else:
                # Both chambers remain locked. The short barrels give a
                # compact, broader bass pulse without the pump's late clack.
                body+=air(110,611,.69)*pulse(.012,.087,.003)*.76
                for f in (194,369,714):
                    ring(data,f*shift,.009,.245,.057)
                chest+=.49*air(42,89,.55)*pulse(.038,.117,.014)
        elif key=='heavy':
            chest+=.46*air(39,116,.29)*pulse(.017,.078,.0038)
            body+=.74*air(214,1600,.59)*pulse(.009,.036,.0013)
            crack+=.4*air(1914,8655,.25)*pulse(.003,.009,.0003)
        elif key=='rifle':
            chest*=.86
            crack+=.56*air(2430,9850,.27)*pulse(.0018,.015,.00016)
            body+=.29*air(830,3030,.51)*pulse(.029,.013,.0012)
        elif key=='smg':
            crack*=.71
            body+=.46*air(420,2180,.31)*pulse(.017,.021,.002)
            ring(data,1713*shift,.027,.147,.019)
            body+=.26*air(147,490,.38)*pulse(.013,.027,.0017)
        elif key=='revolver':
            # Two staggered transients: gap vent and muzzle. No slide or
            # shell impact after firing, only the double-action indexing pawl.
            crack+=air(2920,13900,.24)*pulse(.0015,.009,.00009)*.55
            body+=air(153,1040,.38)*pulse(.011,.041,.0016)*.62
            chest+=air(61,165,.39)*pulse(.018,.063,.0036)*.42
            for at,f in ((.045,1480),(.082,1970)):
                ring(data,f*shift,at,.082,.016)
        elif key=='pistol':
            crack+=air(1920,6480,.18)*pulse(.002,.012,.00011)*.52
            body+=air(313,911,.29)*pulse(.015,.031,.001)*.42
            ring(data,2181*shift,.049,.117,.022)
        elif key=='carbine':
            crack+=air(704,5300,.27)*pulse(.004,.021)*.41
            crack+=air(2960,7840,.22)*pulse(.002,.013)*.56
            chest*=.83
        elif key=='belt':
            # Feed pawl and lid chatter sit between successive reports.
            body+=air(254,1083,.4)*pulse(.01,.068)*.41
            for dt in (.024,.036,.071):
                body+=air(1250,7590,.35)*pulse(dt,.005)*.27
                ring(data,metal*shift,dt,.089,.016)
            ring(data,187*shift,.032,.311,.054)
            ring(data,557*shift,.069,.224,.037)
            ring(data,3341*shift,.081,.114,.015)
            body+=air(760,3270,.52)*pulse(.074,.014)*.28
        elif key=='pdw':
            crack+=air(2280,9900,.2)*pulse(.004,.011,.0002)*.55
            body*=.81
        if lock:
            for d in (lock*.49,lock):
                d*=rng.uniform(.95,1.05)
                edge_sound=air(780,4240 if key=='quiet' else 6400)*pulse(d,.0061)*.31
                data+=edge_sound*(1.01 if key=='quiet' else .92)
                for ratio,gain,decay in ((.438,.199,.016),(1,.104,.018),(2.33,.062,.011),(3.2,.035,.01)):
                    ring(data,metal*shift*ratio,d,gain,decay)
        else:
            # Manual action is timed to the right-hand IK by the mixer.
            ring(data,metal*shift,.025,.068,.027)
        # A directional first pressure peak, then the chassis impulse.
        # Do not lift the long noise floor in an automatic burst.
        gas=(.71 if key in ('single','heavy','scatter','twin') else .26 if key=='quiet' else .46)
        blast=(base*1.5*t+1.72*(1-np.exp(-t*73)))*TAU
        weight=np.sin(blast)*pulse(.0012,min(life*.77,.036),.00047)
        data+=gas*(weight+.47*air(360,1310,.51)*pulse(.002,.014,.00039))
        data+=chest+crack+body
        # Localized mechanical motion on a separate time scale. This
        # stays short enough to fit between the fastest consecutive shots.
        if lock:
            stop=.84*lock
            data+=air(1460,5710,.16)*pulse(stop,.0039,.00014)*.428
            ring(data,metal*.677*shift,stop,.23,.013)
        data*=.86+.31*np.exp(-t/.032)
        data=np.tanh(data*(1.32 if key!='quiet' else 1.98))*.71
        # Leave room size and direction to the live mixer. Only the local
        # pressure wash is baked, avoiding an identical long echo every shot.
        attenuate=.27 if key=='quiet' else 1.14 if key in ('single','scatter','heavy','twin') else 1
        haze=air(65,1040,.69)*.133+air(185,546,.29)*.071
        data+=haze*pulse(.018,length*.185,.011)*attenuate
        # An impulse conducted through the stock reaches the ear ahead of
        # the loose parts. Keep the return short so automatic fire has gaps.
        if key!='quiet':
            seat=rng.uniform(.006,.010)
            coupling=.29 if key in ('pistol','pdw','smg') else .49
            frame=air(166,530,.42)*pulse(seat,.017,.0008)
            frame+=.48*air(730,1610,.6)*pulse(seat+.002,.009,.00045)
            data+=coupling*frame
            ring(data,base*2.1*shift,seat,coupling*.6,.024)
            # Leave space for the action to return and for the next step.
            if key in ('smg','carbine','pdw'):
                data*=.68+.32*np.exp(-np.maximum(0,t-.047)*20)
            if key=='smg':
                # Smaller receiver with a short, boxy upper-mid return.
                data+=air(1570,2650,.22)*pulse(.023,.024,.003)*.32
                data*=.46+.54*np.exp(-np.maximum(0,t-.069)*26)
            elif key=='belt':
                data+=air(81,141,.52)*pulse(.028,.047,.004)*.41
                ring(data,578*shift,.081,.24,.023)
        if lock:
            latch=lock+rng.uniform(.001,.005)
            data+=air(690,3600,.17)*pulse(latch,.004,.00016)*(.26 if key=='quiet' else .17)
            ring(data,metal*.323*shift,latch,.139,.009)
        if key=='quiet':data=np.convolve(data,np.hanning(13)/6,mode='same')
        data-=np.mean(data)
    elif key in ('metal','stone','splash','tile','thud'):
        # Contact, weight transfer, sole peel. Each footfall has its own
        # contact intervals even before distance filtering and the gait pan.
        toe=rng.uniform(.047,.094)
        grit=air(761,6070,.46)
        for j,d in enumerate((.0,toe)):
            depth=rng.uniform(55,82)
            u=(t-d).clip(min=0)
            shoe=np.sin(TAU*(depth*u+1.44*(1-np.exp(-u*67))))
            body=.64*shoe+.54*air(50,224,.57)
            weight={'metal':.69,'tile':.78,'splash':.92}.get(key,1.)
            data+=body*pulse(d,.043,.0018)*(.86-.24*j)*weight
            data+=air(257,1960,.58)*pulse(d,.021,.0007)*.26
            data+=grit*pulse(d,.009,.0005)*.163
        # The sole first grips and then slips briefly during toe-off.
        # Weight transfer and the high-frequency scrape vary independently.
        if key!='thud':
            push=toe+rng.uniform(.023,.049)
            scrape=air(1140,5440,.71)*pulse(push,.017,.004)
            sole=air(86,213,.4)*pulse(.012,.022,.003)
            data+=sole*(.42 if key=='stone' else .29)
            data+=scrape*dict(stone=.22,metal=.155,tile=.091,splash=.074)[key]
        if key=='tile':
            # A rubber heel snaps on glazed tile. A very short, curved
            # stick-slip squeak is only present on two of the six takes.
            resonant=rng.uniform(.949,1.061)
            for f,a in ((294,.32),(557,.265),(1182,.11),(3050,.094),(5700,.044)):
                ring(data,f*resonant,.0012,a,.023)
                ring(data,f*resonant,toe,a*.67,.016)
            data+=air(917,5300,.27)*pulse(toe,.014,.00039)*.32
            data+=air(109,525,.64)*pulse(toe+.026,.041,.006)*.24
            if i in (1,4):
                u=(t-toe-.021).clip(min=0)
                slip=np.sin(TAU*(1100*u+3900*u*u)+.134*np.sin(TAU*92*u))
                data+=(slip+.38*grit)*pulse(toe+.021,.017,.008)*.166
        if key=='metal':
            stress=rng.uniform(.93,1.07)
            for f,a in ((137,.24),(231,.235),(463,.224),(884,.178),(1284,.137),(2749,.082),(5183,.041)):
                ring(data,f*stress,rng.uniform(.001,.012),a,rng.uniform(.044,.112))
                ring(data,f*stress*1.009,toe,a*.35,.059)
            data+=air(1482,4360,.17)*pulse(.0027,.012,.0002)*.244
            # Slightly loose grating releases its support after the shoe.
            data+=air(501,6001,.31)*pulse(toe+.063,.011)*rng.uniform(.073,.16)
            ring(data,461*stress,toe+.064,.091,.053)
        if key in ('stone','thud'):
            sand=air(1270,7550,.42)
            for j in range(21):
                d=rng.uniform(.006,.149)
                f=rng.uniform(530,4670)
                data+=sand*pulse(d,rng.uniform(.0011,.0056),.00012)*rng.uniform(.017,.117)
                ring(data,f,d,rng.uniform(.016,.072),.004)
            data+=grit*pulse(toe+.019,.038,.009)*.143
            if key=='thud':
                data+=air(35,96,.73)*pulse(.006,.057,.002)*.62
        if key=='splash':
            water=air(923,9120,.38)
            data+=water*(pulse(.008,.038,.004)*.37+pulse(toe,.052,.003)*.266)
            data+=air(320,1270,.49)*pulse(toe+.018,.056,.013)*.27
            for j in range(38):
                d=rng.uniform(.019,.283)
                u=(t-d).clip(min=0)
                hz=rng.uniform(478,3840)
                data+=tone(u,hz*(.87+u*5.28))*pulse(d,rng.uniform(.003,.014),.00023)*rng.uniform(.035,.115)
        if key!='thud':
            # A soft rubber pad compresses before the forefoot makes
            # contact. Disperse the release instead of repeating one tick.
            pad={'stone':124,'tile':151,'metal':93,'splash':104}[key]*rng.uniform(.93,1.07)
            flex=tone(t,pad*(1+.43*np.exp(-t*49)))
            data+=.28*flex*pulse(.004,.031,.0014)
            lift=toe+rng.uniform(.036,.067)
            if key=='metal':
                data+=air(180,473,.34)*pulse(lift,.033,.0019)*.19
                data*=.74+.26*np.exp(-np.maximum(0,t-.087)*13)
                ring(data,181*stress,lift,.218,.064)
                ring(data,364*stress,lift+.011,.133,.055)
            elif key=='splash':
                data+=air(470,2330,.51)*pulse(lift,.04,.008)*.18
            else:
                data+=grit*pulse(lift,.022,.006)*(.113 if key=='stone' else .057)
    elif key in ('bolt','release','seat','feed','strip','cycle'):
        # Different resonant families for the sear, latch, stoppage at the
        # magazine heel, chain of links, pouch friction and manual bolt travel.
        events={
            'release':[(0,1920,.81),(.021,871,.59),(.053,1440,.32)],
            'seat':[(0,537,.66),(.043,346,1),(.069,1960,.66),(.106,864,.27)],
            'bolt':[(0,1123,.5),(.044,488,1),(.056,1526,.78),(.068,2954,.31)],
            'cycle':[(0,777,.41),(.024,2650,.34),(.103,412,.94),(.126,1764,.71)],
            'strip':[(.014,805,.18),(.137,415,.27),(.205,1728,.23)],
            'feed':[(0,324,.72),(.036,1974,.31),(.071,982,.67),(.09,3327,.48),
                    (.116,1304,.51),(.164,641,.35),(.206,2873,.27),(.265,1184,.23)]
        }
        bright=air(1430,9930,.27)
        plate=air(184,1620,.51)
        for j,(start,f0,amp) in enumerate(events[key]):
            d=max(0,start+rng.uniform(-.003,.003));f0*=rng.uniform(.957,1.048)
            data+=(bright*.31+plate*.45)*pulse(d,rng.uniform(.005,.012),.00016)*amp
            for ratio,level,decay in ((.48,.21,.014),(1,.29,.022),(1.61,.12,.035),(2.83,.108,.017)):
                if f0*ratio<12500:ring(data,f0*ratio,d+.00034,level*amp,decay,rng.random()*TAU)
        if key in ('release','strip','cycle'):
            start=.007 if key=='cycle' else .036
            # A sliding friction band sweeps up and down with the travel.
            friction=air(468,6370,.77)*(.68+.31*tone(t,79+t*396))
            data+=friction*pulse(start,.058,.013)*(.63 if key=='strip' else .31)
            if key=='strip':data+=plate*pulse(.081,.049,.022)*.22
        if key=='seat':
            data+=air(82,410)*pulse(.044,.029,.0016)*.61
        if key=='feed':
            for d in np.cumsum(rng.uniform(.006,.05,12)):
                data+=bright*pulse(d,.004)*.127
                ring(data,rng.uniform(1283,6300),d,.064,.014)
    elif key in ('gear','rustle','blade','heal'):
        cloth=air(420,8900,.69)
        data=(cloth*.32+air(113,932,.72))*(np.sin(t*np.pi/l[key]).clip(0)**3)
        if key=='heal':
            for j in range(8):
                ring(data,rng.uniform(1390,4810),rng.uniform(.01,l[key]*.75),.22,.017)
        if key=='gear':
            data+=air(421,5070,.45)*pulse(.008,.06,.01)*.24
            for d in rng.uniform(.006,.16,6):
                ring(data,rng.uniform(997,4430),d,rng.uniform(.11,.43),.014)
        if key=='blade':
            data+=.46*air(83,421)*pulse(.204,.052,.003)+.13*air(3200,9800)*pulse(.23,.045)
    elif key=='passby':
        # A short pressure front with a descending, turbulent tail. No periodic whistle.
        onset=.026+rng.uniform(0,.006)
        u=t-onset
        f=rng.uniform(1180,1740)
        phase=TAU*(f*t-.58*f*np.sqrt(u*u+.00011))
        data+=.095*np.sin(phase)*air(56,680)*np.exp(-np.abs(u)*61)
        data+=air(3100,12400,.31)*pulse(onset,.007,.00012)*.58
        data+=air(320,3120,.51)*pulse(onset+.003,.026,.003)*.42
    elif key=='wren':
        # Short changing phrases from an oscillator with coupled harmonics
        # and gentle frequency jitter, no looped birdsong.
        for j in range(4+i):
            at=.041+j*(.137+i*.016)+(.24 if j>1 else 0)
            u=(t-at).clip(min=0)
            hz=rng.uniform(1920,2950)
            rate=rng.uniform(-420,850)
            phase=TAU*(hz*u+rate*(u-.042*(1-np.exp(-u/.042)))+.44*np.sin(TAU*24*u))
            note=np.sin(phase)+.108*np.sin(phase*2)+.094*air(2000,4100,.41)
            data+=note*pulse(at,rng.uniform(.037,.069),.008)*(1+.086*tone(u,54))
    elif key=='husk':
        # Plastic shell and recessed brass head bouncing independently.
        d=0
        for j in range(4):
            stress=rng.uniform(.9,1.1)
            for f in (573,1057,1470,2820):
                ring(data,f*stress,d,.215/(j+1),.021)
            data+=air(365,4680,.41)*pulse(d,.009)*.48/(j+1)
            d+=rng.uniform(.083,.132)*.57**j
    elif key=='groan':
        for f in [68,97,137,204,345,409,641]:
            data+=np.sin(TAU*f*t+np.sin(TAU*1.7*t)*.26+tone(t,2.13)*.38)*pulse(rng.uniform(.01,1.7),rng.uniform(.63,1.05),.44)*(.52+air(90,150)*.043)/f
        data+=air(113,410)*pulse(.57,1.25,.56)*.0021
    elif key=='drip':
        for j in range(4):
            d=rng.uniform(0,.2)
            u=t-d
            data+=tone(u,729+i*124+u*6230)*pulse(d,.016,.001)*.3+air(1600,4190)*pulse(d,.009)*.27
    elif key=='case':
        d=0
        for j in range(5):
            for f in (2611,3830,5430,6997):
                ring(data,f*rng.uniform(.985,1.015)*(.9+i*.046),d,.113/(j+1),.037)
            data+=air(630,6280)*pulse(d,.005)*.24/(j+1)
            d+=rng.uniform(.096,.148)*.58**j
    else:
        starts={'kit':[.0,.078],'plate':[.0,.14,.23],'kill':[.0,.051,.1],'crack':[0,.024]}[key]
        for j,d in enumerate(starts):
            data+=(.21*air(1210,8150)+.21*air(180,1126))*pulse(d,.012+j*.004)
            for f in [220,410,2290,3190]:
                ring(data,f*(.96+i*.032+j*.1),d,.105,.027)
        if key=='kill':
            for f in [98,146.83,293.67]:ring(data,f,.051,.235,.102)
        if key=='plate':data+=air(122,1236)*pulse(.11,.089,.032)*.103
    return wav(key+str(i),data,-16.4 if key in SHOTS else -20)
if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    # These props are separate performances edited by master_audio.py.
    events=[(k,i) for k in DURATIONS if k not in ('katana','pan','hammer') for i in range(variations(k))]
    if '--combat' in sys.argv:
        takes=[pair for pair in events if pair[0] in SHOTS or pair[0] in ('metal','stone','tile','splash')]
        with Pool(3) as pool:pool.map(event,takes)
        print('Updated',len(takes),'weapon and movement takes')
        raise SystemExit(0)
    if '--update' in sys.argv:
        # Small, serial rebuild on the development volume. Do not allocate
        # worker processes or rewrite unrelated source recordings.
        for j,item in enumerate(BEDS):
            if item[0] in ('atrium','surf','draught','roomtone','rolling'):print(bed((item,j)))
        for k,i in events:
            if k in SHOTS or k in ('stone','tile','metal','splash','husk','wren'):event((k,i))
        print('Updated train, school and early morning sound palettes')
        raise SystemExit(0)
    with Pool(min(os.cpu_count() or 1,int(os.environ.get('F07_SOUND_JOBS','4')))) as pool:
        a=pool.map(bed,zip(BEDS,range(len(BEDS))))
        b=pool.map(event,events)
    print(json.dumps(a,indent=2),'total clips:',len(a)+len(b))
    report=ROOT/'review/polish/field.json'
    report.parent.mkdir(parents=True,exist_ok=True)
    report.write_text(json.dumps(a+b,indent=2))
