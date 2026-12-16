"""Right keeper glove. Local +Y toward fingertips, +Z toward the ball.
All tailoring dimensions are millimetres. Parts are emitted in metres.
"""
from math import sin, cos, pi, sqrt, copysign

LATEX = ('Porcelain latex', '#EDF3F3', .49)
FOAM = ('Impact foam', '#F9FCFF', .36)
KNIT = ('Midnight knit', '#101430', .86)
BIND = ('Binding', '#262B55', .70)
PURPLE = ('Punch rubber', '#6833E7', .48)
LILAC = ('Flex rib', '#A78BFF', .40)
MINT = ('Flash', '#59FFCE', .39)


def mix(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def profile(rows,t):
    if t <= rows[0][0]:
        return rows[0][1:]
    for a,b in zip(rows,rows[1:]):
        if t <= b[0]:
            return mix(a[1:], b[1:], (t-a[0])/(b[0]-a[0]))
    return rows[-1][1:]


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def cross(a,b):
    x,y,z = a
    X,Y,Z = b
    return y*Z-z*Y, z*X-x*Z, x*Y-y*X


def unit(p):
    scale = sqrt(dot(p,p))
    return tuple(x/scale for x in p)


def signed_pow(x,n):
    return copysign(abs(x)**n,x)


def build(emit):
    parts={}
    def send(material,v,f):
        # Every shell is closed. Orient all its faces consistently outwards.
        if sum(dot(v[q[0]],cross(v[q[i-1]],v[q[i]])) for q in f
               for i in range(2,len(q))) < 0:
            f = [q[::-1] for q in f]
        verts, faces = parts.setdefault(material, ([],[]))
        start=len(verts)
        verts.extend(tuple(x*.001 for x in p) for p in v)
        faces.extend(tuple(start+i for i in q) for q in f)

    def ring(vertices,coords):
        start=len(vertices)
        vertices.extend(coords)
        return list(range(start,len(vertices)))

    def connect(faces,a,b):
        assert len(a)==len(b)
        faces.extend((a[i-1],a[i],b[i],b[i-1]) for i in range(len(a)))

    def cap(vertices,faces,idx):
        center=len(vertices)
        vertices.append(tuple(sum(vertices[i][k] for i in idx)/len(idx) for k in range(3)))
        faces.extend((idx[i-1],idx[i],center) for i in range(len(idx)))

    def loft(mat,rows):
        v,f=[],[]
        prev=None
        for row in rows:
            idx=ring(v,row)
            if prev is None:
                cap(v,f,idx[::-1])
            else:
                connect(f,prev,idx)
            prev=idx
        cap(v,f,prev)
        send(mat,v,f)

    def seam(mat,points,r=.85,n=5):
        rows=[]
        guide=(0,0,1)
        for i,p in enumerate(points):
            tangent=unit(tuple(b-a for a,b in zip(points[max(i-1,0)],points[min(len(points)-1,i+1)])))
            side=unit(cross(guide,tangent))
            guide=cross(tangent,side)
            rows.append([tuple(a+r*(b*sin(j*2*pi/n)+c*cos(j*2*pi/n)) for a,b,c in zip(p,side,guide))
                         for j in range(n)])
        loft(mat,rows)

    def panel(mat, fn, height, steps=6, width=6, taper_end=.80):
        # Curved raised appliqué, with a rolled bevel around its perimeter.
        rows=[]
        for k in range(steps+1):
            t=k/steps
            taper=taper_end if k in (0,steps) else 1
            rise=.56 if k in (0,steps) else 1
            row=[fn((2*j/width-1)*taper,t,rise*height*(.56 if j in (0,width) else 1))
                 for j in range(width+1)]
            row.extend([fn(taper,t,-.7),fn(-taper,t,-.7)])
            rows.append(row)
        loft(mat,rows)

    # One continuous latex surface. The four finger loops share gusset edges.
    # Each loop starts with six steps across the catching face and six across
    # the back, plus sidewall samples at each finger web.
    palm=[ # y, radius x, radius z, centre x, centre z
        (-68,35,27,0,0),(-65,39,29,0,0),(-57,40,30,0,0),(-45,42,31,0,0),
        (-36,46,31,-1,0),(-29,50,30,-2,0),(-20,54,29,-3,0),(-9,57,27,-3,0),
        (2,58,25,-2,0),(14,59,23,-1,0),(26,60,21,0,0),(34,60,20,0,0),(45,60,18,0,0)]
    def palm_pt(u,y,front=False,h=0):
        w,d,x,z=profile(palm,y)
        # Knuckle arc and thenar bulge, with a cupped catching surface.
        arc=max(0,(y-25)/20)**1.8
        tilt=arc*(4.5-8*u*u-4*u)
        thenar=max(0,1-((u+.55)/.55)**2)*max(0,1-((y+13)/38)**2)
        bulge=8*thenar if front else 0
        edge=2.5*u*u+max(0,(y+30)/75)*4*u*u
        p=max(0,1-abs(u)**3.1)**.43
        return (x+w*u,y+tilt,z+edge+(1 if front else -1)*((d+bulge)*p+h))

    grid=[-60]+[c+k for c in (-45,-15,15,45) for k in (-15,-11,-6,0,6,11) if c+k>-60]+[59,60]
    grid.insert(1,-59)
    v,f=[],[]
    last=None
    for y,*_ in palm:
        coords=[palm_pt(x/60,y,True) for x in grid]
        coords.extend(palm_pt(x/60,y) for x in grid[-2:0:-1])
        idx=ring(v,coords)
        if last is None:
            cap(v,f,idx[::-1])
        else:
            connect(f,last,idx)
        last=idx
    # At each interior finger valley form a single shared seam.
    sides=[last[0]]
    for i in (7,13,19):
        x,y,z=mix(v[last[i]],v[last[-i]],.5)
        sides.append(len(v));v.append((x,y+1.5,z))
    sides.append(last[26])
    fingers=[]
    for finger,(tip_x,tip_y,tip_z,scale) in enumerate([
            (-63,135,29,1),(-21,146,25,1.035),(22,137,30,.99),(60,116,38,.91)]):
        a=1+finger*6
        # Indices run left side, over the palm, right side, over the knuckle.
        prev=[sides[finger]]+last[a:a+7]+[sides[finger+1]]+[last[-i] for i in range(a+6,a-1,-1)]
        cx=-45+30*finger
        _,cy,_=palm_pt(cx/60,45)
        # Local centreline and radii. Bends are distributed across three joints.
        rows=[]
        for t,r,d in [
            (.115,14.65,16.8),(.21,14.55,16.35),(.31,14.4,15.85),(.395,14.0,15.25),
            (.435,13.8,15.0),(.49,14.15,15.5),(.58,13.7,15.05),(.66,13.2,14.65),
            (.71,13.05,14.3),(.755,13.25,14.35),(.835,13.15,14.1),(.895,12.7,13.5),
            (.945,11.15,11.2),(.978,8.45,8.15),(.996,4.9,4.6),(1,.9,.85)]:
            x=cx+(tip_x-cx)*t
            z=5*(cx/60)**2*(1-t)+tip_z*(.12*t+.36*t*t+.52*t**3)
            y=cy+(tip_y-cy)*t
            rows.append((t,x,y,z,r*scale,d*scale))
            curr=ring(v,[(x+r*scale*signed_pow(sin(i*pi/8),.84),y,
                          z+d*scale*signed_pow(cos(i*pi/8),.84)) for i in range(-4,12)])
            connect(f,prev,curr)
            prev=curr
        cap(v,f,prev)
        fingers.append((cx,cy,rows))
    send(LATEX,v,f)

    # Wrap the cuff and metacarpals in dark elastic. Ivory latex rolls around
    # each edge, leaving a pair of inset seams along the sidewalls.
    def deck(u,y,h=0):
        return palm_pt(u,y,False,1.15+h)
    panel(KNIT,lambda u,t,h:deck(.966*u,-66+111*t,h-.68),1,steps=20,width=26,taper_end=.99)
    for sign in (-1,1):
        seam(BIND,[deck(sign*.949,-60+5*i,.32) for i in range(22)],1.57)
        seam(MINT,[deck(sign*.865,-42+4*i,.55) for i in range(14)],.76)
        panel(FOAM,lambda u,t,h:deck(sign*(.79-.27*t+.098*u),-47+69*t-2*u,h),1.8,10,4)
    # The split double-chevron inlay follows the back-of-hand crown.
    for y,mat in ((-22,PURPLE),(-9,MINT)):
        for sign in (-1,1):
            panel(mat,lambda u,t,h:deck(sign*(.502*(1-t)+.009),y+16*t+4.3*u,h),1.7,8,4)
    for j in range(3):
        seam(BIND,[deck(i*.055,-36+j*3-6*abs(i*.055),.5) for i in range(-7,8)],.8,4)
    # Tapered metacarpal guards and divided finger armour.
    for j,(cx,cy,rows) in enumerate(fingers):
        def pad(u,t,h):
            x=cx*(.79+.21*t)+(11.6+1.4*t)*u
            return deck(x/60,15+30*t-3*u*(cx/45)-abs(cx)*.11,h)
        panel(PURPLE,pad,3.65,8,6)
        # Knuckle ribbing runs diagonally into a transverse flex groove.
        for b in (.42,.64,.86):
            seam(LILAC,[pad(i/5,b-.11*abs(i/5),3.65) for i in range(-4,5)],.83)
        def dorsal(u,t,h=0):
            x,y,z,w,d=profile(rows,t)
            if t<rows[0][0]:
                amount=(t+.09)/(.09+rows[0][0])
                origin=deck((cx+12.5*u)/60,42,h)
                return mix(origin,(x+u*w,y,z-d*(1-abs(u)**2.38)**.42-h-.95),amount)
            return x+w*u,y,z-d*max(0,1-abs(u)**2.38)**.42-h-.95
        panel(KNIT,lambda u,t,h:dorsal(u*.948,-.09+.945*t,h-.50),1.2,16,10,taper_end=.93)
        for sign in (-1,1):
            seam(BIND,[dorsal(sign*.931,-.025+i*.052,.48) for i in range(18)],1.02)
        for lo,hi,mat in [(-.012,.15,PURPLE),(.184,.385,PURPLE),(.457,.632,PURPLE),(.696,.807,FOAM)]:
            panel(mat,lambda u,t,h:dorsal(.72*u,lo+(hi-lo)*t-.027*abs(u),h+.63),3.15,4,6)
        panel(MINT,lambda u,t,h:dorsal(.62*u,.504+t*.052-.025*abs(u),h+3.65),1.12,2,6)

        for t in (.24,.31):
            seam(LILAC,[dorsal(i*.115,t-.024*abs(i*.115),3.9) for i in range(-4,5)],.67,5)
        # Contrast fingertips and compression ridges on the catching face.
        for t in (.428,.69):
            def crease(u):
                x,y,z,w,d=profile(rows,t+.046*u*u)
                return x+w*u,y,z+d*max(0,1-abs(u)**2.38)**.42-.10
            seam(FOAM,[crease(i*.165) for i in range(-4,5)],.76,5)
    # Opposition angle and thumb-specific contours.
    thumb=[ # t, x,y,z, section radii
        (0,-30,-29,9,12,14),(.09,-39,-23,12,24,23),(.2,-48,-17,15,26,24),
        (.29,-58,-10,19,24,22),(.42,-70,0,25,21,19),(.53,-78,9,30,18.8,17.5),
        (.60,-82,15,34,18.5,17),(.71,-86,23,39,18.5,17.7),(.84,-88,32,46,17,16),
        (.91,-88,37,50,15,14),(.97,-87,41,54,11,10),(1,-86,43,57,5,4.2)]
    def thumb_pt(t,theta,h=0):
        x,y,z,r,d=profile(thumb,t)
        angle=1.03-.92*t
        across=(cos(angle),sin(angle),0)
        normal=(-sin(angle)*.46,cos(angle)*.46,-.888)
        return tuple(a+(r+h)*b*sin(theta)+(d+h)*c*cos(theta)
                     for a,b,c in zip((x,y,z),across,normal))
    loft(LATEX,[[thumb_pt(t,i*pi/9) for i in range(18)] for t,*_ in thumb])
    panel(KNIT,lambda u,t,h:thumb_pt(.19+t*.65,u*1.12,h+.15),1.25,12,8)
    for k in range(3):
        panel(PURPLE,lambda u,t,h:thumb_pt(.29+k*.171+t*.135,.7*u,h+1.42),2.8,4,6)
    seam(MINT,[thumb_pt(.29+i*.032,-.89,1.55) for i in range(16)],.94)
    # Grip ridges around the thenar roll and palm compression zones.
    for i in range(3):
        seam(FOAM,[palm_pt((j-7)*.086,27-i*3-6*((j-7)*.09)**2,True,.15) for j in range(15)],.94)
    for sign in (-1,1):
        for i in range(2):
            seam(FOAM,[palm_pt(sign*(.20+i*.069+.47*(j/12)**2),-41+j*4,True,.25)
                       for j in range(13)],1.03)
    for (name,color,rough), (vertices,faces) in parts.items():
        emit(name,vertices,faces,color,rough)
