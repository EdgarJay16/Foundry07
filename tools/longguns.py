"""Long guns. The outlines, section breaks and independently animated
elements are authored per family. All attachment centres use the shared rig.
"""
from math import pi, sin, cos
from forge import revolve, sweep, fluting, path
from mill import X,Y,Z,sides,bar,cove,chassis,transport,grip,rim,stamp,shoe,sight,rail,shell_tip,cushion
from receivers import vents

def boxmag(api,i):
    # A deep single row, a canted stick and a curved heavy box have visibly
    # different heel paths but all keep the same extension socket.
    body={6:'phosphate',8:'grip',9:'alloy'}[i]
    shell={6:'burnished',8:'alloy',9:'phosphate'}[i]
    span={6:23,8:17.12,9:22}[i]
    depth={6:39,8:21,9:41}[i]
    depth2=depth-3
    transport('Lower cassette',body,[(-221,-106,span-2,depth2),(-214,-106,span,depth),
            (-180,-102,span,depth),(-138,-97,span,depth),(-109,-96,span,depth),
            (-74,-95,span,depth),(-62,-95,span,depth),(-39,-95,span-1,depth2)],16,.344)
    for s in sides:
        if i==8:
            api.plate('alloy',3,[(-118,-198),(-108,-63),(-84,-63),(-92,-198)],1.2,s*span)
            api.plate('carbon',2,[(-115,-192),(-106,-78),(-88,-78),(-96,-192)],.77,s*(span+1.35))
            for j in range(8):
                cove('phosphate',s*(span+2.54),-85-13.56*j,-97-j*1.19,2.68,17.6,6.46,-.46)
            for j in range(2):
                cove('orange',s*(span+2.17),-189-6.13*j,-104.51-j*.76,2.53,17.87,2.53,.033)
        else:
            api.plate(shell,4.22,[(-137,-193),(-125,-72),(-66,-72),(-74,-193)],1.34,s*span)
            for k in range(4):
                z=-122+k*15
                api.plate('alloy' if i==9 else 'phosphate',4.16,[(z,-79),(z+8,-79),(z+2,-144),
                     (z-1,-185),(z-9,-185),(z-4,-139)],1.27,s*(span+3))
            if i==6:
                for j in range(5):
                    cove('brass',s*(span+4.83),-94-21*j,-103-j*1.6,1.49,5.31,5.73)
            else:
                for j in range(3):cove('carbon',s*(span+4),-96-37*j,-100-j*2.3,3.34,54,4.1,.07)
    transport('Heel lock','carbon',[(-224,-106,span-1,depth),(-221,-106,span+4,depth+3),
         (-211,-105,span+4,depth+3),(-206,-105,span+1,depth+1)],14,.41)
    api.join('Magazine')
def well(api,i,body):
    span={6:64,8:46,9:65}[i]
    front=-127 if i==8 else -151
    back=-67 if i==8 else -43
    api.plate(body,span,[(front,-23),(-33,-17),(-37,-41),(back,-64),(front+9,-72),
              (front,-65)],3.41)
    api.plate('carbon',span+4,[(front-2,-58),(back,-55),(back+1,-70),(front,-76)],2.91)
    for s in sides:
        api.plate('phosphate',4,[(front+7,-39),(back-22,-31),(back-11,-47),
                (front+11,-61)],1.74,span*.5*s)
        rim(span*.5+2,-47,front+19,4.36,s,'steel')
        x=(span*.5+3.55)*s
        cove('grip',x,-43,back-15,9.62,26.9,16.6)
        for k in range(5):cove('alloy',x+s*4.81,-43,back-24+k*4.5,1.45,2.2,9.33,.26)

def plug(z,r,slotted=0):
    # Cross-cut muzzle sleeve with a rounded, light-catching front ring.
    if slotted:
        vents('Slots','carbon',z,z+62,r,r,slotted,6,5,1,8)
        revolve('Inset',Z,(0,8,0),[(z+54,r-2),(z+58,r-2)],'baffle',20)
    else:shell_tip(z,z+65,0,8,r,'phosphate')
    fluting('Lock ring',Z,(0,8,z),49,64,r+1.36,19,'alloy')
    revolve('Trim',Z,(0,8,z),[(.5,r*.94),(1.2,r+.62),(3.3,r+.62),(4.2,r),
            (4.2,r-2.48),(.5,r-2.48)],'alloy',22,True)

