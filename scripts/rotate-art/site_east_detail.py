"""Details of the athletic terrace, in the same survey coordinates as site_east."""
from math import cos, pi, sin, sqrt

import bpy


def lettering(g):
    """Raised lettering on the two exposed faces of Changjo Hall.

    Only the glyph outlines are baked. No font lookup, photo or external texture
    is needed in the viewer. Both elevations share the same source outlines.
    """
    font = bpy.data.fonts.load('/System/Library/Fonts/AppleSDGothicNeo.ttc')
    curve = bpy.data.curves.new('Changjo signs', 'FONT')
    curve.font = font
    curve.resolution_u = 2
    obj = bpy.data.objects.new(curve.name, curve)
    bpy.context.scene.collection.objects.link(obj)
    try:
        for i, text in enumerate(('창', '조', '관', 'Fine Arts and Sports Building')):
            english = i == 3
            curve.body = text
            curve.offset = .005 if english else .015
            curve.extrude = 0 if english else .032
            bpy.context.view_layer.update()
            mesh = obj.to_mesh()
            coords = [tuple(v.co) for v in mesh.vertices]
            xs, ys, _ = zip(*coords)
            cx, cy = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2
            scale = (14.6/(max(xs)-min(xs))) if english else (2.37/(max(ys)-min(ys)))
            for front in (False, True):
                if front:
                    col = 'f2f2ed' if english else 'metal:554e46'
                else:
                    col = '3d4147' if english else 'metal:c09347'

                def vertex(x, y, depth):
                    u, v = (x-cx)*scale, (y-cy)*scale
                    if front:
                        # Read top to bottom beside the three large bronze letters.
                        X = 1123.64+v if english else 1126.74+1.14*u
                        Z = 31.1-u if english else 36.55-5.45*i+1.15*v
                        return X, south_face(X)+.25+depth*scale, Z
                    Y = 206.2+u if english else 201.34+4.86*i+u
                    return 1088.48-depth*scale, Y, (2.14 if english else 4.61)+v

                pts = [vertex(*v) for v in coords]
                for poly in mesh.polygons:
                    g.face(col, *(pts[j] for j in poly.vertices))
            obj.to_mesh_clear()
    finally:
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.curves.remove(curve)
        bpy.data.fonts.remove(font)


def south_face(x):
    return 47.5 + sqrt(204.5**2 - (x-1156)**2)


