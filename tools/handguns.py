"""Original P-12 and R-6 with articulated slides and a separate swing yoke."""
from math import pi, cos, sin
from forge import revolve, path, sweep, fluting
from mill import sides,X,Y,Z,bar,cove,transport,chassis,shell_tip,stamp,rim

def pistol(api):
    # Flush magazine seated beneath the flared heel. The finger relief on
    # the rear edge makes the first movement of the reload easy to read.
    transport('Single stack','phosphate',[(-177,77,15,19),(-169,77,16,21),
                 (-121,66,16,19),(-53,49,16,18),(-39,49,16,18)],14,.32)
    for side in sides:
        for j in range(7):
            y=-63-15*j
            cove('brass',side*16,y,55+3*j,1.06,5.6,4.8,.31)
    transport('Floor plate','carbon',[(-186,76,18,25),(-184,76,22.4,32),(-178,76,23,32),
                 (-173,76,22,29),(-169,76,19,26)],14,.42)
    api.join('Magazine')

    # Separated front bridge and shoulder leave a real slot exposing the
    # bright barrel hood as the slide recoils. The optic follows the slide.
    chassis('Slide nose','phosphate',[(-174,-6,18,19),(-169,-8,22,21),(-155,-9,27,23),
            (-78,-9,27,23),(-73,-9,25,22)],.39,.32)
    chassis('Slide shoulder','phosphate',[(-20,-9,25,22),(-15,-9,27,23),(83,-8,27,23),
            (96,-5,24,22),(102,-4,20,19)],.39,.24)
    api.plate('phosphate',8.6,[(-105,-8),(-96,21),(-11,21),(1,0),(-22,-7)],1.8,-18.55)
    chassis('Slide keel','carbon',[(-88,-9,3,20),(-70,-9,1,23),(-14,-8,1,23),(-8,-8,2,21)])
    for s in sides:
        # Milled chevrons wrap around the exposed shoulder instead of being
        # duplicated in a texture. Rear ledges share the slide's contour.
        for start,n in [(-147,6),(39,8)]:
            for j in range(n):
                z=start+j*6.7
                cove('carbon',s*23,7,z,2.35,4.23,24,.331)
                cove('alloy',s*24,7,z+1.42,1.18,1.15,17.2,.331)
        api.plate('carbon',9.6,[(67,23),(71,34),(75,37),(94,37),(97,28),(94,21)],1.64,s*13)
        revolve('Rear insert',Z,(s*13,33,0),[(90,2.36),(96.5,2.36),(97,1.82)],'chalk',10)
        rim(22,6,23,4.8,s,'burnished','baffle',True)
    # Sight notch and extractor status line.
    api.plate('carbon',8,[(-155,24),(-153,35),(-145,37),(-138,37),(-136,24)],1.42)
    revolve('Front insert',Z,(0,33.6,0),[(-147,2.5),(-136,2.3),(-135,1.92)],'orange',10)
    chassis('Optic seat','alloy',[(2,23,27,15),(6,24,28,18),(58,24,28,17),(66,23,27,16)])
    for z in (21,47):
        for x in (-11,11):revolve('Optic boss',Y,(x,27,z),[(0,3.5),(1.44,3.5),(1.66,2.6)],'carbon',8)
    chassis('End plate','carbon',[(97,-3,16,14),(101,-3,19,15),(104,-2,17,14)])
    for j in range(5):
        bar('alloy',(0,1.4+j*3.1,104),1.35,20,1.53,0,.28,loop='z')
    api.plate('alloy',2.4,[(-101,0),(-97,16),(-45,16),(-43,2)],.83,-22.9)
    api.plate('carbon',2.4,[(-96,2),(-94,14),(-52,14),(-48,3)],.85,-23.67)
    stamp(24.87,8,-72,-1,'P-12',8.1)
    api.join('Bolt')

    # Stationary components visible through the moving slide.
    shell_tip(-210,-144,0,8,15.7,'phosphate')
    revolve('Barrel',Z,(0,8,0),[(-163,12.23),(-134,11.36),(-72,11.36),(-67,15.72),(-24,14.31)],'alloy',20)
    for z in (-202,-189,-180):
        revolve('Thread protector',Z,(0,8,z),[(-1,15.4),(-.6,16.7),(.7,16.7),(1.2,15.6)],'alloy',16)
    chassis('Hood','steel',[(-79,0,21,15),(-72,-1,24,18),(-43,-1,24,18),(-21,-1,21,17)])
    chassis('Upper block','carbon',[(-164,-18,-6,15),(-149,-24,-5,21),(-54,-28,-5,21),
            (75,-32,-5,22),(94,-23,-5,21),(112,-19,-6,16)],.18,.31)
    for s in sides:
        api.plate('phosphate',3.1,[(-140,-19),(-133,-9),(-71,-9),(-66,-18)],1.13,s*21)
        cove('grip',s*22.3,-14,-101,2.3,51,4.5)
        api.plate('alloy',4.66,[(-29,-12),(20,-12),(27,-6),(64,-9),(62,-20),(22,-21),(11,-17),(-30,-19)],1.56,s*21.4)
        for j in range(7):cove('carbon',s*24,-14,27+4.66*j,2,2.1,9.1,-.21)
        rim(22,-20,-40,4.67,s,'carbon','steel')
        rim(22,-17,81,4.96,s,'alloy','baffle',True)
    for j in range(5):bar('alloy',(0,-24.8,-137+12*j),32,7,6.2,.064,.83)
    # Undercut frontstrap, sloped back and asymmetric removable palm panels.
    transport('Palm swell','carbon',[(-173,75,19,26),(-169,75,23,32),(-155,73,22.5,30),
        (-131,65,23,31),(-107,60,23,30),(-85,54,22,28),(-68,49,21.8,26),(-56,44,21,26),
        (-43,46,22.4,30),(-31,53,22.6,37),(-22,57,22.2,39)],16,.54)
    for s in sides:
        api.plate('grip',5.1,[(23,-56),(49,-44),(67,-64),(92,-142),(85,-159),(58,-163),(46,-144)],2.26,s*20)
        api.plate('burnished',3.11,[(32,-70),(55,-61),(81,-142),(58,-151)],1.34,s*22)
        for j in range(10):
            y=-73-7*j
            z=46.67+j*2.24
            cove('grip',s*23.83,y,z,2.07,17,3.47,.37)
        rim(23,-147,72,4.1,s)
        revolve('Paddle',X,(26*s,-40,31),[(-5,6.71),(5,6.71)],'alloy',12)
        for j in range(4):cove('grip',s*30.55,-40,26.95+j*2.45,1.21,.98,6.66,.193)
    api.plate('phosphate',19,[(-60,-24),(-42,-24),(-41,-39),(-35,-59),(-28,-64),(11,-64),
            (26,-57),(34,-69),(12,-75),(-31,-75),(-42,-71),(-48,-62)],2.4)
    api.plate('carbon',12,[(-17,-24),(-3,-24),(-6,-42),(-2,-51),(8,-57),(0,-61),(-11,-55),(-16,-45)],1.47)
    api.plate('alloy',4,[(-6,-31),(0,-36),(-2,-46),(2,-53),(-7,-49)],1.01)
    api.join('weapon')

