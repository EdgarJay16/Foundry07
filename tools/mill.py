"""Surface finishing and shared detail geometry for the weapon artwork.

The asset grid is millimetres, +Y up. Dimensions describe the exaggerated
silhouette seen from the player's eye. They are not functional blueprints.
"""
from math import cos, sin, pi, hypot
from forge import form, path, revolve, sweep, fluting

X=(1,0,0)
Y=(0,1,0)
Z=(0,0,1)
zero=(0,0,0)
sides=(-1,1)

def rim(x,y,z,r,s,frame='alloy',slot='baffle',large=False):
    """Countersink, chamfered fastener and recessed drive."""
    c=(x*s,y,z)
    axis=(s,0,0)
    if large:
        revolve('Washer',axis,c,[(-1.2,r*1.33),(.1,r*1.31),(.58,r*1.11)],'carbon',14)
    revolve('Torx',axis,c,[(-1.15,r),(.82,r),(1.23,r*.84)],frame,10)
    revolve('Drive',axis,c,[(1.12,r*.51),(1.38,r*.48)],slot,6,phase=.41)

def bar(paint,centre,width,length,height,tilt=0,bevel=.56,shift=0,loop='x'):
    """A light chamfered extrusion for rails, grip ribs and witness marks."""
    x,y,z=centre
    w,d,h=width/2,length/2,height/2
    b=min(w*.58,d*.57,h*.61,bevel)
    ca=cos(tilt);sa=sin(tilt)
    contour=[(-d+b,-h),(d-b,-h),(d,-h+b),(d,h-b),(d-b,h),(-d+b,h),(-d,h-b),(-d,-h+b)]
    rows=[]
    chamfer=.64*b
    for a,r in [(-w,.9*chamfer),(-w+chamfer,0),(w-chamfer,0),(w,.9*chamfer)]:
        row=[]
        for k,j in contour:
            u=k*(d-r)/d+shift*a/w
            v=j*(h-r)/h
            q=u*ca-v*sa
            l=u*sa+v*ca
            if loop=='x':p=(x+a,y+l,z+q)
            elif loop=='z':p=(x+q,y+l,z+a)
            else:p=(x+q,y+a,z+l)
            row.append(p)
        rows.append(row)
    return sweep('Forged rib',rows,paint)

def cushion(start,end,low,high,span,style):
    """Soft cheek pad. The top and piping stay below the iron sight line."""
    slope=(high-low)/(end-start)
    y=lambda z:low+slope*(z-start)
    panels=[(start,.72,.62),(start+3,.97,1.48),(start+6,1,1.68),
            (end-6,1,1.66),(end-3,.97,1.41),(end,.74,.58)]
    chassis('Closure', 'grip',[(z,y(z)-.83,y(z)+h,w*span) for z,w,h in panels])
    if style=='sewn':
        for side in sides:
            path('Binding',[(side*(span*w-1.16),y(z)+h,z) for z,w,h in panels],.57,'carbon',7)
            z=start+6
            while z<end-8:
                path('Lockstitch',[(side*(span-3.21),y(a)+1.66,a) for a in (z,z+2.25)],.34,'phosphate',5)
                z+=5.23
    else:
        # Low relief chevrons or sipes pressed into the shoulder contact.
        z=start+6
        while z<=end-6:
            if style=='chevron':
                for s in sides:
                    bar('grip',(s*span*.446,y(z)+1.88,z),span*.807,1.76,1.19,slope,.42,s*1.87)
            else:
                bar('grip',(0,y(z)+1.954,z),span*1.75,2.19,1.34,slope,.54,.97)
            z+=6.7 if style=='chevron' else 5.36

def cove(paint,x,y,z,w,l,h,slope=0):
    """Small recessed control or grip rib. Two tapered rows, 28 triangles."""
    a,b,c=w*.5,l*.5,h*.5
    ca,sa=cos(slope),sin(slope)
    shape=[(-.79,-1),(.79,-1),(1,-.6),(1,.62),(.79,1),(-.79,1),(-1,.62),(-1,-.6)]
    rows=[]
    for p,r in [(-1,1),(1,.86)]:
        rows.append([(x+p*a,y+r*(u*b*sa+v*c*ca),z+r*(u*b*ca-v*c*sa)) for u,v in shape])
    return sweep('Pressing',rows,paint)