def south_wall(g):
    """Curved precast panels, exposed joints, guardrail and inset window bays."""
    B = g.box
    joint, rail, frame = '8c8477', 'metal:91999b', 'metal:2b4141'
    y = south_face
    # Three panel courses per storey. The four centre panels stop at each reveal.
    for i in range(32):
        x = 1096+3.75*i
        X = x+3.75
        # The old voxel hull ends at y=243. Cover the extra curved apron with
        # one narrow collision box per panel (max deviation < 13 cm).
        g.obstacles.append([x,X,243,y((x+X)/2),-13,43.94])

        def surface(mat, a, b, h, H, d):
            g.face(mat, (a,y(a)+d,h), (b,y(b)+d,h), (b,y(b)+d,H), (a,y(a)+d,H))

        surface('888273',x,X,-13,-11.5,.11)
        # The stone end stops short of the west corner. The brick return has
        # two white string courses and its own lower parapet below the rail.
        if i < 7:
            surface('sandbrick',x,X,-11.5,38.12,0)
            for z in (5.4,22):
                surface('e4e2d5',x,X,z,z+.77,.13)
            surface('b4afa3',x,X,38.12,43.86,0)
            surface('concrete',x,X,38.12,41.43,.18)
        else:
            surface(joint,x,X,-11.5,43.86,0)
        for j in range(10 if i>=7 else 0):
            h = -11.5 + j*5.52
            if 14 <= i < 18 and j in (0,1,3,4,6,7):
                continue
            color = ('c8c2b5','cdc7bb','c9c3b7','c6c0b3')[(i*3+j*7+i*j)%4]
            surface(color,x+.046,X-.046,h+.067,h+5.5,.06)
            surface('e4e1d6',x+.046,X-.046,h+.067,h+.125,.076)
        surface('f0ede8',x,X,43.59,43.96,.26)
        g.face('roof',(x,242.01,42),(X,242.01,42),(X,y(X),42),(x,y(x),42))
        g.face('e5e1d3',(x,y(x)-1,43.94),(X,y(X)-1,43.94),
               (X,y(X)+.26,43.94),(x,y(x)+.26,43.94))
        surface('e5e1d3',x,X,42,43.94,-1)
        # The narrow uprights read as a continuous railing from the approach.
        for j in range(4):
            u = x+3.75*j/4
            w = .078 if not j else .043
            surface(rail,u-w,u+w,43.9,48.46,-.42)
        g.rod(rail,(x,y(x)-.42,48.44),(X,y(X)-.42,48.44),.116,5)

    # The corner drainpipe marks the break between brick and precast.
    g.drum('metal:595450',1121.81,y(1121.81)+.29,-12.6,41.47,.34,8)
    for z in (-10,2,15,28,40):
        g.drum(rail,1121.81,y(1121.81)+.29,z,z+.29,.4,8)
    for x in (1095.91,1216.09):
        g.drum('metal:716c61',x,243.16,-12.86,43.82,.28,7)
    for storey in range(3):
        h = -11.5 + 16.56*storey
        H = h + 11.04
        # Stone sill, thin projecting lintel, dark returns.
        B('93897d',1148.32,1163.68,251.61,252.55,h-.11,h+.33)
        B('80796e',1148.28,1163.72,251.61,252.68,H-.4,H+.06)
        B(frame,1148.5,1163.5,251.68,252.13,h+.29,H-.34)
        sill = h+(4.36 if storey else .3)
        if storey:
            B('b7be9c',1148.77,1163.23,252.1,252.26,h+.34,sill)
            for row in range(4):
                for col in range(16):
                    x = 1148.85 + .9*col
                    z = h+.4 + row*.97
                    tint = ('81a28d','8eaa93','759982')[(col+row*3)%3]
                    g.face('glass:'+tint,(x,252.3,z),(x+.806,252.3,z),
                           (x+.806,252.3,z+.88),(x,252.3,z+.88))
        B(frame,1148.5,1163.5,252.13,252.35,sill,sill+.27)
        mid = (H+sill)/2
        for i in range(4):
            a = 1148.72+3.67*i
            for j,(z,Z) in enumerate(((sill+.24,mid-.15),(mid+.15,H-.6))):
                tint = ('385654','65827e')[(storey>0)*j]
                B('glass:'+tint,a,a+3.48,252.11,252.19,z,Z)
            B(frame,a-.25,a,252.13,252.4,sill,H-.4)
        B(frame,1163.18,1163.5,252.13,252.4,sill,H-.4)
        B(frame,1148.6,1163.4,252.2,252.4,mid-.15,mid+.15)
        if not storey:
            for i in range(27):
                x = 1148.86+i*.55
                B(rail,x-.041,x+.041,252.46,252.55,sill,H-.4)
            for z in (h+.54,h+4.4,H-.55):
                B(rail,1148.54,1163.46,252.43,252.61,z,z+.13)


def topiary(g,x,y,z,r,h):
    """Tapered evergreens trimmed into rounded cones at both entrances."""
    g.drum('645142',x,y,z,z+.18*h,r*.084,6)
    prev = []
    palette = ('294327','324823','42582e','495e2e','53672f')
    for j,(elevation,radius) in enumerate(((.09,.52),(.17,.96),(.39,1),(.75,.61),(.97,.25),(1,.065))):
        ring = []
        for i in range(11):
            a = 2*pi*i/11+j*.17
            w = r*radius*(1+.083*sin(i*17+x+j))
            ring.append((x+w*cos(a),y+w*sin(a),z+h*(elevation+.017*sin(i*11+y+j))))
        if prev:
            for i in range(11):
                g.face(palette[min(4,j-1+(i%3==0))],prev[i-1],ring[i-1],ring[i],prev[i])
        prev = ring
    g.face(palette[-1],*prev[::-1])


