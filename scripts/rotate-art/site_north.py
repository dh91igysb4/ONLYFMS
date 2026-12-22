"""Woojung 2, facing south across the pitch. East, south, elevation in survey units.

The old shell supplies the footprint, sill levels and eleven room centres.
Photos 011–013 place the balcony screens, clock tower glass and entrances.
The west link and its exposed steelwork are visible end-on in 016.
"""
from math import cos, pi, radians, sin, tau
from random import Random

from site_field import topiary

WALL, EDGE = 163.2, 169.2
FLOORS = (21, 37.8, 54.6)
PANEL = 'c6c5c1'
JOINT = '747778'
TRIM = 'metal:afb2af'
RAIL = 'metal:c9c5b9'
FRAME = 'metal:344449'
DARK = 'metal:203036'
SMOKE = ('glass:394d50', 'glass:4a5d5d', 'glass:455860', 'glass:546466')
SKY = ('glass:829495', 'glass:92a19e', 'glass:71858b', 'glass:889599')


def build(g):
    g.group('Woojung2')
    _shell(g)
    _entrances(g)
    _balconies(g)
    _tower(g)
    _link(g)
    _east_gable(g)


def _panel(g, mat, x, X, y, z, Z):
    g.face(mat, (x,y,z), (X,y,z), (X,y,Z), (x,y,Z))


def _grid(g, x, X, y, cuts, columns, panes, frame=FRAME):
    """Mullions project beyond the transoms. The glass shares their back plane."""
    pitch = (X-x)/columns
    for i in range(columns+1):
        u = x+i*pitch
        g.box(frame,u-.14,u+.14,y-.12,y+.28,cuts[0],cuts[-1])
        if i < columns:
            for j,(a,b) in enumerate(zip(cuts,cuts[1:])):
                _panel(g,panes[(i+3*j)%len(panes)],u,u+pitch,y,a,b)
    for h in cuts:
        g.box(frame,x,X,y-.09,y+.21,h-.13,h+.13)


def _rail(g, x, X, y, z, height=5.13, gap=1.16):
    # Square pickets without end caps, held between horizontal sections.
    n = max(1,round((X-x)/gap))
    for i in range(n+1):
        u = x+(X-x)*i/n
        r = .104 if i%5==0 or i==n else .062
        ring = [(u-r,y-r),(u+r,y-r),(u+r,y+r),(u-r,y+r)]
        for k,p in enumerate(ring):
            q = ring[k-1]
            g.face(RAIL,(*q,z),(*q,z+height),(*p,z+height),(*p,z))
    for h,r in ((.54,.07),(height-.92,.08),(height,.115)):
        g.box(RAIL,x-.1,X+.1,y-r,y+r,z+h-r,z+h+r)


def _shell(g):
    # Side masonry, recessed backing and west/north trim. Rear windows and
    # rooftop plant follow the aerial model where the new views do not reach.
    b = g.box
    b('sandbrick',784,1028,99.2,162.31,-.5,71.4)
    b('stone',783.9,1028.1,99.1,162.4,-.55,2.6)
    for z in FLOORS:
        b(TRIM,783.89,1028.11,99,162.45,z-1.5,z)
    for i in range(12):
        x = 792+i*20
        for j,z in enumerate((6.3,23.8,40.6,57.4)):
            b(FRAME,x,x+13,98.96,99.28,z,z+10.5)
            for d in (0,6.35):
                g.face(SMOKE[(i+j+int(d))%4],(x+d+6.34,98.91,z+.37),(x+d+.31,98.91,z+.37),
                       (x+d+.31,98.91,z+10.2),(x+d+6.34,98.91,z+10.2))
            b(TRIM,x-.26,x+13.26,98.65,99.25,z-.34,z)
            b(FRAME,x,x+13,98.8,99.03,z+3,z+3.21)
    # Green waterproofing, taller end caps, roof safety rail and condenser fans.
    b('4c8574',784.5,1013,99.7,169.5,71.4,72)
    b('4c8574',1013,1027.5,99.7,154.7,71.4,72)
    for x,X,y,Y,h in ((784,1028,99.2,100.8,73.4),(784,785.55,100.8,169.2,73.4),
                      (1026.46,1028,100.8,155,73.4),(784,1014,168.82,170.2,73.4),
                      (784,829,99.2,103.2,78.4),(976,1028,99.2,103.2,78.4),
                      (784,788,103.2,111.2,78.4),(1024,1028,103.2,113.2,78.4)):
        b(PANEL,x,X,y,Y,71.4,h)
        b(TRIM,x-.06,X+.06,y-.07,Y+.07,h,h+.22)
    for x,X,y in ((786,1010,169.45),(829,976,100)):
        _rail(g,x,X,y,73.55,2.95,6.2)
    for x in (874,888):
        b('cbcbc5',x,x+9,107.2,113.2,72,75.55)
        for i in range(6):
            _panel(g,JOINT,x+.45,x+8.55,113.26,72.4+i*.46,72.61+i*.46)
        for u in (x+2.25,x+6.75):
            g.drum(DARK,u,110.2,75.55,75.71,1.72,16)


