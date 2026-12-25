"""Close-detail prop families shared by the four base loadout silhouettes."""
from math import sin, cos, pi
from forge import form, sweep, revolve, path, fluting, signed_power
from mill import X,Y,Z,sides,rail,sight,shoe,shell_tip,bar,cove,chassis,transport,grip,rim,stamp,cushion

# Z stations, paint, sideplate and cap profile. Preserve all shared attachment
# centres and hand contacts even when adjacent silhouettes differ.
patterns={
    0:('paint','burnished',-710,-484,35,31),
    1:('phosphate','alloy',-490,-348,31,28),
    4:('coat','carbon',-588,-424,33,33),
    5:('alloy','phosphate',-750,-441,36,32)
}

def magazine(api,i):
    half={0:22,1:17,4:20,5:24}[i]
    face={0:39,1:24,4:35,5:42}[i]
    colour={0:'phosphate',1:'grip',4:'carbon',5:'grip'}[i]
    stations=[(-219,-106,half-3,face-4),(-216,-106,half,face),(-188,-103,half,face),
              (-142,-98,half,face),(-91,-95,half,face),(-56,-94,half,face),(-32,-94,half-1,face-3)]
    transport('Curved magazine body',colour,stations,16,.35)
    for s in sides:
        if i==1:
            # A recessed inspection strip with individual brass witness marks.
            api.plate('baffle',3,[(-111,-197),(-100,-64),(-82,-64),(-92,-196)],1.31,s*half)
            for k in range(8):
                cove('brass',s*(half+1.7),-87-14*k,-93-k*1.02,2.1,13.6,4.7)
                cove('steel',s*(half+1.96),-87-14*k,-87-k*1.02,2.1,1.86,5.2)
        elif i==5:
            api.plate('alloy',2.4,[(-130,-84),(-74,-79),(-77,-176),(-93,-195),(-131,-193)],1.1,s*half)
            for j in range(3):
                cove('carbon',s*(half+1.5),-144,-122+20*j,3.4,90,11.5,1.455)
            for j in range(3):
                cove('oxy',s*(half+3),-122-17*j,-101-j*1.6,1.8,6.5,9,.19)
        elif i==4:
            # Twin moulded diagonal ribs step around a broad witness window.
            api.plate('coat',3.7,[(-128,-182),(-118,-82),(-98,-78),(-106,-184)],
                      1.53,s*half)
            api.plate('grip',3.5,[(-97,-184),(-91,-84),(-74,-84),(-80,-184)],1.55,s*half)
            for j in range(4):
                z=-86-j*1.84
                y=-102-j*20
                cove('brass',s*(half+2),y,z,1.88,9.64,5.34,.057)
                cove('steel',s*(half+2.2),y,z+4.77,1.57,1.84,6.43,.057)
            for k in range(6):
                cove('carbon',s*(half+2.43),-99-14.22*k,-109-1.3*k,2.28,21.5,4.61,.41)
            for k in (0,1,2):
                cove('coat',s*(half+1),-190-k*5,-104-.47*k,3.5,face*1.52,2.88,.061)
        else:
            for k in range(3):
                z=-122+21*k
                api.plate('grip',3.2,[(z-5,-191),(z+6,-88),(z+11,-84),(z+15,-86),
                     (z+9,-151),(z+3,-194)],1.43,s*half)
            for j in range(6):
                z=-86-j*1.55
                y=-94-16*j
                cove('baffle',s*half,y,z,2.4,8.5,5.6)
                cove('brass' if j<4 else 'steel',s*(half+1),y,z,1.7,5.6,3.3)
            for k in (0,1,2):
                cove('burnished',s*(half+1),-190-k*5,-104-.47*k,3.5,face*1.55,2.75,.06)
    transport('Heel catch','grip',[(-224,-106,half-1,face),(-220,-106,half+3,face+4),
        (-211,-105,half+3,face+4),(-207,-105,half+1,face+2)],14,.41)
    transport('Top catch','alloy',[(-74,-95,half,face),(-71,-95,half+2,face+2),
        (-67,-95,half+1,face+1)],14,.36)
    api.join('Magazine')