def range_frame(g, x, y, width, length, h, steel):
    """Corner towers, intermediate piers and long lattice girders.

    The north/south trusses are set below the top of the side trusses. Four
    suspended catenaries carry the throw net above the horizontal girder.
    """
    brace = 'metal:3e7738'
    top, low = 49.5, 39.8

    def lace(p, q, width, axis):
        # Flat straps between the tubular chords. These have no visible end
        # caps. Offset both ends in the plane of the brace.
        a,b,c = p
        A,B,C = q
        d = ((A-a)**2+(B-b)**2+(C-c)**2)**.5
        dx = width*(C-c)/d if axis == 0 else 0
        dy = width*(C-c)/d if axis == 1 else 0
        dz = -width*(A-a+B-b)/d
        g.face(brace,(a+dx,b+dy,c+dz),(A+dx,B+dy,C+dz),
               (A-dx,B-dy,C-dz),(a-dx,b-dy,c-dz))

    def tower(a,b,high):
        r = 1.55
        g.box('concrete',a-2,a+2,b-2,b+2,h-.4,h+.44)
        corners = [(a-r,b-r),(a+r,b-r),(a+r,b+r),(a-r,b+r)]
        for u,v in corners:
            g.drum(steel,u,v,h+.39,high+.28,.295,7)
            g.drum(brace,u,v,h+.42,h+.86,.42,6)
        count = round((high-h)/4.7)
        for i in range(count):
            z = h+.84+(high-h-.84)*i/count
            Z = h+.84+(high-h-.84)*(i+1)/count
            for j in range(4):
                p,q = corners[j-1],corners[j]
                if i%2: p,q = q,p
                lace((*p,z),(*q,Z),.138,1-j%2)
                lace((*p,Z),(*q,Z),.097,1-j%2)
        g.rod(steel,(*corners[0],high),(*corners[2],high),.14,5)

    def girder(a,b,A,B,Z):
        axis = int(a==A)
        def point(f,z):
            return a+(A-a)*f,b+(B-b)*f,z
        for z in (Z,Z-4.52):
            g.rod(steel,point(0,z),point(1,z),.265,6)
        for i in range(6):
            z,H = (Z,Z-4.52) if i%2 else (Z-4.52,Z)
            g.rod(brace,point(i/6,z),point((i+1)/6,H),.121,4)
            if i and not i%2:
                g.rod(brace,point(i/6,H),point(i/6,z),.098,4)

    for b in (y,y+length):
        for i in range(5):
            a = x+i*width/4
            tower(a,b,top if i in (0,4) else low)
            if i:
                girder(a-width/4,b,a,b,low)
    for a in (x,x+width):
        for j in range(5):
            b = y+j*length/5
            if j:
                tower(a,b,top)
            girder(a,b,a,b+length/5,top)

    # Net faces are inset from the chords and dip towards the centre. The
    # continuous cable mesh carries the fine, transparent, repeating material.
    def upper(u,v):
        return top-9.7*(4*u*(1-u))-2.35*sin(pi*v)**2-1.08*sin(4*pi*u)**2-1.1*sin(5*pi*v)**2

    def point(u,v):
        return (x+1.92+u*(width-3.84),y+1.92+v*(length-3.84),upper(u,v))

    cord = 'metal:294a36'
    for i in range(16):
        for j in range(20):
            a,b = point(i/16,j/20),point((i+1)/16,j/20)
            c,d = point((i+1)/16,(j+1)/20),point(i/16,(j+1)/20)
            g.face('net',a,b,c,d,uv=[(p[0]*3,p[1]*3) for p in (a,b,c,d)])
            if i%4==0:g.rod(cord,a,d,.074,4)
            if j%4==0:g.rod(cord,a,b,.074,4)
    for edge in range(4):
        count = 16 if edge<2 else 20
        def wall(u):
            return point(u,edge) if edge<2 else point(edge-2,u)
        for j in range(count):
            a,b = wall(j/count),wall((j+1)/count)
            g.rod(cord,a,b,.105,4)
            if j%4==0:
                g.rod(cord,(*a[:2],h),a,.092,4)
                g.rod(cord,(*a[:2],h),wall((j+4)/count),.063,4)
            for k in range(2):
                # Coarse outer catch net and a finer, offset inner safety net.
                dx = (1 if edge==2 else -1) if edge>=2 else 0
                dy = (1 if edge==0 else -1) if edge<2 else 0
                size = (4.7,8.9)[k]
                points = [(p[0]+dx*.32*k,p[1]+dy*.32*k,z)
                          for p,z in ((a,h),(b,h),(b,b[2]),(a,a[2]))]
                g.face('net',*points,uv=[((u+v)*size,(z-h)*size) for u,v,z in points])
            # Heavier green cords keep a readable grid when camera mipmaps
            # reduce the cell texture to fractional coverage.
            for i in range(5):
                u = (j+i/5)/count
                p,q = wall(u),wall(u+.005/count)
                g.face('137145',(*p[:2],h),(*q[:2],h),q,p)
            for i in range(27):
                z = h+(a[2]-h)*i/27
                Z = h+(b[2]-h)*i/27
                g.face('188350',(*a[:2],z),(*b[:2],Z),(*b[:2],Z+.024),(*a[:2],z+.024))

    # Lower west catch curtain next to the access walk. In these few metres
    # the safety twine is seen close up, between the two UV-mapped nets.
    sx=x+2.06
    for i in range(315):
        b=170.2+i*.124
        g.face('28b467',(sx,b,h),(sx,b+.009,h),(sx,b+.009,15),(sx,b,15))
    for i in range(225):
        c=h+.124*i
        g.face('26bd76',(sx,170.2,c),(sx,209.25,c),(sx,209.25,c+.009),(sx,170.2,c+.009))
    g.drum('metal:7fba45',1221.52,191.73,h,top,.26,8)
    g.rod(brace,(1221.52,191.73,top),(x,183.62,top),.14,6)
    g.rod(cord,(sx,193,h),(sx,183.7,2.4),.033,5)
    # Above the club house the high side curtain continues to a braced
    # corner beside Changjo. The lower edge clears the ridge of the roof.
    a,b=x+1.8,245.1
    tower(a,b,top)
    g.obstacles.append([a-2,a+2,b-2,b+2,h,top])
    girder(a,b,a,y+length,top)
    g.face('net',(a,b,h),(x,y+length,h),(x,y+length,top),(a,b,top),
           uv=[(0,0),(128,0),(128,240),(0,240)])
    for i in range(12):
        def span(j):
            f=j/12
            return a+f*(x+width-a),b+f*(y+length-b),top-13.7*4*f*(1-f)
        p,q=span(i),span(i+1)
        g.rod(cord,p,q,.109,5)
        pts=[(*p[:2],13.1),(*q[:2],13.1),q,p]
        g.face('net',*pts,uv=[(u*4.7,z*4.7) for u,v,z in pts])
        for j in range(12):
            t=(j+1)/13
            c=13.1+(p[2]-13.1)*t
            C=13.1+(q[2]-13.1)*t
            g.face('33814d',(*p[:2],c),(*q[:2],C),(*q[:2],C+.055),(*p[:2],c+.055))
        if i%2==0:g.rod(cord,(*p[:2],13.1),p,.079,4)
        g.rod(steel,(*p[:2],13.1),(*q[:2],13.1),.142,6)

    # Concentric target on the far net. Face the white bays, not the road.
    tx,ty,tz = x+width*.255,y+2.45,27.4
    for r,colour in ((5.1,'c99b38'),(4.27,'20754a'),(3.2,'d9aa43'),(2.32,'176441'),(1.13,'dbb357')):
        ring = [(tx+r*cos(i*pi/12),ty-.02*r,tz+r*sin(i*pi/12)) for i in range(24)]
        g.face(colour,*ring)


