"""Field, netting, podium and enclosed walkway, in absolute campus grid units.

The four touchline corners in the 30 s aerial frame define the projective map
for the markings. Equipment follows the existing field and podium colliders.
"""
from math import asin, cos, pi, sin, sqrt
from random import Random


def build(g):
    _pitch(g)
    _sidelines(g)
    _backstop(g)
    for y, outward in ((198.4, -1), (473.6, 1)):
        _goal(g, y, outward)
    _training_goals(g)
    _rostrum(g)
    _bridge(g)
    _perimeter(g)


# After rectification the field's bands are ~19.4 units apart, the centre
# circle is a 22.4-unit radius, and the paint ends well inside the border strip.
CX, CY = 896, 336
WHITE = 'f2f2e5'
INOX = 'metal:aeb4b5'
DARK = 'metal:4d5253'


def _pitch(g):
    g.group('Pitch')
    # The existing dorm1 GLB includes a planter lip through x794.26 and
    # four transverse drain covers ending at x812.4, elevation 2.14. Leave
    # the lip exposed, drain beside it and run the track level over the covers.
    lane = 4.5
    outer,inner = 795.35,795.35+4*lane
    toe = 821.6

    def grade(x,y):
        base = g.height(x,y)
        if x>=toe or y<=186 or y>=486:
            return base
        # Both sprint lines (210, 440) are entirely on the level portion.
        # Drop towards the pitch outside lane one, then tie back into the
        # walking grade beyond the dormitory's northern and southern ends.
        rise = min(1,(y-186)/14,(486-y)/34)
        crown = 2.055*min(1,(toe-x)/(toe-inner))
        return g.height(x,486)*(1-rise)+crown*rise if y>452 else crown*rise

    def surface(x,y,lift):
        return x,y,grade(x,y)+lift

    def pts(x,X,y,Y,lift):
        return [surface(a,b,lift) for a,b in ((x,Y),(X,Y),(X,y),(x,y))]

    def strip(mat,x,X,y,Y,lift):
        g.face(mat,*pts(x,X,y,Y,lift))

    # Share vertices across the turf, rubber and their sloping shoulders.
    lines = [outer+lane*i for i in range(5)]
    bands = [792,*lines,814,818,toe,982,996,998]
    ends = [180,186,190,194,198,198.4,200,336,338,452,460,468,476,486,498]
    edges = [186]+[CY+19.4*(i+.5) for i in range(-8,8)]+[486]
    rows = sorted(set(ends+edges))
    for y,Y in zip(rows,rows[1:]):
        for x,X in zip(bands,bands[1:]):
            mat = 'track'
            if x>=inner and X<=982 and y>=198.4 and Y<=486:
                mat = 'turf' if round(((y+Y)/2-CY)/19.4)%2 else 'turf2'
            strip(mat,x,X,y,Y,.155)
        # Exposed west edge where the old pavement falls away.
        g.face('track',(792,y,g.height(792,y)-.12),(792,Y,g.height(792,Y)-.12),
               surface(792,Y,.155),surface(792,y,.155))

    # Matching shallow collision slabs. The walking body overlaps the high
    # side of each step by 1.37 grid units, so set the boxes back at slopes.
    for y,Y in ((186,200),(200,452),(452,486)):
        xs = [792,798,803,808,inner] if y==452 else [792,inner]
        xs += [inner+(toe-inner)*i/5 for i in range(1,6)]
        n = 1 if y==200 else 6
        for x,X in zip(xs,xs[1:]):
            for i in range(n):
                a,b = y+(Y-y)*i/n,y+(Y-y)*(i+1)/n
                h = grade((x+X)/2,(a+b)/2)+.155
                dx = 1.37 if x>=inner or y==452 else 0
                dy = 1.37 if y==186 else -1.37 if y==452 else 0
                g.obstacles.append([max(792,x-dx),X-dx,a+dy,b+dy,-.15,h])

    for x in (794.3,997):
        for y,Y in zip(ends,ends[1:]):
            strip(DARK,x,x+.83,y,Y,.19)
            for t in (.03,.31,.52,.74):
                strip(INOX,x+t,x+t+.062,y,Y,.211)
        for y in range(202,496,3):
            strip('metal:858987',x,x+.83,y,y+.12,.214)

    g.group('Sprint lanes')
    for x in lines+[982]:
        for y,Y in zip(rows,rows[1:]):
            if y<(198.4 if x==982 else 200) or Y>486:
                continue
            strip(WHITE,x-.122,x+.122,y,Y,.205)
    # In 017 the unnumbered end line is ten units north of the start.
    # End the grass at the goal line as seen past the backstop in 013.
    for h,right in ((200,inner),(486,982),(210,inner),(440,inner)):
        for x,X in zip(bands,bands[1:]):
            if x>=outer and X<=right:
                strip(WHITE,x,X,h-.125,h+.125,.211)
    for x,X in ((inner,814),(814,818),(818,toe),(toe,822),(970,982)):
        strip(WHITE,x,X,198.22,198.58,.226)
    # Short crossmark extending into the grass just before the start.
    for x,X in ((inner,814),(814,818),(818,toe),(toe,822)):
        strip(WHITE,x,X,205.61,206.04,.21)
    # Lane one borders the grass. Read the numerals looking south.
    for i in range(4):
        x=inner-lane*i
        lo,hi=i/4,(i+1)/4
        g.face('lanes.png',*pts(x-lane+.36,x-.36,210.5,217.8,.227)[::-1],
               uv=[(hi,0),(lo,0),(lo,1),(hi,1)])
    corners=pts(985.1,992.7,310,368,.205)
    g.sign('field.png',*corners[1:],corners[0])
    g.group('Field markings')
    z = .194
    half = .225

    def line(x, y, X, Y):
        g.face(WHITE, (x-half,y-half,z), (x-half,Y+half,z),
               (X+half,Y+half,z), (X+half,y-half,z))

    def arc(x, y, r, start, end, n):
        def p(i, dr):
            a = start+(end-start)*i/n
            return (x+(r+dr)*cos(a), y+(r+dr)*sin(a), z)
        for i in range(n):
            g.face(WHITE, p(i,-half), p(i+1,-half), p(i+1,half), p(i,half))

    for x in (822, 970):
        line(x, 198.4, x, 473.6)
    line(822, CY, 970, CY)
    arc(CX, CY, 22.4, 0, 2*pi, 112)
    g.drum(WHITE, CX, CY, z-.01, z+.009, .59, 12)
    for y, sign in ((198.4, 1), (473.6, -1)):
        line(822, y, 970, y)
        for span, depth in ((45, 38.5), (22.8, 19.2)):
            Y = y + sign * depth
            for x in (CX-span, CX+span):
                line(x, min(y,Y), x, max(y,Y))
            line(CX-span, Y, CX+span, Y)
        a = asin(15.5/22.4)
        arc(CX, y+23*sign, 22.4, sign*a, sign*(pi-a), 32)
        g.drum(WHITE, CX, y+43*sign, z-.01, z+.008, .55, 12)
        arc(822, y, 3.65, 0, sign*pi/2, 13)
        arc(970, y, 3.65, pi, pi-sign*pi/2, 13)


