"""Keeper right forearm. Local +Y runs from elbow to palm, -Z is the back.

All dimensions in the pattern below are millimetres. The public mesh interface
uses metres. No Blender dependency is needed to inspect the cut or topology.
"""
from math import sin, cos, pi, exp


def build(emit):
    parts = {}

    def material(name, color, roughness):
        parts[name] = ([], [], {}, color, roughness)
        return name

    def face(part, *points):
        vertices, faces, index, _, _ = parts[part]
        ids = []
        for point in points:
            if point not in index:
                index[point] = len(vertices)
                vertices.append(tuple(coord * .001 for coord in point))
            ids.append(index[point])
        faces.append(tuple(ids))

    jersey = material('Compression knit', '#151d34', .89)
    shadow = material('Stretch mesh', '#0c1224', .93)
    knit = material('Raglan inset', '#382797', .84)
    violet = material('Violet warp', '#5736d9', .77)
    seam = material('Bound edge', '#28324b', .86)
    thread = material('Overlock thread', '#656793', .73)
    piping = material('Mint welting', '#62fdd1', .49)
    neoprene = material('Neoprene cuff', '#131934', .82)
    grip = material('Hook and loop', '#080f22', .86)
    wrap = material('Porcelain wrist wrap', '#f2f4f1', .53)
    binding = material('Wrap binding', '#b4bdd1', .69)
    badge = material('Rubber transfer', '#1d2043', .44)

    def bridge(a, b, mat):
        for j in range(len(a) - 1):
            face(mat[j] if isinstance(mat, list) else mat,
                 a[j], b[j], b[j+1], a[j+1])

    def cap(row, center, top):
        for a, b in zip(row, row[1:]):
            if top:
                face(neoprene, center, b, a)
            else:
                face(jersey, center, a, b)

    # The radial extensor mass leaves a slight hollow along the ulna. The
    # compression folds are narrow near the elbow pit and diagonal at the cuff.
    # y, width, depth, x centre, z centre, crease amplitude, crease bias.
    cut = [
        (-38, 23, 26, 0, 0, 0, 0),
        (-32, 37, 39, 0, -1, 0, 0),
        (-18, 48, 49, 0, -2, .3, 0),
        (-3, 53, 53, .5, -2, .2, 3),
        (9, 53, 54, 1, -1, 1.9, 6),
        (15, 54, 55, 1, -.5, -1.6, 8),
        (21, 55, 56, 1, .5, 2.3, 9),
        (27, 56, 56.4, .7, .9, -.9, 10),
        (36, 56.8, 57.2, .5, 1.4, .5, 7),
        (44, 57, 57.6, .4, 1.8, 1.6, 4),
        (49, 57, 57.7, 0, 2, -1.2, 2),
        (57, 57.2, 57.5, -.3, 2.2, .3, -1),
        (75, 56.4, 55.8, -1, 2.3, .6, -6),
        (96, 53.4, 52, -1.4, 2, .1, -5),
        (115, 50.6, 48.2, -1.6, 1.3, -.3, 1),
        (138, 46, 43.7, -1.8, .7, .4, 5),
        (158, 43, 39.9, -1.7, .1, .4, 9),
        (172, 41.1, 38.4, -1.5, 0, -.5, 11),
        (181, 40, 37.6, -1.3, 0, 1.2, 10),
        (186, 39.6, 37.2, -1.2, 0, -.8, 9),
        (193, 39, 36.8, -1, 0, .7, 7),
        (204, 38.2, 35.8, -.7, 0, 0, 1),
        (213, 37.4, 35, -.5, 0, 1.4, -4),
        (218, 37.1, 34.7, -.4, 0, -.4, -5),
        (224, 36.8, 34.5, -.3, 0, 1.6, -5),
        (232, 35.9, 34.1, -.1, 0, -.3, -3),
        (242, 35, 33, 0, 0, .2, 0)
    ]

    def arm(row, t, lift=0):
        y, w, d, xc, zc, wrinkle, bias = row
        belly = exp(-((y-68)/79)**2)
        twist = .009*y
        flex = .59 + .27*cos(2*t+twist) + .24*sin(3*t-twist)
        wrinkle = wrinkle*flex + .22*sin(11*t+.025*y)+.11*cos(7*t-.043*y)
        muscle = belly*(1.25*sin(3*t+.48*twist)+.81*cos(4*t-.8*twist))
        edge = wrinkle + muscle + lift
        return (xc+(w+edge)*sin(t),
                y+bias*(.65*sin(t)+.34*cos(2*t+twist*.33)),
                zc-(d+edge)*cos(t))

    def edges(y):
        s = max(0, min(y/235, 1))
        return (-1.18+.74*s-.18*sin(s*pi),
                .92-.6*sin(pi*s*.84)+.49*s*s)

    # Panel boundaries are shared geometry, not coplanar decals. Insert a
    # rolled cord at the front join and a double flatlock on the inner seam.
    def make_section(row):
        left, right = edges(row[0])
        spans = [
            (left-.58, 7, shadow, 0), (left-.11, 3, knit, 0),
            (left-.045, 1, violet, .32), (left, 1, seam, .52),
            (left+.04, 1, seam, 0), (right-.05, 7, jersey, 0),
            (right-.025, 1, piping, .85), (right, 1, piping, .8),
            (right+.025, 1, knit, .1), (right+.24, 2, violet, 0),
            (right+.80, 4, knit, 0), (right+.94, 1, shadow, 0),
            (pi, 6, shadow, 0)
        ]
        first = -pi
        pts, mats = [arm(row, first)], []
        for last, steps, mat, lift in spans:
            for n in range(steps):
                t = first+(last-first)*(n+1)/steps
                pts.append(arm(row, t, lift))
                mats.append(mat)
            first = last
        pts[-1] = pts[0]
        return pts, mats

    last = None
    for row in cut:
        ring, mats = make_section(row)
        if last:
            bridge(last, ring, mats)
        else:
            cap(ring, (0, -38, 0), False)
        last = ring
    cap(last, (0, 242, 0), True)

    # Stroke details use the actual graded cut, including crease displacement.
    def cloth(y, offset, depth, right=False):
        lo, hi = next((a, b) for a, b in zip(cut, cut[1:]) if b[0] >= y)
        u = (y-lo[0])/(hi[0]-lo[0])
        def sample(row):
            return arm(row, edges(row[0])[int(right)] + offset/row[1], depth)
        return tuple(a+(b-a)*u for a, b in zip(sample(lo), sample(hi)))

    for i in range(37):
        y = 4+i*5.9
        for x in (-3.1, 3.35):
            face(thread, cloth(y,x,.8), cloth(y+3.1,x+.6,.8),
                 cloth(y+3.1,x+1.4,.8), cloth(y,x+.8,.8))

    # Slanted graduated ribs on the forearm's lateral power panel.
    for i in range(14):
        y = 63+8*i
        span = 24-abs(i-5)*1.45
        a, b = [], []
        for j in range(5):
            u = j*.25
            x = 4+u*span
            v = y-9*u+1.4*u*u
            a.append(cloth(v, x, .65, True))
            b.append(cloth(v+2.6-u*1.2, x, .65, True))
        bridge(a, b, violet)

    # Knit rib, rolled edges and wrist closure. The two central radii are
    # constant to give the strap, round stitches and grip a common surface.
    cuff = [
        (228,35,33,neoprene), (228.4,38.8,36.8,neoprene),
        (230,40.3,38,neoprene), (233,40.7,38.4,badge),
        (236,41.2,38.8,knit), (237.4,41.5,39.1,violet),
        (239,41.6,39.2,knit), (243,41.8,39.3,neoprene),
        (245,41.9,39.5,grip), (245.8,44.2,41.3,binding),
        (247.1,45.3,42.5,wrap), (249,45.5,42.7,wrap),
        (251.5,45.5,42.7,wrap), (252.4,45.2,42.4,binding),
        (253.3,45.5,42.7,wrap), (292.7,45.5,42.7,wrap),
        (293.6,45.2,42.4,binding), (294.5,45.5,42.7,wrap),
        (297,45.5,42.7,wrap), (299,45.1,42.3,wrap),
        (300,44,41.4,binding), (300.6,42,39.8,grip),
        (304,42,39.5,neoprene), (305,42.4,39.8,violet),
        (309,42.6,39.9,violet), (310,42.5,39.8,knit),
        (312,41.7,38.9,neoprene), (314,41.6,38.7,neoprene),
        (315.7,42.2,39,neoprene), (317,42.2,39,neoprene),
        (319,41.4,38.2,neoprene), (321,42.2,38.8,neoprene),
        (322.3,42.2,38.8,neoprene), (324.5,41.4,38,neoprene),
        (328,42.2,38.7,neoprene), (332,42,38.3,neoprene),
        (335,40,36,neoprene), (337,36,33,neoprene),
    ]
    last = None
    for y, w, d, color in cuff:
        ring = [(w*sin(pi*i/18),y,-d*cos(pi*i/18)) for i in range(36)]
        ring.append(ring[0])
        if last:
            bridge(last, ring, color)
        else:
            cap(ring, (0, y, 0), False)
        last = ring
    cap(last, (0, 337, 0), True)

    # A convex wrap tab with die-cut corners, an overmould and a grip tongue.
    def surface(x, y, h=0):
        t = x/45.
        return ((45.5+h)*sin(t), 273+y, -(42.7+h)*cos(t))

    def patch(left, right, low, high, radius, mats, count=10, skew=0):
        # Build the rolled perimeter as a ruled grid from bottom to top,
        # pinching the corners inwards. Each section includes the rounded sides.
        def section(y, inset, h):
            x0, x1 = left+inset+y*skew, right-inset+y*skew
            return ([surface(x0-1.4,y,h-2),surface(x0-.9,y,h-.45)]
                    + [surface(x0+(x1-x0)*i/count,y,h) for i in range(count+1)]
                    + [surface(x1+.9,y,h-.45),surface(x1+1.4,y,h-2)])
        z, edge_mat, face_mat = mats
        rows = [(low-1.3,radius,z-2),(low-.6,radius*.63,z-.44),
                (low,radius*.35,z),(low+radius,0,z),
                (high-radius,0,z),(high,radius*.35,z),
                (high+.6,radius*.63,z-.44),(high+1.3,radius,z-2)]
        last = None
        for j, row in enumerate(rows):
            ring = section(*row)
            if last:
                bridge(last, ring,
                       [edge_mat]*2 + [face_mat if 2<=j<=6 else edge_mat]*count + [edge_mat]*2)
            last = ring

    patch(-59, 47, -24, 24, 5, (1.55,binding,wrap), 18, .26)
    patch(-54, -41, -21, 21, 3, (2.95,knit,violet), 4, .26)
    patch(-33, 32, -17, 17, 5, (2.95,grip,badge), 12, .26)
    for j in range(3):
        for side in [-1,1]:
            x = 20+j*3.7
            a, b = (x*side-.68, x*side+.68)
            face(knit, surface(a-2.9,-11,3.35),surface(a+2.9,11,3.35),
                 surface(b+2.9,11,3.35),surface(b-2.9,-11,3.35))
    for j in range(4):
        y = -11+j*7
        face(piping, surface(-52+y*.26,y,3.3),surface(-51.4+y*.26,y+2.3,3.3),
             surface(-43.7+y*.26,y+2.3,3.3),surface(-44.3+y*.26,y,3.3))

    # Paired crest, facing the fingertips. Fit both strokes to the wrap.
    for dy, mat in ((-8, wrap), (2, piping)):
        bottom, top = [], []
        for i in range(-3,4):
            x = i*4.8
            y = dy+6-abs(i)*2.4
            bottom.append(surface(x,y,3.51))
            top.append(surface(x,y+5,3.51))
        bridge(bottom,top,mat)
    for side in [-1,1]:
        y = side*20.5
        for i in range(-9,9):
            x = 4.9*i+y*.26
            face(binding,surface(x,y,1.98),surface(x,y+.86,1.98),
                 surface(x+2.85,y+.86,1.98),surface(x+2.85,y,1.98))

    for name, (vertices, faces, _, color, roughness) in parts.items():
        emit(name, vertices, faces, color, roughness)
