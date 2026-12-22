"""West campus. Match the existing floor and entry elevations, in survey grid units."""

from math import ceil, hypot

import site_west_yard

STUDY = (607.2, 252, -5)
LIBRARY = (444, 596.2, -28.3)
DINING = (488, 388, -18)
AREUM = (620, 128, 25)
ALLOY = 'metal:9fa7a7'
SILVER = 'metal:c1c3be'
SASH = 'e4e0d3'
CREAM = 'ecd8a4'
SHADE = 'c9b586'
PINK = 'd6a197'
GLASS = ('glass:435256', 'glass:384448', 'glass:5c6968', 'glass:777e74')


def build(g):
    _study(g)
    _library(g)
    _dining(g)
    _areum(g)
    site_west_yard.build(g)


class _Wall:
    """A facade in building coordinates. u runs east or south, d points out."""
    def __init__(self, g, origin, side, line):
        self.g, self.side = g, side
        x, y, self.z = origin
        self.vertical = side in 'EW'
        self.x, self.y = (x + line, y) if self.vertical else (x, y + line)
        self.sign = 1 if side in 'ES' else -1

    def point(self, u, z, d):
        if self.vertical:
            return self.x + self.sign*d, self.y + u, self.z + z
        return self.x + u, self.y + self.sign*d, self.z + z

    def bounds(self, a, b, z, Z, d, D):
        x, y, h = self.point(a, z, d)
        X, Y, H = self.point(b, Z, D)
        return [min(x,X), max(x,X), min(y,Y), max(y,Y), h, H]

    def box(self, mat, a, b, z, Z, d, D, solid=False):
        bounds = self.bounds(a,b,z,Z,d,D)
        self.g.box(mat, *bounds)
        if solid:
            self.g.obstacles.append(bounds)

    def polygon(self, mat, *points):
        if self.side in 'EN':
            points = reversed(points)
        self.g.face(mat, *(self.point(*p) for p in points))

    def panel(self, mat, a, b, z, Z, d):
        self.polygon(mat, (a,z,d), (b,z,d), (b,Z,d), (a,Z,d))

    def trim(self, mat, a, b, z, Z, d, D):
        # Three exposed sides of a sash or moulding, omitting buried end caps.
        self.panel(mat, a, b, z, Z, D)
        if b-a < Z-z:
            self.polygon(mat, (a,z,d), (a,z,D), (a,Z,D), (a,Z,d))
            self.polygon(mat, (b,z,d), (b,Z,d), (b,Z,D), (b,z,D))
        else:
            self.polygon(mat, (a,z,d), (b,z,d), (b,z,D), (a,z,D))
            self.polygon(mat, (a,Z,d), (a,Z,D), (b,Z,D), (b,Z,d))