def _sidelines(g):
    g.group('Field approach')
    # Carry the textured asphalt to the end of the ramp by the track.
    # Its edges meet the same terrain samples used by the eastern drive.
    for x in range(998,1024,2):
        for y in range(184,230,2):
            mat='asphalt' if y<228 else 'grass'
            def p(u,v):return u,v,g.height(u,v)+.153-.003*(u-998)
            a,b,c,d=p(x,y),p(x+2,y),p(x+2,y+2),p(x,y+2)
            g.face(mat,d,b,a)
            g.face(mat,d,c,b)
    for y in (185,227):
        for x in range(998,1024,2):
            def edge(u,d):
                v=y+(u-998)*(.16 if y==185 else -.174)+d
                return u,v,g.height(u,v)+.245-.003*(u-998)
            g.face('e6e3d9',edge(x,0),edge(x,.44),edge(x+2,.44),edge(x+2,0))
    # A low granite kerb and trimmed hedge border the return.
    for y in range(234,490,4):
        h=g.height(998.5,y)
        g.box('stone',997.94,999.02,y-2,y+2,h-.43,h+.7)
        g.shrub(999.5,y,h+.27,2.21,3.9+.21*sin(y))
    # Double-headed lamp behind the bend in 013 and 014.
    x,y=1002,232.2
    z=g.height(x,y)
    g.drum(INOX,x,y,z,20.8,.18,8)
    g.drum(DARK,x,y,z,z+.59,.56,8)
    g.obstacles.append([x-.22,x+.22,y-.22,y+.22,z,20.8])
    for side in (-1,1):
        def arm(i):
            t=i*pi/10
            return x,y+side*1.8*(1-cos(t)),19.8+1.8*sin(t)
        for i in range(10):
            g.rod(INOX,arm(i),arm(i+1),.094,5)
        g.drum(DARK,x,y+side*3.6,19.61,19.93,1.44,12)
        g.drum('d7d9ce',x,y+side*3.6,19.52,19.61,1.17,12)
    # Low continuous hedge under the dorm windows, including the gap
    # beneath the shrubs already supplied by the dormitory model.
    g.group('Dormitory hedge')
    for i in range(48):
        y=191.5+i*3.07
        z=max(2,g.height(792,y))
        g.shrub(792.3,y,z-.16,1.84,2.98+.17*cos(i*4))
    for i,y in enumerate((198,212,228,244,257,278,292,308,325)):
        topiary(g,790.2,y,2.04,4.1 if not i else 3.92,11.55 if not i else 9.26)