def long_bolt(api):
    # Partially exposed, fluted bolt; the helix turns with the handle.
    # Keep the straight part free of the arch even at maximum lift.
    rings=[]
    for z,r in [(-63,20),(-53,23),(-15,23),(0,23),(24,23),(43,23),(70,23),(92,23),(108,23)]:
        ring=[]
        for j in range(32):
            t=j*pi/16+z*.008
            d=r-(1.84 if j%4==1 else 0)
            ring.append((d*cos(t),9+d*sin(t),z))
        rings.append(ring)
    sweep('Turned sleeve',rings,lambda row,k:'alloy' if k%4<2 else 'steel',smooth=True,crease=.38)
    revolve('Pin housing',Z,(0,9,0),[(97,22),(100,25.11),(109,25.11),(123,23),
            (133,20),(148,19),(157,16),(160,14)],'alloy',22)
    fluting('Bolt rear',Z,(0,9,0),120,143,23.04,18,'carbon')
    revolve('Safety',Z,(0,9,0),[(149,13.12),(158,13.12),(161,10.3),(162,4.7,'orange'),(163,3.84)],'phosphate',18)
    path('Swept handle',[(9,8,64),(28,8,69),(43,6,79),(62,-7,89),(74,-24,94)],
           [12.42,13.33,11.3,9.33,10.73],'alloy',14)
    axis=(.43,-.847,.12)
    revolve('Palm knob',axis,(75,-27,94),[(-12,9),(-10,14),(-6,15.8),(8,17),(22,16),(27,14),(30,8)],'grip',18)
    for j in range(4):
        z=-3+6.42*j
        revolve('Knob knurl',axis,(75,-27,94),[(z,16.72),(z+1,17.67),(z+2,17.67),(z+3,16.77)],'carbon',14)
    api.join('Bolt',(0,.009,0))
    sight(api,6,-551)
    boxmag(api,6)
    well(api,6,'carbon')
    grip(api,6,'carbon',34)

    # Split chassis exposes the rotating sleeve on both flanks.
    api.plate('alloy',69,[(-211,-23),(-183,27),(-79,27),(-28,18),(6,-13),(88,-13),
               (131,-10),(153,-18),(152,-38),(102,-45),(81,-41),(45,-54),
               (16,-39),(-151,-33)],4.42)
    chassis('Forward cradle','carbon',[(-194,13,34,27),(-167,2,36,31),(-56,3,36,31),
            (-25,7,34,25),(-11,12,34,17)])
    api.plate('carbon',10,[(-61,-18),(-29,20),(-21,21),(1,-6),(74,-6),(98,24),(116,24),
            (128,-22),(119,-28),(21,-21)],2.6,-29.5)
    chassis('Rear bridge','carbon',[(-27,30,35,23),(-18,32,38,25),(80,32.4,38,24),
            (101,32,38,26),(119,30,37,19)])
    api.plate('alloy',9,[(80,-6),(95,34),(114,34),(125,-13),(119,-21)],2.2,-28)
    for z in (94,105):rim(32,16,z,3.48,-1)
    for s in sides:
        api.plate('oxy',4.31,[(-175,-21),(-152,1),(-66,1),(-46,-12),(-51,-28)],1.97,s*34.6)
        for z in (-155,-55,6,125):rim(36.7 if z<0 else 34,-19,z,5,s,'alloy','baffle',True)
        for j in range(4):cove('grip',s*36.8,-10,-141+j*7,2.8,3.2,14,.27)
        stamp(36.71,-12,-88,s,'BR-9',8.25)
    bar('carbon',(-34,-6,33),8,80,5,0,1.31)
    for j in range(8):cove('steel',-38,-6,9+j*7.39,1.5,1.8,3.6,.08)
    # Adjustable comb and skeletal stock, pierced from both sides.
    api.plate('alloy',57,[(125,-24),(150,-8),(245,-4),(269,6),(308,3),(316,-84),
           (265,-87),(267,-37),(201,-37),(138,-46)],5.7)
    api.plate('phosphate',38,[(71,-119),(84,-156),(273,-95),(304,-95),(301,-72),
           (273,-76),(210,-91),(127,-115)],4.57)
    for z in (182,259):
        revolve('Riser pin',Y,(0,0,z),[(-14,6.67),(18,6.67)],'steel',12)
        fluting('Riser screw',Y,(0,0,z),-3,12,10.4,11,'phosphate')
    chassis('Riser','grip',[(166,14,25,24),(176,10,29,33),(258,11,32,37),(286,10,25,31)])
    cushion(179,254,29.1,31.85,24,'sewn')
    for s in sides:
        api.plate('carbon',4.3,[(145,-29),(157,-16),(253,-13),(250,-29)],2,s*28)
        for z in (188,242):rim(31,-22,z,5.7,s,'alloy')
        rim(29,-71,286,6.4,s,'burnished','steel',True)
        for j in range(7):cove('phosphate',s*29,-53,279+j*4.6,2,2.44,25,.166)
    shoe(331,142,'carbon',34)

    # A slotted tubular shield, truss and folded bipod. The distal section
    # tapers into the ferrule, while the rubber feet retain a soft bevel.
    revolve('Barrel',Z,(0,8,0),[(-816,17),(-807,19.55),(-582,20.87),(-561,23),(-172,23)],'alloy',24)
    plug(-864,26,3)
    for z in (-769,-577):
        revolve('Index band',Z,(0,8,z),[(-8,19.31),(-6,21.68),(6,21.68),(8,20)],'carbon',22)
    for j in range(8):
        angle=j*pi/4
        path('Barrel flute',[(r*sin(angle),8+r*cos(angle),z) for z,r in
              [(-759,19),(-744,19.96),(-612,20.67),(-595,20)]],1.33,'phosphate',7)
    # Open top truss exposes the long barrel. Two offset side spars are
    # intentionally separated well before the short bridge at the breech.
    for s in sides:
        api.plate('phosphate',10,[(-548,-12),(-501,22),(-199,25),(-167,5),
            (-168,-24),(-191,-32),(-199,11),(-491,12),(-540,-15)],2.39,27*s)
        api.plate('alloy',11,[(-549,-16),(-507,-13),(-180,-14),(-180,-34),(-509,-33)],2.24,26.4*s)
        for z in (-485,-431,-380,-337,-293,-249):
            bar('phosphate',(27*s,1,z),9.3,9.8,39,.57,1.23)
        for z in (-474,-441,-365,-305,-245):
            bar('grip',(26.73*s,23.4,z),6.61,22.4,2.76,.01,.83)
    rail(-151,-51,w=17,bare=True)
    rail(-35,37,w=17,bare=True)
    rail(61,107,w=17,bare=True)
    chassis('Fore-grip','carbon',[(-561,-38,-23,21),(-414,-43,-26,22),(-207,-39,-26,22),(-163,-36,-21,19)])
    for z in (-548,-394,-193):
        revolve('Bridge',Z,(0,1,z),[(-13,32,35),(-10,36,37),(10,36,37),(13,32,35)],
                'oxy' if z==-394 else 'carbon',18,shape=.632)
        for s in sides:
            for y in (-17,16):rim(35,y,z,4.3,s)
    for s in sides:
        api.plate('grip',6,[(-367,-13),(-213,-13),(-207,-29),(-346,-30)],2,s*28)
        # Raised thumb shelf tangent to the support glove. The curved step
        # keeps its underside clear of the optional foregrip.
        api.plate('carbon',8.52,[(-351,-15),(-339,-4),(-319,1),(-275,-1),(-262,-9),
             (-276,-18),(-334,-19)],2.77,s*33)
        for k in range(5):
            cove('phosphate',s*37,-9,-332+13*k,2.44,7.51,10,.26)
        for j in range(9):
            cove('alloy',s*31,-21,-342+j*15,2.8,6.76,11.33,.58)
        axis=(s,0,0)
        revolve('Bipod swivel',axis,(0,-19,-522),[(19,15),(42,15),(54,13)],'carbon',16)
        rim(54,-19,-522,6.33,s,'steel','baffle',True)
        path('Stowed leg',[(44*s,-19,-519),(48*s,-22,-544),(55*s,-36,-673)],[11.5,11,9.11],'phosphate',14)
        revolve('Slide-out tip',Z,(55*s,-36,0),[(-707,6.71),(-659,6.71)],'steel',12)
        revolve('Foot',Z,(55*s,-36,0),[(-726,10.4),(-724,14.1),(-714,14.1),(-693,9.4)],'grip',14)
        for z in (-721,-716,-711):
            revolve('Tread',Z,(55*s,-36,z),[(-1,14.4),(0,15.1),(1,14.4)],'carbon',12)
    api.join('weapon')

