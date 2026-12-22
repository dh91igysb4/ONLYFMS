"""Streetscape shared by the frontal view, intersection and two site maps."""
from math import cos, sin, pi
from site_front import _strip, _surface
from site_vehicles import car


def forecourt(g):
    g.group('Gate forecourt')
    # The pedestrian opening and school driveway share a continuous apron.
    _surface(g,'asphalt',602,838,1052,1070,.061)
    _surface(g,'walk',632,676,1070,1116,.055)
    _surface(g,'walk',776,840,1106,1116,.14)
    _surface(g,'asphalt',326,546,988,1058,.059)
    for i in range(15):
        x=336+i*12
        _strip(g,'e4ded2',(x,1026),(x,1049),.36,.16)
        if i in (2,3,6,10,12):car(g,x+6,1038,pi if i%2 else 0,('e0e3e5','6f7581','2a383e')[i%3],i%2)
    for x in range(532,686,6):
        h=g.height(x,1105)
        g.box('concrete',x,x+6,1104,1106,h-2,h+3.1)
        g.rod('metal:a2a495',(x,1105,h+7),(x+6,1105,h+7),.14)
        for i in range(8):
            u=x+i*.75
            g.drum('metal:90999b',u,1105,h+3.06,h+7,.073,5)
    g.obstacles.append([532,688,1104,1106,-76,-60])
    for x in range(792,846,3):
        h=g.height(x,1105)
        g.box('concrete',x,x+3,1104,1106,h-1.5,h+3.3)
        g.box('563c2c',x,x+3,1104.8,1105.2,h+8.3,h+8.6)
        for j in range(3):g.box('503c32',x+j,x+j+.22,1104.81,1105.21,h+3,h+8.55)
        g.obstacles.append([x,x+3,1104,1106,h-1,h+8.6])
    for a,b in [((862,1071),(842,1080)),((842,1080),(804,1092)),((804,1092),(767,1092))]:
        _strip(g,'e4ded2',a,b,.46,.21)
    from site_season import bare
    for x,y in ((660,1058),(773,1055),(800,1051),(582,1098),(553,1097),(522,1101)):
        bare(g,x,y,30,11.5)
    for i in range(3):
        _strip(g,'e5e3dd',(721+i*16,1118),(723+i*16,1127),.53,.28)
    _strip(g,'d8ad4c',(548,1123),(572,1144),.74,.24)
    # White channel markings lead across the public road to the zebra crossing.
    for y in range(1120,1230,13):
        x=717+.0026*(y-1120)**2
        _strip(g,'e5dfcd',(x,y),(x+(y-1110)*.021,y+5),.72,.23)
    for y in range(1132,1228,16):
        x=563+.64*(y-1132)
        _strip(g,'f1be51',(x,y),(x+10.3,y+16),.93,.24)
        _strip(g,'eeeadd',(x+41,y),(x+46,y+7),.91,.23)
    _training(g)
    _intersection(g)


def _training(g):
    g.group('Training annex')
    g.box('c8c3b6',815,848,973,1042,-71,36)
    g.obstacles.append([815,848,973,1042,-71,36])
    for j in range(6):
        h=-67+17*j
        g.box('b4ada2',815,848,1042,1042.4,h,h+.44)
        for i in range(6):
            g.box('glass:344e5e',814.75,815,980+i*10,986+i*10,h+3,h+10)
        def p(i,Z):return 836-8.2*cos(i*pi/6),1042+6.2*sin(i*pi/6),Z
        for i in range(6):
            g.face('glass:35627c',p(i,h),p(i+1,h),p(i+1,h+16),p(i,h+16))
            g.rod('metal:d2d4cc',p(i,h),p(i,h+17),.13,6)
            for t in (7,10,16.5):g.rod('metal:c8cdcc',p(i,h+t),p(i+1,h+t),.14 if t<16 else .54,6)


def _intersection(g):
    g.group('Road signals')
    steel='metal:77796e'
    poles=(472,612,783,937)
    for x in poles:
        h=g.height(x,1111)
        g.drum('aba998',x,1111,h-.5,h+56,.76,10)
        g.rod(steel,(x,1106,h+46),(x,1116,h+46),.21)
        g.obstacles.append([x-.76,x+.76,1110,1112,h-.5,h+56])
    for x,X in zip(poles,poles[1:]):
        for y,H in [(1107,46),(1111,56),(1115,46),(1112,34),(1113,34.6),(1112,30.7)]:
            def point(i):
                t=i/14
                return x+t*(X-x),y,H+(1-t)*g.height(x,1111)+t*g.height(X,1111)-12*t*(1-t)
            for i in range(14):g.rod('353741',point(i),point(i+1),.096 if H<36 else .062,5)
    # A south-facing road sign and two signal heads suspended at the crossing.
    g.rod(steel,(612,1111,-49),(612,1143,-49),.41)
    g.rod(steel,(578,1143,-49),(641,1143,-49),.34)
    g.box('245189',587,613,1142.95,1143.4,-56,-49.2)
    g.sign('road-sign.png',(587,1143.48,-56),(613,1143.48,-56),(613,1143.48,-49.2),(587,1143.48,-49.2))
    for u in (596,622):
        g.rod(steel,(u,1143,-49),(u,1143,-43),.14)
        g.box('26292a',u-5,u+5,1142,1144,-45,-42.4)
        for i in range(4):
            a=u-3.7+i*2.46
            g.rod('ce2729' if not i else '1a2126',(a,1144,-43.7),(a,1144.36,-43.7),.92,12)