def action(api,i,span):
    """A separate moving rail and reciprocating handle. The pump's saddle
    and support grip travel together with their attachment parent."""
    if i==1:
        api.plate('phosphate',5,[(-84,4),(23,4),(28,9),(25,22),(-84,22)],1.4,-span)
        for k in range(4):
            cove('alloy',-span-2.41,12,-68+9*k,2.1,4.1,10.2,.3)
        revolve('Slide',X,(0,13,14),[(-60,8.74),(-53,9),(-46,6.88),(-28,6.25)],'alloy',13)
        # Slightly swept, soft thumb tab, with a narrow centre furrow.
        path('Ribbed grip',[(-51,12,12),(-64,15,15),(-65,20,26),(-65,22,35)],
               [8.41,10.22,10,8.5],'carbon',12)
        for j in range(3):
            z=20+5.67*j
            revolve('Tab rib',(0,.28,1),(-65,17.3+1.57*j,z),[(-1.42,10.1),(0,11),(1.4,10)],'phosphate',12)
    elif i==0:
        api.plate('burnished',4.1,[(-83,6),(20,6),(32,13),(28,22),(-83,22)],1.3,-span)
        api.plate('alloy',29,[(4,5),(13,21),(23,21),(26,6)],1.63,-46)
        api.plate('paint',15,[(-4,26),(16,30),(41,14),(27,3),(9,3)],3.04,-65)
        api.plate('carbon',6,[(8,23),(16,25),(31,15),(24,9),(11,9)],2.41,-72)
        rim(75,17,17,4.56,-1,'alloy','carbon')
    elif i!=5:
        w=span
        api.plate('alloy',4.1,[(-83,6),(20,6),(32,13),(28,22),(-83,22)],1.3,-w)
        revolve('Release',X,(0,13,14),[(-w-30,6.7),(-w-17,6.7),(-w-8,5),(-w+1,6)],'phosphate',12)
        api.plate('carbon',13,[(1,23),(11,26),(26,24),(37,14),(27,5),(4,5)],2.9,-w-29)
        for j in range(5):
            cove('alloy',-w-35.5,14,7+4.5*j,2.5,2.37,15,.38)
    else:
        # The feed rails and saddle are carried by this subassembly. Its
        # longitudinal movement is driven by the same phase as the left palm.
        for s in sides:
            api.plate('alloy',5.7,[(-276,-25),(-241,-40),(-130,-31),(-71,-26),(-70,-15),(-221,-18)],1.5,22*s)
        revolve('Flared pump',Z,(0,-25,0),[(-434,30,26),(-428,36,32),(-417,36,32),
                 (-406,31,26),(-374,32,26),(-291,32,27),(-255,35,29),(-245,38,29),
                 (-237,38,28),(-231,27,20)],'grip',22,shape=.72)
        for j in range(12):
            z=-401+12*j
            r=31.5+max(0,j-8)*.67
            revolve('Pump rib',Z,(0,-25,z),[(-3,r,26),(-1.8,r+2,28),(2,r+2,28),(3.4,r,26)],'carbon',16,shape=.72)
        for s in sides:
            api.plate('carbon',4.8,[(-411,-16),(-388,-9),(-284,-9),(-252,-16),(-268,-25),(-390,-27)],1.4,32*s)
            for j in range(9):
                cove('alloy',s*34,-17,-387+j*13,2.5,3.9,11,.38)
        # Contact bridge under the saddle keeps both grip variants seated.
        chassis('Fore rail','phosphate',[(-348,-51,-36,19),(-316,-51,-36,25),(-231,-51,-35,23)])
    api.join('Bolt')