def topiary(g,x,y,z,r,h):
    # Clipped conifers beside the start and the east entrance. The solid
    # inner crown remains visible through the gaps between the sprays.
    rng=Random(int(3*x+71*y))
    def ring(j):
        pts=[]
        for i in range(13):
            t=(j+rng.uniform(-.31,.31))/8 if 0<j<8 else j/8
            a=(i+.41*j)*2*pi/13
            d=r*(.86+.24*sin(pi*t))*sqrt(1-t**2.1)*rng.uniform(.9,1.07)
            pts.append((x+d*cos(a),y+d*sin(a),z+h*t))
        return pts
    low=ring(0)
    for j in range(8):
        high=ring(j+1)
        for i,(u,v,w) in enumerate(low):
            g.face(rng.choice(('25361a','39421b','3a4724','303f19')),low[i-1],high[i-1],high[i],low[i])
            a=(i+.41*j)*2*pi/13
            tilt=rng.uniform(-.21,.21)
            size=rng.uniform(.21,.34)
            def tip(side,t):
                d=.07-.17*t
                s=size*side+t*tilt
                return (u+r*(d*cos(a)+s*sin(a)),v+r*(d*sin(a)-s*cos(a)),w+h*t*size)
            g.sign('juniper.png',tip(-1,0),tip(1,0),tip(1,1),tip(-1,1))
        low=high


