"""Four original art meshes share one glove frame and a single hit profile."""
from math import sin, cos, pi, ceil, radians
from forge import form, path, revolve, sweep, fluting

Y=(0,1,0)
Z=(0,0,1)
X=(1,0,0)
zero=(0,0,0)

def stud(x,y,z,s,r):
    revolve('Recessed rivet',(s,0,0),(s*x,y,z),[
        (-1.85,r*.82),(.4,r),(.89,r*.81),(.91,r*.54)],'burnished',12)
    revolve('Hex key',(s,0,0),(s*x,y,z),[(.87,r*.53),(.95,r*.5)],'baffle',6,phase=.39)

def blade(short):
    # The edge, two grinds, recessed fuller and spine share vertices. Vary
    # station spacing at the choil, yokote and point, keeping a real return.
    if short:
        stations=[(44,-17,17,.96),(57,-17,17,.96),(59,-16,17,.96),(61,-14,17,1),
                  (64,-13.7,17,1),(68,-14.4,17,1),(72,-19,17,1),(78,-20,17,1)]
        for j in range(8):
            y=82+j*4
            stations.extend([(y,-20.4,17,1),(y+1,-20.4,15.3,1),(y+2,-20.4,15.3,1),(y+3,-20.4,17,1)])
        stations.extend([(135,-20.6,17,.98),(153,-20.3,16,.98),(183,-19.2,14,.97),(195,-18.3,12,.94),
                         (206,-17,9,.88),(224,-14,4,.75),(235,-11,0,.62),(244,-8,-3,.35),(250,-5.4,-5,.043)])
    else:
        stations=[]
        for i in range(33):
            u=i/32
            centre=54*u*u-4*u
            stations.append((67+587*u,centre-18+u*4,centre+17-u*4,1-u*.18))
        stations.extend([(659,37,64,.77),(674,42,67,.69),(689,51,70,.53),(704,65,73,.32),(709,73,73.7,.12)])
    cross=[(0,0),(.044,1.13),(.216,3.09),(.268,3.38),(.62,4.28),(.68,4.31),
           (.692,3.58),(.743,3.15),(.814,3.58),(.834,4.18),(.915,3.77),(.972,3.14),(1,2.15)]
    grid=[]
    contour=cross+[(u,-x) for u,x in reversed(cross[1:])]
    for k,(y,edge,back,taper) in enumerate(stations):
        row=[]
        for i,(u,x) in enumerate(contour):
            if not short and u==.216:u+=.024*sin(.065*y)+.009*sin(.281*y)
            if not short and .68<u<.834 and y>=659:x=4.25 if x>0 else -4.25
            row.append((x*taper,y,edge+(back-edge)*u))
        grid.append(row)
    def cut(j,k):
        idx=min(k,len(contour)-1-k)
        if idx==0:return 'edge'
        if idx in (1,2):return 'blade' if short else 'edge' if idx==2 else 'weld'
        if idx==10:return 'edge' if not short else 'blade'
        if idx in (5,8):return 'steel'
        if idx in (6,7) and (short or j<32):return 'phosphate' if short else 'burnished'
        if not short:return 'steel' if j>=32 else 'blade'
        if idx==3 and j<5:return 'phosphate'
        return 'carbon' if j<3 else 'burnished' if idx in (9,11) else 'phosphate'
    sweep('Hollow grind' if short else 'Tempered hamon',grid,cut)