def lower(api,i,main,span):
    width={0:64,1:48,4:58,5:66}[i]
    front={0:-150,1:-129,4:-146,5:-154}[i]
    rear={0:-47,1:-61,4:-51,5:-45}[i]
    api.plate(main,width,[(front,-13),(-39,-18),(-37,-42),(rear,-67),(front+17,-77),
        (front+3,-74),(front,-62)],3.46)
    api.plate('carbon',width+4,[(front-2,-66),(rear+1,-58),(rear,-70),(front+2,-80)],2.26)
    for s in sides:
        api.plate('alloy' if i==0 else 'carbon',4,[(front+8,-31),(rear-5,-29),(rear-17,-54),
              (front+26,-61),(front+6,-58)],1.61,width*.5*s)
        # Index ledges and the magazine release have distinct profiles.
        cove('phosphate',s*(width*.5+2),-44,rear-17,7.1,29.3,16.5)
        for k in range(5):
            cove('alloy',s*(width*.5+5.4),-44,rear-26+k*4.4,2.2,2,10.5,.19)
        rim(width*.5+1,-43,front+19,4.9,s,'burnished' if i==1 else 'steel')
    grip(api,i,'burnished' if i==0 else 'phosphate',span-1)

def casting(api,i,main,accent,span):
    """Layered upper shell, rounded return, dust cover and threaded bosses."""
    w=span
    high=37 if i!=5 else 35
    if i==1:
        # A ribbed tubular receiver and crimped seams, distinct even
        # without the stock or when viewed along the top of the weapon.
        chassis('Pressed tray','phosphate',[(-171,-21,2,w-3),(-162,-31,11,w),
            (94,-35,10,w),(128,-24,7,w-1),(137,-18,4,w-4)],.39,.36)
        revolve('Round receiver',Z,(0,9,0),[(-169,w-1,23),(-155,w+1,28),
                (107,w+1,28),(129,w-1,25),(141,w-5,17)],'carbon',24)
        for z in (-142,-110,86):
            revolve('Crimped seam',Z,(0,9,z),[(-6,w,27),(-4,w+2,30),(4,w+2,30),(6,w,27)],
                    'phosphate',22)
        for s in sides:
            path('Rolled bead',[(s*19,29,-103),(s*19,32,-97),(s*19,32,74),(s*19,29,78)],2,'alloy',8)
    else:
        chassis('Upper',main,[(-175,-28,31,w-5),(-164,-31,high,w),(-143,-31,high,w),
           (-136,-34,high,w),(-80,-35,high,w),(60,-35,high,w),(98,-32,high,w),
           (122,-28,33,w-2),(136,-19,23,w-5)],.316,.17)
    for side in sides:
        api.plate(accent,3.72,[(-157,-9),(-156,0),(-117,2),(-100,-6),
             (5,-7),(22,-5),(96,-5),(107,1),(110,-12),(77,-10),(32,-10),(-138,-10)],1.17,side*w)
        api.plate('carbon',2.5,[(-101,3),(63,3),(80,16),(68,25),(-91,25),(-101,17)],1.16,w*side)
        api.plate('baffle',2.7,[(-96,6),(59,6),(75,16),(66,22),(-89,22),(-96,14)],1.05,(w+.42)*side)
        if side==1:
            # The dark inset remains inside the brass lip of the open port.
            api.plate('phosphate',4,[(-79,8),(5,8),(6,19),(-79,19)],1.7,w+1)
            revolve('Return',Z,(w+2,5,0),[(-86,2.9),(-68,2.9),(-65,2.46),(11,2.46),(13,2.8),(37,2.8)],'alloy',9)
            cove('brass',w+1,14,12,1.76,8,11,.11)
            api.plate(main,8,[(59,6),(82,8),(93,22),(76,22)],2,w+2)
        for z,y in [(-151,14),(-121,-17),(-21,-20),(10,-20),(96,10),(92,-18)]:
            rim(w,y,z,4.58 if z in (-151,96) else 3.57,side,'carbon','steel',z in (-151,96))
        for k in range(4):
            cove('carbon',side*w,14,-139+8.37*k,2.43,5,15.8,-.34)
        for k in range(5):
            cove('grip',side*(w-.68),6,102+4.45*k,2.4,2.27,25,-.28)
        if i!=5 or side>0:
            api.plate('carbon',3.4,[(-81,-16),(-69,-29),(-33,-29),(-28,-16)],1.41,w*side)
            if side<0 or i==5:
                stamp(w+1.69,-22,-52,side,{0:'SR-7',1:'K-39',4:'V-21',5:'SG-8'}[i],7.92)
            else:
                for k in range(3):cove('steel',(w+1.72)*side,-22,-65+k*8,1.25,3,7.2,.41)
    chassis('Heel latch','carbon',[(116,-29,31,w-2),(127,-29,32,w-1),(138,-24,28,w-1),(145,-22,23,w-5)])
    for side in sides:
        revolve('Pivot',Y,(side*(span-3),0,127),[(-26,6),(-22,7),(22,7),(26,6)],'phosphate',14)
        revolve('Cap',Y,(side*(span-3),0,127),[(24,6.6),(27,6.6),(28,5.3)],'steel',12)
        rim(span+2,-3,127,4.73,side)
    lower(api,i,main,span)