def _backstop(g):
    g.group('North ball stop')
    emerald = 'metal:6eaa65'
    seam = 'metal:548a5d'
    # The taller posts in 011–013 stand above the top of the goal.
    posts = [899.8+i*138/15 for i in range(-7,8)]
    g.box('676e65', posts[0]-.56, posts[-1]+.56, 189, 190, -.12, .77)
    for x in posts:
        # Exposed upper tube sits on a square splice flange with four studs.
        g.box(emerald, x-.54, x+.54, 189.99, 191.06, .2, 16.41)
        g.box(emerald, x-.29, x+.29, 190.23, 190.82, 16.41, 29.87)
        g.box(seam, x-.74, x+.74, 189.8, 191.27, .16, .59)
        for z in (16.34, 22.63):
            r = .78 if z < 20 else .53
            g.box(emerald, x-r, x+r, 190.53-r, 190.53+r, z, z+.23)
            for dx in (-1,1):
                for dy in (-1,1):
                    g.drum(DARK, x+dx*(r-.1), 190.53+dy*(r-.1), z+.23, z+.35, .069, 5)
    for z in (.92, 6.2, 29.71):
        g.box(emerald, posts[0], posts[-1], 190.31, 190.76, z-.19,z+.19)
    for x, X in zip(posts,posts[1:]):
        # The protective fabric has two separate belts, not a full-height wall.
        for z in (1.2, 4.7):
            g.box('165459', x+.52, X-.52, 190.52, 190.86, z, z+2.61)
            g.box('246267', x+.51, X-.51, 190.85, 190.91, z+2.49,z+2.64)
        for j in range(4):
            a, b = x+(X-x)*j/4, x+(X-x)*(j+1)/4
            def panel(u):
                return 29.66-.42*sin(pi*(u-x)/(X-x))
            g.face('net', (a,189.9,.65), (b,189.9,.65),
                   (b,189.9,panel(b)), (a,189.9,panel(a)),
                   uv=[(2*a,0),(2*b,0),(2*b,2*(panel(b)-.65)),(2*a,2*(panel(a)-.65))])


def _goal(g, y, outward):
    g.group('Football goals')
    left, right = CX-16.75, CX+16.75
    steel = 'metal:dddeda'
    cord = 'd1d2c6'
    rear, cross = y+outward*7.6, y+outward*2.36
    for x in (left, right):
        g.drum(steel,x,y,.17,11.18,.28,12)
        g.drum('124579',x,y,.16,8.03,.595,16)
        for z in (.19, 7.86):
            g.drum('17315f',x,y,z,z+.13,.616,16)
        g.rod(steel, (x,y,11.17), (x,cross,11.17), .215)
        g.rod(INOX, (x,cross,11.17), (x,rear,.39), .155)
        g.rod(INOX, (x,y,.36), (x,rear,.36), .162)
    for Y, z, r in ((y,11.12,.28), (cross,11.12,.165), (rear,.37,.165)):
        g.rod(steel, (left,Y,z), (right,Y,z), r, 10)

    # Face strips instead of hundreds of opaque cylinders. The rear net is
    # draped independently from its rigid aluminium support.
    def web(u,v):
        sag = sin(pi*u)
        return (left+33.5*u, cross+(rear-cross)*v + outward*sag*sin(v*pi)*.96,
                11.1-v*10.68-.68*sag*(1-v))
    def top(u,v):
        return (left+33.5*u, y+v*(cross-y), 11.06-.68*sin(pi*u)*v)
    def side(u,v):
        return (x, y + u*(cross+(rear-cross)*v-y), 11.08-10.68*v)
    def weave(p, nx, ny, dx, dy, sx, sy):
        for i in range(1,nx):
            u = i/nx
            for j in range(sy):
                a,b = j/sy,(j+1)/sy
                g.face(cord,p(u-dx,a),p(u+dx,a),p(u+dx,b),p(u-dx,b))
        for i in range(1,ny):
            v = i/ny
            for j in range(sx):
                a,b = j/sx,(j+1)/sx
                g.face(cord,p(a,v-dy),p(b,v-dy),p(b,v+dy),p(a,v+dy))
    weave(web,44,16,.00072,.0021,10,6)
    weave(top,44,4,.00072,.01,10,1)
    for x in (left, right):
        weave(side,7,16,.0043,.0022,1,1)


