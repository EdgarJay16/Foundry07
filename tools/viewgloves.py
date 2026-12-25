"""Close-range glove skin. Finger joint names and grip frames match the field rig."""
from math import pi, sin, cos, copysign, exp
from mathutils import Vector as V

def point(row):
    return V(row)*.001

def round_corner(x):
    return copysign(abs(x)**.74,x)

def cuff(rig,side,elbow,wrist):
    """Bias-cut cuff, layered binding and a flexible wrap on the forearm.
    Sample all seams from the same tapered profile. The tab has a real return
    and can be seen from either side during the second half of an inspection.
    """
    left=side<0
    skin='RadiusL' if left else 'RadiusR'
    d=(wrist-elbow).normalized()
    normal=V((.68,.48,.28) if left else (-.8,.55,.25))
    normal=(normal-d*normal.dot(d)).normalized()
    if not left:
        # The weapon wrist is pronated relative to the supporting wrist.
        normal=normal*cos(1.85)+d.cross(normal)*sin(1.85)
    across=d.cross(normal)

    def point(t,a,h=0):
        amt=min(1,max(0,(t-.788)*4.45))
        radius=(.061 if left else .058)-.012*amt
        pressure=.00074*sin(4*a+t*15)+.00064*cos(5*a-t*3)
        axis=normal*cos(a)+across*sin(a)*.962
        return elbow.lerp(wrist,t+.012*sin(a+.67))+axis*(radius+h*.001+pressure)

    def band(material,rows):
        rings=[[point(t,pi*k/16,h) for k in range(32)] for t,h in rows]
        rig.grid(material,rings,skin,shade=lambda j,k:.801+.159*sin(pi*j/(len(rows)-1))+.045*sin(.6*k+1.16*j))

    band('hem',[(.778,-2),(.791,1.3),(.812,2.4),(.922,2.1),(.955,1.7),(.972,0)])
    band('strap',[(.939,-2.5),(.964,.21),(.989,1.6),(1.001,1.56),(1.023,-1.1)])
    band('web',[(.81,1.4),(.821,3.5),(.834,3.1),(.919,3.5),(.936,3.65),(.943,2)])
    for f in (.832,.923):
        rig.tube('hem',skin,[point(f,pi*j/14,3.4) for j in range(29)],.00145,6)
        for k in range(-9,10):
            a=k*pi/27
            rig.line('tan',skin,point(f,a,4.68),point(f,a+.073,4.68),.00054,5)

    # A folded strap crosses the webbing. The clipped end has a rubber
    # finger grip. Keep the loop clear of the compass on the opposite arm.
    def strap(material,shape,thickness):
        rows=[]
        for a,h,w in shape:
            rows.append([point(.878+u*w,a,h+v*thickness)
                for u,v in [(-.8,0),(.8,0),(1,.26),(1,.77),(.91,1),(-.91,1),(-1,.78),(-1,.26)]])
        rig.grid(material,rows,skin,shade=lambda j,k:[.55,.61,.75,.85,1.08,1.04,.87,.77][k])
    strap('strap',[(-2.22,1.5,.028),(-2.08,3.16,.039),(-1.7,4.52,.042),(-1.32,4.66,.042),
           (-.94,4.56,.042),(-.57,3.94,.039),(-.22,4.2,.037),(.103,4.6,.037),(.21,4.96,.027)],2.91)
    strap('rubber',[(-.693,6.11,.027),(-.586,6.4,.033),(-.261,6.86,.034),(-.03,7.34,.034),
                    (.088,7.1,.033),(.155,6.5,.026)],2.23)
    for k in range(5):
        a=-.551+.146*k
        rig.line('soft',skin,point(.856,a,9),point(.901,a-.056,9.15),.0016,6)
    for f in (.846,.91):
        path=[point(f,-2+.104*j,7.43) for j in range(13)]
        rig.tube('hem',skin,path,.0012,6)
        for u,v in zip(path[:-1],path[1:]):
            out=((u+v)*.5-elbow.lerp(wrist,f)).normalized()*.00115
            rig.line('thread',skin,u+out,u.lerp(v,.59)+out,.00059,5)