def _window(w, a, b, z, Z, d, count=4, frame=SASH, palette=GLASS, transom=.69):
    """Set the glass behind the sash, with alternating sliding leaves."""
    w.panel('2e3434', a, b, z, Z, d)
    step = (b-a)/count
    for j in range(count):
        left = a + j*step
        w.panel(palette[(int(a+z)+j//2) % len(palette)], left+.1, left+step-.1,
                z+.13, Z-.13, d+.045+.055*(j%2))
    for j in range(count+1):
        u = a + j*step
        w.trim(frame, u-.115, u+.115, z, Z, d, d+.22+.045*(j%2))
    for h in (z,Z):
        w.trim(frame, a-.115, b+.115, h-.13, h+.13, d, d+.3)
    if transom:
        h = z + (Z-z)*transom
        w.trim(frame, a, b, h-.145, h+.145, d, d+.32)


def _rail(g, a, b, height, pitch=1.2):
    """Open pickets under a continuous handrail, including sloped runs."""
    dx, dy, dz = (q-p for p,q in zip(a,b))
    count = ceil(hypot(dx,dy)/pitch)
    for i in range(count+1):
        t = i/count
        x,y,z = a[0]+t*dx, a[1]+t*dy, a[2]+t*dz
        r = .093 if i%5==0 else .059
        g.box(ALLOY, x-r,x+r, y-r,y+r, z-.1,z+height)
    g.rod(SILVER, (a[0],a[1],a[2]+height), (b[0],b[1],b[2]+height), .121, 6)


def _study(g):
    # The hip roof, entrance portico, bridge and foundation are separate native
    # detail meshes. Only the stepped wall volume and balcony boxes are replaced.
    g.group('Study Hall')
    core = _Wall(g, STUDY, 'S', 0)
    east = _Wall(g, STUDY, 'E', 80)
    west = _Wall(g, STUDY, 'W', 4)
    south = _Wall(g, STUDY, 'S', 253)
    for end, width, z, Z in ((253,85,0,13), (236,80,13,30), (216,80,30,46.5)):
        # Include the window reveals in the collision envelope. The ground
        # floor steps out at the south end only, leaving the east arcade open.
        # The southern projecting bay starts east of the recessed walkway.
        stop = min(end,236)
        core.box(CREAM, 4.4,79.6, z,Z, 4.4,stop-.4)
        g.obstacles.append(core.bounds(4,80,z,Z,4,stop))
        if width > 80:
            core.box(CREAM, 21.5,width-.4, z,Z-.1, 235.6,end-.4)
            g.obstacles.append(core.bounds(21,85,z,Z,236,end))

    def row(w, start, end, n, floor, ceiling, front=False, door=False):
        pitch = (end-start)/n
        for i in range(n):
            a, b = start+pitch*i, start+pitch*(i+1)
            mat = CREAM
            if front and floor==13 and a>=185:
                mat = PINK
            elif front and floor==30 and 130<a<180:
                mat = '696658'
            # Recesses run between the projecting stucco piers.
            w.box(mat, a,a+1.62, floor,ceiling, -.54,.51, solid=front and floor==0)
            lo = floor+(6.05 if front and floor==0 else 5.05 if floor==0 else 4.2)
            hi = ceiling-(1.52 if front and floor==0 else 2.44)
            if door and a<58<b:
                lo = .25
            w.box(mat, a+1.62,b, floor,lo, -.55,0)
            w.box(mat, a+1.62,b, hi,ceiling, -.55,0)
            _window(w,a+1.62,b,lo,hi,-.34,4 if front or door else 3,
                    transom=.67 if front or door else 0)
            if front and floor==0 and a>=150:
                # Slatted shades and the lintel recess under the balcony.
                w.trim('c7b595',a+1.62,b,hi+.17,hi+.37,-.32,.17)
                for pane in range(4):
                    left=a+1.62+(b-a-1.62)*pane/4
                    if (i+pane)%4==0:
                        for slat in range(10):
                            h=lo+.23+slat*.32
                            w.panel('97988c',left+.15,left+(b-a-1.62)/4-.16,h,h+.25,-.19)
            if front:
                w.trim('e3d7b8',a+1.6,b,lo-.17,lo+.02,-.29,.14)
                w.box(mat, a+.06,a+1.56, ceiling-2.32,ceiling, .41,4.8, solid=floor==0)
        if not front or end != 158:
            w.box(CREAM, end,end+.92, floor,ceiling, -.54,.52)

    for floor, ceiling, length in ((0,13,236),(13,30,236),(30,46.42,216)):
        # The southern classroom windows have a tighter rhythm than the
        # main entrance bays to the north, especially visible from 019.
        row(east,4,158,8,floor,ceiling,True)
        row(east,158,length-1,5 if length==236 else 4,floor,ceiling,True)
        row(west, 4, length-1, 13 if length==236 else 12, floor,ceiling)
        row(_Wall(g, STUDY,'N',4), 4,79,4, floor,ceiling)
        row(_Wall(g, STUDY,'S',length), 4,79,4, floor,ceiling,door=floor==0)
    row(_Wall(g, STUDY,'W',21),236,252,1,0,13)
    row(_Wall(g, STUDY,'E',85),236,252,1,0,13)
    row(south,21,84,4,0,13,door=True)
    core.box('roof',4,85,13,13.41,236,253)
    core.box('roof',4,80,30,30.46,216,236)
    core.box('e4dfce',4,80,30.4,33.92,235.14,236)
    core.box('e4dfce',4,4.9,30.4,33.92,216,235.2)
    _rail(g,core.point(4.45,33.92,216),core.point(4.45,33.92,235.55),2.44)
    _rail(g,core.point(4.45,33.92,235.55),core.point(80,33.92,235.55),2.44,1.65)
    _balconies(g,east)


def _balconies(g,w):
    # 019–020. The blue-grey entrance gable interrupts the lower parapet.
    # Upper parapet continues to form the wall around the open south terrace.
    for floor, runs in ((13,((8,88),(108,236))), (30,((8,236),))):
        for a,b in runs:
            w.box(SHADE,a,b,floor-1.48,floor,-.1,5.04,solid=True)
            w.box('e3cb93',a,b,floor-1.5,floor-.49,4.75,5.22)
            w.box(CREAM,a,b,floor-.49,floor+6.72,4.08,5.38,solid=True)
            w.box('e9debd',a,b,floor+6.72,floor+7,4.03,5.44)
            # Native railing provides the continuous top tube to y=212.
            w.trim(ALLOY,a,b,floor+7.45,floor+7.58,4.45,4.63)
            for i in range(a+1,min(b,212)):
                if (i-a)%4:
                    w.trim(SILVER,i-.052,i+.052,floor+6.97,floor+8.72,4.44,4.56)
            if b>212:
                _rail(g,w.point(212,floor+7,4.5),w.point(b,floor+7,4.5),1.76,.97)
            for u in (a,b-1):
                w.box(CREAM,u,u+1,floor, floor+6.74,0,4.15,solid=True)
        w.box(CREAM,8,9.1,floor,floor+15.8,4.1,5.1)
    # 020. The ground rises into the soffit at the north end of the lower
    # passage. Close the utility wall here, before standing headroom runs out.
    end = _Wall(g, STUDY, 'S', 183)
    end.box('concrete',80,85.21,0,11.52,-1.75,0,solid=True)
    end.box('metal:606b60',80.24,84.87,4.52,10.84,.01,.09)
    for x in (80.24,82.51,84.76):
        end.trim('metal:474d43',x,x+.11,4.52,10.84,.09,.22)
    # A diagonal boundary in the pink plaster, on the outer wall itself.
    w.polygon(PINK,(194,19.72,5.43),(218,12.51,5.43),(236,12.51,5.43),(236,19.72,5.43))
    # The downpipes at the outer corners are part of exterior.ts. Secondary
    # drains follow the classroom piers behind the cantilevered slabs.
    for u in (42.85,119.85,173.75,204.55):
        g.rod('metal:b19f79', w.point(u,.32,.97), w.point(u,46.27,.97), .215, 7)
        g.obstacles.append(w.bounds(u-.215,u+.215,.32,46.27,.755,1.185))
        for z in (3.8,10.4,22.2,39.7):
            w.box(ALLOY,u-.34,u+.34,z,z+.16,.4,1.24)
    # Exposed yellow stack below the south classrooms, with metal collars.
    u=204.9
    g.rod('d3bd86',w.point(u,.42,1.41),w.point(u,46,1.41),.29,8)
    g.obstacles.append(w.bounds(u-.29,u+.29,.42,46,1.12,1.7))
    for h in (7.93,10.76,23.61,34.27,43.34):
        g.rod('metal:a8a18b',w.point(u,h,1.41),w.point(u,h+.19,1.41),.365,8)
    # Ceramic end tiles turn down over the broad soffit.
    w.box('e5d5a9',.76,219.24,46.08,46.49,-1,8.38)
    w.box('393f46',.76,219.24,46.91,47.22,7.4,8.46)
    for i in range(147):
        y = 1.2+i*1.485
        w.polygon('535760',(y-.47,47.06,8.49),(y-.32,47.47,8.49),
                  (y+.32,47.47,8.49),(y+.47,47.06,8.49))
        w.polygon('616368',(y-.32,47.47,8.49),(y-.32,48.03,6.14),
                  (y+.32,48.03,6.14),(y+.32,47.47,8.49))


def _library(g):
    g.group('Library')
    north = _Wall(g, LIBRARY, 'N', 4)
    east = _Wall(g, LIBRARY, 'E', 92)
    metal = 'metal:acb3b7'
    dark = 'metal:384247'
    panes = ('glass:44545d','glass:51646c','glass:697579')
    # 026. Two stacks of deep windows puncture the skewed brick end wall.
    # Make the sloping junction in the actual face geometry. Keep brick UVs
    # continuous from one storey to the next.
    north.box(metal,4,28,0,49,.02,1.1)
    north.box(metal,71,78,0,49,.02,1.1)
    north.box(metal,4,78,49,56,.02,1.1)
    for i in range(1,14):
        h = 4.05*i
        north.panel('747c7d',4,28 if h<49 else 78,h,h+.052,1.14)
        if h<49:
            north.panel('747c7d',71,78,h,h+.052,1.14)
    for x in range(10,77,7):
        north.panel('747c7d',x,x+.048,0 if x<28 or x>71 else 49,56,1.15)
    north.polygon('rose',(6,0,1.3),(28,0,1.3),(28,49,1.3),(23,49,1.3))
    for a,b in ((28,32),(39.4,57.6),(66.4,71)):
        north.trim('rose',a,b,0,49,.13,1.3)
    for a,b in ((32,39.4),(57.6,66.4)):
        for z,Z in ((0,5.8),(14.8,22.85),(31.85,40)):
            north.box('rose',a,b,z,Z,.12,1.3)
            _window(north,a,b,Z,Z+9,.17,2,dark,panes,0)
            north.box('847e75',a-.1,b+.1,Z-.22,Z+.03,.19,1.39)
    # Guard pipe at bumper height and black/yellow hazard tape.
    for j in range(18):
        x = 6.4+j*3.54
        g.rod('393435' if j%2 else 'd7a452',north.point(x,1.74,2.21),
              north.point(x+3.54,1.74,2.21),.19,6)
    for x in (6.4,20.56,34.72,48.88,63.04,70.12):
        g.rod('393435',north.point(x,.03,2.21),north.point(x,1.74,2.21),.18,6)

    # Retain the historical six-bay spacing and native entrance at y=65..78.
    pitch = 109/6
    for j in range(7):
        u = 26+j*pitch
        east.box(metal,max(26,u-1.46),min(135,u+1.46),0,54,.01,1.39)
        for h in range(4,54,4):
            east.panel('717779',max(26,u-1.46),min(135,u+1.46),h,h+.074,1.43)
    for j in range(6):
        a,b = 27.46+j*pitch,24.54+(j+1)*pitch
        for k,(z,Z) in enumerate(((.1,7.3),(14.9,23.4),(31.4,40.3),(47.65,54))):
            if j==2 and k==0:
                continue
            brick = k==0 or (k==2 if j in (2,3) else k in (1,3))
            depth = .87 if brick else 1.31
            east.box('rose' if brick else metal,a,b,z,Z,0,depth)
            if not brick:
                east.panel('747b7e',a,b,z+3.56,z+3.62,1.36)
        for z,Z in ((7.3,14.9),(23.4,31.4),(40.3,47.65)):
            if j==2 and z==7.3:
                continue
            _window(east,a,b,z,Z,.15,3,dark,panes,0)
            east.box(ALLOY,a-.08,b+.08,z-.36,z+.04,.15,1.16)
    for a,b in ((27.46+2*pitch,64.9),(78.1,24.54+3*pitch)):
        east.box(metal,a,b,0,14.9,.01,1.31)
    east.box(metal,26,135,53.89,56.15,.03,1.54)
    east.box('metal:727d82',26,135,56.12,56.41,-.1,1.66)
    east.box(metal,62.42,80.57,14.81,19.59,.15,3.69)
    east.box(ALLOY,62.36,80.62,19.58,19.87,.11,3.75)
    g.sign('sign-library.png', east.point(80.31,14.99,3.76),east.point(62.68,14.99,3.76),
               east.point(62.68,19.39,3.76),east.point(80.31,19.39,3.76))
    _library_stair(g)


def _library_stair(g):
    # The notch stays open under the first landing. Block the actual flight
    # and supporting walls, leaving the north and east paths unobstructed.
    g.group('LibraryStair')
    w = _Wall(g, LIBRARY, 'E', 0)
    slab = 'd8d4c4'
    w.box('b8bfc0',4.26,25.91,.1,46,78.16,78.65,solid=True)
    w.box(slab,9.48,20.95,.08,45.9,84.65,85.41,solid=True)
    w.box(slab,5,20.97,.08,26.17,85.3,85.71,solid=True)
    w.box('8eb297',9.16,21.12,36.92,45.9,85.39,85.76)
    for lo,hi,left,right,start,end in ((0,10.5,85.71,91.94,20.95,9.54),
                                        (10.5,21,78.67,84.65,9.54,20.95),
                                        (21,29.64,85.71,91.94,20.95,9.54),
                                        (29.64,38,78.67,84.65,9.54,20.95)):
        n = round((hi-lo)/.82)
        dz = (hi-lo)/n
        # The inclined concrete soffit carries individual horizontal treads.
        def bed(offset):
            a,b = sorted(((start,lo+offset),(end,hi+offset)))
            return [w.point(a[0],a[1],left),w.point(a[0],a[1],right),
                    w.point(b[0],b[1],right),w.point(b[0],b[1],left)]
        g.solid(slab,bed(-1.37),bed(0))
        if lo==0:
            g.obstacles.append(w.bounds(end,start,lo-1.37,hi,left,right))
        for i in range(n):
            a,b = (start+(end-start)*t/n for t in (i,i+1))
            h = lo+dz*(i+1)
            w.box(slab,min(a,b),max(a,b),h-dz-.05,h,left+.02,right-.02)
        if start>end:
            w.box(slab,4.26,end,hi-1.18,hi,78.67,91.94,solid=lo==0)
            _rail(g,w.point(4.62,hi,78.92),w.point(4.62,hi,91.58),4.77,.85)
            _rail(g,w.point(4.62,hi,91.58),w.point(end,hi,91.58),4.77,.85)
            _rail(g,w.point(start,lo+.55,91.58),w.point(end,hi,91.58),4.77,.85)
        else:
            w.box(slab,end,25.94,hi-1.18,hi,78.67,91.94)
            _rail(g,w.point(end,hi,91.58),w.point(25.5,hi,91.58),4.77,.85)
    for x in (79.52,90.46):
        for y in (4.65,25.23):
            w.box(ALLOY,y-.14,y+.14,29.11 if y<10 else 37.96,46,x-.14,x+.14)


class _DiningWall(_Wall):
    # Keep the street entrance at -18, while matching the first-floor landing
    # of the study hall at -5. The native shell uses diningZ in data.ts.
    def point(self, u, z, d):
        level = z if z <= 0 else z * 13 / 21 if z < 21 else z - 8
        return super().point(u, level, d)


def _dining(g):
    g.group('Dining Hall')
    east = _DiningWall(g, DINING, 'E', 104)
    south = _DiningWall(g, DINING, 'S', 148)
    trim = 'metal:bcc0c1'
    panes = ('glass:7d9189','glass:93a195','glass:b1bbad','glass:92a99f')

    def boards(w,a,b,z,Z):
        w.box('81594a',a,b,z,Z,.04,.65)
        for i in range(1,ceil((Z-z)/.84)):
            h = z+.84*i
            w.panel('574037',a,b,h,h+.069,.71)

    def dining_window(w,a,b,depth):
        boards(w,a,b,21.58,26.55)
        _window(w,a,b,26.55,35.12,depth,6,'metal:d6d5cf',panes,.76)
        w.box('535955',a,b,35.12,36.16,-.01,depth)
        for i in range(8):
            h = 27.51+i*.68
            for j in range(6 if w is east and a>118 else 1):
                u=a+(b-a)*j/6
                if j in (1,3,5) and i<2:
                    continue
                w.panel('c8c6b5' if j%2 else '98a99d',u+.14,u+(b-a)/6-.14,h,h+.49,depth+.12)
        w.box(trim,a,b,26.35,26.57,.05,.93)
        if w is east and a>87:
            for j in range(1,6):
                u=a+(b-a)*j/6
                w.trim('eee9dc',u-.091,u+.091,26.6,33,depth+.28,depth+.41)
                w.trim('metal:404945',u-.19,u-.092,26.6,33,depth+.25,depth+.35)
            if a<118:
                for j in (0,1,3,4):
                    u=a+(b-a)*j/6
                    w.panel('glass:495c58',u+.13,u+(b-a)/6-.13,26.72,29.9,depth+.132)
                    w.trim('73776d',u,u+(b-a)/6,29.9,29.98,depth+.16,depth+.19)
                for j in (1,3,4):
                    u=a+(b-a)*j/6+.6
                    w.panel('light:f1f1ef',u,u+2.19,33.8,34.17,depth+.15)
                    for k in (0,1,2):
                        p = u+k*.78
                        w.panel('393931',p,p+.47,27.16,27.84,depth+.15)
                        w.panel('bdbca9',p-.02,p+.49,26.93,27.39,depth+.17)
            for j in (0,2,4):
                u=a+(b-a)*j/6
                w.trim('f6f2dd',u,u+(b-a)/6,32.62,32.85,depth+.28,depth+.44)
                w.trim('fff4de',u,u+.21,26.56,32.72,depth+.28,depth+.44)


    # 021 and 025. The window band turns the corner under a deep metal fascia.
    # Retain both native exhaust stacks and the south doorway at x=44..64.
    for w,bays in ((east,(4,32,61,80,103,125,148)),(south,(4,33,61,89,104))):
        for i,u in enumerate(bays):
            a,b = max(bays[0],u-1.32),min(bays[-1],u+1.32)
            base = 18.98 if w is south and u==61 else -10.3
            w.box(trim,a,b,base,37.21,.01,1.34)
            for j in range(1,7):
                h = 37-j*6.38
                if h>base:
                    w.panel('787e80',a,b,h,h+.058,1.39)
            if not i:
                continue
            left,right = bays[i-1]+1.32,u-1.32
            dining_window(w,left,right,.27 if w is east else .45)
            if w is east:
                boards(w,left,right,-10.3,18.91)
            else:
                if i==2:
                    right = 44
                elif i==3:
                    left = 64
                boards(w,left,right,-10.3,5.76)
                _window(w,left,right,5.76,15.57,.14,2 if i==2 else 4,ALLOY,panes,0)
                boards(w,left,right,15.57,18.91)
        w.box(trim,bays[0],bays[-1],18.91,21.58,.03,1.41)
        w.box('858a8c',bays[0],bays[-1],36.14,37.2,.02,1.4)
        for z in (19.31,21.09):
            w.panel('979991',bays[0],bays[-1],z,z+.056,1.44)
    # Fold the panels past the outer corner and back to the entrance reveal.
    south.box(trim,102.72,105.35,-10.3,36.54,1.33,1.43)
    east.box(trim,146.72,149.43,-10.3,36.54,1.35,1.45)
    for x in (43.64,64):
        south.box(trim,x,x+.36,-10.3,18.91,.05,1.36)
    south.box('concrete',44,64,-10.3,-.07,.05,.19)
    # Cantilevered soffit on the east. The parapet meets the original roof rail.
    east.box('737979',3.94,149.2,35.29,37.12,1.31,3.91)
    for a,b in ((4,31),(129,149.2)):
        east.box(trim,a,b,35.25,39.28,-.17,4.01)
        for i in range(1,5):
            u = a+(b-a)*i/5
            east.panel('8c8e90',u,u+.063,35.25,39.28,4.06)
    east.box(SILVER,31,129,35.28,37.65,3.79,4.02)
    south.box(trim,3.97,107.93,36.52,39.29,.06,3.77)
    for i in range(1,18):
        u = 4+5.77*i
        south.panel('828584',u,u+.064,36.52,39.29,3.83)
    # The low tiled roof returns into the flat southern end.
    _rail(g,(591.38,518,13.44),(591.38,534.4,13.44),3.96,.81)
    _rail(g,(492.6,534.4,13.44),(591.38,534.4,13.44),3.96,.96)
    _rail(g,(492.6,518,13.44),(492.6,534.4,13.44),3.96,.98)
    g.face('48474b',(595.68,419,11.52),(587.95,419,14.35),
           (587.95,516.4,14.35),(595.68,516.4,11.52))
    g.face('433e3d',(587.95,516.4,14.35),(587.95,516.4,11.36),(595.68,516.4,11.52))
    g.rod('504f54',(587.93,419,14.39),(587.93,516.36,14.39),.42,9)
    g.rod('52505a',(587.93,516.36,14.12),(588.2,516.36,15.51),.47,9)
    for i in range(59):
        y=419.24+i*1.65
        for j in range(6):
            a=595.68-j*1.29
            h=11.57+(595.68-a)*.364
            g.rod('4b4849' if j%2 else '53515a',(a,y,h),(a-1.39,y,h+.54),.414,9)
        g.box('b4b3ab',595.94,596.14,y-.04,y+.07,9.36,11.65)
    for i in (31,125):
        g.rod(ALLOY,east.point(i,34.18,1.51),east.point(i,36.61,3.31),.21,6)
        g.rod(ALLOY,east.point(i,-.1,1.51),east.point(i,34.18,1.51),.21,6)


def _areum(g):
    g.group('Areum')
    w = _Wall(g, AREUM, 'S',112)
    trim = 'c8c8c2'
    panel = 'd5d3cb'
    frame = 'metal:3d5457'
    panes = ('glass:4e797e','glass:638b8e','glass:588084','glass:7e9f9f')
    # The glazed stair is recessed. Leave the gold name board (20..26) and
    # the ground-floor entrance under the existing canopy unobstructed.
    w.box(trim,68.6,72,0,55,.05,1.18)
    w.box(trim,86,88.48,0,55,.05,1.18)
    w.box(panel,72,86,53.5,55,.05,.95)
    _window(w,72,86,26.02,53.5,-3.84,3,frame,panes,0)
    for h in (30.7,35.31,39.9,44.56,49):
        w.trim(frame,72,86,h,h+.2,-3.84,-3.54)
    for a,b in ((4,68.6),(88.48,99)):
        centers = (14.95,33.95,52.95) if a==4 else (93.56,)
        start = a
        for x in centers:
            left,right = (x-7,x+7) if a==4 else (89.15,97.9)
            w.box(panel,start,left,0,55,.02,1.19)
            w.box(trim,left-1.34,left,0,55,1.12,1.33)
            last = 0
            for z,Z in ((5.83,15.96),(24.65,35.42),(41.61,52.5)):
                w.box(panel,left,right,last,z,.03,1.18)
                _window(w,left,right,z,Z,.29,3,frame,panes,.74)
                w.box('757772',left,right,z-.17,z+.05,.21,1.5)
                _rail(g,w.point(left+.18,z,1.47),w.point(right-.18,z,1.47),3.5,1.2)
                last = Z
            w.box(panel,left,right,last,55,.02,1.18)
            start = right
        w.box(panel,start,b,0,55,.02,1.19)
        for i in range(1,14):
            h = i*3.98
            if any(lo<h<hi for lo,hi in ((5.83,15.96),(24.65,35.42),(41.61,52.5))):
                for x in centers:
                    left = x-7 if a==4 else 89.15
                    w.panel('a09f99',left-1.37,left,h,h+.065,1.39)
            else:
                w.panel('a09f99',a,b,h,h+.065,1.39)
    w.box('metal:656668',3.82,99.2,54.56,55.06,1.17,3.12)