def _training_goals(g):
    # The small training screens rest against the backstop in 011/013
    # and stand beside the east hedge in 014. Leave the pitch clear.
    g.group('Practice goals')
    red='metal:94362d'
    for x,y,dx,dy in ((959.5,192.8,4.9,-.46),(995.4,241,-.18,6.1)):
        def point(k,h,d=0):
            return x+k*dx-d*dy/6,y+k*dy+d*dx/6,h+.19
        for k in (-1,1):
            g.rod(red,point(k,0),point(k,9.55),.112,6)
            g.rod(DARK,point(k,.06,-1.5),point(k,.06,1.65),.096,5)
        for i in range(10):
            a,b=i/5-1,(i+1)/5-1
            def top(u):return 8.48+.95*u*u
            g.rod(red,point(a,top(a)),point(b,top(b)),.098,5)
            g.face('net',point(a,.18),point(b,.18),point(b,top(b)),point(a,top(a)),
                   uv=[(2*i,0),(2*i+2,0),(2*i+2,2*top(b)),(2*i,2*top(a))])
        for k in (-.94,0,.94):
            g.rod(red,point(k,.18),point(k,8.48+.95*k*k),.07,5)
    # Keep the smaller goal by the far touchline.
    x,y=795.5,397
    z=2.23
    steel='metal:dcdbcf'
    a,b=y-5.1,y+5.1
    base=x-3.88
    for Y in (a,b):
        g.rod(steel,(x,Y,z),(x,Y,z+6.4),.121,6)
        g.rod(steel,(x,Y,z+6.4),(base,Y,z+.16),.085,6)
        g.rod('a35343',(x,Y,z+.16),(base,Y,z+.16),.156,6)
        g.face('net',(x,Y,z),(x,Y,z+6.4),(base,Y,z),uv=[(0,0),(0,9),(6,0)])
    g.rod(steel,(x,a,z+6.4),(x,b,z+6.4),.121,6)
    g.rod('a35343',(base,a,z+.16),(base,b,z+.16),.149,6)
    g.face('net',(x,a,z+6.4),(x,b,z+6.4),(base,b,z),(base,a,z),
           uv=[(0,9),(14,9),(14,0),(0,0)])


def _rostrum(g):
    g.group('Rostrum')
    mid, cream, lining = 880.4, 'f4f1db', 'e2e0c9'
    green = '386a46'
    x0, x1, y0, y1 = 858.4,902.4,499,518
    g.box(cream,x0,x1,y0,y1,-16,3.17)
    g.box(green,x0+2,x1-2,y0,y1-2,3.17,3.38)
    for x in (x0+2,x1-11):
        for i in range(3):
            y=496+i
            z=.17+(3.38-.17)*(i+1)/4
            g.box(green,x,x+9,y,y+1,-.14,z)
            g.box('71947b',x,x+9,y-.035,y+.082,z-.092,z+.01)
    # Shallow elliptical opening with a radiused underside.
    def ceiling(i):
        t=pi*i/36
        return mid-20*cos(t), 13.95+3.15*sin(t)
    for i in range(36):
        a,h=ceiling(i); b,H=ceiling(i+1)
        g.face(cream,(a,y0,h),(b,y0,H),(b,y0,20.84),(a,y0,20.84))
        g.face(lining,(a,y0,h),(b,y0,H),(b,516,H),(a,516,h))
    # Open-arched side passages seen along the left cheek in p04.
    for x in (x0,x1-2):
        g.box(cream,x,x+2,499,503,3.17,20.84)
        g.box(cream,x,x+2,514,516,3.17,20.84)
        for i in range(18):
            def edge(t):
                return 508.5-5.5*cos(t),9.83+3.6*sin(t)
            a,h=edge(i*pi/18); b,H=edge((i+1)*pi/18)
            for X in (x,x+2):
                g.face(cream,(X,a,h),(X,b,H),(X,b,20.84),(X,a,20.84))
            g.face(lining,(x,a,h),(x,b,H),(x+2,b,H),(x+2,a,h))
    wc, radius, base = 884.14,4.62,7.79
    g.box(lining,x0,x1,516,518,3.17,base)
    g.box(lining,x0,wc-radius,516,518,base,20.84)
    g.box(lining,wc+radius,x1,516,518,base,20.84)
    for i in range(30):
        def rim(t):
            return wc-radius*cos(t), 8.18+radius*sin(t)
        a,h=rim(pi*i/30);b,H=rim(pi*(i+1)/30)
        for y in (516,518):
            g.face(lining,(a,y,h),(b,y,H),(b,y,20.84),(a,y,20.84))
        g.face(cream,(a,516,h),(b,516,H),(b,518,H),(a,518,h))
    g.box('cec9b7',wc-radius-.12,wc+radius+.12,515.66,518.26,base-.18,base+.007)
    g.box(cream,x0-.08,x1+.08,y0-.08,y1+.08,20.84,21.1)
    g.box('roof',x0+.3,x1-.3,y0+.3,y1-.3,21.1,21.15)
    # Speaker boxes, conduit and the rear wall connection plate.
    for x in (x0+1.63,x1-1.63):
        g.box('252b2b',x-.61,x+.61,497.87,499.01,15.81,18.1)
        g.box('0f1516',x-.47,x+.47,497.72,497.88,16,17.94)
        g.box(DARK,x-.41,x+.41,498.38,499.02,18.64,19.25)
        g.rod(INOX,(x-.64,498.85,16.5),(x-.64,498.85,20.92),.06)
    g.box('949281',875.2,877,515.62,516,5.04,7.31)
    g.rod('7e7e6f',(876.1,515.89,3.34),(876.1,515.89,5.04),.069)