def vents(label,colour,begin,end,xr,yr,rows,slots,port_size,curve=.736,offset=1):
    """Closed annular sleeve with actual open ports. The returned lips
    follow the barrel rather than using dark polygons on a solid surface."""
    m=8
    n=m*slots
    count=(end-begin)/rows
    sections=[(begin,0,.931),(begin+2.3,0,1.008)]
    for j in range(rows):
        z=begin+(j+.5)*count
        sections.extend([(z-.328*count,port_size,1),(z+.328*count,0,1)])
    sections.extend([(end-2.3,0,1.008),(end,0,.933)])
    verts=[]
    for j,(z,open_size,r) in enumerate(sections):
        for dx in (0,5.4):
            for k in range(n):
                t=2*pi*(k-port_size*.5)/n
                verts.append(((xr*r-dx)*signed_power(cos(t),curve),offset+(yr*r-dx)*signed_power(sin(t),curve),z))
    def p(j,k,layer=0):return (j*2+layer)*n+k%n
    polys=[];coating=[]
    def face(v,c):
        polys.append(v)
        coating.append(c)
    for j,(_,gap,_) in enumerate(sections):
        for k in range(n):
            a,b=p(j,k),p(j,k+1)
            if j in (0,len(sections)-1):face((a,b,b+n,a+n),colour)
            if j==len(sections)-1:continue
            u,v=p(j+1,k),p(j+1,k+1)
            if k%m>=gap:
                face((a,b,v,u),colour)
                face((a+n,b+n,v+n,u+n),'carbon')
            else:
                face((a,b,b+n,a+n),'alloy')
                face((u,v,v+n,u+n),'alloy')
                if k%m==0:face((a,u,u+n,a+n),'alloy')
                if k%m==gap-1:face((b,v,v+n,b+n),'alloy')
    form(label,verts,polys,coating,True,.46)