def smooth(a,b,t):
    x=max(0,min(1,(t-a)/(b-a)))
    return x*x*(3-2*x)

def softmix(a,b,t):
    weights={}
    for terms,k in ((a,1-t),(b,t)):
        for key,value in terms.items():
            weights[key]=weights.get(key,0)+value*k
    return {k:v for k,v in weights.items() if v>1.e-5}

class Skin:
    """One closed, directed quad shell for the palm, thumb and four fingers.
    Circular sections separate through the webs. The two sides share an edge
    and a blend of their parent weights instead of four capped finger tubes.
    """
    def __init__(self):
        self.nodes=[]
        self.patches=[]
        self.folds={}

    def put(self,p,w,tint,soft=0):
        n=len(self.nodes)
        # Bind-space grain is continuous across a fork, with no polar seam.
        self.nodes.append([p,w,((p.z*.81+p.x*.64+1.1)*10,(p.y*.88-p.x*.39+p.z*.21+1)*10,0),tint])
        if soft:self.folds[n]=soft
        return n

    def bridge(self,a,b,opening=()):
        assert len(a)==len(b)
        for k in range(len(a)):
            if k in opening:continue
            j=(k+1)%len(a)
            self.patches.append((a[k],a[j],b[j],b[k]))

    def soften(self):
        # Relax the saddle only. The pressure ridges and the distal taper
        # are intentional. Never average weights across a web after binding.
        adj={k:set() for k in self.folds}
        check=set()
        for f in self.patches:
            for i,a in enumerate(f):
                b=f[i-1]
                assert a is not None and b is not None and a!=b and (a,b) not in check, (a,b,f)
                check.add((a,b))
                if a in adj:adj[a].add(b)
                if b in adj:adj[b].add(a)
        assert all((b,a) in check for a,b in check)
        assert len(self.nodes)-len(check)//2+len(self.patches)==2
        for it in range(3):
            update={}
            for i,k in self.folds.items():
                centre=sum((self.nodes[j][0] for j in adj[i]),V())/len(adj[i])
                update[i]=self.nodes[i][0].lerp(centre,k)
            for i,p in update.items():self.nodes[i][0]=p

def knuckles(rig,left,palm):
    for d,key in enumerate(('Index','Middle','Ring','Little','Thumb')):
        name=key+palm[-1]
        if d==4:
            xyz=([(-84,-54,-222),(-71,-34,-246),(-58,-18,-265),(-49,-11,-280),(-44,-10,-291)]
                 if left else [(36,-69,120),(2,-53,94),(-22,-51,77),(-29,-55,59),(-31,-63,43)])
        elif left:
            z=-306+24*d
            short=(2,0,4,13)[d]
            xyz=[(-51,-63,z),(-25,-74,z-1),(6-short*.46,-69,z-4),
                 (27-short,-54,z-4),(34-short,-31+2*d,z-2-(3 if d==0 else 0))]
        else:
            y=-61-23*d
            xyz=[(44,y,60+d*5),(29,y-3,29+d*4),(7,y-4,16+d*3),
                 (-17,y-6,23+d*4),(-32,y-7,45+d*4)]
            if d==0:xyz=[(43,-56,65),(36,-53,30),(22,-54,4),(6,-58,-9),(-8,-60,-4)]
        p=[point(q) for q in xyz]
        for i in range(3):
            rig.bone(name+str(i),p[i],p[i+1 if i!=2 else 4],palm if i==0 else name+str(i-1))
        yield d,name,p