def _entrances(g):
    b = g.box
    # Paved threshold between the north track edge and the two entrances.
    b('walk',784,1006,163.14,180,-.24,.107)
    # The flagstones turn south to the step, between a red brick border
    # and the slot drain underneath the lamp (016).
    b('walk',784,794,180,187,-.26,.114)
    b('stone',784,785.69,163.25,176.78,.115,.142)
    b('835846',785.69,795,163.25,165.8,.115,.146)
    b('565557',784.02,786.05,164.56,175.71,.145,.176)
    for i in range(17):
        y=164.71+i*.636
        g.rod(TRIM,(784.11,y,.18),(785.97,y+.45,.18),.024,4)
    b('743f34',800,984,163.2,166.18,.082,.16)
    b(FRAME,784,791.04,177.22,178.07,.101,.139)
    for i in range(23):
        x = 784+i*.31
        b(TRIM,x,x+.12,177.19,178.1,.126,.174)
    # Ground floor glazing, vented middle sashes, stone kick plates and piers.
    for x,X in ((784,813),(830,867),(879,894),(935.2,939.5),(983,987.6),(998.4,1013)):
        b('sandbrick',x,X,162.25,WALL,-.35,18.2)
    for x,X in ((894,935.2),(939.5,983)):
        b('stone',x,X,162.25,163.29,-.35,3.06)
        b('777a76',x,X,162.25,163.55,14.34,18.2)
        _grid(g,x,X,162.86,(3.07,6.3,9.1,14.32),8,SMOKE,'metal:2b4040')
        pitch = (X-x)/8
        for i in (2,6):
            a = x+i*pitch+.14
            q = a+pitch-.28
            g.face('glass:4a6462',(a,164.22,6.54),(q,164.22,6.54),(q,163.08,9),(a,163.08,9))
            b(FRAME,a,q,164.13,164.35,6.39,6.6)
            for u in (a,q):
                g.rod(FRAME,(u,164.22,6.54),(u,163.08,9),.106,4)
    b(JOINT,867,879,162.25,163,0,18.2)
    for i in range(21):
        b(TRIM,867.15,878.85,162.98,163.1,.14+.69*i,.68+.69*i)
    for x,X,n in ((813,830,4),(987.6,998.4,2)):
        west = x==813
        a,q,Y = (811,832,167.2) if west else (986.4,1002,169.2)
        b('stone',a,q,162.3,Y,-.22,2)
        b('64534a',x,X,163.27,Y-.49,2,2.065)
        if not west:
            for i in range(3):
                y=Y+i*1.19
                b('stone',a,q,y,y+1.19,-.1,1.52-i*.49)
            for u in (x-.7,X+.7):
                g.drum(RAIL,u,Y,2,6.4,.125,7)
                g.drum(RAIL,u,Y+3.44,0,4.46,.125,7)
                g.rod(RAIL,(u,Y,6.4),(u,Y+3.44,4.46),.13,7)
        _grid(g,x,X,162.94,(2.07,12.52,14.47),n,('glass:28393b','glass:364649'),TRIM)
        b('sandbrick',x,X,162.25,WALL,14.48,18.2)
        for i in range(n):
            u = x+(X-x)*(i+(1 if not i%2 else 0))/n+(.43 if i%2 else -.43)
            g.rod(RAIL,(u,163.51,5.82),(u,163.51,8.34),.1,6)
            for h in (5.82,8.34):
                g.rod(RAIL,(u,163.13,h),(u,163.51,h),.093,6)
        b(FRAME,X+.67,X+2.21,163.2,163.35,8.85,10.91)
        _panel(g,'c4bfb4',X+.81,X+2.07,163.39,9.25,10.27)
        # Entrance canopies occupy the same clearance as the walking shell.
        l,r,d = (784,807,170.49) if west else (984,1021.4,175.95)
        b('858582',l,r,163.13,d,15.45,17.94)
        if west:
            b(PANEL,r,848,163.13,169.12,15.45,18.19)
        else:
            b(PANEL,r-.47,r+.08,163.11,d+.16,15.68,18.13)
        for j in range(1,round((d-163)*2)):
            y=163+j*.5
            b('6e6c69',l,r,y,y+.033,15.39,15.45)
        b(PANEL,l-.08,r+.08,d-.38,d+.15,15.69,18.13)
        b(TRIM,l-.14,r+.14,163.07,d+.42,18.13,18.4)
        for i in range(1,round((r-l)/6)):
            u = l+(r-l)*i/round((r-l)/6)
            _panel(g,JOINT,u,u+.066,d+.2,15.7,18.1)
    # Low return rail at the east entrance.
    _rail(g,974.5,986.5,166.51,.03,4.38,1.55)
    g.rod(RAIL,(986.5,166.51,4.41),(986.5,164.45,6.28),.12)
    g.drum(RAIL,986.5,164.45,2,6.28,.113)
    g.drum('metal:9f8966',784.43,163.66,0,15.45,.26)
    g.drum('a34339',784.43,163.66,0,3,.33)