def telescopic(api,i,main,accent):
    if i==1:
        # Folded struts remain visible along the exposed side of the receiver.
        for s in sides:
            revolve('Guide',Z,(21*s,2,0),[(129,7.8),(138,8),(289,8),(296,8.7)],'alloy',14)
            revolve('Stop',Z,(21*s,2,0),[(138,10.7),(159,10.7),(164,9.8)],'carbon',14)
            api.plate('carbon',14,[(246,-3),(264,9),(287,9),(291,-54),(281,-61)],3,21*s)
            rim(28,-8,277,5,s)
        chassis('Buckle',main,[(254,-25,17,26),(271,-24,20,30),(294,-34,16,28)])
        shoe(306,117,main,29)
    elif i==5:
        # Downward drop reveals the heel when mounting from the hip.
        api.plate('carbon',54,[(121,22),(181,22),(282,8),(352,13),(367,5),(369,-97),
                 (349,-110),(316,-107),(214,-64),(160,-39),(121,-20)],8.8)
        for s in sides:
            api.plate(main,6.4,[(166,14),(222,13),(317,-3),(329,-67),(313,-77),
                    (219,-40),(174,-25)],3,s*26)
            for j in range(10):
                cove('grip',s*29,-7-2.3*j,200+j*11,3.9,4.6,27+1.4*j,.55)
            rim(30,-44,315,7.3,s,'carbon','alloy',True)
        chassis('Sloped cheek','grip',[(161,-6,22,23),(191,-10,26,30),(281,-21,17,31),(337,-15,18,29)])
        cushion(196,264,25.5,18.7,18,'sewn')
        for z in (277,288):
            chassis('Index band','tape',[(z,-97,17,30),(z+8,-99,17.66,30.1)],.15,.22)
        shoe(377,141,'carbon')
    elif i==4:
        revolve('Travel tube',Z,(0,1,0),[(132,18),(145,20),(257,20),(262,18)],'alloy',20)
        for j in range(4):
            revolve('Index groove',Z,(0,1,155+12*j),[(-1.61,20),(-1.1,20.5),(1.32,20.5),(1.56,20)],'carbon',16)
        chassis('Sleeve',main,[(194,-21,21,22),(201,-28,26,27),(319,-31,23,27),(329,-29,21,26)])
        api.plate(main,48,[(188,-15),(247,-15),(269,-26),(334,-77),(331,-99),(307,-104),
                (240,-56),(224,-58),(180,-42)],5)
        for s in sides:
            api.plate('grip',4,[(208,-29),(237,-32),(301,-74),(269,-61),(222,-43)],1.74,24*s)
            api.plate('carbon',6,[(202,-29),(207,-48),(255,-53),(243,-41)],2.73,24*s)
            for k in range(6):
                cove('carbon',s*27,-4,229+11*k,2.6,5.2,28,-.57)
            rim(27,-42,227,6,s)
            rim(27,-4,308,5,s,'carbon','steel',True)
        shoe(341,135,'carbon')
    else:
        # Distinct split stock and adjustable cheek comb. Leave a sightline
        # between the two struts for a recognizable silhouette in world view.
        chassis('Comb guide',main,[(125,-24,14,23),(143,-37,12,29),(297,-42,14,29),(325,-48,17,30)])
        for s in sides:
            api.plate(accent,5.4,[(143,-17),(159,-23),(279,-27),(294,-21),(285,6),(142,7)],2.7,s*28)
            for j in range(3):
                cove('carbon',s*31,-10,175+37*j,3.2,26,7.8,.012)
            rim(31,-6,152,4,s)
            rim(31,-9,278,5.2,s)
        revolve('Balance rail',Z,(0,-83,0),[(199,11),(202,12.5),(334,12.5),(347,10)],'phosphate',16)
        api.plate(main,41,[(165,-25),(205,-25),(229,-78),(243,-82),(238,-98),(200,-94),(187,-67)],4.4)
        api.plate(main,52,[(292,-24),(317,-19),(338,-21),(342,-97),(314,-100),(295,-87)],4.8)
        for j in (191,266):
            revolve('Support',Y,(0,0,j),[(-2,6.7),(23,6.7)],'steel',12)
            fluting('Adjustment',Y,(0,0,j),7,17,11.5,13,'alloy')
        chassis('Raised cheek rest','carbon',[(151,21,27,19),(168,15,35,31),(269,15,35,33),(299,17,31,32),(307,18,26,25)])
        cushion(221,267,35,35,19,'chevron')
        for z in (193,206):
            chassis('Wrap','tape',[(z,-40,36.6,33.1),(z+10,-42,36.8,33.4)],.26,.23)
        shoe(354,140,accent,32)

