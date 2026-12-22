"""Photo-matched paths and retaining surfaces, campus grid, +y south."""
from math import cos, sin, radians, hypot, pi
from random import Random

LANE = -28.25


def adjust_height(x, y, h):
    """The service lane under the footbridge continues level past the stair.
    Only its old sloped shoulder is removed, preserving the upper terrace and
    blending back under the shed's east end.
    """
    if 720 <= x < 844 and 530 <= y <= 556:
        a = min(1.0, (844-x)/32)
        return h + a*(LANE-h)
    return h


def build(g, web=False):
    box, rod, drum, face = g.box, g.rod, g.drum, g.face
    rng = Random(614)
    steel, cap, joint = 'metal:8d9390', 'd4cfc1', '625f59'
    brass = 'metal:d49c36'
    def top(c, a, b, z0, z1, w=.11):
        rod(c, (*a, z0), (*b, z1), w, 6)

    def rail(a, b, z0, z1, count, high=4.6):
        x, y = a
        dx, dy, dz = b[0]-x, b[1]-y, z1-z0
        for j in range(count+1):
            f = j/count
            z = z0+dz*f
            drum(steel, x+dx*f, y+dy*f, z-.42, z+high, .126, 6)
        for h in (high, high*.55, high*.16):
            top(steel, a, b, z0+h, z1+h, .139 if h==high else .078)

    def cone(x, y, z):
        drum('443934', x, y, z, z+.13, .81, 9)
        for lo, hi, r, R, mat in [(0,1.13,.77,.26,'b44e31'),(1.13,2.13,.26,.51,'ae442a'),
                                  (2.13,2.5,.51,.58,'efcba0'),(2.5,3.52,.58,.71,'b74a2e')]:
            def circle(h, radius):
                return [(x+radius*cos(i*pi/5), y+radius*sin(i*pi/5), z+h) for i in range(10)]
            g.solid(mat,circle(lo,r),circle(hi,R))

    if web:
        _web_details(g, rail, cone)
        _roads(g, web=True)
        return

    def flight(x, y, width, length, upper, lower, count, direction='s', wings=0, handrail=False):
        # Coordinates follow the collision grid's floor(f * count) / (count - 1).
        dx,dy = {'s':(0,1),'e':(1,0),'w':(-1,0)}[direction]
        def xy(u,v):
            return x + v*dx + u*dy, y + v*dy + u*abs(dx)
        def slab(c,u,U,v,V,z,Z):
            a,b=xy(u,v); A,B=xy(U,V)
            box(c,min(a,A),max(a,A),min(b,B),max(b,B),z,Z)
        for i in range(count):
            # Shift the internal risers half a tread downstream. The 2-unit
            # terrain cells interpolate the same flight more coarsely.
            advance = .86 if count>=13 else .5
            v = length*i/count + (advance if i else 0)
            V = length*(i+1)/count + (advance if i<count-1 else 0)
            z = upper+(lower-upper)*i/(count-1)+.37
            slab('stone',0,width,v,V+.014,z-1.45,z)
            slab(cap,wings,width-wings,V-.16,V+.036,z-.145,z+.027)
            if wings:
                for u in (0,width-wings):
                    slab('concrete',u,u+wings,v+.01,V-.01,z-.15,z+.065)
                slab(joint,width/2-.035,width/2+.035,v,V,z,z+.014)
        if handrail:
            for u in (.34,width-.34):
                rail(xy(u,0),xy(u,length),upper+.31,lower+.31,max(2,int(length/8)))

    g.group('Campus stair flights')
    flight(692,489.6,28,25.3*16/7,-3,-28.3,34,wings=4.15)
    flight(737.83,438.4,22.4,5*16/7,2,-3,7,'w')
    flight(976,526.4,12.8,26*16/7,-16,-42,35,'e',handrail=True)
    flight(526,550,26,10.3*16/7,-18,-28.3,14,handrail=True)
    flight(320+20.4*16/7,1072,22.4,20.4*16/7,-58.6,-79,27,'w',handrail=True)
    box('walk',526,552,534,550,-18,-17.93)
    box('walk',600,692,506,534,-5.1,-4.93)
    box('walk',692,720,460.8,489.6,-3.16,-2.91)

    g.group('Bridge terrace and retaining faces')
    # The model already contains the bridge and primary west cheek.
    box('concrete',691.82,692.13,505,536,-28.35,-5)
    box('concrete',600,692,535.9,536.15,-28.4,-5)
    box(cap,691.3,692.35,505,536,-5.04,-4.56)
    box(cap,600,692.35,535.2,536.32,-5.04,-4.56)
    for x in range(600,693,7):
        box(joint,x,x+.048,536.15,536.19,-28.05,-5.1)
    for y in range(505,536,6):
        box(joint,692.12,692.16,y,y+.043,-24,-5.1)
    rail((691.8,505),(691.8,535.85),-4.55,-4.55,5)
    rail((673.25,535.8),(691.8,535.8),-4.55,-4.55,3)
    rail((600.4,535.8),(656.9,535.8),-4.55,-4.55,9)
    # East cheek returns along the north side of the road. The high end of
    # the wall and its change of pitch are visible at the left of photo 33.
    box('concrete',719.09,721.1,509,530,-28.4,-10.52)
    box(cap,718.99,721.28,509,530.1,-10.53,-10.1)
    rail((720.5,510),(720.5,529.7),-10.1,-10.1,3)
    for y in range(510,530,6):
        box(joint,719.06,719.1,y,y+.05,-22,-10.4)
    for x0,x1,h0,h1 in [(720,724,-10.5,-10.5),(724,752,-10.5,-18.35),
                        (752,782,-18.35,-18.35),(782,805,-18.35,-17.7)]:
        # Slightly higher cap at the far end beside the utility shed.
        def wall(a,b,A,B,z,Z):
            return [(a,527.84,A+z),(b,527.84,B+z),(b,530.06+Z,B+z),(a,530.06+Z,A+z)]
        g.solid('concrete',wall(x0,x1,-28.4,-28.4,0,0),wall(x0,x1,h0,h1,0,0))
        g.solid(cap,wall(x0,x1,h0,h1,0,.085),wall(x0,x1,h0,h1,.36,.085))
        for x in range(x0,x1,6):
            h=h0+(h1-h0)*(x-x0)/(x1-x0)
            box('746b60',x,x+.057,530.06,530.089,-28.26,h)
            for z in (-25.7,-21.5,-17.3,-13.1):
                if z<h-.6:
                    rod('766e61',(x+.82,530.04,z),(x+.82,530.089,z),.071,6)
        for z in (-24.2,-19.4):
            box(joint,x0,x1,530.064,530.099,z,z+.053)

    g.group('Lane paving and drainage')
    box('asphalt',569,692,536.28,559,-28.47,-28.184)
    box('asphalt',655,691.98,559,578,-28.47,-28.184)
    box('asphalt',691.98,720,547.44,578,-28.43,-28.181)
    box('asphalt',720,810,530,556,-28.43,-28.178)
    box('asphalt',720,810,555.98,560,-28.4,-28.174)
    box('asphalt',552,580,555,638,-28.4,-28.135)
    box('stone',548,551.82,573.65,595,-28.4,-28.13)
    box('stone',552,554.9,559,638,-28.45,-28.09)
    box('494b46',720,805,530.13,531.4,-28.22,-28.141)
    for y in (530.14,530.57,531.01,531.37):
        box('metal:b5b4ab',720,805,y,y+.07,-28.15,-28.096)
    for k in range(337):
        x=720+k*.252
        face('metal:8f9088',(x,530.16,-28.108),(x+.085,530.16,-28.108),
             (x+.085,531.41,-28.108),(x,531.41,-28.108))
    box('f5f1de',720,804,531.72,532.17,-28.18,-28.141)
    for x,y in [(690,551),(731,540)]:
        drum('434741',x,y,-28.23,-28.14,1.43,18)
        drum('666963',x,y,-28.14,-28.119,1.27,18)
        for i in range(-3,4):
            box('474842',x-.8,x+.8,y+.24*i,y+.24*i+.087,-28.119,-28.104)
    # Yellow pipe runs over a darker conduit. Offset brackets and collars
    # break up the silhouette in the close, nearly axial photograph 18.
    sections=[(721.4,530.54,-28.2),(721.4,530.54,-18.7),(754,530.54,-18.7),
              (754,530.54,-20.97),(793,530.54,-20.97),(793,530.54,-23.08)]
    for p,q in zip(sections,sections[1:]):
        rod(brass,p,q,.419,20)
    for p in sections[1:-1]:
        rod(brass,(p[0]-.12,p[1],p[2]),(p[0]+.12,p[1],p[2]),.35,12)
    rod('393c38',(721,530.21,-23.62),(798.3,530.21,-23.62),.105)
    for x in (722,730,738,746,753,758,765.85,772,780,788,792):
        z=-18.7 if x<754 else -20.97
        rod('metal:a38a59',(x-.064,530.54,z),(x+.064,530.54,z),.462,16)
        box(steel,x-.065,x+.065,530.05,530.46,z-.103,z+.104)
        box(steel,x-.061,x+.061,530.09,530.34,-23.81,-23.43)
    g.group('Summer ivy')
    cone(778,531.9,-28.11)
    cone(782,531.83,-28.11)
    g.group('Cone and planters')
    cone(720.6,532.61,-28.11)
    for x,y in ((724.4,533.4),(693,541.6)):
        drum('282c26',x,y,-28.21,-25.94,1.6,16)
        drum('48473d',x,y,-26.11,-25.7,1.73,16)
        g.shrub(x,y,-25.71,2.1,7.92)

    g.group('Service lane shed')
    # Blue steel ridge and pale sliding doors at the end of the lane.
    box('d1cdb6',804,815,535,551,-28.3,-13.3)
    face('e0decb',(804,535,-13.3),(804,551,-13.3),(804,543,-10.7))
    for y in (534.3,551.7):
        face('405d7c',(803.53,y,-13.25),(815.48,y,-13.25),(815.48,543,-10.58),(803.53,543,-10.58))
        rod('31557e',(803.55,y,-13.25),(803.55,543,-10.58),.29,6)
    box('716f5c',803.87,804.05,538,548,-28.13,-16.2)
    for y in (538,543):
        box('cecab6',803.79,803.87,y+.06,y+4.94,-27.91,-16.69)
        box('d9d9cf',803.72,803.79,y+.07,y+4.93,-21.7,-21.54)
    box('e9e8db',802.92,804.15,537.61,548.39,-16.32,-15.65)
    box('bfc1ad',804,815,529,535,-28.32,-18.66)
    box('concrete',812,814,521,554,-28.2,-9.7)
    rail((812.15,521),(812.15,554),-9.7,-9.7,24)
    box('b3b4a9',795.7,813,526.9,534.2,-28.2,-17.26)
    for x in (804.4,807,810,812.6):
        box('737363',x,x+.05,534.15,534.24,-27.4,-17.26)

    g.group('Round planter and stone coping')
    # North drum of the main hall (shared with main_rear.py).
    def ring(angle, r, z):
        a=radians(angle)
        return 756+r*cos(a),567.7+r*sin(a),z
    for j in range(36):
        a=178+j*3.45
        b=a+3.45
        for c,R,r,z in [('grass',19.3,15.85,-26.14),(cap,20.7,19.3,-25.82),
                        ('eee9db',21.88,21.44,-28.117)]:
            face(c,ring(a,r,z),ring(a,R,z),ring(b,R,z),ring(b,r,z))
        for c,r,z,Z in [('brick',20.48,-28.3,-26.29),(cap,20.7,-26.29,-25.82),
                        ('bdb6a2',19.3,-26.15,-25.82)]:
            face(c,ring(a,r,z),ring(b,r,z),ring(b,r,Z),ring(a,r,Z))
    box('brick',769.75,790.83,548.15,555.86,-27.96,-12.7)
    box('bfb7a8',769.6,791.05,548.05,556,-12.71,-12.23)

    g.group('Cherry terrace')
    # Planting strip, stepped above the wall. The trees on the south edge
    # of the athletic field sit higher than the pedestrian lane.
    for a,b,h0,h1 in [(722,748,-10.5,-17.3),(748,784,-17.3,-17.36),(784,804,-17.36,-16.71)]:
        face('grass',(a,528.5,h0),(b,528.5,h1),(b,520,-10.31),(a,520,-10.31))
    for x in range(723,800,3):
        z=max(-17,-10.9-(x-723)*.256)
        g.shrub(x,526+rng.uniform(-.8,.8),z,3.1,rng.uniform(4.6,7.3))
    for x,y,r,h in [(741,515,12,27),(762,515,14,27),(783,517,13,23)]:
        g.tree(x,y,g.height(x,y)-.42,r,h)
    for x,y,z in [(726,523,-13),(711,484,-3.1),(992,493,0)]:
        drum('metal:747770',x,y,z,z+1.84,.53,9)
        drum(steel,x,y,z+1.8,z+24,.225,9)
        for d in (-1,1):
            rod(steel,(x,y,z+23.15),(x,y+d*3.34,z+24),.14)
            box('484942',x-.46,x+.46,y+d*3.39-.93,y+d*3.39+.93,z+23.85,z+24.31)
            box('light:fff8dd',x-.38,x+.38,y+d*3.39-.87,y+d*3.39+.87,z+23.73,z+23.85)
    # Chain link fence above the embankment and steps.
    rail((738,508),(810,508),-1.26,-1.26,10,6.5)
    for i in range(24):
        x=738+i*3
        rod('metal:868177',(x,508,-.6),(x+3,508,4.92),.042,4)
        rod('metal:868177',(x+3,508,-.6),(x,508,4.92),.042,4)

    g.group('Summer ivy')
    for deg in (190,205,220,235):
        for h in (-3.5,2.83):
            face('light:fff0ae',ring(deg-3,16.65,h),ring(deg+3,16.65,h),
                 ring(deg+3,16.65,h+5.84),ring(deg-3,16.65,h+5.84))
    for i in range(5900):
        a=rng.uniform(175,280)
        z=rng.uniform(-25,54.9)
        if a<239 and z < -15+5*sin(11*radians(a))+2.2*cos(19*radians(a)):
            continue
        if any(abs(a-w)<4.9 for w in (190,205,220,235,251,265)) and abs((z+24.5)%17-8.5)<4.6:
            continue
        r=rng.uniform(16.18,16.98)
        w=rng.uniform(1.3,3.35)
        clr=rng.choice(('647731','425823','627324','455821','6f8137','5c7628'))
        face(clr,ring(a-w,r,z-.18),ring(a,r+.25,z+.8),ring(a+w,r,z+.16),ring(a+w*.24,r-.05,z-.78))

    g.group('Flag court and lower yard')
    box('stone',738.15,780.25,440.1,487.32,1.76,2.095)
    box('concrete',743,777,487.3,491.4,1.9,2.56)
    box('stone',744,776,487.5,491.32,2.56,2.8)
    for x in (749,760,771):
        drum(steel,x,489.34,2.8,3.9,.73,10)
        drum(steel,x,489.34,3.9,35,.222,9)
        drum('metal:c2a056',x,489.34,35,35.71,.38,9)
        rod('e8e8df',(x+.35,489.34,4),(x+.35,489.34,34.93),.043,4)
    box('stone',685.4,725.9,441.1,460.65,-3.18,-2.89)
    for i in range(9):
        for j in range(3):
            x=685.7+i*4.4
            y=441.7+j*4.6
            if (i+j)%2 == 0:
                face('8b8f8c',(x,y,-2.874),(x+4.39,y,-2.874),(x+4.39,y+4.58,-2.874),(x,y+4.58,-2.874))
    for x,y in [(722,465),(746,496),(774,497)]:
        g.shrub(x,y,g.height(x,y),2.9,4.2)

    _roads(g)