def digit_sections(d,name,p,palm,left):
    """Transport a flat-backed glove over asymmetric phalanges. Keep the
    pulp off-centre so a curled tip folds onto the grip rather than ending
    in a ball. The knuckle, gusset and nail-side panel are the same surface.
    """
    thumb=d==4
    radius=(11.23,11.71,11.23,10.16,13.94 if left else 14.28)[d]*.001
    n=20 if thumb else 14
    # Paired loops either side of PIP and DIP, then progressively closer
    # loops approaching the tapered fingertip. The metacarpal is the anchor.
    ts=([1.015,1.213] if thumb else [.209,.404,.606,.735,.825,.906,.973,1.046,1.137,1.26])
    ts+=[1.423,1.611,1.764,1.86,1.931,2,2.079,2.173,2.316,2.47,2.617,2.764,
         2.874,2.96,3.05,3.164,3.29,3.485,3.646,3.802,3.929,4,4.121,4.213,4.287,4.33]
    directions=[(b-a).normalized() for a,b in zip(p,p[1:])]
    tangents=[directions[0]]+[(a+b).normalized() for a,b in zip(directions,directions[1:])]+[directions[-1]]
    def sample(t):
        if t>=4:return p[4]+directions[-1]*((t-4)*1.66*radius)
        j=max(0,int(t))
        f=t-j
        length=(p[j+1]-p[j]).length
        return (p[j].lerp(p[j+1],f*f*(3-2*f))+
               (tangents[j]*(1-f)-tangents[j+1]*f)*(length*f*(1-f)))
    centres=[sample(t) for t in ts]
    axes=[(sample(t+.007)-sample(t-.007)).normalized() for t in ts]
    # Keep the nail side of each digit in the same meridian through bends.
    # Parallel transport avoids the quarter-turn flip at a stretched tip.
    if thumb:
        dorsal=V((-.76,.67,.13) if left else (-.87,.34,.37))
        side=dorsal.cross(axes[-1]).normalized()
    else:side=V((0,0,1) if left else (0,1,0))
    frames=[]
    for a in reversed(axes):
        side=(side-a*a.dot(side)).normalized()
        frames.insert(0,(side,a.cross(side)))
    # Width at knuckles, waist of each bone and finger pad. A glove is
    # widest over the PIP, with the point of maximum depth on the flexor.
    sizes=[(0,1.049,1.14),(.5,.994,1.07),(.81,.989,1.01),(1,1.021,1.044),
           (1.34,.956,.951),(1.65,.924,.943),(1.95,.948,.946),(2.21,.929,.909),
           (2.69,.886,.895),(2.98,.89,.868),(3.32,.856,.833),(3.7,.848,.794),
           (3.941,.782,.739),(4,.742,.671),(4.121,.657,.588),
           (4.213,.497,.448),(4.287,.321,.297),(4.33,.123,.097)]
    result=[]
    for j,t in enumerate(ts):
        centre=centres[j]
        side,back=frames[j]
        tangent=axes[j]
        a,b=next((a,b) for a,b in zip(sizes,sizes[1:]) if b[0]>=t)
        f=smooth(a[0],b[0],t)
        width=a[1]+(b[1]-a[1])*f
        depth=a[2]+(b[2]-a[2])*f
        if thumb:
            width*=1+.076*(1-smooth(1.1,2.6,t))
            depth*=1+.178*(1-smooth(1.1,2.4,t))
        # The outside of a curved finger needs more cloth than the inside.
        # Narrow the flexor before it folds back over the palm.
        ahead=max(0,-(sample(t+.19)-sample(t)).normalized().dot(back))
        behind=max(0,(sample(t)-sample(t-.19)).normalized().dot(back))
        gather=min(.319,.73*(ahead+behind))
        row=[]
        for k in range(n):
            angle=k*(2*pi/n)
            lateral=cos(angle)
            vertical=sin(angle)
            top=max(0,vertical)
            pad=max(0,-vertical)
            seam=(1-abs(lateral))**.5
            tip=smooth(2.93,3.51,t)
            end=smooth(3.643,4.327,t)
            # Smoother subcutaneous curve over the joint. Two narrow,
            # staggered folds on the inside, not a black circumferential seam.
            crease=bulge=fold=0
            for slot,u in enumerate((1.,2.,2.94)):
                delta=t-u+.066*lateral+.018*sin(d+2*k)
                scale=(1,.81,.57)[slot]
                if thumb and slot==0:scale=.13
                crease+=scale*exp(-((delta-.082)/.073)**2)
                bulge+=scale*exp(-((delta+.037)/.238)**2)
                fold+=scale*(exp(-((delta+.072)/.071)**2)+.72*exp(-((delta-.178)/.084)**2))
            height=depth
            if not thumb:
                # The cap turns round the end. A dipped fold just before
                # its lip breaks up the highlight when the fist closes.
                lip=t+.051*lateral-.084*vertical
                height+=.066*exp(-((lip-3.224)/.168)**2)-.068*exp(-((lip-3.057)/.093)**2)
            x=copysign(abs(lateral)**(.842-.109*tip+.18*end),lateral)*width
            x*=1+.049*bulge+.031*vertical-.035*crease
            if vertical>=0:
                height+=.161*bulge-.081*crease-.094*tip*(1-end)
                height+=.041*exp(-((lateral-.21)/.39)**2)*bulge
                y=height*top**(.81-.121*tip+.19*end)
            else:
                height+=.081*fold-.142*crease+.089*tip*(1-end)
                y=-height*pad**.87*(1-gather)
            y-=.102*tip
            # The soft pad projects further forward than the dorsal nail.
            shift=(-.14*vertical+.077*lateral)*tip*(.61+.39*end)*width
            pos=centre+(side*x+back*y+tangent*shift)*radius
            # Stagger the weighting ramp around the bend so compression
            # lands inside the finger. No rigid trim crosses a moving joint.
            phase=t+.052*vertical
            if phase<.62:
                weight=softmix({palm:1},{name+'0':1},smooth(-.188,.538,phase))
            elif phase<1.53:
                weight=softmix({name+'0':1},{name+'1':1},smooth(.634,1.378,phase))
            else:
                weight=softmix({name+'1':1},{name+'2':1},smooth(1.566,2.414,phase))
            # Narrow dark leather on the gripping side, woven cloth over
            # the knuckles. The stitched flat gusset continues into the tip.
            tint=.903+.046*sin(7*t+d)+.024*cos(k+4*t)
            tint*=1-.36*crease*(1-.74*top)+.087*fold
            tint*=1-(.39*pad**.34+.202*(1-seam))*(1-.79*end)
            tint*=1-.269*tip
            tint*=1-.163*exp(-((t-3.22)/.088)**2)
            if not thumb:
                # Bonded reinforcement runs over the pad and just around
                # the tip. Keep the nail side and its side seams textile.
                facing=smooth(-.27,.26,-vertical+.42*end)
                tint*=1-(.39+.18*facing)*smooth(2.907,3.135,lip)
                tint*=1-.411*exp(-((lip-3.117)/.096)**2)
                tint*=1-.24*facing*exp(-((t-1.574)/.184)**2)
            row.append((pos,weight,tint))
        result.append(row)
    return result