def shotgun(api):
    # Saddle and retaining band welded to a separate shell carrier.
    api.plate('carbon',13.5,[(-159,-26),(-150,-30),(-29,-21),(-24,30),(-152,34)],3.62,-41)
    for j in range(4):
        c=(-56,0,-137+29*j)
        revolve('Spare lacquer hull',Y,c,[(-34,9),(-32,10.67),(-25,10.95),(-9,10.95),(19,11)],'oxy',14)
        revolve('Brass head',Y,c,[(15,11.45),(16,11.8),(29,11.8),(30,12.6),(33,12.6),(34,11.6)],'brass',15)
        revolve('Primer',Y,c,[(33,5.1),(34.4,4.2),(34.6,3.4)],'steel',12)
        for k in range(3):
            y=-29.1+2*k
            revolve('Hull groove',Y,c,[(y,11.4),(y+.74,11.4)],'burnished',12)
        revolve('Retainer',Y,c,[(-14,12.4),(-13,13.3),(8,13.3),(9,12.2)],'grip',14)
        for s in sides:
            revolve('Edge band',Y,c,[(s*8.1,13.72),(s*8.1+.92,13.72)],'tape',13)
    api.plate('alloy',29,[(9,-8),(108,-8),(109,-31),(7,-23)],3,22)
    # Actual muzzle wall and raised vent rib. Long uncovered sections are
    # deliberately faceted only at the milled collars.
    revolve('Pump rail',Z,(0,-33,0),[(-612,13),(-607,18),(-595,18),(-159,18)],'phosphate',22)
    fluting('End knob',Z,(0,-33,-597),-13,7,18.3,19,'carbon')
    api.plate('alloy',32,[(-600,17),(-570,18),(-575,-42),(-602,-37)],4.8)
    for z in (-650,-573,-480,-397,-311,-236,-177):
        chassis('Bridge','phosphate',[(z-9,24,41,8),(z+8,24,41,8)])
    chassis('Rib','alloy',[(-666,38,46,7),(-139,38,46,7)])
    for z in (-631,-620):
        revolve('Clamp',Z,(0,8,z),[(-2,20),(0,21.4),(3,21.4),(4,20)],'carbon',18)

def light_forearm(api):
    # V-21. Thin exposed upper spine; splayed mullions form through-cut
    # trapezoids along the top and sides. No painted slots on a solid tube.
    revolve('Gas spine',Z,(0,23,0),[(-458,6),(-407,6),(-393,7),(-162,7)],'phosphate',12)
    api.plate('carbon',21,[(-461,-2),(-461,24),(-442,32),(-425,28),(-419,-6)],2.52)
    chassis('Heel','coat',[(-433,-12,13,24),(-411,-28,10,29),(-348,-35,-7,31),
        (-204,-35,-9,31),(-162,-31,12,30),(-153,-26,10,26)],.43,.42)
    chassis('Crest','coat',[(-427,13,28,19),(-407,23,35,23),(-181,23,35,24),
        (-161,14,36,28),(-148,15,35,25)],.37)
    for s in sides:
        x=29*s
        api.plate('coat',9,[(-423,-12),(-419,21),(-401,30),(-175,31),(-157,21),
             (-150,-13),(-181,-19),(-181,21),(-406,21),(-404,-14)],2.36,x)
        api.plate('coat',10,[(-416,-20),(-401,-12),(-218,-12),(-171,-9),(-157,-23),
            (-161,-31),(-400,-29)],2.17,x)
        for k in range(4):
            z=-374+51*k
            c=13 if k%2 else -13
            api.plate('coat',9.65,[(z-9,-16),(z+c-6,26),(z+c+7,26),(z+7,-16)],1.94,x)
        for z in (-406,-173):rim(34,6,z,4.74,s,'carbon','steel',True)
        # Palm guard broken into two independent, short panels.
        for z in (-370,-277):
            api.plate('carbon',6.52,[(z-30,-26),(z-28,-11),(z+28,-11),(z+31,-19),
                 (z+27,-30),(z-23,-30)],1.73,34*s)
            for j in range(5):
                cove('alloy',37.25*s,-18.61,z-22.4+j*10.58,2.33,5.83,12.1,.46)
    for z in (-408,-175):
        chassis('Handguard hinge','carbon',[(z-7,-27,27,29),(z-5,-31,32,31),(z+5,-31,32,31),(z+7,-27,27,29)])
    # Bare flats between lock-up points break up the long plane at idle.
    rail(-417,-364,w=16,bare=True)
    # One flush heat strip, so its two captive fasteners read as a panel,
    # not cut-off remnants of a full track.
    chassis('Heat strip','carbon',[(-343,33,36,8),(-331,33,38,15),
             (-209,33,38,15),(-192,33,36,8)])
    for z in (-324,-215):
        revolve('Lock',Y,(0,0,z),[(37,5.7),(38.6,5.3),(39,4.2)],'alloy',10)
        revolve('Socket',Y,(0,0,z),[(38.8,2.72),(39.28,2.61)],'carbon',6)
    for s in sides:bar('coat',(s*6.2,38,-270),6.28,77.6,1.72,.0,.54)

