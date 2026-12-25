"""Accessory masters. One object per mount, named by the inventory contract."""
from math import pi, sin, cos
from forge import revolve, fluting, sweep, path
from mill import X,Y,Z,sides,bar,cove,chassis,transport,rim,shell_tip
from receivers import vents

def bezel(z0,z1,inside,outside,paint='carbon',quality=36):
    centre=(0,108,0)
    h=min(1.8,(z1-z0)*.25,(outside-inside)*.31)
    revolve('Bezel',Z,centre,[(z0,inside+h),(z0,outside-h),(z0+h,outside),(z1-h,outside),
                (z1,outside-h),(z1,inside+h,'alloy'),(z1-h,inside,'baffle'),(z0+h,inside)],paint,quality,True)

def marks(z,r,n,length,paint,step):
    """Tangent marks on the diopter follow its curve in eye space."""
    for j in range(-n,n+1):
        a=j*step
        h=length if j%4==0 else length*.52
        bar(paint if j%4==0 else 'alloy',(r*sin(a),108+r*cos(a),z),.74,.86,h,-a,.077,loop='z')

def button(side,y,z,offset=48):
    axis=(side,0,0)
    c=(offset*side,y,z)
    revolve('Battery cap',axis,c,[(-8,15.4),(-5,16.44),(4,16.44),(7,14.8),(9,13.87)],'phosphate',22)
    fluting('Click wheel',axis,c,-2,5,16.58,20,'carbon')
    revolve('Clicker',axis,c,[(7.41,12.2),(9.23,12.2),(9.68,10.61)],'alloy',20)
    cove('baffle',(offset+9.55)*side,y,z,1.18,15.3,2.65,.28)
    for k in (-1,1):
        cove('sand',(offset+8.46)*side,y+6.76*k,z,1.98,1.62,1.68)

def base(api,length,z0,colour):
    d0=z0-length/2;d1=z0+length/2
    chassis('Mount',colour,[(d0,46,59,19),(d0+7,45,68,25),(d1-7,44,68,25),(d1,46,59,19)])
    chassis('Saddle','carbon',[(d0+5,58,65,23),(d0+12,56,71,27),(d1-12,56,71,27),(d1-5,58,66,23)])
    for side in sides:
        api.plate('alloy',4.1,[(d0+5,49),(d0+11,58),(d1-11,58),(d1-5,49),(d1-8,46),(d0+8,46)],1.23,side*24)
        for z in (d0+16,d1-16):rim(26,54,z,4.88,side,'carbon','steel',True)

def optic(api):
    # Stub sight. The single recessed lens and a narrow rim retain the
    # existing reticle datum, including the scaled pistol variant.
    base(api,81,-11,'carbon')
    bezel(-50,29,36,42,'phosphate',40)
    bezel(-54,-44,36.5,44.2,'carbon')
    bezel(21,33,36.5,44.11,'carbon',46)
    bezel(31,34,38,42.11,'alloy',40)
    for s in sides:
        api.plate('phosphate',9,[(-37,86),(-32,92),(-28,119),(13,115),(17,93),(7,85),(-1,82)],1.8,s*39)
        rim(43,92,-12,4.55,s)
    button(-1,109,-11,47)
    bar('alloy',(42,106,-12),8.2,25,20,.19,1.72)
    for k in (-1,1):
        cove('carbon',46,107,-13+k*6.01,2.16,8.31,13.46,.052)
    marks(34.19,39.77,4,2.42,'sand',.21)
    api.join('Reflex')

    # Extended optic with a heavier objective bell, open ocular, independent
    # turrets and knurled magnification ring. No solid caps cross the lens.
    base(api,124,-32,'phosphate')
    c=(0,108,0)
    revolve('Optic shell',Z,c,[(-153,37),(-153,46),(-150,49),(-105,49),(-86,42),
        (-71,41),(17,41),(29,45),(68,45),(70,43),(70,37.24),(66,35.81,'baffle'),
        (-149,35.81,'baffle')],'carbon',44,True)
    for start,end in ((-151,-144),(-117,-111),(27,37),(65,76)):
        rr=50.36 if start<0 else 47.87
        bezel(start,end,40 if end!=76 else 36,rr,'phosphate',44)
    for d in (-86,-54,8):
        bezel(d,d+10,40,45,'alloy',32)
    # Relief geometry only on the outer wall so the centre remains open.
    for k in range(26):
        a=pi*k/13
        bar('grip',(45.2*sin(a),108+45.2*cos(a),51),28.86,5.71,5.36,-a,.88,loop='z')
    for side in sides:
        api.plate('phosphate',8, [(-71,64),(-59,81),(3,81),(12,64)],1.56,side*27)
        rim(29,74,-56,5.17,side)
        rim(29,74,-2,5.17,side)
        button(side,108,-26,47)
    revolve('Elevation',Y,(0,0,-26),[(142,21),(147,23),(152,23),(155,19),(178,19),(182,15)],'carbon',24)
    fluting('Elevation dial',Y,(0,0,-26),161,175,21,25,'alloy')
    for k in range(13):
        a=(k-6)*pi/16
        x=18.77*sin(a);z=-26+18.77*cos(a)
        bar('sand' if k%3==0 else 'steel',(x,157.78,z),5.1 if k%3==0 else 2.6,1.22,1.67,-a,.15,loop='y')
    marks(76.19,42.71,8,3.24,'sand',pi/32)
    api.join('Scope')

    # Short fixed scope with the bevelled protective cheeks and a service
    # window on its left side. Ocular and objective are visibly different.
    base(api,118,-37,'carbon')
    bezel(-109,54,36.44,44.33,'phosphate',42)
    bezel(-111,-95,37.27,46.55,'carbon',38)
    bezel(37,57,36.11,46.69,'carbon',42)
    for s in sides:
        api.plate('paint',13,[(-87,65),(-82,107),(-73,128),(-39,133),(-17,129),
            (15,99),(7,76),(-31,62)],3.87,s*42)
        api.plate('carbon',4,[(-75,87),(-67,121),(-30,123),(-11,102),(-19,87),(-55,77)],1.57,s*48)
        for z in (-72,-22):rim(50,94,z,4.35,s,'steel')
        for k in range(4):cove('phosphate',s*50,110,-63+k*7.15,2.71,3.58,14,.33)
    for k in range(16):
        a=pi*k/8
        bar('grip',(45.34*sin(a),108+45.34*cos(a),37),28.6,8.3,5.49,-a,.84,loop='z')
    revolve('Range knob',Y,(0,0,-51),[(143,15),(148,17),(159,17),(165,13)],'carbon',20)
    fluting('Hand wheel',Y,(0,0,-51),151,161,16.87,17,'phosphate')
    button(-1,105,-49,55)
    marks(57.23,41.33,4,2.72,'sand',pi/14)
    api.join('Prism')