def belt(api):
    # Fabric carrier supported by a hard rim. Its contents pivot separately
    # at the mouth, so the supporting hand can actually lift the links out.
    transport('Pouch','cloth',[(-219,-106,41,54),(-211,-106,51,58),(-196,-106,53,60),
              (-174,-106,50,58),(-151,-103,53,61),(-123,-100,51,57),(-92,-101,54,59),
              (-78,-101,54,62),(-67,-101,51,61)],16,.398)
    transport('Lock rail','carbon',[(-88,-102,54,62),(-83,-102,56,64),(-64,-102,56,64),
              (-56,-102,53,61),(-53,-102,49,57)],16,.36)
    for j in (-141,-64):
        bar('tape',(0,-148,j),110,17,135,0,2.2)
        bar('grip',(0,-109,j),112,24,23,0,1.6)
        bar('steel',(0,-111,j),114,19,4,0,.86)
        bar('grip',(0,-210,j),105,18,11,0,1.11)
    for s in sides:
        api.plate('tape',4, [(-128,-154),(-127,-128),(-80,-128),(-80,-154)],1.52,s*53)
        stamp(55,-140,-104,s,'LM-42',8.06)
        for z in (-137,-68):rim(56,-73,z,4.56,s,'alloy')
        for j in range(7):cove('sand',s*55,-148,-122+j*6,1.15,3.35,1.2)
    chassis('Pouch spout','coat',[(-144,-75,-56,17,-60),(-135,-86,-43,24,-61),(-67,-83,-44,24,-61),(-55,-76,-53,16,-58)])
    api.join('Magazine')
    for j,(x,y) in enumerate([(-77,-52),(-80,-36),(-79,-20),(-74,-5),(-66,9),(-54,19),(-39,24),(-23,25),(-7,25),(9,25)]):
        c=(x,y,0)
        revolve('Tapered round',Z,c,[(-140,1.8,'burnished'),(-125,4.64,'burnished'),(-116,4.83),
               (-110,6.13),(-68,6.84),(-66,5.83),(-64,6.86),(-62,6.8)],'brass',12)
        revolve('Link',Z,c,[(-96,7.1),(-95,8.26),(-78,8.26),(-77,7.1)],'phosphate',12)
        revolve('Primer',Z,c,[(-62.4,2.26),(-61.55,2.17)],'steel',8)
    api.join('Belt',(-.077,-.052,-.105))

    # Hinged feed cover with its own accessory track and a spring latch.
    chassis('Feed cover','coat',[(-181,26,32,34),(-173,23,36,40),(-127,25,39,42),
            (-83,26,39,43),(-18,25,36,40),(47,18,34,36),(53,22,32,31)])
    rail(-163,46)
    revolve('Feed hinge',X,(0,29,-166),[(-46,6.94),(-38,8.23),(38,8.23),(46,6.94)],'alloy',18)
    for s in sides:
        rim(46,29,-166,4.16,s,'steel')
        cove('carbon',s*41.6,32,-99,4.1,68,5.17)
        api.plate('phosphate',5,[(9,32),(11,21),(42,19),(42,29)],1.76,s*36)
        for j in range(4):cove('steel',s*38.57,26,17+j*5.5,1.77,2.04,6.86,.3)
    api.join('Lid',(0,.029,-.166))

    api.plate('alloy',8,[(-32,-23),(-30,-9),(66,-9),(70,-18),(55,-23)],1.73,-44)
    revolve('Charging arm',X,(0,-15,33),[(-83,6.6),(-61,7.3),(-43,7.46)],'alloy',14)
    bar('carbon',(-83,-15,34),16,57,29,-.164,3.51)
    for k in range(7):cove('grip',-91,-11-k*1.1,15+k*6.56,2.13,3.4,18,.28)
    api.join('Bolt')
    sight(api,7,-549)
    grip(api,7,'coat',42)
    # Reinforced tray, port and carry handle. Its broad gap exposes the belt
    # against a dark receiver and remains below the line of the iron sights.
    chassis('Riveted frame','phosphate',[(-186,-27,16,40),(-173,-36,15,43),(-151,-53,13,43),
         (-49,-56,14,43),(-27,-47,19,43),(94,-37,23,43),(129,-32,27,40),(146,-26,20,35)])
    chassis('Sight bridge','carbon',[(52,11,36,37),(64,12,38,41),(124,15,36,39),(133,14,27,31)])
    rail(54,107)
    chassis('Return bed','carbon',[(-164,11,19,34),(-144,9,19,38),(-41,8,19,40),(-30,14,23,39)])
    for s in sides:
        api.plate('alloy',5,[(-175,-44),(-50,-47),(-31,-39),(-44,-27),(-162,-25)],1.63,s*43)
        api.plate('carbon',3,[(9,15),(87,15),(116,7),(114,-11),(73,-8),(58,-4),(-2,-3)],1.46,s*43)
        for z in (-152,-91,-53):rim(46,-36,z,4.4,s,'steel')
        for z in (11,86,117):rim(43,4,z,4.9,s)
        for k in range(4):cove('alloy',s*44,3,30+8*k,2.38,4,11.12,.25)
        api.plate('grip',6,[(-139,-59),(-123,-38),(-79,-37),(-86,-59)],2.64,s*43)
        for k in range(6):cove('alloy',s*46,-49,-123+5*k,2,2.86,11,.18)
    path('Folded carrying handle',[(-34,14,-190),(-57,21,-190),(-60,42,-205),(-60,53,-216),
            (-60,55,-331),(-49,40,-345),(-28,15,-347)],7.44,'alloy',12)
    revolve('Handle',Z,(-60,54,0),[(-333,10),(-329,12.6),(-222,12.6),(-214,10.35)],'grip',16)
    for k in range(8):
        z=-315+k*11.77
        revolve('Handle rib',Z,(-60,54,z),[(-1.43,12.2),(-.97,13.4),(.97,13.4),(1.41,12.2)],'carbon',14)

    revolve('Barrel',Z,(0,8,0),[(-675,19),(-649,21.7),(-462,23.4),(-434,26),(-151,26)],'alloy',20)
    revolve('Lower tube',Z,(0,-28,0),[(-597,12),(-589,15.2),(-183,15.2),(-163,17)],'phosphate',18)
    plug(-718,25.55,1)
    vents('Heat shield','coat',-463,-162,39,39,9,8,5,.637,0)
    chassis('Forward plate','coat',[(-481,-34,-19,31),(-412,-49,-26,39),
             (-185,-44,-27,39),(-167,-33,-22,34)])
    for s in sides:
        for z in (-439,-336,-188):
            bar('phosphate',(s*38,0,z),9.6,16,65,.161,1.25)
            for y in (-19,19):rim(42,y,z-y*.12,4.2,s)
    for j in range(8):
        z=-545+j*11
        revolve('Cooling fin',Z,(0,8,z),[(-2.9,22),(-1.73,26.12),(1.81,26.12),(2.6,22)],'carbon',16)
    chassis('Gas block','carbon',[(-574,-38,29,26),(-567,-38,44,32),(-533,-38,46,32),(-527,-37,34,26)])
    for s in sides:
        for y in (-19,14):rim(32,y,-552,6,s,'burnished','steel')
    api.plate('coat',72,[(133,13),(162,28),(281,23),(313,3),(322,-93),(267,-86),
              (224,-59),(168,-50),(142,-30)],8.1)
    chassis('Cheek piece','grip',[(145,4,17,28),(162,5,32,39),(267,5,31,40),(289,3,20,33)])
    cushion(171,239,31.91,31.26,26,'ribbed')
    for s in sides:
        api.plate('carbon',6,[(161,-9),(270,-5),(292,-77),(218,-45),(177,-37)],2.14,s*35)
        api.plate('coat',5,[(178,-16),(256,-12),(272,-58),(212,-39),(188,-31)],2.07,s*38)
        for z in (194,243):rim(41,-23,z,4.72,s)
        bar('alloy',(s*37,-41,222),11.2,38,15,-.23,1.87)
        for j in range(6):cove('carbon',s*42.6,-38-j*1.2,210+j*4.88,1.83,2.16,10.08,.211)
    shoe(333,141,'phosphate',38)
    api.join('weapon')