def _bridge(g):
    g.group('Rostrum link')
    g.box('concrete',864.4,896.4,518,529,-16,.01)
    g.box('stone',864.4,896.4,518,529,.01,.13)
    for x in (864.5,871,877.5,884,890.5,896.1):
        g.box('afafa3',x-.28,x+.28,528.88,529.1,-16,-.16)

    def railing(a,b):
        n=max(1,round((abs(a[0]-b[0])+abs(a[1]-b[1]))/3.1))
        for i in range(n+1):
            x,y=[p+(q-p)*i/n for p,q in zip(a,b)]
            g.drum(INOX,x,y,.12,5.12,.138,7)
            g.drum(DARK,x,y,.11,.39,.245,7)
        for z in (.97,2.01,3.05,4.08,5.11):
            g.rod(INOX,(*a,z),(*b,z),.158 if z>5 else .076,6)
    for x,end in ((864.7,870.45),(896.1,880.35)):
        railing((x,518),(x,528.69))
        railing((x,528.69),(end,528.69))

    shell='glass:568888'
    frame='metal:304a49'
    g.box('concrete',870.4,880.4,529,576,-2.56,-.12)
    g.box('stone',870.4,880.4,529,576,-.12,.08)
    for x,d in ((870.6,-1),(880.2,1)):
        g.box(frame,x-.33,x+.33,529,576,-2.21,.09)
        g.box(shell,x-.105,x+.105,529,576,.12,10.94)
        g.face(shell,(x+.8*d,529,11),(x+.8*d,576,11),
               (875.4,576,14),(875.4,529,14))
        for z in (.22,5.01,10.93):
            g.box(frame,x-.265,x+.265,529,576,z-.18,z+.18)
        for i in range(11):
            y=529+i*4.7
            g.box(frame,x-.22,x+.22,y-.16,y+.16,.05,11.22)
            g.rod(frame,(x+.8*d,y,11),(875.4,y,14),.139,6)
        g.rod(frame,(x+.8*d,529,11),(x+.8*d,576,11),.181,6)
    g.rod(frame,(875.4,529,14),(875.4,576,14),.17,7)