def driving_bays(g,h):
    """Short practice stalls facing north from the brick clubhouse."""
    B = g.box
    tube = 'metal:d4d6c9'
    g.group('Green Club • practice bays')
    # A shallow fascia and white purlins give the canopy a readable underside.
    for y in (202,206,210):
        z=.38+(y-198.2)*1.98/14.7
        B(tube,1232.8,1313.8,y-.11,y+.11,z-.29,z)
    B('turf',1228.6,1232.8,197.3,213.22,h-.07,h+.11)
    # Hose, feeder, bleached wind screen and coiled return cable at the end bay.
    for i in range(3):
        for j in range(16):
            def pt(u):
                t=pi*u/8
                return (1230.67+(1.4-.14*i)*cos(t),203.8+1.22*sin(t),h+.2+.118*i)
            g.rod('dca933',pt(j),pt(j+1),.069,4)
    B('dadfd7',1228.72,1230.65,199.38,200.36,h+.12,h+2.24)
    for x in (1229.17,1230.12):
        g.rod('67665c',(x,200,h+2.24),(x+4.35,200,.48),.05,4)
    B('light:e7e7d9',1236.98,1245,212.75,213.25,-9.36,-1.48)
    for x in (1237.2,1243.6):
        B('b1b3a7',x,x+.12,212.57,212.77,-9.36,-1.48)
    for i in range(5):
        x=1236.6+16.1*i
        # The inverted U frame of each tee feeder sits just above the mat.
        g.drum(tube,x,204,h+.32,h+3.91,.1,6)
        g.rod(tube,(x,204,h+3.9),(x+2.25,204,h+3.9),.079,5)
        B('ededdf',x-.5,x+.25,203.7,204.23,h+2.86,h+4.08)
    g.face('3b5949',(1232.8,212.9,2.36),(1313.8,212.9,2.36),
            (1313.8,198.2,.38),(1232.8,198.2,.38))
    g.rod(tube,(1232.8,198.3,.37),(1313.8,198.3,.37),.18,6)
    for i in range(5):
        x=1235.2+16.1*i
        B('light:ededdb',x,x+8.95,202.04,202.66,.44,.54)
        B('light:ededdb',x,x+8.95,209.99,210.62,1.53,1.64)
    B('turf',1232.8,1313.8,197.3,213.22,h-.07,h+.11)
    for i in range(6):
        x = 1233+16.1*i
        g.drum(tube,x,198.3,h+.1,.4,.16,6)
        g.drum(tube,x,212.6,h+.1,2.35,.16,6)
        g.rod(tube,(x,198.3,.35),(x,212.68,2.34),.19,6)
        g.rod(tube,(x,198.3,-2.38),(x,201.7,.84),.131,5)
        if i:
            B('1c6042',x-.12,x+.12,198.9,212.49,h+.14,-8.81)
        else:
            # The outside bay has an open, netted end. The ball bin and
            # dispenser are visible through it from the west service walk.
            g.face('net',(x,198.39,h+.12),(x,212.62,h+.12),
                   (x,212.62,-8.81),(x,198.39,-8.81),uv=[(0,0),(64,0),(64,17),(0,17)])
        g.rod(tube,(x,198.4,-8.81),(x,212.6,-8.81),.078,5)
        g.face('net',(x,198.39,-8.81),(x,212.62,-8.81),(x,212.62,2.31),(x,198.39,.4),
               uv=[(0,0),(64,0),(64,50),(0,41)])
        if i==5:continue
        B('154c36',x+2.15,x+13.91,199.36,210.89,h+.1,h+.29)
        B('31764a',x+3.1,x+12.71,199.82,210.3,h+.27,h+.31)
        B('f5f6e7',x+.36,x+3.96,212.14,213.23,-8.1,-2.46)
        B('35524b',x+4.53,x+11.88,211.31,213.23,-9.21,-8.68)
        # Shallow open crates with a visible layer of golf balls.
        B('e89916',x+.61,x+3.95,202,204.76,h+.12,h+2.24)
        B('fbc349',x+.54,x+4,201.95,204.81,h+1.96,h+2.22)
        for u in range(6):
            a=x+.85+.51*u
            B('a4701d',a,a+.31,201.96,202.01,h+.51,h+1.72)
        B('775819',x+.83,x+3.73,202.24,204.55,h+2.23,h+2.27)
        for j in range(4):
            for k in range(3):
                a,b,z = x+1.17+.71*j,202.61+.77*k,h+2.31
                q = ((a-.31,b,z),(a,b+.31,z),(a+.31,b,z),(a,b-.31,z))
                for m in range(4):
                    g.face('fffef0',q[m-1],q[m],(a,b,z+.33))