def branch(rig,palm,left,rings,centres):
    skin=Skin()
    grid=[]
    # Lateral opening for the thumb. Exclude the interior vertices as well
    # as the faces: even the thumb base must remain part of the palm shell.
    i0,i1=3,8
    k0,k1=(23,28) if left else (24,29)
    for j,ring in enumerate(rings[:10]):
        ids=[]
        for k,p in enumerate(ring):
            if i0<j<i1 and k0<k<k1:
                ids.append(None)
                continue
            tint=.933+.049*sin(k*2.64+j*.32)+.057*cos(j*3.17+sin(k*2.7))
            shelf=i0<=j<=i1 and k0<=k<=k1
            soften=.423 if shelf else .21 if j==9 else 0
            amount=.113 if shelf else 0
            weight=softmix({palm:1},{'Thumb'+palm[-1]+'0':1},amount)
            ids.append(skin.put(p,weight,tint,soften))
        if grid:skin.bridge(grid[-1],ids,range(k0,k1) if i0<j<=i1 else ())
        grid.append(ids)
    # Round the heel into the cuff. A planar cap can show as a horizontal
    # cut through the binding when the palm rolls across a pistol slide.
    heel=grid[0]
    back=(centres[0]-centres[1]).normalized()
    for radius,depth in ((.78,.004),(.45,.007),(.099,.0083)):
        row=[skin.put(centres[0].lerp(p,radius)+back*depth,{palm:1},.812) for p in rings[0]]
        skin.bridge(row,heel)
        heel=row
    skin.patches.append(tuple(reversed(heel)))
    rim=([grid[i0][k] for k in range(k0,k1)]+[grid[i][k1] for i in range(i0,i1)]+
         [grid[i1][k] for k in range(k1,k0,-1)]+[grid[i][k0] for i in range(i1,i0,-1)])
    sections=[digit_sections(d,name,p,palm,left) for d,name,p in knuckles(rig,left,palm)]
    thumb=sections.pop()
    if left:sections.reverse()
    # Each adjacent pair shares five points where the sides of the two
    # fingers meet. Both webs use exactly the same three bones and weights.
    roots=[]
    for i,finger in enumerate(sections):
        row=[]
        for k,(p,w,tint) in enumerate(finger[0]):
            if i and k in (0,1,2,12,13):
                row.append(roots[-1][(7-k)%14]);continue
            if i<3 and 5<=k<=9:
                b,v,h=sections[i+1][0][(7-k)%14]
                p=p.lerp(b,.5)
                w=softmix(w,v,.5)
                tint=(tint+h)*.5
            row.append(skin.put(p,w,tint,.316))
        roots.append(row)
    fingers=([*roots[0][:2]]+[f[k] for f in roots for k in (2,3,4)]+roots[-1][5:9]+
             [f[k] for f in reversed(roots) for k in (9,10,11)]+roots[0][12:])
    for u in (.258,.517,.762):
        row=[]
        for k,(a,b) in enumerate(zip(grid[9],fingers)):
            p,_,_,h=skin.nodes[a]
            q,w,_,v=skin.nodes[b]
            side=(p-centres[9]).normalized()
            bump=(.00215+.00276*cos((k-3.5)*2*pi/3))*sin(pi*u)
            position=p.lerp(q,u)+side*bump
            row.append(skin.put(position,softmix({palm:1},w,u*u*.578),h*(1-u)+u*v,.262))
        skin.bridge(grid[-1],row)
        grid.append(row)
    skin.bridge(grid[-1],fingers)
    # Rotate the thumb parameterization to meet the saddle without twisting
    # or pinching the seam between the index and the first metacarpal.
    score=lambda shift:sum((skin.nodes[rim[(k+shift)%20]][0]-row[0]).length_squared for k,row in enumerate(thumb[0]))
    shift=min(range(20),key=score)
    rim=rim[shift:]+rim[:shift]
    sections.append(thumb)
    roots.append(rim)
    runs=[]
    for finger,root in zip(sections,roots):
        thumb=len(root)==20
        track=[root]
        for j,row in enumerate(finger):
            if j==0 and not thumb:continue
            soften=.49 if thumb and j<3 else .254 if j<=1 else 0
            if thumb and j<4:
                # Long metacarpal motion is carried over the entire saddle:
                # the first rows must not follow the distal phalanx rigidly.
                a=(.76,.45,.17,.059)[j]
                row=[(p,softmix(w,{palm:1},a),h) for p,w,h in row]
            ids=[skin.put(p,w,h,soften) for p,w,h in row]
            skin.bridge(track[-1],ids)
            track.append(ids)
        skin.patches.append(tuple(track[-1]))
        runs.append(track)
    skin.soften()
    panels(rig,left,skin,grid,runs)
    rig.surface(skin.nodes,skin.patches)
    for j,row in enumerate(grid):
        for k,i in enumerate(row):
            if i is not None:rings[j][k]=skin.nodes[i][0]
        centres[j]=sum(rings[j],V())/len(rings[j])