def _perimeter(g):
    g.group('Pitch perimeter')
    # Silver chain-link behind the stage and ball-stop net.
    for a,b in ((803,858),(903,986)):
        n=round((b-a)/10)
        for j in range(n+1):
            x=a+(b-a)*j/n
            z=g.height(x,502)
            g.drum(INOX,x,502,z,z+18,.17,7)
            if j==n:continue
            X=a+(b-a)*(j+1)/n
            h=g.height(X,502)
            for delta in (.23,9,18):
                g.rod(INOX,(x,502,z+delta),(X,502,h+delta),.121,6)
            g.face('net',(x,502,z),(X,502,h),(X,502,h+18),(x,502,z+18))
    # South goal, lower windscreen and notice behind the net (014, 015).
    g.group('South ball stop')
    for j in range(16):
        x=817+j*10
        g.drum('metal:384244',x,490.1,-.2,23,.19,8)
        if j==15:continue
        g.box('203952',x,x+10,490,490.2,1.13,5.92)
        g.face('net',(x,490,.36),(x+10,490,.36),(x+10,490,22.96),(x,490,22.96))
        for z in (6.04,22.96):
            g.rod('metal:414c4e',(x,490,z),(x+10,490,z),.098,5)
    g.box('edce63',833,886,489.56,489.69,6.39,11.36)
    g.sign('fence.png',(886,489.52,6.4),(833,489.52,6.4),(833,489.52,11.34),(886,489.52,11.34))
    for x in (822,846,913,940):
        z=g.height(x,500)
        g.box('stone',x-7,x+7,496.5,503,z-.25,z+.54)
        g.box('59483e',x-6.7,x+6.7,496.83,502.75,z+.53,z+.59)
        g.tree(x,500,z+.58,11.4,27 if x in (846,913) else 22)

    for x,y in [(1001,292),(1001,346),(1001,434),(817,493),(960,493)]:
        z=g.height(x,y)
        g.drum('concrete',x,y,z-.22,z+.62,.82,10)
        g.drum(INOX,x,y,z+.62,z+23,.208,8)
        for sign in (-1,1):
            g.rod(INOX,(x,y,z+21.1),(x+sign*2.5,y,z+23.1),.102)
            g.rod(INOX,(x,y,z+23.1),(x+sign*2.68,y,z+23.1),.109)
            g.drum('metal:e5e2d9',x+sign*2.6,y,z+22.69,z+23.26,.84,9)
            g.drum('light:fff6dc',x+sign*2.6,y,z+22.6,z+22.72,.73,9)

    # Exercise machines on the east edge of the sand lane (aerial 30 s).
    for y in (320,357,385,422):
        x=1004
        z=g.height(x,y)
        g.drum('concrete',x,y,z-.02,z+.22,3.16,16)
        g.drum(INOX,x,y,z+.22,z+5.2,.23,6)
        for d in (-1,1):
            g.rod(INOX,(x+1.62*d,y,z+.33),(x,y,z+4.15),.17,6)
            g.rod(INOX,(x,y,z+1.65),(x,y+1.47*d,z+4.9),.12,6)
            g.rod(DARK,(x-.61,y+1.47*d,z+4.9),(x+.61,y+1.47*d,z+4.9),.138,6)
            g.box(DARK,x-.7,x+.7,y+1.13*d-.44,y+1.13*d+.44,z+1.23,z+1.48)

    # East embankment as seen from the upper dormitory. Leave the activity
    # pads and the stair approach clear, and fill gaps in the existing row.
    g.group('East pitch planting')
    for x,y,r,h in ((1017,251,11,31),(1019,272,15,31),(1014,492,10,25)):
        g.tree(x,y,g.height(x,y)-.32,r,h)
    for i,y in enumerate(range(234,488,9)):
        x=1010+2*sin(i*2.3)
        r=4.15+.65*sin(i*3.7)
        g.shrub(x,y,g.height(x,y)-.25,r,1.26*r)