def heavy(api):
    i=9
    width=37
    body='burnished'
    boxmag(api,i)
    sight(api,i,-457)
    # Recessed side handle and its return spring travel independently.
    api.plate('alloy',6,[(-47,5),(53,5),(66,16),(55,21),(-46,21)],1.8,-width)
    revolve('Charging pin',X,(0,13,42),[(-width-34,6),(-width-12,5.37),(-width,5.76)],'steel',12)
    api.plate('carbon',14.3,[(29,4),(31,23),(47,26),(70,17),(63,4)],2.71,-width-33)
    for j in range(6):cove('alloy',-width-40,13.65,33+j*4.42,2.6,2.71,13,.38)
    api.join('Bolt')
    well(api,i,body)
    grip(api,i,'burnished',width)
    # Layered monocoque, downward swept front and raised feed port.
    chassis('Lower',body,[(-195,-21,7,width-7),(-177,-31,9,width),(-132,-36,10,width),
          (12,-39,10,width),(65,-42,6,width),(119,-36,11,width),(135,-24,17,width-2)])
    chassis('Cold forged upper','phosphate',[
        (-195,1,23,width-1),(-181,-4,36,width+1),(-51,-4,37,width+1),
        (94,-1,36,width+1),(117,-4,31,width),(130,-7,21,width-2)])
    for s in sides:
        api.plate('grip',4,[(-174,-20),(-166,18),(-81,13),(-59,0),(-76,-24),(-127,-28)],1.87,s*width)
        api.plate('burnished',4.13,[(-161,-18),(-153,4),(-91,4),
                 (-76,-4),(-86,-17)],1.39,s*(width+2.58))
        if s==-1:stamp(width+4.61,-7,-121,s,'AR-68',10,'chalk')
        else:
            for j in range(6):cove('carbon',width+4.71,-7,-148+j*9,2.72,4.2,15,.51)
        api.plate('carbon',2.75,[(-55,1),(-54,24),(56,24),(81,14),(63,4)],1.1,s*(width+.6))
        api.plate('baffle',3.12,[(-52,4),(-51,20),(53,20),(72,14),(63,7)],.93,s*(width+1.08))
        if s==1:
            cove('brass',width+2.47,12,-27,1.63,9.13,11.76)
            bar('phosphate',(width+2.31,6,6),3,118,6,0,.52)
            api.plate('alloy',6,[(55,5),(77,-1),(94,19),(70,21)],1.87,width+1.75)
        for z,y in [(-166,14),(-157,-26),(-42,-21),(12,-21),(88,6),(116,-14)]:
            rim(width+(1 if z>-140 else 1.4),y,z,3.86,s,'alloy','baffle',True)
        for k in range(5):cove('carbon',s*width,8,97+4*k,3.55,1.84,21,-.37)
    # Heavy steel box rifle with a twin-arc rear truss and sloping comb.
    chassis('Knuckle','carbon',[(112,-26,28,31),(128,-29,31,36),(151,-24,24,34)])
    api.plate('phosphate',49,[(136,17),(208,27),(308,11),(313,-18),
                (261,-14),(148,-13)],5.29)
    api.plate('burnished',38,[(135,-36),(166,-31),(277,-87),(286,-114),(239,-95),
             (150,-55)],4.1)
    for s in sides:
        api.plate('alloy',4.78,[(149,-41),(168,-38),(245,-81),(210,-68)],2,s*18.6)
        api.plate('carbon',4.33,[(147,4),(175,15),(247,14),(235,0),(155,-4)],1.82,s*23.9)
        cove('burnished',s*26.1,6,201,2.37,74,8,-.012)
        rim(26,5,159,4.21,s,'alloy')
        revolve('Knuckle',Y,(s*33,0,134),[(-37,7),(-31,8),(20,8),(26,7)],'alloy',12)
        rim(41,1,134,5.93,s)
    chassis('Comb','grip',[(155,12,22,22),(168,11,30,27),(237,10,29,29),(269,5,23,28)])
    api.plate('burnished',54,[(248,14),(296,18),(302,-104),(267,-115),(251,-82)],5.2)
    for s in sides:
        for z in (267,279):cove('grip',s*27,-46,z,2.88,88,5.42,1.49)
        rim(27,-4,277,5.81,s)
    shoe(314,144,'phosphate',33)
    revolve('Barrel',Z,(0,8,0),[(-611,16.96),(-590,19.51),(-448,21.12),(-156,21.12)],'phosphate',20)
    plug(-654,25,3)
    vents('Finned jacket','alloy',-471,-175,34.6,35,7,8,5,.62)
    for j in range(5):
        z=-567+j*17
        revolve('Cooling ring',Z,(0,8,z),[(-4.2,19),(-3,25),(2.61,25),(4.2,19)],'carbon',16)
    revolve('Support',Z,(0,8,0),[(-486,22),(-481,32),(-467,34),(-455,33)],'burnished',20)
    chassis('Liner','grip',[(-454,-33,-7,22),(-434,-44,-11,35),(-194,-43,-11,35),(-173,-34,-11,27)])
    for s in sides:
        api.plate('phosphate',6,[(-437,-12),(-420,-8),(-226,-8),(-201,-19),(-210,-32),
                (-424,-33)],2.61,s*33)
        for j in range(13):cove('grip',s*36,-20,-418+16*j,2.72,8.67,19,-.32)
        for z in (-449,-212):
            bar('carbon',(s*32,0,z),13.42,24.27,61,.05,2.78)
            for y in (-15,15):rim(38,y,z,5.17,s)
    rail(-469,112)
    api.join('weapon')