def _screen(g, x, X, z, light=False):
    # Projecting glazed bays interrupt each run of railings. Open hopper
    # windows tilt towards the pitch, with a visible underside in 011 and 013.
    panes = SKY if light else SMOKE
    top = z+14
    _grid(g,x,X,168.94,(z+.06,z+5.2,z+7.72,top-.09),3 if X-x<22 else 6,panes,DARK)
    for u in (x,X):
        g.face(panes[1],(u,WALL,z),(u,168.94,z),(u,168.94,top),(u,WALL,top))
        for h in (z+.08,z+5.2,z+7.72,top-.1):
            g.box(DARK,u-.15,u+.15,WALL,169,h-.12,h+.12)
    if light:
        return
    for i in range(3):
        a = x+(X-x)*i/3
        b = x+(X-x)*(i+1)/3
        g.face(SKY[i],(a,170.29,z+5.4),(b,170.29,z+5.4),(b,169.1,z+7.74),(a,169.1,z+7.74))
    for i in range(4):
        u = x+(X-x)*i/3
        g.rod(DARK,(u,170.29,z+5.4),(u,169.1,z+7.74),.113,4)
    g.box(DARK,x,X,170.17,170.42,z+5.25,z+5.48)


def _balconies(g):
    b = g.box
    # Folded aluminium fascia, switching ends at successive storeys.
    for level,z in enumerate((*FLOORS,71.4)):
        x,X,d = ((784,1005,EDGE),(809,1005,EDGE),(809,1005,EDGE),(784,1014,170.2))[level]
        b('92918c',x,X,162.39,d-.16,z-2.8,z-.16)
        b(PANEL,x,X,d-.17,d,z-2.8,z)
        b('dfdbd0',x,X,162.38,d-.16,z-.19,z)
        b(TRIM,x,X,d,d+.076,z-.16,z)
        for i in range(1,round((X-x)/6)):
            u = x+(X-x)*i/round((X-x)/6)
            _panel(g,'8e8f8b',u,u+.055,d+.037,z-2.78,z-.18)
    for k,(z,start,end,bay) in enumerate(zip(FLOORS,(848,814,832),(1001,1005,1001),(6,8,4))):
        left = 818.9+17.44*bay-8.5
        right = left+17
        _screen(g,left,right,z)
        for a,q in ((start,left),(right,end)):
            _rail(g,a+.09,q-.09,168.67,z)
        # The brick returns define the full reveal behind each sliding pair.
        last = 808.9
        for i in range(11):
            c = 818.9+17.44*i
            x,X = max(c-5,start+.82),c+5
            if i==bay or X<start:
                continue
            b('sandbrick',last,x,162.3,WALL,z,z+14)
            b('sandbrick',x,X,162.3,WALL,z+10.73,z+14)
            b('sandbrick',x,X,162.3,WALL,z,z+.56)
            _grid(g,x,X,162.59,(z+.56,z+10.73),2,(SMOKE[i%4],SMOKE[(i+k)%4]),'metal:4c514d')
            b('d0cbbc',x-.2,X+.2,162.56,163.48,z+.26,z+.56)
            b(FRAME,x-.15,X+.15,162.62,163.25,z+10.72,z+10.95)
            if i%2 and i<10 and i+1!=bay:
                u = c+8.72
                g.drum('metal:c5b396',u,163.48,z,z+14,.194,7)
                for h in (z+1,z+11):
                    g.drum(TRIM,u,163.48,h,h+.22,.245,7)
            last = X
        b('sandbrick',last,1005,162.3,WALL,z,z+14)
        if k!=1:
            _screen(g,809,845 if k==0 else 829,z,True)
            b(FRAME if not k else PANEL,start-3,start,163.19,EDGE,z,z+14)
        else:
            b('sandbrick',1001,1005,163.17,167.2,z,z+14)
        u = 814 if k==1 else 1001
        side = 1 if k==1 else -1
        b(PANEL,min(u,u-4*side),max(u,u-4*side),163.18,EDGE,z,z+14)
        for h in (z+4.67,z+9.33):
            _panel(g,'888983',min(u,u-4*side),max(u,u-4*side),EDGE+.046,h,h+.065)
        # Radiused inside corners on the continuous metal ribbon.
        for h,d in ((z,1),(z+14,-1)):
            for j in range(7):
                def fillet(t):
                    return u+side*2.67*(1-cos(t)),h+d*2.67*(1-sin(t))
                x,a = fillet(j*pi/14)
                X,A = fillet((j+1)*pi/14)
                g.face(PANEL,(x,EDGE,a),(X,EDGE,A),(X,EDGE,h),(x,EDGE,h))
                g.face(PANEL,(x,EDGE-.62,a),(x,EDGE,a),(X,EDGE,A),(X,EDGE-.62,A))
    # West stair curtain wall, framed on three sides, and the east stair slot.
    b(PANEL,784,789,162.3,164.78,18.2,71.4)
    for h in (18.2,67.2):
        b(PANEL,789,810,162.31,164.78,h,h+4.2)
    _grid(g,789,809,164.37,(22.4,29,35,37.8,44,51.8,54.6,61,67.2),3,SKY)
    b(FRAME,808.8,809.18,162.31,169.12,22.4,67.2)
    b(PANEL,810,826,163.18,169.24,49.97,54.61)
    g.sign('sign-dorm2.png',(811.4,169.36,50.08),(824.1,169.36,50.08),
           (824.1,169.36,54.34),(811.4,169.36,54.34))
    for z in FLOORS:
        b('c6d0ca',1005,1012,162.22,165.12,z-2.8,z)
        _grid(g,1005,1012,165.08,(z,z+6.96,z+12.1,z+14),2,SKY)
    b(FRAME,1005,1005.22,162.25,165.12,18.2,69)