def combat_knife(api):
    blade(True)
    # Tang and overmould shape wrap all four fingers. The rear guard
    # curves into the knuckle instead of intersecting the index finger.
    revolve('Glass fibre scales',Y,zero,[
        (-118,12,17),(-114,15,18),(-104,16.2,20),(-89,15.1,18),(-63,15,19),
        (-41,16.7,21),(-14,16,20),(7,14.4,18),(25,14,17),(39,16,19),(44,17,20)],'grip',18,shape=.66)
    for s in (-1,1):
        api.plate('coat',4,[(-7,-107),(-15,-94),(-15,-57),(-13,-29),(-14,18),(-5,34),
               (9,31),(13,18),(14,-43),(12,-67),(13,-99),(7,-107)],1.4,s*14)
        api.plate('carbon',2,[(-4,-94),(-11,-87),(-11,-51),(-8,11),(2,12),(10,1),(9,-46),(9,-91)],.8,s*16.2)
        for j in range(14):
            y=-87+6.7*j
            if -48<y<-28:continue
            api.plate('grip',1.5,[(-12,y),(-12,y+2.5),(-3,y+7),(11,y+4.2),(11,y+2),(-3,y+4)],.3,s*17.21)
        for y in (-99,-37,21):stud(16.2,y,1,s,5.1)
        api.plate('sand',.44,[(-5,49),(2,53),(2,54.7),(-5,50.7)],.16,s*13.5)
    api.plate('carbon',31,[(-43,45),(-32,37),(-14,34),(17,34),(32,42),(29,49),
             (16,50),(-17,50),(-35,52),(-44,50)],3)
    revolve('Witness band',Y,zero,[(30,15,18),(31,16.7,19),(35,16.7,19),(36,16,18)],'orange',18,shape=.64)
    api.plate('alloy',27,[(-35,46),(-22,45),(22,45),(29,49),(21,53),(-27,55)],1.9)
    api.plate('carbon',31,[(-17,-108),(-14,-116),(-1,-123),(16,-123),(24,-110),(18,-102),(2,-105)],3)
    for s in (-1,1):
        stud(15,-113,8,s,6)
    # Retention loop and the two ends of its burnt paracord knot.
    path('Paracord',[(-15,-112,8),(-19,-115,11),(-13,-133,24),(-3,-142,28),(4,-142,28),
         (12,-137,25),(19,-119,11),(16,-112,8)],2.5,'tape')
    for j in range(3):revolve('Binding',Y,(0,-141,27),[(j*2-3,8,4),(j*2-2,9,5),(j*2-1,8,4)],'orange',12)
    api.join('weapon')

def sword(api):
    blade(False)
    revolve('Silk backing',Y,zero,[(-224,14,16),(-220,16,19),(-104,14,18),(-21,14,18),(39,15,18)],'bone',18)
    # Two paired square-section ribbons twist over one another every half turn.
    # Over-under lift alternates at their crossing to avoid coplanar fabric.
    turns=6.25
    for s in (-1,1):
        for cord in (-1,1):
            rows=[]
            for k in range(133):
                u=k/132
                theta=2*pi*turns*u*s+.26
                lift=1.25*s*cos(theta)
                row=[]
                for d,r in [(-3.48,.35),(-2.76,1.8),(0,2.6),(2.76,1.8),(3.48,.35),(0,-1.3)]:
                    row.append(((15.4+lift+r)*cos(theta),-217+251*u+d+cord*3.28,(19.4+lift+r)*sin(theta)))
                rows.append(row)
            sweep('Crossed silk',rows,'indigo',smooth=True,crease=.77)
    revolve('Kashira',Y,zero,[(-234,10,12),(-232,15,18),(-226,17,21),(-218,18,22,'brass'),(-215,17,21)],'burnished',24)
    for s in (-1,1):
        for j in (-182,-90,2):
            stud(14.4,j,0,s,3.7)
    revolve('Fuchi',Y,zero,[(27,15,19),(30,18,22),(41,17,22,'brass'),(43,17,23)],'carbon',20)
    revolve('Tsuba rim',Y,zero,[(40,38,41),(41,40,43),(47,40,43,'burnished'),(49,38,41),
            (49,33,36),(47,32,35),(42,32,35),(40,33,36)],'burnished',36,loop=True)
    revolve('Inner guard',Y,zero,[(39,17,22),(40,20,25),(48,20,25),(50,17,22)],'burnished',24)
    for j in range(6):
        angle=j*pi/3
        pts=[(cos(angle-p*.027)*r,44,sin(angle-p*.027)*(r+2)) for p,r in enumerate([17,21,23,28,33,37])]
        path('Pierced scrollwork',pts,[5,4,4.5,4.1,3.5,4.7],'burnished',7)
        revolve('Inlaid pin',Y,pts[2],[(-4.7,1.9),(4.7,1.9)],'brass',9)
    revolve('Habaki',Y,zero,[(48,16,23),(51,17,24),(54,15,22),(56,9,21),
            (74,7,19),(76,6,19)],'brass',18,shape=.48)
    for j in range(4):
        revolve('Collar',Y,zero,[(57+j*2,10-j*.23,21),(57.8+j*2,10-j*.23,21)],'burnished',14,shape=.49)
    api.join('Sabre')