def chassis(label,paint,stations,crest=.25,foot=.23):
    """Station = z, bottom, top, half width, side offset. Maintain a real
    shoulder and flats on top for the sight track and accessory rail."""
    rows=[]
    for line in stations:
        z,b,t,w=line[:4]
        offset=line[4] if len(line)>4 else 0
        a=min((t-b)*.29,w*crest)
        c=min((t-b)*.23,w*foot)
        section=[(w-c,b),(w-.16*c,b+.7*c),(w,b+c),(w,t-a),(w-.16*a,t-.68*a),(w-a,t)]
        section+= [(-x,h) for x,h in reversed(section)]
        rows.append([(x+offset,h,z) for x,h in section])
    return sweep(label,rows,paint,smooth=True,crease=.36)

def transport(label,finish,stations,n=16,power=.66):
    """Contoured polymer sections along Y. Stations are y, z, x radius, z radius."""
    rows=[]
    for y,z,a,r in stations:
        row=[]
        for i in range(n):
            c=cos(i*2*pi/n);s=sin(i*2*pi/n)
            row.append((a*abs(c)**power*(-1 if c<0 else 1),y,
                         z+r*abs(s)**power*(-1 if s<0 else 1)))
        rows.append(row)
    return sweep(label,rows,finish,smooth=True,crease=.63)

def rail(begin,end,h=39,w=20,paint='carbon',bare=False):
    # A low central track with paired sloping lips. Each raised key has
    # a bevel and a notch, so a raking sun catches its own silhouette.
    def section(z,rise,extra=0):
        return [(x,h+y+rise,z) for x,y in [(-w+6,-9),(w-6,-9),(w-5,-3),(w,-1),
          (w,2+extra),(w-4,5+extra),(-w+4,5+extra),(-w,2+extra),(-w,-1),(-w+5,-3)]]
    sweep('Dovetail',[section(begin,-1),section(begin+2,0),section(end-2,0),section(end,-1)],paint)
    count=max(1,int((end-begin)/13.4))
    for j in range(count):
        z=begin+(j+.5)*(end-begin)/count
        section=[(-w+2,3),(w-2,3),(w,5),(w,8),(w-3,11),(-w+3,11),(-w,8),(-w,5)]
        rows=[]
        for d,k in [(-4.4,1.2),(-3.3,0),(3.3,0),(4.4,1.2)]:
            rows.append([(x*(1-k*.034),h+y-k,z+d) for x,y in section])
        sweep('Track notch',rows,'alloy' if not bare else paint)

def sight(api,i,front):
    """Separate iron hardware. The same centre line survives each sight swap."""
    from ironforms import styles
    if i in styles:
        return styles[i](api,front)
    rear={0:84,5:89,7:71,9:83}.get(i,80)
    hood=i in (0,7,9)
    line=79
    for z,width in [(front,19),(rear,22)]:
        chassis('Sight foot','carbon',[(z-14,44,54,width-4),(z-11,43,58,width),(z+11,43,58,width),(z+14,44,54,width-4)])
    for side in sides:
        x=side*16
        api.plate('carbon',6.8,[(front-9,52),(front-7,80),(front-3,85),(front+4,85),
                 (front+8,78),(front+9,53)],1.6,x)
        api.plate('alloy',8.6,[(rear-14,52),(rear-12,63),(rear-3,78),(rear+5,83),
                 (rear+11,79),(rear+14,54)],1.85,x)
        rim(20,65,rear,5.7,side,'carbon','steel',True)
        # Luminous inserts sit on the sloping rear faces of the sight ears.
        revolve('Tritium',Z,(x,75,rear),[(9,2.58),(12.3,2.42),(12.8,1.91)],'chalk',10)
        rim(18,59,front,4.1,side)
    chassis('Bladed insert','grip',[(front-6,55,74,3),(front-3,52,76.52,2.45),(front+4,52,76.52,2.46)])
    revolve('Front insert',Z,(0,73.7,front),[(3,1.91),(5.1,1.91)],'orange',10)
    if i==7:
        revolve('Protected post',Z,(0,line,front),[(-6,17),(-5,19),(6,19),(7,18),
           (7,15.7),(5,15.1),(-5,15.1),(-6,15.7)],'carbon',32,True)
    if hood:
        aperture=12.9 if i==7 else 10.9
        revolve('Iron aperture',Z,(0,line,rear),[(-2,14),(-1,16.5),(5,16.5),(8,15.6,'alloy'),
            (8,aperture),(6,aperture-1,'baffle'),(0,aperture-1),(-2,aperture)],'carbon',36,True)
    if i in (0,7,9):
        fluting('Windage',X,(0,65,rear),20,29,8.1,15,'alloy')
        revolve('Axle',X,(0,65,rear),[(25,6.4),(29.6,6.4),(30.6,5)],'carbon',16)
        for k in range(-2,3):
            cove('sand',29.65,65+5.8*cos(k*.49),rear+5.8*sin(k*.49),.7,.71,1.4,-.49*k)
    if i==5:
        # A small raised bead and wings, with a broad rear notch for tracking.
        revolve('Front bead',Z,(0,74,front),[(-7,2.1),(-6,3.1),(4,3.1),(6,2.7)],'brass',12)
    api.join('Sights')