def compact(api):
    i=8
    width=32
    body='carbon'
    boxmag(api,i)
    sight(api,i,-368)
    # Recessed side handle and its return spring travel independently.
    api.plate('phosphate',6,[(-47,5),(53,5),(66,16),(55,21),(-46,21)],1.8,-width)
    api.plate('carbon',36,[(17,6),(26,18),(48,18),(51,10),(44,4)],2.44,-46)
    api.plate('alloy',13,[(14,2),(23,24),(44,24),(75,15),(67,5)],3.01,-62)
    for j in range(4):cove('carbon',-68.4,13.92,29+j*6.44,2.6,3.35,12,-.32)
    cove('orange',-68.4,13.92,57.46,2.76,3.46,8.42,-.32)
    api.join('Bolt')
    well(api,i,body)
    grip(api,i,'alloy',width)
    # Layered monocoque, downward swept front and raised feed port.
    chassis('Lower',body,[(-195,-21,7,width-7),(-177,-31,9,width),(-132,-36,10,width),
          (12,-39,10,width),(65,-42,6,width),(119,-36,11,width),(135,-24,17,width-2)])
    chassis('Upper slide','alloy',[
        (-195,1,29,width-1),(-181,-4,39,width+1),(-51,-4,39,width+1),
        (94,-1,37,width+1),(117,-4,31,width),(130,-7,21,width-2)],.47)
    for s in sides:
        api.plate('grip',4,[(-174,-20),(-166,18),(-81,13),(-59,0),(-76,-24),(-127,-28)],1.87,s*width)
        api.plate('phosphate',4.13,[(-161,-18),(-153,4),(-91,4),
                 (-76,-4),(-86,-17)],1.39,s*(width+2.58))
        if s==-1:stamp(width+4.61,-7,-121,s,'CX-5',10,'chalk')
        else:
            for j in range(6):cove('carbon',width+4.71,-7,-148+j*9,2.72,4.2,15,.51)
        api.plate('carbon',2.75,[(-55,1),(-54,24),(56,24),(81,14),(63,4)],1.1,s*(width+.6))
        api.plate('baffle',3.12,[(-52,4),(-51,20),(53,20),(72,14),(63,7)],.93,s*(width+1.08))
        if s==1:
            cove('brass',width+2.47,12,-27,1.63,9.13,11.76)
            bar('phosphate',(width+2.31,6,6),3,118,6,0,.52)
            api.plate('alloy',6,[(55,5),(77,-1),(94,19),(70,21)],1.87,width+1.75)
        for z,y in [(-166,14),(-157,-26),(-42,-21),(12,-21),(88,6),(116,-14)]:
            rim(width+(1 if z>-140 else 1.4),y,z,3.86,s,'alloy','baffle',True)
        for k in range(5):cove('carbon',s*width,8,97+4*k,3.55,1.84,21,-.37)
    # Shallow folded parallelogram. An opening below the sliding cheek
    # rail and a pin joint distinguish this stock even at distance.
    chassis('Buffer','carbon',[(112,-18,27,24),(121,-19,29,29),(145,-17,24,27)])
    api.plate('phosphate',38,[(136,14),(147,24),(229,18),(243,10),(237,-2),(128,-2)],4.51)
    api.plate('phosphate',26,[(130,-16),(146,-13),(234,-65),(237,-84),(222,-82),(136,-32)],4.4)
    for s in sides:
        revolve('Knuckle',Y,(s*30,0,126),[(-26,7),(-23,8.6),(20,8.63),(24,6.3)],'carbon',12)
        rim(38,-3,126,5.55,s,'steel')
        api.plate('alloy',5,[(142,14),(164,20),(212,13),(211,4),(143,5)],1.73,s*19)
        for j in range(4):rim(22,11,153+j*14,3.01,s)
        api.plate('alloy',4,[(132,-23),(142,-20),(218,-65),(208,-67)],1.55,s*12.4)
    chassis('Upper pad','grip',[(137,15,25,20),(149,18,31,26),(212,16,28,25),(229,12,24,20)])
    for k in range(6):bar('carbon',(0,29-k*.45,151+k*10.1),44,5.4,4.14,.11,.78)
    shoe(251,117,'carbon',28)
    revolve('Barrel',Z,(0,8,0),[(-445,16.74),(-401,19.3),(-173,19.7)],'alloy',18)
    shell_tip(-482,-423,0,8,22.16,'carbon')
    revolve('Canted nose',Z,(0,8,0),[(-473,22),(-462,25.7),(-431,25.7),(-425,21)],
            'phosphate',12,shape=.76)
    for j in range(2):
        z=-441+j*7
        revolve('Bead',Z,(0,8,z),[(-2,25.31),(-1,27),(1,27),(2,25.31)],'carbon',12,shape=.76)
    chassis('Wedge','carbon',[(-393,-23,28,28),(-367,-35,33,31),(-331,-32,34,32),
        (-204,-32,35,32),(-181,-29,37,32)],.53,.57)
    chassis('Forward sight rib','alloy',[(-389,17,33,13),(-379,17,36,16),
        (-344,19,38,16),(-198,20,41,17),(-151,23,41,19)],.51)
    for s in sides:
        api.plate('alloy',6.12,[(-394,-27),(-367,27),(-178,33),(-173,23),
                (-359,15),(-374,-26)],2.24,30*s)
        for j in range(5):
            z=-326+30*j
            cove('baffle',31.6*s,-1,z-11,3.64,13.4,33.11,-.373)
            bar('alloy',(32*s,.77,z),8.74,10.43,65,-.393,1.73)
            bar('phosphate',(14*s,36.2+.61*j,z),10.4,18.8,8.35,.017,1.36,6.4*s)
        for z in (-192,-381):
            bar('phosphate',(30*s,0,z),15,21,62,-.393,2.04)
            for y in (-14,14):rim(37,y,z+.41*y,4,s)
    for z in (-365,-348,-331):
        bar('orange',(0,37,z),14,4.22,3.33,.06,.71)
    chassis('Fore stop','grip',[(-394,-29,-12,24),(-373,-42,-18,31),(-178,-41,-18,31)])
    revolve('Lock collar',Z,(0,8,0),[(-417,21),(-400,28),(-394,31),(-383,28)],'phosphate',20)
    revolve('Alignment band',Z,(0,8,0),[(-399,29.5),(-398,31),(-395,31),(-394,29.5)],'orange',20)
    chassis('Dovetail bed','carbon',[(-146,32,39,16),(-97,29,48,24),(27,29,48,24),
        (69,27,41,21),(106,25,34,14)],.61)
    for z in (-81,-49,-17,15):
        bar('phosphate',(0,48,z),46,19,4.85,0,1.24,5)
    for s in sides:
        bar('orange',(s*16.8,41.57,-129),4.1,38,3.25,.171,1.3)
        for z in (-145,-135,-125,-115):
            bar('carbon',(s*21,34,z),9,4,9,.166,1.31)
    api.join('weapon')