def skillet(api):
    # Form the actual rolled lip and the matching inner cooking surface.
    hub=(0,267,0)
    revolve('Cast iron',Z,hub,[(-18,10),(-18,63),(-18,83),(-17.3,89),(-14.5,95),(-10,100),
       (-4,105),(9,110),(21,114),(23.4,117),(25,118,'steel'),(27.2,117.4,'alloy'),(27.8,113),
       (26,111),(21,109),(8,105),(-2,100),(-8,94),(-11,85),(-11,76),(-11,16)],'iron',64)
    # Thin circular tool marks and a copper heat spreader underneath.
    revolve('Heat spreader',Z,hub,[(-21,70),(-20,82),(-17,86)],'burnished',48)
    for j in range(6):
        r=21+j*8
        revolve('Turned ridge',Z,hub,[(-21.1,r),(-21.75,r+.62),(-21.4,r+1.45),(-20.4,r+1.7)],'iron',48,loop=True)
    revolve('Stamped disk',Z,hub,[(-22,15),(-21,19)],'alloy',32)
    for s in (-1,1):
        path('Yoke',[(s*6,58,1),(s*7,102,3),(s*13,127,7),(s*26,148,12),(s*31,164,13)],
             [7,7.2,8.5,8,6.7],'burnished',13)
        revolve('Peened bolt',Y,(s*31,164,13),[(-9,5),(7,5),(10,7),(13,7),(14,4)],'steel',16)
    revolve('Insulated handle',Y,zero,[(-137,16,9),(-132,19,12),(-123,20,12),(-95,17,14),
          (-36,16,13),(17,18,14),(42,21,14),(69,17,13),(92,15,12),(103,12,10)],'grip',20,shape=.66)
    revolve('Clamp',Y,zero,[(78,15,12),(84,16,14),(100,13,12),(109,12,10)],'steel',16,shape=.62)
    for j in range(5):
        revolve('Grip channel',Y,zero,[(34+8*j,21-j,14),(35+8*j,21.5-j,15.5),(37+8*j,21-j,14)],'carbon',16,shape=.68)
    for y in (-113,30,86):
        revolve('Flare',Z,(0,y,0),[(-15,4.7),(-13,6),(12,6),(15,4.7)],'alloy',14)
    path('Eyelet',[(-13,-120,0),(-13,-136,0),(-9,-149,0),(0,-153,0),(9,-149,0),(13,-136,0),(13,-121,0)],3.4,'steel',10)
    api.join('Skillet')

def mallet(api):
    revolve('Air shaft',Y,zero,[(-133,13),(-129,21),(-122,23),(-117,23),(-105,19),(-84,16),
        (-16,15),(33,16),(55,17),(66,21),(77,19),(158,18),(190,21),(213,28)],'banana',24)
    for j in range(9):
        y=-112+j*19
        r=17.6 if j<2 or j>6 else 16
        revolve('Padded grip',Y,zero,[(y,r-.8),(y+2,r+1),(y+10,r+1),(y+12,r-.8)],'vinyl',20)
    for j in range(3):
        y=75+j*28
        revolve('Printed handle',Y,zero,[(y,18.8),(y+5,19.6),(y+8,18.8)],'vinyl',20)
    # An inflation valve, with a small captive bung.
    revolve('Inflation stem',Y,(0,-129,0),[(-13,7),(-11,8),(-8,6),(-4,6),(0,12)],'cream',14)
    api.join('Squeak')
    centre=(0,229,0)
    profile=[(-145,41),(-143,51),(-136,57),(-131,59),(-126,59),(-121,52)]
    for j in range(4):
        x=-117+19*j
        profile.extend([(x,45),(x+4,58),(x+7,62),(x+11,62),(x+15,56)])
    profile.extend([(-42,50,'banana'),(-39,57,'banana'),(-34,58,'banana'),(-32,60,'cream'),(-29,62,'cream'),(-25,62,'banana'),(-3,63,'banana'),(0,63.5,'banana')])
    # Mirror the coloured rings about the injection seam.
    n=len(profile)
    for j in range(n-2,-1,-1):
        row=profile[j]
        profile.append((-row[0],*row[1:]))
    revolve('Inflated bellows',X,centre,profile,'vinyl',32)
    for s in (-1,1):
        revolve('Weld',(s,0,0),centre,[(140,48),(146,43),(148,38),(148,34),(146,33)],'cream',28,loop=True)
        revolve('Roundel',(s,0,0),centre,[(144,36),(147,34),(149,31)],'ink',28)
        # Embossed star seam. No commercial character or printed brand.
        star=[]
        for i in range(10):
            r=26 if not i%2 else 13
            star.append((r*cos(i*pi/5),r*sin(i*pi/5)))
        sweep('Star', [[(s*x,229+y,z) for y,z in star] for x in (148,150)],'banana')
        revolve('Weld ring',(s,0,0),centre,[(126,58.3),(127,60.2),(129,60.2),(130,58.3)],'cream',32,loop=True)
    revolve('Collar',Y,(0,170,0),[(-13,19),(-10,24),(-6,25),(9,25),(12,23)],'ink',20)
    api.join('Pad',(0,.229,0))

def make(api):
    combat_knife(api)
    sword(api)
    skillet(api)
    mallet(api)