def _web_details(g, rail, cone):
    """Accessories for the native siteMesh/rearMesh and rearCourt retaining wall."""
    box, rod, drum, face = g.box, g.rod, g.drum, g.face
    steel, cap = 'metal:8d9390', 'd4cfc1'
    g.group('Stair rails and terrace lamps')
    # The game already draws the steps and the slopes on both sides.
    # Anchor the rails to the two edges of each native flight, including landings.
    for x, X, z, Z, y, width in ((976,1000,-16,-29,526,14),
            (1000,1006,-29,-29,526,14),(1006,1032,-29,-42,526,14),
            (320,340,-79,-68.75,1072,22),(340,346,-68.75,-68.75,1072,22),
            (346,366,-68.75,-58.5,1072,22)):
        for v in (.6,width-.6):
            rail((x,y+v),(X,y+v),z,Z,max(1,round((X-x)/7)))
    for x in (526.6,549.4):
        rail((x,550),(x,574),-18,-28.25,4)
    for x,y in ((734,518),(711,484),(992,493)):
        z=g.height(x,y)-.24
        drum('metal:747770',x,y,z,z+1.84,.53,9)
        drum(steel,x,y,z+1.8,z+24,.225,9)
        for d in (-1,1):
            rod(steel,(x,y,z+23.15),(x,y+d*3.34,z+24),.14)
            box('484942',x-.46,x+.46,y+d*3.39-.93,y+d*3.39+.93,z+23.85,z+24.31)
            box('light:fff8dd',x-.38,x+.38,y+d*3.39-.87,y+d*3.39+.87,z+23.73,z+23.85)

    # rearCourt() supplies the ochre pipe, clips and top coping. The wall in
    # siteMesh runs down y=537, leaving the lane at -28.25 from y=538 south.
    g.group('Service lane hardware')
    for x in range(725,799,8):
        box(steel,x-.1,x+.1,537.04,537.38,-22.16,-21.84)
        box(steel,x-.16,x+.16,537.03,537.13,-22.43,-21.57)
    box('494b46',720,800,538.02,538.6,-28.29,-28.197)
    for y in (538.03,538.56):
        box('metal:b5b4ab',720,800,y,y+.065,-28.2,-28.15)
    for k in range(260):
        x=720+k*.307
        face('metal:8f9088',(x,538.09,-28.163),(x+.096,538.09,-28.163),
             (x+.096,538.57,-28.163),(x,538.57,-28.163))
    for x in (781,785):
        cone(x,539.2,g.height(x,539.2))
    for x,y in ((724.4,539.95),(693,547.6)):
        z=g.height(x,y)-.16
        drum('282c26',x,y,z,z+2.27,1.6,16)
        drum('48473d',x,y,z+2.1,z+2.51,1.73,16)
        g.shrub(x,y,z+2.42,2.1,7.92)

    g.group('Round planter and stone coping')
    def ring(angle, r, z):
        a=radians(angle)
        return 756+r*cos(a),567.7+r*sin(a),z
    for j in range(36):
        a=178+j*3.45
        b=a+3.45
        for c,R,r,z in [('grass',19.3,15.85,-25.82),(cap,20.7,19.3,-25.5)]:
            face(c,ring(a,r,z),ring(a,R,z),ring(b,R,z),ring(b,r,z))
        for c,r,z,Z in [('brick',20.48,-28.3,-25.97),(cap,20.7,-25.97,-25.5),
                        ('bdb6a2',19.3,-25.83,-25.5)]:
            face(c,ring(a,r,z),ring(b,r,z),ring(b,r,Z),ring(a,r,Z))

    g.group('Cherry terrace')
    from site_season import bare
    from site_vehicles import car
    for x,y,r,h in ((737,515,13,31),(759,515,14,28),(783,517,13,23)):
        bare(g,x,y,h,r)
    # Keep the access lane beside the blue gable clear.
    car(g,754,542.9,1.571,'e0e5e4',False)
    car(g,779,543,1.571,'aaafb0',False)
    for x in range(741,800,6):
        g.shrub(x,523,g.height(x,523)-.29,2.75,3.5)
    from site_landing import juniper
    from random import Random
    rng,sprays=Random(24),Random(42)
    for x,y,h in ((716,519,6.4),(717,522,4.6),(719,525,4.8),(721,530,5.53),(720,533,7.39),(722,534,7.28)):
        juniper(g,x,y,g.height(x,y)-.23,h,('202f1d','264021','325327','3d5c28','617030'),rng,sprays)
    rail((720,520),(720,535),g.height(720,520),g.height(720,535),4)
    for y in range(511,518):
        z=g.height(723,y)
        box('stone',722,730,y,y+1,z-.81,z+.24)
    rail((738,508),(810,508),g.height(738,508),g.height(810,508),10,6.5)
    for i in range(24):
        x=738+i*3
        z=g.height(x,508)
        rod('metal:868177',(x,508,z+.66),(x+3,508,z+6.17),.042,4)
        rod('metal:868177',(x+3,508,z+.66),(x,508,z+6.17),.042,4)

    g.group('Flag court')
    box('concrete',743,777,487.3,491.4,1.9,2.56)
    box('stone',744,776,487.5,491.32,2.56,2.8)
    for x in (749,760,771):
        drum(steel,x,489.34,2.8,3.9,.73,10)
        drum(steel,x,489.34,3.9,35,.222,9)
        drum('metal:c2a056',x,489.34,35,35.71,.38,9)
        rod('e8e8df',(x+.35,489.34,4),(x+.35,489.34,34.93),.043,4)
    for x,y in ((722,465),(746,496),(774,497)):
        g.shrub(x,y,g.height(x,y),2.9,4.2)