def shoe(end,height,paint,wide=31):
    """Rounded heel, hard backing and ridged recoil pad."""
    y=-height+24
    chassis('Foot plate',paint,[(end-24,y+7,15,wide-4),(end-20,y,21,wide),(end-6,y,21,wide),(end-3,y+2,18,wide-2)])
    chassis('Butt pad','grip',[(end-6,y,21,wide),(end+4,y-2,23,wide+1),(end+8,y-2,23,wide+1),
       (end+14,y+5,16,wide-3)])
    for i in range(10):
        t=i/9
        bar('grip',(0,(y+10)*(1-t)+11*t,end+14),4.8,wide*1.77-(2*t-1)**2*5,4.55,.03,.55,loop='z')
    for s in sides:
        for h in [y+19,4]:rim(wide,h,end-12,4.3,s,'alloy')

def helical(label,centre,y0,y1,r,paint,n=4):
    x,y,z=centre
    pts=[]
    for j in range(n*12+1):
        a=j*pi/6
        pts.append((x+r*cos(a),y+y0+(y1-y0)*j/(n*12),z+r*sin(a)))
    path(label,pts,.9,paint,6)

def pattern(centre,s,amount,step,angle=.225,finish='grip',span=30):
    x,y,z=centre
    for j in range(amount):
        cove(finish,x*s,y-j*step,z+j*step*.297,2.8,span,3.1,angle)

def grip(api,i,color,span=35):
    """Contoured backstrap, undercut, palm pads and an independent trigger shoe."""
    transport('Thumb bridge','grip',[
        (-173,76,20,21),(-168,74,23,27),(-144,68,22,28),(-128,63,22.5,28.9),
        (-115,61,21,30),(-97,57,21,26),(-85,52,19,25),(-74,49,20,24),
        (-61,49,19,24),(-53,51,20,27),(-38,51,23,34),(-28,51,26,40)])
    api.plate('carbon',46,[(46,-165),(91,-157),(101,-159),(98,-173),(49,-176)],3.1)
    api.plate('alloy',16,[(-48,-32),(-35,-32),(-34,-56),(-21,-67),(21,-67),(29,-59),
              (35,-73),(-24,-77),(-40,-68),(-43,-62)],2.7)
    for s in sides:
        api.plate(color,4.2,[(29,-67),(48,-58),(63,-66),(87,-140),(79,-150),
                  (56,-151),(50,-143),(34,-89)],1.95,s*20.4)
        pattern((22.6,-77,47),s,9,7.67,.24,'grip',25)
        rim(22,-143,69,3.6,s)
        if i==1:
            # Recessed rotary cam, with one painted index rather than a lever.
            c=(s*span,-16,76)
            revolve('Cam',(s,0,0),c,[(-2,13),(2,13),(3.64,12)],'carbon',16)
            fluting('Cam ring',(s,0,0),c,2,5.17,10.17,12,'alloy')
            rim(span+4.7,-16,76,5.11,s,'carbon','steel')
            cove('orange',s*(span+5.3),-10,79,1.33,1.98,6.9,-.443)
            continue
        if i==6:
            # A lower detent strip leaves the open bolt cut-out clear above.
            api.plate('carbon',4,[(31,-30),(38,-17),(82,-17),(88,-22),(81,-34),(41,-37)],1.84,s*span)
            for k in range(4):
                cove('sand' if k else 'orange',s*(span+2),-24,42+k*5.71,1.62,2.5,7,.16)
            revolve('Catch',(s,0,0),(s*span,-25,72),[(0,7.82),(3,9),(5,9),(7,7.26)],'alloy',14)
            rim(span+7,-25,72,4.62,s,'carbon','steel')
            continue
        if i==8:
            api.plate('grip',4,[(33,-31),(25,-21),(38,-11),(84,-11),(77,-31)],1.7,s*span)
            api.plate('alloy',6,[(44,-28),(50,-13),(76,-13),(70,-28)],1.94,s*(span+3.16))
            cove('orange',s*(span+1.84),-20.7,37,2.21,7.33,6.61,.014)
            for k in range(3):cove('carbon',(span+6)*s,-20,53+6.77*k,2.47,2.62,10.1,-.33)
            continue
        # Machined selector with a painted safe/fire detent arc.
        c=(s*(span-2),-23,51)
        axis=(s,0,0)
        revolve('Lever axle',axis,c,[(-4,9.3),(2,11.1),(4,11.1),(5,9.4)],'carbon',16)
        api.plate('alloy',5,[(45,-26),(55,-28),(79,-16),(76,-8),(47,-17)],1.8,s*(span+4))
        rim(span+6,-22,51,4.1,s,'steel','baffle')
        for j in range(4):
            a=j*.43+.63
            cove('orange' if j==3 else 'sand',s*span,-23+15*sin(a),51+15*cos(a),2,1.85,4,-a+1.57)
        for j in range(4):
            cove('carbon',s*(span+6),-15.8+1.22*j,65+3*j,1.96,1.78,5.5,.43)
    api.plate('carbon',8,[(5,-31),(14,-31),(11,-40),(3,-51),(7,-61),(14,-62),
                (10,-65),(2,-64),(-3,-56),(-2,-49),(3,-40)],1.2)