def reinforcement(rig,left,skin,grid,thumb):
    """The suede saddle wraps from the palm onto the flexing thumb.
    Cut it from the same curved surface and keep the skin weights point
    for point at the web. A rigid palm insert would slide over the thumb.
    """
    offset=1 if left else 0
    faces=[]
    def strip(rows,low,high):
        for a,b in zip(rows,rows[1:]):
            for k in range(low,high):
                x=k%len(a)
                y=(k+1)%len(a)
                q=(a[x],a[y],b[y],b[x])
                if None not in q:faces.append(q)
    strip(grid[3:10],23-offset,30-offset)
    strip(thumb[:3],0,20)
    strip(thumb[2:12],9,21)
    # Separate wear panel along the little finger. Leave the flexible
    # fold running across the palm clear of thicker leather.
    strip(grid[4:10],17,21)
    unique=dict.fromkeys(i for f in faces for i in f)
    normals={i:V() for i in unique}
    for f in skin.patches:
        for k,i in enumerate(f):
            if i not in normals:continue
            p=skin.nodes[i][0]
            e=skin.nodes[f[(k+1)%len(f)]][0]-p
            b=skin.nodes[f[k-1]][0]-p
            normals[i]+=e.cross(b).normalized()
    for n in normals.values():n.normalize()
    # One thin turned edge, with the seam allowance buried in the fabric.
    faceset={(a,f[k-1]) for f in faces for k,a in enumerate(f)}
    edge=[(a,b) for a,b in sorted(faceset) if (b,a) not in faceset]
    boundary={i for e in edge for i in e}
    corners={}
    for j0,x in ((4,17),(3,23-offset)):
        for j,step in ((j0,1),(9,-1)):
            for k,bias in ((x,1),(21 if x==17 else 30-offset,-1)):
                corners[grid[j][k]]=(grid[j+step][k],grid[j][k+bias])
    nodes=[]
    for k,i in enumerate(unique):
        unique[i]=k
        p,w,uv,tint=skin.nodes[i]
        grain=sin(p.y*307+p.z*101+.41*cos(p.x*166))
        lip=i in boundary
        height=.00073 if lip else .00131+.00043*grain
        value=(.63 if lip else .995)*(.91+.151*grain+.093*cos(239*p.x+106*p.y))
        if i in corners:
            a,b=corners[i]
            p=p.lerp(skin.nodes[a][0],.31).lerp(skin.nodes[b][0],.237)
        nodes.append((p+normals[i]*height,w,uv,value))
    for i in unique:
        p,w,uv,_=nodes[unique[i]]
        nodes.append((p-normals[i]*.0022,w,uv,.473))
    n=len(unique)
    patch=[tuple(unique[j] for j in f) for f in faces]
    patch+=[tuple(i+n for i in reversed(f)) for f in patch]
    for a,b in edge:
        i,j=unique[a],unique[b]
        patch.append((i,j,j+n,i+n))
    rig.surface(nodes,patch,'brown')

    def bind(ids,material,width):
        path=[nodes[unique[i]][0] for i in ids]
        weights=[nodes[unique[i]][1] for i in ids]
        rig.tube(material,weights,path,[.00008]+[width]*(len(path)-2)+[.00008],5)

    # Flex grooves and binding on the bearing side of the thumb. Instead
    # of rings around the joint, stagger and shorten the two return folds.
    bind(thumb[2][1:10],'strap',.00083)
    for row,lo,hi in ((1,2,9),(2,12,18),(3,10,16)):
        bind(thumb[row][lo:hi],'soft',.00069)
    for j in (3,9):
        bind(grid[j][23-offset:31-offset],'strap',.00074)
    bind(grid[4][17:22],'strap',.00061)
    bind([r[21] for r in grid[4:10]],'strap',.00072)
    # Short lock stitches across each edge. Match the weight on each
    # endpoint, including the boundary between the thumb and the palm.
    for line,n in [(thumb[2][2:9],1),(grid[3][23-offset:31-offset],2),
                   ([r[21] for r in grid[4:10]],2)]:
        for a,b in zip(line,line[1:]):
            p,w,*_=nodes[unique[a]]
            q,v,*_=nodes[unique[b]]
            def along(t):
                return p.lerp(q,t)+normals[a].lerp(normals[b],t)*.00068
            for j in range(n):
                lo=(j+.083)/n
                hi=(j+.627)/n
                rig.line('tan',[softmix(w,v,lo),softmix(w,v,hi)],along(lo),along(hi),.00039,4)

