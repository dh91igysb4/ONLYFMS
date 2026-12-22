"""The two study hall levels, service lane and library forecourt."""
from math import cos, pi, sin
from random import Random

from site_approach import _pine
from site_vehicles import car


def build(g):
    _paving(g)
    _passage(g)
    _garden_stairs(g)
    _parking(g)
    _forecourt(g)


def _paving(g):
    # 019, 020. Pavers against the study hall, ending at the granite landing.
    # Keep the survey elevations and the existing stone backing in site_approach.
    g.group('Study courtyard')
    rng = Random(1920)
    g.box('4a463b',687.43,717.5,438,488,-2.93,-2.856)
    for row in range(57):
        y = 438+row*.875
        for col in range(23):
            x = 687.45+col*1.3
            light = ((row//6)+(col//4)) % 2
            mat = rng.choice(('aca38f','b9ac94','b4a68c') if light else ('75725c','807969','756f5d'))
            g.face(mat,(x,y,-2.835),(x,y+.821,-2.835),(x+1.25,y+.821,-2.835),(x+1.25,y,-2.835))
    for x,y in ((706,472),(709,451),(712.8,464.5)):
        g.drum('66514a',x,y,-2.864,-2.793,1.39,18)
        g.drum('996f61',x,y,-2.793,-2.755,1.24,18)
        for j in range(-3,4):
            g.box('694f46',x-.68,x+.68,y+j*.235,y+j*.235+.051,-2.76,-2.736)
    # Paired square planters and wheeled bins, clear of the undercroft path.
    for y in (449,458):
        x=688.48
        def rim(r,z):
            return [(x+dx*r,y+dy*r,z) for dx,dy in ((-1,-1),(1,-1),(1,1),(-1,1))]
        g.solid('635c50',rim(.81,-2.85),rim(1.02,-.16))
        g.solid('777062',rim(1.06,-.27),rim(1.06,-.08))
        g.solid('4d382a',rim(1.02,-.08),rim(1.02,-.04))
        g.obstacles.append([x-1,x+1,y-1,y+1,-2.92,-.04])
    for y in (479,481.24):
        g.box('metal:b6b1a5',687.85,689.46,y-.96,y+.96,-2.64,.87)
        g.box('425984',687.81,689.53,y-1,y+1,.87,1.38)
        g.box('202b40',689.52,689.57,y-.55,y+.55,.95,1.23)
        for v in (y-.75,y+.75):
            g.rod('242626',(689.2,v,-2.59),(689.2,v+.21,-2.59),.25)
        g.obstacles.append([687.85,689.54,y-1,y+1,-2.85,1.38])


def _passage(g):
    # 020. Close off the triangular bank at the foot of the stairs with a
    # utility wall. A planter projects above the passage without lowering its
    # existing head clearance. Do not run walls across either stair landing.
    g.group('Study side passage')
    def block(c,*bounds):
        g.box(c,*bounds)
        g.obstacles.append(list(bounds))
    block('concrete',692.25,700.01,433.75,436.33,-3,7.07)
    block('concrete',692.23,700.01,435.88,445.54,6.6,8.11)
    block('c5b699',699.28,700,436.25,440,-3,8.12)
    g.box('metal:525e57',692.42,699.28,436.34,436.44,1.32,6.33)
    for x in (692.55,694.76,697,699.2):
        g.box('49514a',x,x+.115,436.42,436.58,1.3,6.39)
    g.box('afa890',692.26,699.25,441.86,445.61,6.41,7.02)
    for y in (448.9,461.65,475.37):
        g.box('metal:575245',688.49,689.37,y-.53,y+.53,5.97,6.58)
        g.box('light:e8dfbd',688.54,689.32,y-.47,y+.47,5.9,6.01)
    for x in (692.91,698.53):
        g.rod('metal:8a8273',(x,436.4,6.29),(x,445.56,6.29),.14)
    for x in (693.34,695.61,697.88):
        g.box('brick',x-1.16,x+1.16,438.6,445.43,8.1,9.42)
        g.shrub(x,442.22,9.12,2.18,4.78)
    g.box('metal:bac2b5',692.92,698.74,436.51,436.64,1.19,1.34)
    g.box('22302c',693,694.78,436.48,436.73,1.86,4.17)
    g.box('light:d9d9b7',693.41,695.44,443.78,444.1,6.29,6.42)
    # The three terraces stop short of the crosswalk at y=445. The low
    # brick planting bed on its far side frames the view from the alley.
    for y,h in ((440,7.96),(441,4.36),(442,1.22)):
        block('c2af92',699.28,700.1,y,y+1,-3,h)
        g.box('stone',699.19,700.2,y,y+1,h,h+.26)
        block('brick',700.1,701.94,y,y+1,-3,h-.45)
        g.shrub(700.95,y+.5,h-.61,1.11,2.06)
    block('brick',699.37,704.62,449,453.81,-3,-1.23)
    g.box('694d39',699.61,704.34,449.29,453.55,-1.22,-1.16)
    block('brick',701.94,704.61,439.49,443,-3,1.78)
    for y in (440.2,441.9):
        g.shrub(703.18,y,1.53,1.86,3.41)
    for i in range(11):
        x=699.34+i*.48
        g.box('945e49',x,x+.44,453.24,453.86,-1.25,-.94)
    g.rod('574333',(702,451,-1.18),(701.78,451,5.47),.37)
    rng=Random(20)
    for i in range(35):
        a=i*2.4
        p=(701.78,451,4.62+rng.random())
        q=(702+2.62*cos(a),451+2.37*sin(a),rng.uniform(5.46,7.13))
        g.rod('594431',p,q,.065,5)
        for j in range(3):
            g.rod('694c3a',q,(q[0]+1.22*cos(a+j*.34),q[1]+1.12*sin(a+j*.34),
                q[2]-rng.uniform(1.14,3.33)),.033,5)
    g.obstacles.append([701.6,702.39,450.6,451.4,-1.21,5.39])


def _garden_stairs(g):
    # 018. Joint lines line up with flightHeight() in siteGrades.ts.
    g.group('Study stair garden')
    for i in range(17):
        y=410+28*(i+.5)/17
        h=10-13*i/17
        for j in range(4):
            x=702+5*j
            g.box('stone',x+.031,x+4.971,y-.012,y+.045,h-.735,h-.095)
    for i in range(6):
        y=410+4*i
        h=10-13*i/7
        for x,X in ((693.08,699.91),(724.1,729.42)):
            g.box('brick',x,X,y,y+4,-3.02,h+1.56)
            g.box('794838',x-.06,X+.04,y-.04,y+4.02,h+1.55,h+1.81)
            g.box('5a4a32',x+.23,X-.23,y+.25,y+3.74,h+1.8,h+1.83)
            g.obstacles.append([x,X,y,y+4,h-1.9,h+1.8])
            g.shrub((x+X)/2,y+2,h+1.55,2.84,3.5 if i<5 else 2.25)
    _pine(g,696.5,429,18.41,8.13)
    _pine(g,728.25,421,21.52,7.81)
    x,y=725.24,421.91
    g.drum('metal:b2afa0',x,y,7,34.8,.27)
    for z in (30.21,34.66):
        g.rod('metal:a5a49d',(x,y,z),(x-1.28,y,z),.15)
        g.drum('3f4141',x-1.28,y,z-.22,z+.23,1.05)
        g.drum('light:e6dec3',x-1.28,y,z-.71,z-.22,.71)


def _parking(g):
    # 025. The cars face the north return of the main hall. Leave a through
    # passage at x=620 and clearance at the bottom of the dining room steps.
    g.group('Dining parking')
    for x in (594,605.21,617.95,620.9,632.38):
        g.box('d9d8c8',x,x+.4,524.3,545.4,-28.21,-28.12)
    g.box('deddd0',594,632.78,545.04,545.4,-28.2,-28.11)
    for x in (556,566.91):
        g.box('e3dccb',x,x+.41,541,563.11,-28.21,-28.12)
    g.box('e3dccb',556,567.32,562.71,563.12,-28.21,-28.1)
    # Return the timber cladding around the exposed footing. These boards
    # hide the steeply interpolated ground behind the corner post.
    g.box('714738',593.12,594.07,524,536.37,-28.28,-6.63)
    for i in range(24):
        h=-28.15+i*.89
        g.box('4f362e',594.07,594.12,524,536.4,h,h+.067)
    g.box('metal:bcc0c1',593.15,594.19,536.18,537.4,-28.28,-6)
    g.box('metal:bcc0c1',593.13,594.22,524,536.26,-6.64,-4.96)
    g.obstacles.append([593.1,594.18,524.01,537.4,-28.27,-4.96])
    for h in (-9.57,-12.21,-18.31):
        g.rod('3f3734',(594,524.29,h),(638,524.29,h),.085)
    g.rod('ebe3cc',(594.45,524.52,-7.87),(594.45,524.52,-19.13),.24)
    g.rod('ebe3cc',(594.45,524.52,-7.87),(595.42,524.52,-8.64),.24)
    for i in range(7):
        x=595.1+i*6.58
        g.box('737369',x,x+.136,524.03,524.54,-9.41,-8.31)
        g.box('6f6b61',x,x+.082,523.96,524,-27.96,-5.25)
    for x,y in ((566.01,562.61),(556,543.61),(568.2,543.61)):
        g.drum('a74f37',x,y,-28.17,-24.43,.23,8)
        g.drum('984336',x,y,-28.17,-27.96,.79,8)
        g.drum('e4dacc',x,y,-26.63,-26.15,.25,8)
    for x,paint,suv in ((599.71,'metal:343d49',True),(611.68,'metal:e5e4df',False),
                        (626.49,'metal:e4e6df',True)):
        car(g,x,534.94,0,paint,suv)
        _headlights(g,x,534.94,suv)
    car(g,560.53,551.63,pi,'metal:e5e2d8',True)


def _headlights(g,x,y,suv):
    # The fronts of the stationary cars are at eye level from the road.
    def part(c,a,b,d,D,h,H):
        z=g.height(x,y)+.09
        g.box(c,x+a,x+b,y+d,y+D,z+h,z+H)
    black='181c23'
    h=3.53 if suv else 3.05
    part(black,-3.24,3.24,9.8,10.04,h-.61,h)
    for side in (-1,1):
        a,b=sorted((1.78*side,3.13*side))
        part('metal:c9d0ce',a,b,10.04,10.12,h-.42,h-.085)
        part('light:ededdb',a,b,10.13,10.17,h-.25,h-.13)
        a,b=sorted((2.11*side,2.53*side))
        if suv:
            part(black,a,b,9.85,10.13,1.45,h-.62)
    part('metal:b9c2c2',-1.84,1.84,9.99,10.1,h-.08,h+.045)
    for i in range(-5,6):
        a=i*.31
        part('metal:505258',a,a+.067,10.02,10.13,h-.77,h-.09)
    part('b3c1cd',-1.06,1.06,10,10.15,1.57,2.13)
    part('436986',-1.04,-.9,10.15,10.18,1.57,2.13)


def _forecourt(g):
    # 026. Dark asphalt continues past the staircase to the library entrance.
    # The service road abuts the upper paving at the foot of the main hall.
    g.group('Library approach')
    for x,X,y,Y in ((526,553.64,574.1,599),(553.66,586,587.02,599),
                    (537.04,586,599,654)):
        g.box('asphalt',x,X,y,Y,-28.36,-28.137)
    g.box('bcb8a7',537.54,538.26,599,654,-28.17,-28.09)
    g.box('e2dfce',577.94,578.34,554.8,583,-28.19,-28.114)
    g.box('454746',535.68,555.38,597.31,598.11,-28.19,-28.076)
    for j in range(86):
        x=535.74+j*.227
        g.box('metal:868581',x,x+.075,597.36,598.04,-28.09,-28.048)
    # Pale green stair screen and slender ribs above the half-landings.
    g.box('d7d2bc',529.68,530.11,600.02,612.22,-28.19,14.59)
    g.box('97b4a0',529.76,530.13,600.02,614.31,14.56,17.75)
    g.obstacles.append([529.69,530.12,600.02,612.22,-28.21,17.75])
    for y in (600.61,605.8,611.35,616.37,621.51):
        for i in range(8):
            def hoop(j):
                a=j*pi/8
                return 529+5.68*cos(a),y,17.71+5.58*sin(a)
            g.rod('metal:557e74',hoop(i),hoop(i+1),.111,6)
    for x in (523.31,534.71):
        g.rod('metal:446963',(x,600.54,17.71),(x,621.53,17.71),.137,6)
    # The small service hut is set back from the northern corner of the library.
    g.box('bfbca4',442,464,578,592,-28.32,-12.8)
    g.box('metal:dad6c4',441.52,464.53,577.56,592.41,-12.82,-12.18)
    g.box('b2af9b',464,464.21,580,588,-28.17,-18.22)
    g.box('696c66',464.01,465.2,579.72,588.22,-18.29,-17.94)
    g.obstacles.append([442,464.21,578,592,-28.32,-12.18])
    g.drum('metal:7d786e',447,583,-12.19,-6.62,.51,12)
    g.drum('metal:a6a49b',447,583,-6.65,-6.42,.78,12)
