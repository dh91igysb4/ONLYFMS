"""Front of the main building, garden pavilion and approach road in campus coordinates.

Measurements use the grid of scene.json.  The main hall and the gateposts retain
their existing surfaces and colliders; the pavilion replaces its voxel shell.
"""
from math import ceil, cos, hypot, pi, sin, sqrt


def build(g):
    _apron(g)
    _arcade(g)
    _pavilion(g)
    _drive(g)


def _strip(g, mat, p, q, width, lift=.12, step=4):
    """Conform a painted marking to the slope, even across grade changes."""
    x, y = p
    dx, dy = q[0]-x, q[1]-y
    d = hypot(dx,dy)
    n = max(1,ceil(d/step))
    a,b = -dy*width/(2*d),dx*width/(2*d)

    def point(i,s):
        u,v=x+dx*i/n+s*a,y+dy*i/n+s*b
        return (u,v,g.height(u,v)+lift)

    for i in range(n):
        g.face(mat,point(i,1),point(i+1,1),point(i+1,-1),point(i,-1))


def _surface(g,mat,x0,x1,y0,y1,lift):
    # Use the same diagonal as the indexed ground in campusScene.ts.
    def p(x,y):
        return (x,y,g.height(x,y)+lift)
    for x in range(x0,x1,2):
        for y in range(y0,y1,2):
            a,b,c,d=p(x,y),p(x+2,y),p(x,y+2),p(x+2,y+2)
            g.face(mat,a,c,b)
            g.face(mat,b,c,d)


def _kerb(g,pts,w,h=.64,mat='concrete'):
    for p,q in zip(pts,pts[1:]):
        x,y=p
        ux,uy=q[0]-x,q[1]-y
        length=hypot(ux,uy)
        n=ceil(length/6)
        dx,dy=-uy*w/(2*length),ux*w/(2*length)
        for i in range(n):
            start=i/n+.021/length
            end=(i+1)/n-.021/length
            poly=[]
            for t,s in [(start,-1),(end,-1),(end,1),(start,1)]:
                a,b=x+t*ux+s*dx,y+t*uy+s*dy
                poly.append((a,b,g.height(a,b)+h))
            g.solid(mat,[(a,b,z-h-.5) for a,b,z in poly],poly)


def _cone(g,x,y):
    h=g.height(x,y)+.22
    g.box('464445',x-1,x+1,y-1,y+1,h-.13,h+.12)
    g.box('ab4434',x-.99,x+.99,y-.99,y+.99,h+.12,h+.23)
    for lo,hi,mat in [(.23,1.65,'c9402a'),(1.65,2.21,'ece9d8'),(2.21,3.28,'d55131')]:
        def ring(z):
            r=.87-.207*z
            return [(x+r*cos(i*pi/6),y+r*sin(i*pi/6),h+z) for i in range(12)]
        g.solid(mat,ring(lo),ring(hi))
    g.drum('343537',x,y,h+3.28,h+3.31,.12,10)


def _apron(g):
    g.group('Main motor court')
    paint='e8e4d9'
    # Red walking lanes. From p11 the two visible crossings meet a longitudinal
    # strip along the north kerb. The western return is seen from the tower, p14.
    _surface(g,'asphalt',538,686,638,702,.042)
    for x in (574.5,600.5):
        _strip(g,paint,(x+4.85,665.9),(x+4.85,701.65),9.7,.096,2)
        _strip(g,'a05349',(x+4.85,666.41),(x+4.85,701.53),8.67,.129,2)
    _strip(g,paint,(545,670.6),(686,670.6),9.45,.156,2)
    _strip(g,'a05349',(545,670.6),(686,670.6),8.34,.186,2)
    for x in (574.5,600.5):
        _strip(g,'a05349',(x+4.85,674.1),(x+4.85,676.25),8.67,.21,2)

    # Keep the gap between the campus library and the west wing clear.
    for x0,x1,y,side,n in [(579,670.5,640,1,8),(615,658.2,701.6,-1,4)]:
        for j in range(n+1):
            x=x0+j*(x1-x0)/n
            _strip(g,paint,(x,y),(x,y+side*20.7),.36,.124,2)
            if j==n: continue
            mid=x+(x1-x0)/(2*n)
            Y=y+side*3.76
            z=g.height(mid,Y)+.09
            g.box('393736',mid-3.29,mid+3.29,Y-.46,Y+.46,z,z+.6)
            for a in (-2.73,1.62):
                g.box('e1b643',mid+a,mid+a+1.08,Y-.45,Y+.45,z+.6,z+.65)
        _strip(g,paint,(x0,y),(x1,y),.35,.116,2)

    _strip(g,'376c95',(665.5,681.05),(665.5,701.6),14,.117,2)
    for a in (658.5,672.5):
        _strip(g,paint,(a,681.1),(a,701.6),.36,.165,2)
    for a in (681.1,701.6):
        _strip(g,paint,(658.5,a),(672.5,a),.36,.165,2)
    # Accessible bay pictogram and row of wheel stops.
    for i in range(16):
        a,b=.3+i*.313,.3+(i+1)*.313
        def pos(t):return (665+2.31*cos(t),692+2.31*sin(t))
        _strip(g,paint,pos(a),pos(b),.43,.186)
    for a,b in [((664.1,688.4),(664.7,691.9)),((664.7,691.9),(667.9,691.9)),
                 ((667.9,691.9),(669,694.1)),((664.4,690.3),(666.3,690.3))]:
        _strip(g,paint,a,b,.5,.19)
    g.drum(paint,664,687.46,g.height(664,687.46)+.16,g.height(664,687.46)+.21,.72,12)
    _kerb(g,[(538,702),(658,702),(684,702)],1.16)
    _kerb(g,[(577,638),(678,638)],1.2)
    for x in (588,619,656,673):
        for j in range(10):
            _strip(g,'404447',(x+j*.177,678.46),(x+j*.177,681.81),.103,.135)
    for x,y in [(615,681),(672.9,679.8),(580,660.5)]:
        _cone(g,x,y)
    for j in range(13):
        y=646+j*4.68
        _strip(g,'cab253' if j%2 else '393a38',(678.7,y),(685.5,y),4.61,.113)
    # The sloped verge is just beyond the bays. Everything is rooted in the
    # measured ground rather than the level of the paved lot.
    for x,y,r,h in [(583,717,17,47),(632,724,20,53),(659,722,19,49),(701,722,18,45),(784,727,20,44)]:
        g.tree(x,y,g.height(x,y)-.22,r,h)
    for x in range(583,681,8):
        g.shrub(x,706,g.height(x,706)-.35,4.2,3.87+(x%5)*.2)