def forward(api,i,main,accent,tip,fore,r):
    barrel=19.8 if i==5 else 15.84 if i==0 else 14.9
    axis=(0,8,0)
    revolved=[(tip+22,barrel*.82),(tip+61,barrel),(fore-9,barrel),(fore+9,barrel+.7),(-168,barrel),(-145,barrel*1.32)]
    revolve('Barrel',Z,axis,revolved,'alloy' if i!=5 else 'carbon',22)
    if i==5:
        shell_tip(tip,tip+57,0,8,22.72,'phosphate')
        shotgun(api)
        for j in range(3):
            revolve('Muzzle collar',Z,(0,8,tip+16+8*j),[(-2,22.9),(1,23.1),(3,22.9)],'alloy',24)
    else:
        if i==1:
            shell_tip(tip,tip+43,0,8,19.71,'carbon')
            fluting('Muzzle nut',Z,axis,tip+28,tip+49,20,23,'phosphate')
            for z in (-410,-394):
                revolve('Strap',Z,(0,8,z),[(-5,20),(-4,22),(5,22),(7,20)],'carbon',18)
            chassis('Reinforcement','alloy',[(-416,-9,41,12),(-405,-8,47,15),(-388,-7,41,16)])
        elif i==4:
            # One elongated window per face, in contrast to the paired
            # vents and threaded shoulder of the longer marksman platform.
            vents('Oblong windows','phosphate',tip,tip+46,21.55,21.55,1,5,4,.84,8)
            revolve('Dark crown',Z,axis,[(tip+39,20),(tip+44,20)],'baffle',18)
            revolve('Flat collar',Z,axis,[(tip+41,20),(tip+45,23),
                    (tip+56,23),(tip+59,17)],'carbon',10)
            revolve('Boss',Z,axis,[(fore-35,barrel),(fore-31,18),(fore,18),(fore+14,barrel)],'phosphate',16)
        else:
            # A through wall with open side slots and a deeply recessed bore.
            vents('Crown slots','carbon',tip,tip+53,23.6,23.6,2,6,4,1,8)
            revolve('Dark crown',Z,axis,[(tip+46,21),(tip+50,21)],'baffle',22)
            fluting('Crown nut',Z,axis,tip+43,tip+58,22.67,16,'alloy')
            revolve('Boss',Z,axis,[(fore-40,barrel),(fore-37,19),(fore,19),(fore+14,barrel)],'phosphate',20)
        if i==1:
            revolve('Cartridge shell',Z,(0,-4,0),[(fore-6,r),(fore+16,34),(-202,33),(-153,30)],'grip',24)
            for j in range(8):
                z=fore+15+j*21.47
                revolve('Fore rib',Z,(0,-4,z),[(-6,32.44),(-3,36.62),(3,36.62),(6,32.44)],
                        'carbon' if j%3 else 'phosphate',20)
            revolve('Fore collar',Z,(0,-4,-350),[(-10,22),(-6,32),(5,32),(11,28)],'alloy',20)
            path('Sleeve spine',[(0,25,-343),(0,32,-333),(0,32,-193),(0,27,-177)],3.61,'phosphate',10)
            for s in sides:
                path('Charging tube',[(19*s,11,-405),(23*s,14,-381),
                    (25*s,19,-350),(25*s,19,-173),(23*s,15,-153)],4.52,'phosphate',10)
                path('Rubber palm seam',[(18*s,-26,-338),(26*s,-28,-325),
                     (30*s,-30,-298),(30*s,-30,-244),(23*s,-25,-215)],
                     [3.6,5,5.83,5.6,3.67],'grip',10)
        elif i==4:
            light_forearm(api)
        else:
            # Visible gaps expose a separate barrel and gas spine behind them.
            vents('Open shroud',main,fore,-155,r,35,6,8,5,.64)
            revolve('Gas spine',Z,(0,25,0),[(fore+6,6.3),(-145,6.3)],'phosphate',12)
            for z in (fore+3,-165):
                revolve('Receiver clamp',Z,(0,1,z),[(-8,r,35),(-4,r+1,36),
                    (6,r+1,36),(8,r,35)],accent,20,shape=.74)
            for s in sides:
                api.plate(accent,5.4,[(fore+5,-22),(fore+16,-29),(-174,-27),(-169,-17),
                        (fore+11,-14)],1.4,(r-5)*s)
                for z in (fore+37,-211,-184):
                    rim(r-3,-20,z,4,s)
            if i==0:
                # Sling stud and folded support struts tucked under the fore-end.
                chassis('Sling mount','carbon',[(-478,-41,-12,21),(-464,-47,-16,24),(-430,-41,-24,22)])
                for s in sides:
                    path('Folded strut',[(21*s,-34,-463),(31*s,-33,-451),(35*s,-32,-413),(37*s,-31,-316)],5.4,'phosphate',10)
                    revolve('Rubber toe',Z,(37*s,-31,0),[(-346,7),(-319,7),(-314,6)],'grip',12)
                    rim(21,-34,-461,6,s,'steel')
        chassis('Fore track','carbon',[(-346,-41,-23,16),(-208,-41,-21,17),(-169,-34,-23,17)])
        for j in range(8):bar('alloy',(0,-41,-328+j*17),35,7,5,0,.65)

def make(api,i):
    main,accent,tip,fore,span,r=patterns[i]
    magazine(api,i)
    action(api,i,span)
    sight(api,i,{0:-446,1:-402,4:-395,5:-630}[i])
    casting(api,i,main,accent,span)
    telescopic(api,i,main,accent)
    forward(api,i,main,accent,tip,fore,r)
    if i==4:
        rail(-112,39,w=18)
        rail(64,106,w=18,bare=True)
    elif i==1:
        rail(-104,34,w=16,bare=True)
    elif i==0:
        rail(-466,114,paint='phosphate',bare=True)
        # Canvas heat wrap. Leave the central track, lower shoe, front
        # sight base and sling sockets clear of its edge.
        for z in (-381,-367,-265):
            revolve('Canvas band',Z,(0,1,z),[(-7,30,33),(-6,33,36),(6,33,36),
                  (7,30,33)],'tape',16,shape=.63)
            for s in sides:
                cove('paint',32.3*s,-6,z,2.75,10,27,.03)
    else:rail(-154,114,bare=True)