def shell_tip(z0,z1,x,y,r,paint,shade='baffle',n=24):
    """Rolled inner wall and a deep inset, instead of a flat dark cap."""
    axis=Z
    centre=(x,y,0)
    revolve('Crown',axis,centre,[(z0,r*.94),(z0+2,r),(z1,r),(z1,r*.53),(z0+2,r*.54),(z0,r*.59)],paint,n,True)
    revolve('Inset',axis,centre,[(z0+18,r*.64),(z0+22,r*.66)],shade,n)

# Original single-line maker's die. Only the actual model designation is
# stamped on the side; nothing is rendered as pseudo-text or a random code.
glyphs={
    '1':['023039','0969'],
    '2':['0110506163080969'],
    '3':['01105061635424','546568591908'],
    '4':['5059','200666'],
    '5':['600004546568591908'],
    '6':['6150100108195968655404'],
    '7':['006029'],
    '8':['14030110506163541405081959686554'],
    '9':['6515040110506168591908'],
    'S':['615010010314546568591908'],
    'R':['09005061635404','2469'],
    'K':['0009','6005','2469'],
    'V':['00294960'],
    'G':['61501001081959686535'],
    'B':['09005061635404','5465685909'],
    'L':['000969'],
    'M':['0900356069'],
    'A':['09105069','0565'],
    'T':['0060','3039'],
    'W':['0019355960'],
    'P':['09005061645505'],
    'C':['6150100108195968'],
    'X':['0069','6009'],
    '-':['1454'],
}
def stamp(x,y,z,side,text,height=7.7,ink='sand'):
    pitch=height/9
    origin=-(9*(len(text)-1)+6)*.5
    verts=[];faces=[]
    for j,c in enumerate(text):
        for stroke in glyphs[c]:
            points=[(z-(origin+9*j+int(stroke[k]))*pitch*side,y+(4.5-int(stroke[k+1]))*pitch)
                    for k in range(0,len(stroke),2)]
            for (z0,y0),(z1,y1) in zip(points,points[1:]):
                span=hypot(z1-z0,y1-y0)
                if span<.01:continue
                u=(z1-z0)*pitch/span;v=(y1-y0)*pitch/span
                start=len(verts)
                for d in (-.74,.28):
                    r=.64 if d<0 else .503
                    for a,b,t in [(z0,y0,-1),(z1,y1,1)]:
                        for s in (-1,1):
                            verts.append((side*(x+d),b+s*u*r+t*v*.27,a-s*v*r+t*u*.27))
                for face in [(0,1,3,2),(4,6,7,5),(0,4,5,1),(1,5,7,3),(3,7,6,2),(2,6,4,0)]:
                    faces.append(tuple(start+k for k in face))
    if faces:form('Model mark '+text,verts,faces,ink)
