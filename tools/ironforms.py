"""Removable iron-sight silhouettes for the lighter and precision props.

Each set has its own outline when seen above the wrist at hip height. All
versions retain the original 79 mm camera line and disappear as one mesh
when a lens is fitted. The baked prop grid is in millimetres, Y up.
"""
from forge import revolve,sweep,fluting
from mill import X,Z,sides,chassis,rim,bar,cove

def foot(z,w,low,high,material='carbon',depth=13):
    chassis('Plinth',material,[(z-depth,low,high-3,w-4),(z-depth+3,low-1,high,w),
        (z+depth-3,low-1,high,w),(z+depth,low,high-3,w-4)])

def insert(z,tint='orange',rise=52):
    chassis('Front blade','grip',[(z-5,rise,74,3.2),(z-3,rise,76.53,2.5),(z+4,rise,76.53,2.38)])
    revolve('Insert',Z,(0,73.97,z),[(3,1.83),(5.1,1.75)],tint,10)

def wing(z,side,stations,paint):
    rows=[]
    for y,x,w,d,k in stations:
        c=(x*side,y,z+k)
        rows.append([(c[0]+u,c[1],c[2]+v) for u,v in
            [(-w,-d+1),(-w+1,-d),(w-1,-d),(w,-d+1),(w,d-1),(w-1,d),(-w+1,d),(-w,d-1)]])
    sweep('Protective wing',rows,paint,smooth=True,crease=.37)

def inset(x,y,z,paint='chalk',width=1.7):
    revolve('Recess',Z,(x,y,z),[(-1.2,width+.88),(0,width+.88),(.22,width+.53)],'grip',10)
    revolve('Inlay',Z,(x,y,z),[(0,width),(.47,width*.93)],paint,10)

def ghost(z,width,radius,depth,colour='carbon',shape=1):
    revolve('Sight aperture',Z,(0,79,z),[(-depth,width-2),(-depth+1,width),(depth-1,width),
        (depth,width-1,'alloy'),(depth,radius+.8),(depth-1,radius,'baffle'),
        (-depth+1,radius),(-depth,radius+.8)],colour,32,True,shape=shape)

def light(api,front):
    # V-21. Forward swept polymer ears and a split, V-shaped folding rear.
    rear=87
    foot(front,16,44,55)
    foot(rear,20,43,56,'coat',17)
    insert(front)
    revolve('Folding axle',X,(0,57,rear),[(-23,6.3),(-21,7.8),(21,7.8),(23,6.3)],'carbon',14)
    for s in sides:
        wing(front,s,[(53,11,4,8,0),(61,12,3.6,8,0),(80,18,3.1,5,-8),
                      (83,19,2.8,3,-9)],'carbon')
        wing(rear,s,[(54,13,6.8,10,0),(64,12.5,7.3,10,0),(72,15.8,6,8,-1),
                     (80,19.9,4.72,6,-3),(83,20.4,3.34,5,-4)],'coat')
        rim(23,57,rear,4.7,s,'alloy')
        bar('grip',(15.3*s,71.7,rear+7.7),11,2.6,12,.22,1.14)
        bar('chalk',(15.3*s,72.4,rear+9),2.23,1.5,7,.22,.41)
        rim(15,56,front,3.55,s)
    api.join('Sights')

def precision(api,front):
    # BR-9. A long hexagonal rear shade and a small, isolated target tunnel.
    rear=84
    foot(front,16,31,57,'carbon',11)
    foot(front,10,53,63,'phosphate',9)
    foot(rear,20,41,57,'phosphate',20)
    insert(front,'chalk')
    ghost(front,18.83,15.02,11,'phosphate')
    ghost(rear,20,13.6,15,'carbon',.66)
    foot(rear,16,52,64,'alloy',13)
    for s in sides:
        rim(16,54,rear,5.31,s,'carbon')
        rim(16,47,front,4.12,s)
        cove('phosphate',s*19,72,rear,3.2,21.4,12,.01)
        inset(s*13.65,68.5,rear+14.74,'chalk',1.42)
    revolve('Adjuster',X,(0,72,rear),[(-31,6.92),(-29,7.48),(-16,7.3)],'alloy',14)
    fluting('Adjuster ring',X,(0,72,rear),-30,-23,9.53,12,'phosphate')
    rim(31,72,rear,4.34,-1,'alloy')
    api.join('Sights')

def tubular(api,front):
    # K-39. Slim canted wings and a rotary disc with a pale index line.
    rear=66
    foot(front,18,42,57,'phosphate',10)
    insert(front,'orange')
    foot(rear,19,34,57,'carbon',15)
    foot(rear,14,54,68,'phosphate',10)
    ghost(rear,17.6,11.94,7,'alloy')
    revolve('Sight drum',Z,(0,79,rear),[(-2,17.1),(-1,18.4),(4,18.4),(5,17.1),
            (5,16),(-2,16)],'carbon',22,True)
    for s in sides:
        wing(front,s,[(52,11,6,9,0),(66,14,4.2,7,.5),(75,15.3,2.69,4,2)],'carbon')
        rim(18,55,front,4.38,s)
        rim(19,50,rear,4.1,s,'alloy')
        inset(s*14.3,79,rear+6.96,'chalk',1.16)
    api.join('Sights')

def compact(api,front):
    # CX-5. Flush asymmetric ramps and a low, open notch. Broad orange
    # strips at the outside edges stay clear of the centre while moving.
    rear=76
    foot(front,18,27,55,'phosphate',13)
    foot(rear,22,34,57,'carbon',21)
    insert(front,'chalk')
    foot(rear+3,24,53,62,'alloy',15)
    for s in sides:
        wing(front,s,[(50,15,4,10,0),(70,14.4,3.6,6,3),(75,13.7,2.78,4,5)],'carbon')
        wing(rear,s,[(54,17.2,8.7,17,0),(66,15.57,10.28,12,5),
              (72,16.1,7.72,8,9),(76,16.77,5.44,5,11)],'carbon')
        bar('orange',(s*15.52,69.23,rear+16.64),9.22,2.23,2.78,.06,.6)
        rim(24,60,rear,4.44,s,'alloy')
    api.join('Sights')

styles={1:tubular,4:light,6:precision,8:compact}