def approach(g):
    """Retaining wall, grates and low planting beside the uphill drive."""
    g.group('Changjo • uphill approach')
    # Points and miter normals follow the north end of site_paths._roads.
    path = ((1046,526,.9005,.4351), (1072,474,.9039,.4283),
            (1098,416,.8784,.4852), (1130,368,.9909,.3165), (1132,302,.9995,.0303))
    for (x,y,n,m),(X,Y,N,M) in zip(path,path[1:]):
        count=round(((x-X)**2+(y-Y)**2)**.5/4)
        def p(j,w,z):
            f=j/count
            a=x+f*(X-x)+w*(n+f*(N-n))
            b=y+f*(Y-y)+w*(m+f*(M-m))
            return a,b,g.height(a,b)+z
        for j in range(count):
            height=min(4.3,max(.42,(p(j,-17,0)[1]-352)*.07))
            a,b,z=p(j,18.7,0)
            g.shrub(a,b,z,2.99,3.26)
            if p(j,-17,0)[1]<360:continue
            # Short joints follow the grade along the wall independently of
            # the raised earth bank on its outer face.
            for a,b,z,Z,mat in ((-17.6,-16.42,-.2,height,'concrete'),
                               (-17.8,-16.26,height-.16,height+.18,'aea28c')):
                def band(t):
                    return [p(j,a,t),p(j,b,t),p(j+1,b,t),p(j+1,a,t)]
                g.solid(mat,band(z),band(Z))
            lo,hi=p(j,-16.4,0),p(j+1,-16.4,0)
            g.obstacles.append([min(lo[0],hi[0])-1.11,max(lo[0],hi[0]),
                                min(lo[1],hi[1])-.4,max(lo[1],hi[1]),
                                min(lo[2],hi[2])-.2,max(lo[2],hi[2])+height])
            g.face('776c5c',p(j,-16.4,0),p(j+.021,-16.4,0),
                   p(j+.021,-16.4,height),p(j,-16.4,height))
            for side in (-1,1):
                for a,b,mat in ((14.6,15.41,'393d3a'),(14.1,14.47,'e4dfd7')):
                    g.face(mat,p(j,side*a,.24),p(j,side*b,.24),
                           p(j+1,side*b,.24),p(j+1,side*a,.24))
                for i in range(4):
                    k=j+i*.25
                    g.face('7a7b72',p(k,side*14.6,.25),p(k,side*15.4,.25),
                           p(k+.033,side*15.4,.25),p(k+.033,side*14.6,.25))
            a,b,z=p(j,-20.4,0)
            if b>368:g.shrub(a,b,z,4.24,height+min(3.25,(b-368)*.12))
    # Blue parking sign beyond the right kerb.
    x,y=1152,348
    z=g.height(x,y)
    g.drum('metal:888a80',x,y,z,z+10.24,.16,6)
    g.box('f0ecdc',x-2,x+2,y,y+.28,z+6.38,z+10.61)
    g.box('244877',x-1.87,x+1.87,y+.27,y+.32,z+6.57,z+10.44)
    for a,b,c,d in ((-.75,-.36,7.04,9.91),(-.66,.81,9.51,9.91),
                    (.45,.86,8.46,9.72),(-.72,.77,8.29,8.69)):
        g.box('f7f5e8',x+a,x+b,y+.32,y+.36,z+c,z+d)