def muzzle(api):
    # Ported bushing and sleeved collar. The first visible inner surface is
    # deep behind the lip even without the world-space flash sprite.
    vents('Three ports','phosphate',-74,-17,31,31,3,6,5,1,8)
    shell_tip(-22,17,0,8,29.77,'carbon')
    fluting('Thread collar',Z,(0,8,0),-18,-4,31.24,21,'alloy')
    api.join('Brake')

    shell_tip(-191,22,0,8,32.63,'phosphate')
    revolve('Inner baffle',Z,(0,8,0),[(-191,28.7),(-192,25.1),(-192,12.27),(-190,11.79),(-146,11.79),
              (-143,15.17),(-143,24.9)],'carbon',26,True)
    for z in (-176,-51,-37):
        revolve('Weld',Z,(0,8,z),[(-4,32),(-2,34.35),(2,34.35),(4,32)],'alloy',26)
    fluting('Release collar',Z,(0,8,0),-28,6,35,30,'carbon',1.38)
    for j in range(10):
        a=j*pi/5
        bar('carbon',(32.61*sin(a),8+32.61*cos(a),-111),95,6.46,1.84,-a,.63,loop='z')
    api.join('Can')

def upgrades(api):
    transport('Extension','grip',[(-275,-112,24,41),(-268,-111,27,45),
        (-234,-107,27,44),(-221,-106,28,45),(-214,-105,24,39)],16,.435)
    transport('Heel','alloy',[(-278,-113,26,43),(-274,-112,29,47),(-268,-112,29,47),(-265,-112,26,44)],14,.42)
    for s in sides:
        for k in range(5):cove('carbon',s*27,-234-k*6.3,-108-k*.66,3.4,69,3.86,-.07)
        rim(28,-272,-111,3.71,s,'steel')
    api.join('Extension')

    transport('Tape','tape',[(-228,-106,28,46),(-226,-105,30,48),(-196,-104,30,47),
                          (-193,-103,28,43)],14,.391)
    transport('Witness','orange',[(-216,-104,30.1,47.7),(-211,-104,30.71,48.46),
                      (-209,-104,29.43,47.82)],14,.446)
    for s in sides:
        for k in range(1,6):
            cove('sand',30.11*s,-201,-132+9.31*k,1.25,5.27,1.48,.002)
    path('Quick pull',[(0,-218,-140),(0,-234,-138),(0,-246,-126),(0,-249,-111),
        (0,-249,-93),(0,-246,-84),(0,-237,-76),(0,-216,-74)],8.03,'grip',12)
    api.join('Quick')

    chassis('Base','alloy',[(-316,-49,-31,19),(-299,-54,-29,27),
           (-220,-55,-29,26),(-206,-51,-31,21)])
    transport('Palm stop','grip',[(-126,-245,21,26),(-121,-246,24,29),
              (-109,-247,23,28),(-89,-253,22,27),(-75,-255,21,26),
              (-58,-257,23,29),(-47,-260,23,30)],16,.71)
    for s in sides:
        rim(27,-42,-229,6.3,s,'steel')
        for j in range(7):
            cove('carbon',22*s,-65-7.71*j,-258+1.66*j,4.23,42,4.7,.26)
    api.join('Stop')

    chassis('Grip base','carbon',[(-323,-55,-33,16),(-312,-52,-31,24),
           (-193,-52,-31,24),(-184,-47,-33,18)])
    api.plate('grip',44,[(-314,-49),(-305,-46),(-214,-75),(-204,-81),(-208,-94),(-225,-94),(-307,-66)],4.6)
    api.plate('phosphate',34,[(-225,-50),(-207,-47),(-216,-87),(-235,-77)],2.3)
    for s in sides:
        for z in (-303,-201):rim(24,-43,z,4.91,s)
    for j in range(9):
        bar('carbon',(0,-65.8-2.77*j,-298+8.4*j),45,5.24,9,-.31,.89)
    bar('grip',(0,-65,-314),52,17,41,-.11,4.41)
    api.join('Angle')

def make(api):
    optic(api)
    muzzle(api)
    upgrades(api)