def _roads(g, web=False):
    face = g.face
    # Interpolate along the existing survey axes and across the road width.
    # The curb drops at intersections and at the foot of the east stair.
    g.group('East service road and west footpath')
    def roadway(axis,half,motor):
        pts=[((x-4)*16,(y-4)*16) for x,y in axis]
        tangents=[]
        for a,b in zip(pts,pts[1:]):
            dx,dy=b[0]-a[0],b[1]-a[1]
            d=hypot(dx,dy)
            tangents.append((dx/d,dy/d))
        offset=[]
        for i in range(len(pts)):
            u,v=tangents[max(0,i-1)]
            a,b=tangents[min(i,len(tangents)-1)]
            f=1/(1+u*a+v*b)
            offset.append((-(v+b)*f,(u+a)*f))
        for i,((x,y),(X,Y)) in enumerate(zip(pts,pts[1:])):
            chunks=max(1,round(hypot(X-x,Y-y)/3.2))
            def point(f,scale,z):
                u,v=offset[i]
                U,V=offset[i+1]
                px=x+(X-x)*f+(u+(U-u)*f)*scale
                py=y+(Y-y)*f+(v+(V-v)*f)*scale
                return px,py,g.height(px,py)+z
            for j in range(chunks):
                a,b=j/chunks,(j+1)/chunks
                def strip(mat,lo,hi,h):
                    face(mat,point(a,lo,h),point(b,lo,h),point(b,hi,h),point(a,hi,h))
                for sign in (-1,1):
                    strip('asphalt' if motor else 'walk',0,sign*half,.11)
                    # The west kerb ends at the flare into Changjo's car park.
                    if web and motor and sign<0 and point(a,0,0)[1]<=365:
                        continue
                    if motor:
                        strip('ebe8da',sign*(half-1.73),sign*(half-1.18),.159)
                        strip('797975',sign*(half-1),sign*half,.154)
                    lo,hi=sign*half,sign*(half+.86)
                    _,mid,_=point((a+b)/2,lo,0)
                    high=.19 if (motor and (619<mid<672 or 515<mid<550 or mid<318)) else .69
                    strip('concrete',lo,hi,high)
                    for lateral in (lo,hi):
                        face('a09887',point(a,lateral,-.25),point(a,lateral,high),
                             point(b,lateral,high),point(b,lateral,-.25))
                    if high>.2:
                        face('888375',point(a,lo,high+.01),point(a,hi,high+.01),
                             point(a+.025,hi,high+.01),point(a+.025,lo,high+.01))
    if web:
        # The road follows the regraded east bank. The last bend stops at the
        # native stairs, and the western walk is painted directly on the ground.
        axis=[(992,646),(1012,610),(1032,556),(1046,526),(1072,474),
              (1098,416),(1130,368),(1132,302)]
        roadway([(x/16+4,y/16+4) for x,y in axis],15.5,True)
        return
    roadway([(63.35,47.32),(64.4,46.6),(66.7,44.6),(67.7,42.5),(68.4,40.2),
             (69.3,38.4),(70.3,36.5),(71.3,33.6),(72.4,31.2),(73.6,29.2),
             (74.6,27),(75,24.8),(74.7,23)],17.6,True)
    roadway([(38.2,49),(36.5,50.6),(34,51.8),(31,52.5),(28,52.9),
             (26.2,53.6),(25.6,56),(25.6,62.5),(26,64)],9.6,False)