def entry_pine(g,x,y):
    """Single bent pine over the curve of the clubhouse forecourt."""
    bark='4e4033'
    z=g.height(x,y)
    trunk=[(x,y,z),(x+.32,y+1.1,z+7),(x-1.44,y+.6,z+14),
           (x-2.7,y-3.3,z+20),(x-2.4,y-2.5,z+27)]
    for i in range(4):
        g.rod(bark,trunk[i],trunk[i+1],.88-i*.136,7)
    for i in range(10):
        a=i*2.4
        r=(14-i*.94) if i<9 else .8
        u,v,w=x+r*cos(a),y+r*sin(a),z+19+1.32*i
        elbow=(x+.72*r*cos(a),y+.75*r*sin(a),w-4.6)
        g.rod(bark,trunk[2+i//4],elbow,.28,6)
        g.rod(bark,elbow,(u,v,w),.19,5)
        for j in range(3):
            f=a+2*pi*j/3
            xx,yy=u+3.42*cos(f),v+3.57*sin(f)
            g.rod(bark,(u,v,w),(xx,yy,w+1),.11,4)
            def ring(s,t):
                return [(xx+4.93*s*cos(k*pi/4),yy+4.41*s*sin(k*pi/4),w+t+.46*sin(k+u))
                        for k in range(8)]
            low,mid,cap=ring(.52,-.49),ring(1,1.05),ring(.54,3.51)
            for k in range(8):
                g.face('20372b',low[k-1],low[k],mid[k],mid[k-1])
                g.face('2c4933',mid[k-1],mid[k],cap[k],cap[k-1])
            g.face('38553a',*cap)
            g.face('1f3325',*low[::-1])