def _tower(g):
    # Half-round end of a D-shaped tower. Unwrap the drum in degrees, then
    # clip the regular stone courses and glazing to the same two curved edges.
    cx,cy,r = 1025,163.2,13.5
    b = g.box
    rng = Random(44)
    slate = ('333133','3b3737','353435','393334','343136')
    b('474447',1011.5,1038.5,154.2,cy,-.35,81.2)
    # The legacy collision mesh covers the rectangular back of the tower.
    # Overlapping boxes follow its curved front without blocking the doorway.
    for i in range(10):
        a = i*pi/20
        width = r*cos(a+.04)
        g.obstacles.append([cx-width,cx+width,cy-.04,cy+r*sin(a+pi/20),-1.6,81.2])
    b('518577',1012.18,1037.82,154.78,cy,81.2,81.26)
    for y in (156.53,158.83,161.12):
        b('554f50',1038.5,1038.56,y,y+.048,0,81.2)

    def polar(a,h,R=r):
        return cx+R*cos(radians(a)),cy+R*sin(radians(a)),h

    def edge(h):
        # Two changes of curvature visible against the mullions in 011/012.
        return 76-23*cos((h-13)*pi/49)

    def surface(mat,a,A,z,Z,offset=0):
        g.face(mat,polar(a,z,r+offset),polar(a,Z,r+offset),
               polar(A,Z,r+offset),polar(A,z,r+offset))

    def clip(poly,bottom,top,side):
        def distance(p):
            a,h = p
            return side*(a-bottom-(top-bottom)*(h-z)/(Z-z))
        out = []
        for i,p in enumerate(poly):
            q = poly[i-1]
            d,D = distance(p),distance(q)
            if (d<0)!=(D<0):
                out.append(tuple(u+(v-u)*d/(d-D) for u,v in zip(p,q)))
            if d>=0:
                out.append(p)
        return out

    # Stone courses share the vertical grid with the curtain wall. Mullions
    # remain plumb even as the stone edges sweep across individual panes.
    roof = []
    for j in range(32):
        surface('403c3c',j*5.625,(j+1)*5.625,-1.6,0)
    for row in range(18):
        z,Z = row*81.2/18,(row+1)*81.2/18
        lo,hi = edge(z),edge(Z)
        for j in range(32):
            a,A = j*5.625,(j+1)*5.625
            if row==0:
                roof.append(polar(a,81.26,r-.45))
            rect = [(a,z),(a,Z),(A,Z),(A,z)]
            stone = rng.choice(slate)
            for cut in (clip(rect,lo,hi,1),clip(rect,lo-46,hi-46,-1)):
                if cut:
                    g.face(stone,*(polar(t,h) for t,h in cut))
            pane = clip(clip(rect,lo,hi,-1),lo-46,hi-46,1)
            if pane:
                colors = SKY if row>=5 else SMOKE
                g.face(colors[(j//2+row//3)%4],*(polar(t,h,r-.16) for t,h in pane))
            # Fine joints in the dark cladding and deeper glazing bars.
            if a>=max(lo,hi) or A<=min(lo,hi)-46:
                surface('554f50',a,a+.19,z,Z,.012)
                surface('554f50',a,A,z,z+.046,.015)
            if min(lo,hi)-46<a<max(lo,hi) and j%2==0:
                bar = clip(clip([(a-.39,z),(a-.39,Z),(a+.39,Z),(a+.39,z)],lo,hi,-1),lo-46,hi-46,1)
                if bar:
                    g.face(FRAME,*(polar(t,h,r+.035) for t,h in bar))
        for d in (0,-46):
            p,q = polar(lo+d,z),polar(hi+d,Z)
            g.face('242b2e',p,q,polar(hi+d,Z,r-.17),polar(lo+d,z,r-.17))
            g.rod(FRAME,p,q,.106,5)
        for j in range(8):
            a = lo-46+j*5.75
            surface(FRAME,a,a+5.75,z,z+.207,.033)
    roof.append(polar(180,81.26,r-.45))
    g.face('518577',*roof[::-1])
    for j in range(32):
        a,A = j*5.625,(j+1)*5.625
        surface('metal:5c5a58',a,A,81.12,81.48,.025)
        g.face(TRIM,polar(a,81.48,r+.025),polar(a,81.48,r-.5),
               polar(A,81.48,r-.5),polar(A,81.48,r+.025))
        surface(FRAME,a,A,81.24,81.48,-.5)
    # Clock projects towards the playing field. The exposed brass chapter
    # ring, index batons and stand-offs cast separate shadows on the cladding.
    angle = radians(127.5)
    u,v = cos(angle),sin(angle)
    def dial(t,R,d=1):
        a = tau*t/60
        return cx+u*(r+d)+v*R*sin(a),cy+v*(r+d)-u*R*sin(a),75.78+R*cos(a)
    gold = 'metal:dbc58d'
    g.rod('29292a',dial(0,0,.18),dial(0,0,.51),4.71,48)
    for i in range(60):
        g.rod(gold,dial(i,5.12),dial(i+1,5.12),.115,5)
        if i%5:
            g.rod(TRIM,dial(i,4.51),dial(i,4.78),.055,4)
        else:
            g.rod(gold,dial(i,3.67),dial(i,5.16),.194,6)
            g.rod(TRIM,dial(i,4.77,-.99),dial(i,4.77),.097,5)
    for i,R,d,w in ((50,2.84,1.27,.217),(10,3.96,1.53,.144)):
        g.rod('metal:f6ebca',dial(i,-.67,d),dial(i,R,d),w,6)
    g.rod(gold,dial(0,0,.47),dial(0,0,1.76),.383,12)
    # Narrow planting bed ends before the foot of the east entrance.
    b('stone',1004,1039,176,181.2,-4.25,.67)
    g.obstacles.append([1004,1039,176,181.2,-4.25,.76])
    b('503f33',1004.24,1038.76,176.22,180.94,.67,.76)
    for x in range(1006,1039,3):
        g.shrub(x,178.7,.73,2.53,3.1+.41*cos(x))
        g.drum('stone',x,180.82,-2,.94+.23*sin(x),1.53,6)
    topiary(g,1028.1,178.65,.72,3.56,10.88)


def _link(g):
    """Glazed footbridge between the two dorms, spanning the sloped passage."""
    b = g.box
    b('73787b',768.6,781.94,162.7,189.42,18.26,19.95)
    b('c3bfb5',768.5,782.1,162.6,189.55,19.95,20.52)
    b(PANEL,768.46,782.24,162.8,189.65,34.52,35.72)
    b('777b78',768.78,781.93,163,189.42,35.73,35.84)
    # The link turns east to meet the side of the glazed stair hall.
    b('73787b',768.6,784.2,155,162.7,18.26,19.95)
    b(PANEL,768.46,784.2,154.9,162.8,34.52,35.72)
    b(FRAME,768.89,784.01,155.1,163,19.93,34.56)
    _grid(g,781.8,784.27,163.1,(20.53,26.25,31.2,34.48),1,SKY)
    # Paired beams, bolted connection plates, pier and lamp on the east face.
    g.obstacles.append([768.5,782.1,162.7,189.42,17.55,35.84])
    g.obstacles.append([768.5,784,155,162.7,18.26,35.72])
    for x in (769.16,781.32):
        b(TRIM,x-.12,x+.12,163,189,17.65,19)
        b(TRIM,x-.51,x+.51,163,189,17.55,17.78)
        base = g.height(x,177.05)
        # Top of the concrete plinth aligns with the upper treads.
        plinth=7.3
        b('concrete',x-1.32,x+1.32,175.85,178.25,base-.66,plinth)
        b(TRIM,x-.57,x+.57,176.54,177.56,plinth-.02,17.65)
        g.obstacles.append([x-1.32,x+1.32,175.85,178.25,base-.66,plinth])
        g.obstacles.append([x-.57,x+.57,176.54,177.56,plinth-.02,17.65])
        b(TRIM,x-.63,x+.63,175.79,178.31,17.66,19.68)
        for y in (176.01,178.07):
            for h in (18,18.43,18.86):
                g.rod(FRAME,(x+.62,y,h),(x+.76,y,h),.092,6)
    b('f2ede0',781.87,782.65,176.7,177.41,19.41,20.38)
    b(DARK,782.65,782.76,176.8,177.31,19.53,20.24)
    for x in (768.84,781.91):
        for i in range(7):
            y = 163+i*(26.3/6)
            b(FRAME,x-.19,x+.19,y-.135,y+.135,20.5,34.59)
            if i==6:
                break
            for j,(h,H) in enumerate(((20.51,26.25),(26.25,31.19),(31.19,34.54))):
                g.face(SKY[(i+j)%4],(x,y,h),(x,y,H),(x,y+26.3/6,H),(x,y+26.3/6,h))
            u = y+26.3/12
            b(FRAME,x-.12,x+.12,u-.13,u+.13,26.33,31.1)
            if i in (0,3):
                for d in (.41,3.96):
                    b(TRIM,x-.23,x+.23,y+d-.09,y+d+.09,26.67,30.69)
                b(DARK,x-.29,x+.29,y+.41,y+3.96,30.65,30.96)
        for h in (20.63,26.25,31.2,34.47):
            b(FRAME,x-.17,x+.17,163,189.3,h-.144,h+.144)
    # Open upper landing and a shallow canopy on the south end of the link.
    for x in (769.3,781.27):
        for y in (175.13,188.45):
            b(TRIM,x-.19,x+.19,y-.19,y+.19,35.84,46.7)
        for h in (36.62,37.49,38.41,39.38,40.4):
            g.rod(TRIM,(x,175.13,h),(x,188.45,h),.085,5)
    _rail(g,769.3,781.27,175.13,35.84,4.58,1.86)
    b('metal:646f74',768.58,782.08,174.65,189.49,46.49,47.23)
    b(TRIM,768.46,782.2,174.53,189.63,47.23,47.42)
    # Keep treads level across the sloping approach. Intersect the surveyed
    # bank with equal height contours, which fan out towards the lower side.
    # Every tread remains within a single riser of the collision surface.
    y,Y = 164,176
    rise = .59
    for i in range(13):
        z = i*rise
        def contour(v,h):
            return max(754,784-30*h/g.height(754,v)),v
        rows = list(range(y,Y+1,2))
        a,bottom = g.height(754,y),g.height(754,Y)
        for h in (z,z+rise):
            if bottom<h<a:
                rows.append(y+(Y-y)*(a-h)/(a-bottom))
        rows.sort()
        for v,V in zip(rows,rows[1:]):
            a,A = contour(v,z),contour(V,z)
            c,C = contour(v,z+rise),contour(V,z+rise)
            if a==c and A==C:
                continue
            h = z+rise+.085
            g.face('stone',(*c,h),(*C,h),(*A,h),(*a,h))
            g.face('d5d0c6',(*a,h-rise),(*a,h-.12),(*A,h-.12),(*A,h-rise))
            g.face('f8f6ea',(*a,h-.12),(*a,h),(*A,h),(*A,h-.12))
    for x in (754,760,766,772,778,784):
        z = g.height(x,Y)+.18
        g.drum(TRIM,x,Y,z-.12,z+4.4,.11,6)
    g.rod(TRIM,(754,Y,g.height(754,Y)+4.58),(784,Y,4.58),.143,6)
    for v in (163.19,176):
        def curb(d):
            return [(x,t,g.height(x,v)+d) for x,t in
                    ((752,v),(784,v),(784,v+.8),(752,v+.8))]
        g.solid('concrete',curb(-1.6),curb(1.12))
        g.solid('b3aa9d',curb(1.09),curb(1.39))
    # The higher flight turns back behind the front run of steel steps.
    # Its pitch and intermediate landing are inferred from the two levels.
    _terrace_stair(g)
    # Wall cabinet, twin support legs and stone-edged bed to the left of 016.
    b('b9b7ac',777.3,780.6,182.68,188.13,8.62,14.93)
    b(TRIM,780.59,780.81,182.83,188,8.8,14.74)
    b(FRAME,780.81,780.96,183.21,183.38,11.4,12.78)
    for v in (182.93,187.87):
        b(TRIM,779,779.36,v-.12,v+.12,0,8.66)
    g.obstacles.append([777.3,780.8,182.68,188.13,0,14.93])
    for i in range(6):
        x,v = 784.27,177.82+i*1.62
        h = g.height(x,v)
        g.drum('stone',x,v,h-.22,h+1.75+.54*sin(i*3.7),1.41,6)
        g.drum('stone',x-.33,v+.04,h+.99,h+2.71+.42*cos(i*1.7),1.16,5)
        g.shrub(783.43,v,h-.04,1.58,5.31+.77*sin(2.41*i))
    b('81776c',784,785.83,163.21,164.05,7.57,10.71)
    b(TRIM,785.8,785.92,163.24,164.05,7.67,10.64)
    # Twin curved lamps beside the approach, visible against the bridge.
    x,y = 791.3,185.3
    z = g.height(x,y)
    g.obstacles.append([x-.24,x+.24,y-.24,y+.24,z,z+21.2])
    g.drum(TRIM,x,y,z,z+21.2,.231,8)
    g.drum(FRAME,x,y,z,z+.41,.54,8)
    for s in (-1,1):
        def arm(i):
            a = i*pi/12
            return x,y+s*1.61*(1-cos(a)),z+21.2+1.61*sin(a)
        for i in range(12):
            g.rod(TRIM,arm(i),arm(i+1),.099,5)
        g.drum(FRAME,x,y+s*3.22,z+20.87,z+21.21,.92,12)
        g.drum('f2ebd3',x,y+s*3.22,z+20.73,z+20.87,.81,12)


def _terrace_stair(g):
    def piece(mat,x,X,y,Y,z,Z):
        g.box(mat,x,X,y,Y,z,Z)
        g.obstacles.append([x,X,y,Y,z,Z])
    piece('concrete',749.96,751.96,152,184,0,24.98)
    piece('bcb3a3',749.64,752.05,152,184,24.98,25.38)
    piece(TRIM,752,761.54,180.5,185.26,15.82,16.52)
    piece(TRIM,751.96,756.68,159.2,164,24.75,25.38)
    for x in (752.39,761.22):
        piece(TRIM,x-.18,x+.18,184.55,184.91,-.26,15.86)
    for x,first,last,z,Z in ((756.8,164,180.5,7.13,16.52),(752.03,180.5,164,16.52,25.38)):
        outer = x+4.62
        def level(i):
            return first+(last-first)*i/11,z+(Z-z)*i/11
        for i in range(11):
            v,h = level(i)
            V,H = level(i+1)
            piece('metal:747578',x,outer,min(v,V),max(v,V),H-.3,H)
            if i%2==0:
                g.drum(TRIM,outer,v,h-.18,h+4.36,.119,6)
        for lift in (-.2,1.22,2.24,3.29,4.36):
            g.rod(TRIM,(outer,first,z+lift),(outer,last,Z+lift),.11 if lift>0 else .34,6)
    _rail(g,752.19,761.3,185,16.52,4.36,1.49)


def _east_gable(g):
    # The link frames the east gable of Areum in 013 and 016. The legacy
    # model has a brick wall here. Retain its height and roof silhouette.
    g.group('Areum east gable')
    b=g.box
    b('cec7b9',747,747.35,134,194,25,79.97)
    for z in (30.66,48,65):
        for y in (140,159,178):
            b('metal:687676',747.35,747.58,y,y+12,z,z+11.37)
            for i in range(3):
                v=y+.26+i*3.93
                b('glass:557f82',747.58,747.64,v,v+3.67,z+.31,z+11.05)
            for h in (z+3.64,z+8.57):
                b(FRAME,747.65,747.72,y,y+12,h,h+.16)
            for j in range(15):
                v=y+j*12/14
                b(TRIM,748.17,748.31,v-.055,v+.055,z,z+3.94)
            b(TRIM,748.08,748.34,y-.1,y+12.1,z+3.83,z+4.01)
        b('a79f91',747.35,747.53,134,194,z-.32,z)
    for y,Y,z,Z in ((133,164,80,87.8),(164,195,87.8,80)):
        g.face('dad5c5',(747.42,y,79.91),(747.42,Y,79.91),(747.42,Y,Z),(747.42,y,z))
        g.rod('564536',(749.56,y,z),(749.56,Y,Z),.74,5)
        g.face('ead2a5',(747,y,z),(749.6,y,z-.44),(749.6,Y,Z-.44),(747,Y,Z))