def wheel(api):
    # Working origins are fixed to the rig. Guard, extractor, cylinder,
    # spindle and cartridges are fully independent of frame topology.
    yc=-13
    api.plate('phosphate',14,[(61,-19),(71,11),(79,16),(91,18),(104,25),(109,20),(103,14),
          (90,9),(80,-11),(74,-20)],1.8)
    for j in range(6):bar('alloy',(0,16.2+1.66*j,88+j*3.21),17,1.93,3.12,.317,.49)
    api.join('Hammer',(0,-.011,.073))
    # The six valleys are cut into the section itself. Additional narrow
    # lands near the return preserve the steel highlight during rotation.
    sections=[(-49,28.85,0),(-48,31.4,0),(-45,33,1),(-43,33.42,1),
          (8,33.42,1),(13,33.42,.53),(16,33.42,0),(23,33.42,0),(28,33.1,0),(30,32,0),(31,30,0)]
    rows=[]
    for z,r,d in sections:
        row=[]
        for k in range(96):
            a=k*pi/48
            valley=max(0,cos(6*a))**1.44
            radius=r-3.68*valley*d
            row.append((radius*sin(a),yc+radius*cos(a),z))
        rows.append(row)
    sweep('Fluted cylinder',rows,lambda j,k:'alloy' if j in (0,1,8) else 'phosphate',smooth=True,crease=.51)
    for j in range(6):
        a=j*pi/3
        x=21*sin(a);y=yc+21*cos(a)
        for z in (-49,31):
            revolve('Sleeve shoulder',Z,(x,y,z),[(-.64,9.22),(-.3,9.72),(.3,9.72),(.66,9.22)],'alloy',16)
            revolve('Sleeve mouth',Z,(x,y,z),[(-.73,8.54),(.73,8.54)],'baffle',16)
        revolve('Ratchet',Z,(x*.4,yc+(y-yc)*.4,0),[(29,3.28),(34,3.13),(34.6,2.27)],'burnished',6)
        bar('carbon',(33.1*sin(a),yc+33.1*cos(a),22),7.11,6.71,1.78,-a,.56,loop='z')
    revolve('Extractor seat',Z,(0,yc,0),[(26,7.7),(36,7.7),(37,6.4)],'burnished',14)
    api.join('Drum',(0,-.013,-.008))
    path('Yoke',[(0,yc,-50),(0,yc,-57),(-7,-31,-57),(-19,-47,-56),(-19,-49,-38)],6.75,'alloy',12)
    revolve('Spindle',Z,(0,yc,0),[(-116,4.1),(-112,5.66),(-51,5.66),(-41,4.76)],'steel',14)
    revolve('Pin',Z,(-19,-49,0),[(-61,6.67),(-57,7.23),(-31,7.18)],'phosphate',14)
    fluting('Extractor tip',Z,(0,yc,0),-111,-96,6.21,12,'alloy')
    api.join('Crane',(-.019,-.049,-.008))
    for j in range(6):
        a=j*pi/3
        centre=(21*sin(a),yc+21*cos(a),0)
        revolve('Rimmed case',Z,centre,[(-25,7.3),(-23,7.99),(28.3,7.99),(28.9,7.56),(30.65,7.56),
                (31.12,9.05),(33.2,9.05),(33.9,8.46),(34.06,4.38)],'brass',14)
        revolve('Primer',Z,centre,[(33.81,4.12),(34.34,3.74,'steel'),(34.5,2.12)],'burnished',12)
    api.join('Magazine',(0,-.013,-.008))

    # Sight blades remain independent of the cylinder and hammer.
    chassis('Raised saddle','carbon',[(31,23,29,11),(39,24,31,14),(69,23,31,14),(75,22,27,13)])
    for s in sides:
        api.plate('carbon',9.8,[(42,29),(45,36),(54,38.7),(72,38.5),(76,28)],1.44,s*10)
        revolve('Notch light',Z,(s*9.6,34.7,0),[(67,1.86),(75,1.8),(75.5,1.58)],'chalk',9)
    api.plate('carbon',7.2,[(-270,28),(-264,36),(-247,37.6),(-239,37.2),(-233,28)],1.31)
    revolve('Bead',Z,(0,34.7,0),[(-252,2.13),(-237,2.42),(-236,1.88)],'orange',10)
    api.join('Sights')
    # Shrouded lower rib with long relieved flanks, interrupted upper rib,
    # and a crown that visibly returns into the dark barrel.
    revolve('Tapered barrel',Z,(0,8,0),[(-281,14.21),(-279,16.36),(-113,16.81),(-75,17.61),
                (-61,18.37),(-54,21.26),(-50,21.26),(-50,8.7),(-276,8.7),(-281,10.2,'steel')],'phosphate',30,True)
    revolve('Bore',Z,(0,8,0),[(-253,9.92),(-249,10.54)],'baffle',18)
    api.plate('phosphate',26,[(-279,6),(-274,-15),(-266,-22),(-166,-22),(-149,-17),(-111,-17),
                (-104,-23),(-75,-25),(-60,-19),(-52,6)],4.3)
    for s in sides:
        api.plate('alloy',3.6,[(-265,-5),(-260,-17),(-181,-17),(-165,-5)],1.45,s*12)
        api.plate('carbon',2.32,[(-257,-7),(-253,-15),(-188,-15),(-178,-7)],1.09,s*13.71)
        stamp(14.83,-11,-221,s,'R-6',6.28,'steel')
        rim(14,-12,-84,3.1,s,'steel')
    api.plate('alloy',19,[(-278,23),(-272,31),(-52,31),(-52,27),(-271,27)],1.1)
    for j in range(7):
        bar('phosphate',(0,25,-257+j*32),16,12,12,-.19,1.31)
    # The frame leaves negative space around the yoke and open cylinder.
    api.plate('phosphate',39,[(-73,-12),(-70,18),(-54,28),(61,28),(81,15),(79,-15),(36,-18),
           (36,21),(-49,21),(-50,-16)],2.13)
    api.plate('phosphate',43,[(35,11),(71,9),(83,-14),(96,-22),(87,-43),(71,-56),
                (73,-65),(26,-71),(13,-59),(9,-48),(34,-47)],4.4)
    api.plate('phosphate',30,[(-64,-18),(-49,-14),(-48,-46),(53,-46),(42,-59),(-46,-57),(-56,-46)],2.44)
    api.plate('phosphate',16,[(-44,-55),(-36,-54),(-32,-67),(-24,-79),(-13,-82),(10,-82),
             (18,-79),(26,-70),(29,-79),(20,-86),(11,-89),(-17,-89),(-32,-83),(-39,-74)],2.25)
    api.plate('burnished',10,[(-9,-53),(4,-52),(-1,-66),(0,-71),(7,-77),(0,-76),(-9,-70),(-13,-62)],1.46)
    transport('Walnut grip','walnut',[(-175,75,17,23),(-171,76,19,30),(-165,77,22,32),
            (-154,77,25,34),(-141,74,27,34),(-111,59,25,32),(-94,55,24,30),(-77,49,23,29),
            (-66,48,22,29),(-56,51,19,25),(-51,50,18,23)],18,.617)
    bar('burnished',(0,-171,74),38,48,7,.066,1.54)
    for s in sides:
        # Raised checkering and escutcheons conform to the palm swell.
        api.plate('burnished',5.7,[(31,-82),(50,-70),(68,-99),(90,-143),
                    (66,-157),(51,-134)],2.61,s*23)
        api.plate('walnut',4.11,[(37,-86),(48,-79),(56,-88),(81,-141),
                    (68,-148),(57,-132)],1.86,s*25.39)
        for j in range(10):
            y=-89-5.61*j;z=47.7+2.54*j
            cove('burnished',s*27.24,y,z,1.52,17.7,1.93,.74)
            cove('burnished',s*27.1,y-.26,z,1.67,15.8,1.73,-.327)
        for y,z,r,w in [(-17,55,3.9,21),(-38,45,3.21,21),(-52,8,3.3,15),(-28,73,3.32,21)]:
            rim(w,y,z,r,s)
        rim(27,-119,61,4.2,s,'brass')
        revolve('Escutcheon',(s,0,0),(s*21,-74,48),[(-3,7.84),(4.63,8.64),(5.36,7.14)],'brass',16)
        revolve('Maker inset',(s,0,0),(s*21,-74,48),[(5.18,5.55),(5.71,5.55)],'burnished',10)
        cove('brass',s*26.78,-74,48,.9,2.84,8.32,.34)
        rim(20,-10,-57,6.3,s,'alloy','steel',True)
        api.plate('alloy',8.8,[(36,-8),(41,9),(57,14),(68,7),(60,-7)],2.04,s*21.84)
        for j in range(6):cove('carbon',s*26,1,42+j*3.71,2.22,1.65,11.7,.26)
    for k in range(7):bar('carbon',(0,28.31,-31+k*8),21,2.52,1.75,0,.41)
    api.join('weapon')