def _arcade(g):
    g.group('South garden arcade')
    # b-main's east wing was compressed and offset in the original model.
    # The lower jambs are in b-main.det.json. Trim the three arch openings
    # without covering the walkable openings or moving the above-ground garden.
    for x,r in [(842,8.43),(878.5,8.42),(914.5,8.88)]:
        z=-29.26
        for s in (-1,1):
            x0=x+s*r
            X=x+s*(r+1.27)
            g.box('brick',min(x0,X),max(x0,X),689.08,692.49,-39.4,z)
            g.box('concrete',min(x0,X)-.1,max(x0,X)+.1,689.02,692.51,-38.71,-37.53)
        for j in range(31):
            a=j*pi/31
            b=(j+1)*pi/31
            def pt(d,t,y):return (x+d*cos(t),y,z+d*sin(t))
            def segment(y):
                return [pt(r,a,y),pt(r+1.28,a,y),pt(r+1.28,b,y),pt(r,b,y)]
            g.solid('brick',segment(689.09),segment(692.46))
            if j:
                # Radial mortar joints between voussoirs.
                g.face('a79280',pt(r,a,692.47),pt(r+1.28,a,692.47),
                       pt(r+1.28,a+.005,692.47),pt(r,a+.005,692.47))
    for x in (831.8,859.7,896.5,924.9):
        y=698
        z=g.height(x,y)
        g.drum('59554f',x,y,z-1.8,z+1.32,4.78,24)
        g.drum('stone',x,y,z+1.32,z+1.59,4.98,24)
        g.drum('584335',x,y,z+1.59,z+1.67,4.23,24)
        for i in range(11):
            a=i*pi*2/11
            g.shrub(x+3.36*cos(a),y+3.36*sin(a),z+1.47,.84,1.08)
        if x in (859.7,896.5):
            g.tree(x,y,z+1.39,8.45,43.5)
    # Gentle curb around the circular island on the split approach road.
    for x,y,r in [(878.5,727,25.8),(878.5,727,14.22)]:
        _kerb(g,[(x+r*cos(i*pi/32),y+r*sin(i*pi/32)) for i in range(65)],.9,.98,'stone')
    for j in range(10):
        a=j*pi/5
        x,y=878.5+19.1*cos(a),727+19.1*sin(a)
        g.shrub(x,y,g.height(x,y),3.22,3.9)
    g.tree(878.5,727,g.height(878.5,727),18,46)