def twin(api):
    # Two independent case halves use the shared extractor datum. The
    # palette stays unmerged here for the retained-shell index split.
    for side in sides:
        o=(23*side,8,0)
        revolve('Hull',Z,o,[(-222,13.1),(-220,15.82),(-175,15.85),(-166,15.12)],'oxy',16)
        for k in range(4):
            z=-216+5*k
            revolve('Ring',Z,o,[(z,15.72),(z+.78,16.6),(z+1.51,15.72)],'burnished',14)
        revolve('Brass head',Z,o,[(-173,15.5),(-171,16.44),(-150,16.44),
              (-149,18.65),(-146,18.65),(-145,16.44)],'brass',18)
        revolve('Primer',Z,o,[(-146,6.56),(-144.66,6.56,'steel'),(-144,3.83)],'steel',13)
    api.join('Magazine')
    api.plate('phosphate',19,[(-97,28),(-87,38),(-40,36),(-22,40),(3,37),
             (8,31),(-8,27),(-36,28)],2.16)
    revolve('Release',Y,(0,0,-83),[(21,12),(29,14),(42,14),(44,12),(45,7,'brass'),(46,5)],'alloy',18)
    for k in range(7):bar('alloy',(0,37.8-k*.22,-27+4.61*k),19,2.73,3.7,-.11,.44)
    api.join('Bolt',(0,.031,-.083))
    chassis('Rear sight','phosphate',[(-196,43,53,17),(-190,43,56,22),(-164,43,54,21)])
    for s in sides:
        api.plate('carbon',9.6,[(-192,50),(-188,73),(-171,78),(-165,57),(-167,51)],1.42,s*14)
        revolve('Notch light',Z,(s*14,71,0),[(-181,2.1),(-168.26,2.1),(-167,1.7)],'chalk',10)
        rim(18.66,59,-178,3.33,s)
    chassis('Bead base','carbon',[(-570,28,46,12),(-564,33,57,13),(-553,32,61,11),(-548,29,41,9)])
    revolve('Bead',Y,(0,0,-559),[(48,3.47),(71,3.47,'brass'),(74,3.56,'brass'),(76.4,1.13)],'alloy',12)
    api.join('Sights')

    for s in sides:
        o=(23*s,8,0)
        revolve('Paired barrel',Z,o,[(-593,18.3),(-591,20.7),(-577,20.7),(-575,19.1),
               (-381,19.78),(-210,22),(-153,22.8),(-149,21.26),(-149,16.5),(-591,16),
               (-593,16.86,'steel')],'phosphate',26,True)
        revolve('Trim',Z,o,[(-582,20.82),(-577,20.82),(-576,20.1),(-576,19),(-582,19)],'burnished',20,True)
        revolve('Bore',Z,o,[(-533,16.4),(-522,16.4)],'baffle',16)
    chassis('Spine','phosphate',[(-583,8,33,8),(-557,1,36,10),(-211,3,39,14),(-166,2,36,12)])
    for k in range(11):
        bar('alloy',(0,36,-549+18*k),14,5,4.23,.045,.63)
    chassis('Bridge','alloy',[(-358,17,35,17),(-342,17,36,22),(-161,22,36,22),(-152,23,32,18)])
    rail(-351,-163,bare=True)
    chassis('Walnut forearm','walnut',[(-453,-21,-4,23),(-444,-31,1,34),(-414,-38,1,41),
              (-276,-44,1,41),(-233,-41,-4,38),(-208,-31,-8,34)],.22,.42)
    for s in sides:
        api.plate('burnished',4.43,[(-416,-13),(-398,-6),(-279,-7),(-255,-16),(-273,-31),(-403,-30)],1.66,s*39.8)
        for k in range(12):
            cove('walnut',s*41.93,-18,-392+k*10.61,2.57,5.24,18,.271)
        for z in (-406,-272):rim(42,-19,z,4.2,s,'brass')
    api.plate('phosphate',65,[(-247,-13),(-191,-7),(-179,-29),(-199,-51),(-225,-43)],3.62)
    revolve('Hinge',X,(0,-28,-209),[(-44,12),(-41,14),(41,14),(44,12)],'alloy',18)
    for s in sides:rim(44,-28,-209,6,s,'burnished')
    api.join('Barrels',(0,-.028,-.209))

    # Receiver and stock are visibly separated by a copper return. Keep
    # scalloped side flats for the model designation and inset pins.
    chassis('Break action','phosphate',[(-144,-28,29,42),(-133,-37,31,44),(-84,-39,27,42.6),
        (-23,-37,24,40),(33,-39,13,30),(93,-31,7,27)],.24,.23)
    api.plate('carbon',58,[(-217,-39),(-214,-20),(-134,-6),(-99,-26),(-126,-43)],2.66)
    for s in sides:
        api.plate('burnished',7.1,[(-140,-26),(-139,9),(-115,22),(-75,21),(-39,9),(-11,-19),(-39,-29)],3.25,s*41)
        api.plate('phosphate',4.1,[(-118,-16),(-126,4),(-99,16),(-66,14),(-41,0),(-38,-15),(-73,-22)],1.5,s*44.41)
        for z in (-129,-36):rim(45,-8,z,4.82,s,'steel')
        stamp(46.43,-3,-86,s,'TW-2',10.52,'brass')
        for k in (0,1):
            cove('brass',s*46,-10+k*14,-86,1.17,41,1.26)
    api.plate('phosphate',19,[(-66,-31),(-53,-31),(-47,-55),(-39,-64),(23,-66),(23,-78),
                (-43,-76),(-54,-70)],2.17)
    for z in (-31,-8):
        api.plate('burnished',9,[(z,-30),(z+9,-30),(z+5,-48),(z+9,-58),(z+4,-61),(z-3,-51)],1.46)
    # A sculpted wrist flows up into the cheekpiece. The butt and heel
    # each resolve to a separate eased material edge.
    chassis('Wood core','walnut',[(41,-42,7,22),(74,-52,9,24),(113,-46,24,28),
            (152,-52,27,31),(220,-72,25,34),(271,-91,21,35),(304,-99,15,36)],.35,.42)
    transport('Palm swell','walnut',[(-146,73,20,26),(-139,70,27,32),(-131,68,27,32),
             (-113,62,24,31),(-82,52,24,29),(-53,50,25,30),(-24,63,26,39),(-4,61,22,32)],16,.62)
    bar('burnished',(0,-145,71),54,62,8,.078,2.33)
    for s in sides:
        api.plate('burnished',4.6,[(131,-17),(146,9),(232,9),(265,1),(268,-36),(216,-25)],1.99,32*s)
        api.plate('walnut',4.9,[(141,-13),(151,6),(231,5),(259,-3),(261,-28),(211,-17)],1.92,34*s)
        rim(36,-8,164,4.47,s,'brass')
        for j in range(9):
            cove('burnished',s*(24.11+j*.177),-74-j*6.16,51.7+j*1.77,3.35,32,3.26,.17)
    shoe(323,135,'burnished',35)
    api.join('weapon')

def make(api,i):
    if i==6:long_bolt(api)
    elif i==7:belt(api)
    elif i==10:twin(api)
    elif i==9:heavy(api)
    elif i==8:compact(api)