def panels(rig,left,skin,grid,runs):
    reinforcement(rig,left,skin,grid,runs[-1])
    # Narrow leather binding along each gusset. Each stitch inherits the
    # weight field of its underlying ring so it cannot float at full flex.
    for track in runs:
        thumb=len(track[0])==20
        for k in ((1,9) if thumb else (1,6)):
            path=[];weights=[]
            for row in track[3:-4]:
                p,w,_,_=skin.nodes[row[k]]
                centre=sum((skin.nodes[i][0] for i in row),V())/len(row)
                path.append(p+(p-centre).normalized()*.00006)
                weights.append(w)
            radii=[.0007]*len(path)
            radii[0]=radii[-1]=.000061
            rig.tube('hem',weights,path,radii,4)
        # Continuous, thin leather. Flatten the dorsal panel around the
        # first knuckle and let its sides follow the natural finger taper.
        # Its edge ends before the nail and leaves the compression folds free.
        start=3 if thumb else 1
        number=14 if thumb else 17
        ply=[];skins=[]
        for j,row in enumerate(track[start:start+number]):
            n=len(row)
            t=j/(number-1)
            span=(.51+.49*sin(pi*t)**.43)*(3.24 if thumb else 2.17)
            centre=sum((skin.nodes[i][0] for i in row),V())/n
            exterior=[];lining=[]
            for k in range(6):
                u=n*.25+(k*.4-1)*span
                a=skin.nodes[row[int(u)]][0].lerp(skin.nodes[row[int(u+1)]][0],u%1)
                axis=(a-centre).normalized()
                loft=(.43+.44*sin(k*pi/5)+.221*sin(14*t))*sin(t*pi)**.48
                exterior.append(a+axis*(.00058+.001*loft))
                lining.append(a-axis*.000971)
            ply.append(exterior+[lining[i] for i in (5,3,1,0)])
            skins.append(skin.nodes[row[n//4]][1])
        rig.grid('soft',ply,skins,shade=lambda j,k:.77+.183*sin(k*pi/5)+.058*cos(j*2))
        if thumb:
            for start in (3,6,9):
                path=[ply[start+(i>2)][i] for i in range(6)]
                weights=[skins[start+(i>2)] for i in range(6)]
                rig.tube('pad',weights,path,[.00004,.00071,.00086,.00086,.00071,.00004],5)

def make(rig,side):
    left=side<0
    s='L' if left else 'R'
    wrist='Radius'+s
    palm='Palm'+s
    root=(-108,-77,-185) if left else (65,-102,160)
    end=(-43,-57,-265) if left else (32,-94,53)
    rig.bone(palm,point(root),point(end),wrist)

    def seam(points,skin,material='hem',radius=.94,segments=6):
        radii=[radius*.00068]*len(points)
        radii[0]=radii[-1]=.00008
        rig.tube(material,skin,points,radii,segments)

    def stitch(points,skin,normal,material='thread'):
        for i,(a,b) in enumerate(zip(points,points[1:])):
            if i&1:continue
            d=normal*.000417
            rig.line(material,skin,a+d,(a+b)*.5+d,.00031,5)

    def patch(centre,normal,along,width,depth,height,skin,name,shape=.53):
        # Chamfered pads follow arbitrary tangents. Their skirt sits inside
        # the layer beneath and the exposed side rounds over the stitching.
        axis=normal.normalized()
        v=along-axis*along.dot(axis)
        v.normalize()
        u=v.cross(axis)
        rings=[]
        for z,rad in [(-.52,.83),(-.12,.98),(.27,1),(.78,.91),(1,.69)]:
            row=[]
            for i in range(12):
                a=i*pi/6
                x=copysign(abs(cos(a))**shape,cos(a))*width*.5
                y=copysign(abs(sin(a))**shape,sin(a))*depth*.5
                row.append(centre+axis*(z*height*.001)+(u*x+v*y)*(.001*rad))
            rings.append(row)
        rig.grid(name,rings,skin,shade=lambda j,k:[.64,.78,.93,1.05,1.16][j])

    # The wrist is round. At the knuckles the long axis of this section
    # becomes the finger row; the broad back is flatter than the palm side.
    if left:
        # Define both edges explicitly so that sections along the inside
        # radius never fold through each other as the palm turns inward.
        profile=[
          (-139,-186,-88,-160,-79,27),(-146,-203,-76,-164,-76,38),
          (-141,-217,-73,-175,-72,35),(-137,-230,-70,-185,-69,34),
          (-131,-242,-67,-194,-66,32),(-125,-254,-65,-201,-64,30),
          (-119,-266,-63,-208,-63,30),(-111,-278,-60,-213,-62,30),
          (-102,-287,-57,-216,-62,29),(-92,-295,-53,-218,-62,27),
          (-82,-303,-49,-219,-63,25),(-70,-309,-44,-221,-64,23),
          (-54,-311,-38,-222,-65,17),(-37,-308,-31,-228,-65,9)]
    else:
        profile=[
          (68,-104,173,26,27,.10),(65,-102,161,39,40,.06),
          (61,-101,147,42,38,.04),(57,-98,136,43,35,.03),
          (52,-95,123,43,33,.02),(48,-92,112,44,30,.03),
          (46,-91,104,45,29,.06),(44,-91,96,46,28,.09),
          (43,-90,89,48,26,.13),(42,-90,80,49,25,.148),
          (41,-90,72,49,23,.17),(39,-91,65,48,20,.19),
          (36,-92,57,45,15,.214),(32,-92,49,39,9,.224)]
    rings=[];centres=[]
    for j,section in enumerate(profile):
        if left:
            x1,z1,x2,z2,y,d=section
            centre=point(((x1+x2)/2,y,(z1+z2)/2))
            u=V((x2-x1,-5,z2-z1))
            w=u.length/2
            u.normalize()
            v=V((-.05,-1,-.024))
        else:
            x,y,z,w,d,a=section
            centre=point((x,y,z))
            u=V((-.053,1,-a)).normalized()
            v=V((1,.08,-.261))
        v=(v-u*v.dot(u)).normalized()
        ring=[]
        for k in range(32):
            ang=k*pi/16
            swell=.87+.13*sin(j*1.76+ang*3.2)
            corrugation=.0024*swell*sin(3.41*j+sin(6.0*ang))
            flare=1+.085*cos(3*ang+.71)
            p=centre+u*(w*.001*round_corner(cos(ang)))+v*((d*.001*flare+corrugation)*round_corner(sin(ang)))
            if not left and sin(ang)<0:
                # Form the thenar and hypothenar pads from a single skin;
                # there is no intersecting shape at the thumb web.
                upper=exp(-((p.y+.071)/.028)**2-((p.z-.096)/.032)**2)
                lower=exp(-((p.y+.116)/.023)**2-((p.z-.094)/.024)**2)
                bias=(-sin(ang))**.57
                p.x-=(.025*upper+.026*lower)*bias
                p.z+=.005*upper*bias
            ring.append(p)
        rings.append(ring)
        centres.append(centre)
    branch(rig,palm,left,rings,centres)

    def radial(j,k):return (rings[j][k]-centres[j]).normalized()
    def at(j,k,r=0):return rings[j][k]+r*.001*radial(j,k)
    # Bound seams keep the side facing the weapon's receiver clear.
    for k in (1,4,13,16,21,30):
        points=[at(j,k,-.151) for j in range(2,13)]
        seam(points,palm,'hem' if k in (4,13) else 'suede',1.16)
        stitch(points,palm,radial(6,k),'tan')
    for j in (3,4):
        seam([at(j,k,.08) for k in range(1,20)],palm,'hem' if j==3 else 'tan',1.21 if j==3 else .59)
    # Leather utility panels are stitched around a segmented rubber shield.
    for k in (4,7,10,13):
        along=at(10,k)-at(5,k)
        axis=radial(8,k)
        patch(at(8,k,-2.1),axis,along,18,35,4.6,palm,'suede')
        patch(at(9,k,-1.1),axis,along,14,23,4.9,palm,'pad',.72)
    along=at(6,8)-at(3,8)
    axis=radial(5,8)
    patch(at(5,8,-2),axis,along,43,19,5.9,palm,'strap')
    for j in (-1,0,1):
        slide=axis.cross(along).normalized()*.005
        patch(at(5,8,3.5)+slide*j,axis,along+slide,2.9,9,1.3,palm,'signal')
    if not left:
        # The same curved palm substrate follows through to the cuff.
        # Bind to the surface itself instead of layering a stiff insert.
        edge=[at(j,23,.37) for j in range(3,12)]
        seam(edge,palm,'hem',1.16,6)
        stitch(edge,palm,radial(7,25),'tan')