def _pavilion(g):
    g.group('Garden hexagon')
    x,y=760,864.8
    # A horizontal deck bridging a falling path. The high side is a plinth,
    # while the low side has three short approach steps.
    z=-47.24
    timber='714638'
    edge='583832'
    def p(k,r,h):
        a=pi/6+k*pi/3
        return (x+r*cos(a),y+r*sin(a),z+h)
    def hexagon(mat,r,h,H):
        g.solid(mat,[p(j,r,h) for j in range(6)],[p(j,r,H) for j in range(6)])
    hexagon('stone',14.86,-8.1,-.84)
    hexagon(edge,15,-.83,-.38)
    hexagon(timber,14.89,-.38,0)
    for n in range(-19,20):
        a=n*.64
        b=14.87-abs(a)/sqrt(3)
        g.face(edge,(x+a-.027,y-b,z+.023),(x+a+.027,y-b,z+.023),
               (x+a+.027,y+b,z+.023),(x+a-.027,y+b,z+.023))
    for j in range(6):
        a,b,_=p(j,12,0)
        g.box('concrete',a-.99,a+.99,b-.99,b+.99,z,z+.96)
        g.box(edge,a-.74,a+.74,b-.74,b+.74,z+.96,z+11.16)
        g.box('9f7660',a-.88,a+.88,b-.88,b+.88,z+9.9,z+10.7)
        g.rod(edge,p(j,12,10.43),p(j+1,12,10.43),.56,4)
        g.rod(timber,p(j,11.9,8.37),p(j+.25,10.7,10.25),.29,4)
        g.rod(timber,p(j,11.9,8.37),p(j-.25,10.7,10.25),.29,4)
        if j not in (5,0):
            g.rod(timber,p(j,11.98,4.1),p(j+1,11.98,4.1),.28,6)
            for k in range(1,6):
                t=k/6
                u,v=p(j,11.98,0),p(j+1,11.98,0)
                a,b=u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t
                g.box(edge,a-.12,a+.12,b-.12,b+.12,z,z+4.07)
            # Bench slats along the closed sides.
            for r in (8.89,9.59,10.29):
                g.rod('94684e',p(j,r,2.05),p(j+1,r,2.05),.405,4)
    hexagon(edge,20.68,10.91,11.56)
    hexagon(timber,20.85,11.47,11.82)
    for j in range(6):
        apex=(x,y,z+17.75)
        g.face('79423c' if j%2 else '83483e',p(j,20.77,11.82),p(j+1,20.77,11.82),apex)
        g.rod('603733',p(j,20.8,11.94),apex,.26,6)
        for k in range(1,11):
            r=20.77*k/11
            h=17.79-k/11*5.93
            g.rod('683632',p(j,r,h),p(j+1,r,h),.079,4)
    g.drum(edge,x,y,z+17.55,z+18.8,.57,8)
    # Steps meet the sloping forecourt at its eastern side.
    for i in range(5):
        g.box('stone',x+12.9+i*1.68,x+14.58+i*1.68,y-5.85,y+5.85,z-6.7,z-.8*(i+1))
    g.group('Pavilion forecourt')
    _surface(g,'court',742,812,842,888,.053)
    _kerb(g,[(742,842),(742,888),(812,888)],1.14,.56,'stone')
    for k in range(5):
        _strip(g,'d9c8ae',(785,844+k*10.6),(809.4,844+k*10.6),.32,.146,2)
    _strip(g,'d9c8ae',(809.4,844),(809.4,886.4),.34,.147,2)
    for a,b in [(736,872),(744,899),(795,900),(737,841)]:
        g.shrub(a,b,g.height(a,b)-.25,5.22,5.78)


def _drive(g):
    g.group('Entrance road')
    # Approach to the gate, as seen looking downhill between the stone lions
    # in the March drone flight. Follow the changing centreline and gradients.
    line=[(861.6,836),(860,858),(861,881),(867,902),(872,922),(866,948),
          (862.4,962),(867.2,981.6),(872,992),(872,1091)]
    for a,b in zip(line,line[1:]):
        _strip(g,'d7a649',a,b,.62,.19,2)
        for side in (-1,1):
            u,v=(a[0]+side*14.84,a[1]),(b[0]+side*14.84,b[1])
            _strip(g,'ebe7db',u,v,.54,.19,2)
            # The drop-off area has no high kerb along its eastern side.
            if side<0 or a[1]>=922:
                _kerb(g,[(a[0]+side*16,a[1]),(b[0]+side*16,b[1])],.95,.86)
    _strip(g,'e8e4d9',(861.9,843),(877,843),1.31,.18,2)
    _strip(g,'e8e4d9',(848,929),(878,929),1.42,.19,2)
    for x,y in [(848,853),(846,866),(848,881),(853,898),(856.5,915),(883,995)]:
        _cone(g,x,y)
    for x,y in [(892,943),(895,982),(896,1023),(898,1062),(891,898),(828,832)]:
        g.tree(x,y,g.height(x,y)-.2,17.2,51.5)
    for x,y in [(852,938),(852,998),(852,1062)]:
        z=g.height(x,y)
        g.drum('metal:67675f',x,y,z-.5,z+1.82,.82,10)
        g.drum('metal:767873',x,y,z+1.81,z+25.6,.34,10)
        g.rod('metal:757570',(x,y,z+25.43),(x+5,y,z+26.8),.21)
        g.box('metal:4c5254',x+4,x+8,y-1,y+1,z+26.1,z+26.94)
        g.box('light:fff0cb',x+4.23,x+7.77,y-.81,y+.81,z+26,z+26.1)
