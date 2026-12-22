"""The public approach, entrance drive and garden walk. Survey grid, +y south."""
from math import ceil, cos, hypot, pi, sin, tau
from random import Random

from site_front import _strip, _surface
from site_vehicles import car, shuttle
from site_season import bare, verge

STEEL = 'metal:a5abaa'
IVORY = 'e6e4da'
FRAME = 'metal:425054'
TIMBER = '634133'


def build(g):
    _gate(g)
    _institute(g)
    from site_street import forecourt
    forecourt(g)
    shuttle(g,746,1084,True)
    shuttle(g,771,1066)
    shuttle(g,809,1082)
    _garden(g)
    _walk(g)
    _west_glass(g)
    _canopy(g)
    _oneway(g)


def _gate(g):
    """The four gate stones line up with the institute stairs in 002 and 003."""
    g.group('School gate')
    for i, sign in enumerate(('westpost.png','eastpost.png')):
        x = (699.6,759.6)[i]
        h = -71
        g.obstacles.append([x,x+6,1098,1106.6,h-5,h+18.5])
        for z,Z in [(-5,.8),(.85,5.1),(5.14,18.5)]:
            g.box('d7cdba',x,x+6,1098,1106.6,h+z,h+Z)
        g.sign(sign,(x+.85,1106.65,h+1.4),(x+5.15,1106.65,h+1.4),
                   (x+5.15,1106.65,h+18.15),(x+.85,1106.65,h+18.15))
        x = (688.6,767.6)[i]
        g.obstacles.append([x,x+9,1097.6,1106.6,h-5,h+14])
        for j in range(3):
            a=x+3*j
            b=a+2.96
            def top(u):
                return h+8.3+.77*((u-x) if i==0 else (9-u+x))
            def edge(y):
                return [(a,y,h-5),(b,y,h-5),(b,y,top(b)),(a,y,top(a))]
            g.solid('d9d1bd',edge(1097.6),edge(1106.6))
            g.box('b5ab97',a,b,1097.5,1106.71,h+.62,h+.72)
            g.box('b9b09d',a,b,1097.55,1106.66,h+4.85,h+4.92)
    # The street continues beyond the walkable survey, including the crossing.
    for x in range(128,1152,4):
        for y,Y in [(1116,1118),(1118,1125),(1125,1240)]:
            def p(u,v):
                return u,v,g.height(u,min(v,1118))+.097
            g.face('asphalt',p(x,y),p(x,Y),p(x+4,Y),p(x+4,y))
        g.face('646567',p(x,1240),p(x+4,1240),(x+4,1240,-105),(x,1240,-105))
        if x in (128,1148):
            a=x if x==128 else x+4
            g.face('646567',p(a,1118),p(a,1240),(a,1240,-105),(a,1118,-105))
        if x%16==0:_strip(g,IVORY,(x,1144),(x+8,1144),.62,.2)
    _surface(g,'asphalt',838,904,1070,1116,.074)
    for i in range(14):
        x=706.6+3.71*i
        _strip(g,IVORY,(x,1106),(x,1117.8),1.93,.24)
    for y in range(1121,1171,4):
        _strip(g,'f2b947',(785,y),(820,y),2.18,.24)
    _arrow(g,731,1092,-1)
    _arrow(g,717,1082,1)
    # Small striped guard kiosk to the east of the pedestrian opening.
    z=g.height(788,1106)
    g.box('4f4a40',785,791,1099,1107,z-.8,z+9.1)
    g.box('glass:35434a',785.08,790.92,1107,1107.1,z+3,z+8.9)
    for i in range(4):
        x=785+i*1.48
        g.face('edb638',(x,1107.2,z),(x+.83,1107.2,z),(x-.1,1107.2,z+2.84),(x-.93,1107.2,z+2.84))
    g.solid('f7b239',[(782,1097,z+9),(794,1097,z+9),(794,1109,z+9),(782,1109,z+9)],
            [(785,1100,z+10.9),(791,1100,z+10.9),(791,1106,z+10.9),(785,1106,z+10.9)])
    g.obstacles.append([785,791,1099,1107,z-.8,z+9])


def _institute(g):
    """Neighbouring science centre, across the main approach (002–003 and map 022)."""
    g.group('Science institute')
    x, y, z=712,1044,-71
    g.box('bfc3c1',x-103,x+103,y-64,y,z,z+78)
    g.obstacles.append([x-103,x+103,y-64,y,z,z+78])
    for u in (x-103,x+87):
        g.box('d5d5ce',u,u+16,y,y+3,z,z+79.5)
        for i in range(1,7):
            g.box('acaea7',u,u+16,y+3,y+3.12,z+11*i,z+11*i+.12)
    for side in (-1,1):
        u=x+side*103
        for i in range(6):
            g.box('glass:427d92',u-.25,u+.25,y-60+i*9,y-51.7+i*9,z+15,z+66)
            for j in range(5):
                g.box('a9afb0',u-.3,u+.3,y-60+i*9,y-51.7+i*9,z+20+10*j,z+20.4+10*j)
    _surface(g,'asphalt',676,838,1070,1116,.09)
    for i in range(13):
        x0=x-27+i*4.5
        g.box('metal:c4c6c1',x0,x0+.21,y+.52,y+1.1,z+8,z+17.6)
        g.box('glass:15323e',x0+.21,x0+4.5,y+.51,y+.59,z+8,z+17.18)
        g.box(STEEL,x0,x0+4.5,y+.6,y+.92,z+15.93,z+16.25)
        g.drum(STEEL,x0+.61,y+1.06,z+10,z+13,.085,6)
    # Two narrow vent lights alternate with deeper panes in each floor.
    heights=[18,23,30,33,38,43,50,53,58,63,70,73.5,77]
    for i in range(36):
        a=x-87+i*174/36
        for j,(lo,hi) in enumerate(zip(heights,heights[1:])):
            c=['37768c','39768b','387991','43879b','468aa3','4f8fa4'][j//2]
            if j%4==2 and i%5!=0:c='3c6174'
            g.face('glass:'+c,(a,y+1,z+lo),(a+4.84,y+1,z+lo),(a+4.84,y+1,z+hi),(a,y+1,z+hi))
        g.box('metal:c3cbca',a-.18,a+.18,y+.9,y+1.42,z+18,z+77)
        g.box('glass:253e47',a,a+4.84,y,y+.25,z+8,z+18)
        g.box(STEEL,a,a+.21,y,y+.5,z+8,z+18)
    for h in heights:g.box('metal:c6cecb',x-87,x+87,y+.96,y+1.52,z+h-.17,z+h+.17)
    g.box('metal:54859d',x-87,x+87,y,y+1.92,z+77,z+80.4)
    g.box('39444a',x-34,x+34,y,y+12,z+17.6,z+19)
    for a in (-34,34):
        g.drum(STEEL,x+a,y+11,z+7.98,z+17.62,.66,12)
    g.box('7c8989',x-87,x+87,y,y+9,z,z+8)
    g.obstacles.append([x-87,x+87,y,y+9,z,z+8])
    for i in range(12):
        Y=y+9+1.54*i
        h=z+8-i*8/12
        g.box('b9b8af',x-31,x+31,Y,Y+1.54,z-.18,h)
        g.box(IVORY,x-31,x+31,Y+1.49,Y+1.57,h-.11,h)
        g.obstacles.append([x-31,x+31,Y,Y+1.54,z-.18,h])
    for a in (-31,31):
        for i in range(5):
            Y=y+9+4.62*i
            g.drum(STEEL,x+a,Y,z+7-i*2,z+12.1-i*2,.16,6)
        g.rod(STEEL,(x+a,y+9,z+12.1),(x+a,y+27.48,z+4.1),.26)
    g.box('515e58',x-77,x-34,y+9,y+9.9,z+6,z+12)
    g.sign('center.png',(x-77,y+10,z+6.1),(x-34,y+10,z+6.1),(x-34,y+10,z+11.9),(x-77,y+10,z+11.9))
    g.box(IVORY,x-30,x+30,y-41,y-4,z+77,z+83)
    # Low observatory dome on a short equipment plinth.
    def arc(i,j):
        a,b=tau*i/32,pi*j/18
        return x+18*cos(a)*cos(b),y-22+18*sin(a)*cos(b),z+83+15*sin(b)
    for j in range(9):
        for i in range(32):
            g.face('dedfd7',arc(i,j),arc(i+1,j),arc(i+1,j+1),arc(i,j+1))
    g.drum(STEEL,x+24,y-24,z+83,z+103,.12,6)
    for a in (x-81,x+70):
        _pine(g,a,y+14,37,16.2)


def _lantern(g,x,y):
    z=g.height(x,y)
    g.obstacles.append([x-.31,x+.31,y-.31,y+.31,z-.4,z+22])
    g.drum('metal:757977',x,y,z-.4,z+2,.63,10)
    g.drum(STEEL,x,y,z+2,z+23.5,.227,10)
    for side in (-1,1):
        h=z+20+side
        for i in range(12):
            def pt(j):
                a=j*pi/12
                return x+side*1.87*(1-cos(a)),y,h+2.1*sin(a)
            g.rod(STEEL,pt(i),pt(i+1),.083,5)
        u=x+3.74*side
        g.rod(STEEL,(x,y,h),(u,y,h),.07,5)
        g.drum('475454',u,y,h-.23,h,1.38,16)
        g.drum('light:efeada',u,y,h-.81,h-.22,1.03,12)
        g.drum('metal:767e80',u,y,h-1.03,h-.81,.81,12)
        u=x+side*1.16
        g.rod('d0d6cb',(u,y-.19,h-1.4),(u,y+.19,h-1.4),.99,18)
        g.rod('276966',(u,y-.2,h-1.4),(u,y+.2,h-1.4),.77,18)


def _rock(g,rng,x,y,r,z):
    a=rng.random()*tau
    c=rng.choice(['9e9587','bcb2a0','af9d85','aaa79b','8c8780','cbc3ae'])
    def layer(size,h):
        pts=[]
        for i in range(8):
            t=a+tau*i/8
            s=r*size*rng.uniform(.8,1.16)
            pts.append((x+s*cos(t),y+.85*s*sin(t),z+r*(h+rng.uniform(-.1,.1))))
        return pts
    lo,mid,top=layer(.83,-.46),layer(1,.15),layer(.63,.65)
    for i in range(8):
        g.face(c,lo[i-1],lo[i],mid[i],mid[i-1])
        g.face(c,mid[i-1],mid[i],top[i],top[i-1])
    g.face(c,*top)


def _garden(g):
    g.group('Eco pond')
    rng=Random(298)
    x,y,z=368,769,-22.56
    # A level waterline with an uneven, banked shore independent of the path grade.
    def bank(i,r,h):
        a=i*tau/48
        b=r*(1+.071*sin(a*3)+.046*sin(a*7))
        return x+14*b*cos(a),y+7.6*b*sin(a),h
    for i in range(48):
        u,v,_=bank(i,1,z)
        g.face('glass:504e36',(x,y,z),(u,v,z),bank(i+1,1,z))
        a,b,_=bank(i,1.95,z)
        A,B,_=bank(i+1,1.95,z)
        g.face('725e46',(u,v,z),bank(i+1,1,z),(A,B,g.height(A,B)+.12),(a,b,g.height(a,b)+.12))
        _rock(g,rng,u,v,rng.uniform(1.03,2.24),z)
        if i%7<3:
            for _ in range(18):
                U,V=u+rng.uniform(-1.5,1.5),v+rng.uniform(-1.35,1.35)
                g.face(rng.choice(['968044','b99353','cdaa71']),(U,V,z-.51),(U+.16,V,z-.5),
                       (U+rng.uniform(-.91,.9),V+.26,z+rng.uniform(1,3.72)))
    for i in range(19):
        u,v,_=bank(i+22,1.38,z)
        _rock(g,rng,u,v,rng.uniform(.84,2.56),max(g.height(u,v),-24.22))
    # Inset lettering on the curved wood plaque, with a narrow cream rim.
    for i in range(84):
        u,v,_=bank(rng.randrange(48),rng.uniform(1.18,1.81),z)
        ground=g.height(u,v)
        h=z+(ground-z)*(hypot((u-x)/14,(v-y)/7.6)-1)
        if i%3==0:_rock(g,rng,u,v,rng.uniform(.27,.72),h)
        for _ in range(12):
            a,b=u+rng.uniform(-.72,.72),v+rng.uniform(-.58,.58)
            g.face(rng.choice(['876241','816845','a49251','c3a566','927246']),
                   (a,b,h-.42),(a+.12,b,h-.42),(a+rng.uniform(-.7,.65),b+.15,h+rng.uniform(.34,1.76)))
    u,v=376.5,778.4
    g.box(TIMBER,u-.38,u+.38,v-.49,v+.11,-24.2,-19.69)
    for i in range(16):
        def sign(j,h,d):
            t=j/16
            return u+5.19*(t-.5),v+d+.33*sin(t*pi)-h*.185,-19.84+h*.73+.11*sin(t*tau)
        g.solid('795343',[sign(i,0,-.3),sign(i+1,0,-.3),sign(i+1,3.36,-.3),sign(i,3.36,-.3)],
                [sign(i,0,0),sign(i+1,0,0),sign(i+1,3.36,0),sign(i,3.36,0)])
        for h in (.14,3.22):g.rod('ead2ac',sign(i,h,.02),sign(i+1,h,.02),.05,5)
        g.face('eco.png',sign(i,.21,.04),sign(i+1,.21,.04),sign(i+1,3.11,.04),
               sign(i,3.11,.04),uv=[(i/16,0),((i+1)/16,0),((i+1)/16,1),(i/16,1)])
    for i in range(36):
        def rail(j):
            return 365+5.7*cos(j*tau/36),775+4.35*sin(j*tau/36),-20.25
        g.rod('metal:e1d8bc',rail(i),rail(i+1),.096,6)
        if not i%9:
            a,b,_=rail(i)
            g.drum(STEEL,a,b,-24,-20.2,.094,7)
    g.obstacles.append([360,370,771,779,-24,-20.2])
    g.obstacles.append([u-.38,u+.38,v-.41,v+.41,-24,-17.38])
    # The warning panel sits at the front of the tubular plant guard.
    g.drum('metal:c2c1b9',367,779.4,-24,-18.47,.085)
    g.box('245282',365.92,368.32,779.33,779.51,-19.67,-18.47)
    g.sign('pond-care.png',(365.92,779.54,-19.67),(368.32,779.54,-19.67),
           (368.32,779.54,-18.47),(365.92,779.54,-18.47))
    g.box('efeae0',364.86,365.9,779.34,779.54,-19.67,-18.47)
    g.face('b43831',(364.92,779.56,-19.5),(365.8,779.56,-19.5),(365.36,779.56,-18.61))
    _lantern(g,356,762)
    for u,v in ((343,760),(351,761),(360,760),(371,759),(396,757)):
        bare(g,u,v,27+(u%5),9.2)
    # Planting at the lip of the steep bank behind the pond.
    for i in range(16):
        u,v=340+i*3.21,760.42+rng.uniform(-.9,.9)
        g.shrub(u,v,g.height(u,v)-.36,3.36,4.9)
    verge(g,344,759,43,3,230)
    for i in range(96):
        u,v=rng.uniform(340,386),rng.uniform(759.84,761.3)
        h=g.height(u,v)
        U,Z=u+rng.uniform(-1.1,1.1),h+rng.uniform(4.4,7.4)
        g.rod('706b36',(u,v,h),(U,v,Z),.052,4)
        for j in range(6):
            a=j*2.4
            g.face('b3ae37',(U,v,Z-j*.17),(U+.39*cos(a),v+.23,Z-j*.17+.42),
                   (U+.47*cos(a),v-.19,Z-j*.17+.37))

    verge(g,349,778.9,38,2.3,120)
    for u in range(351,390):
        v=789.2-.17*(u-351)
        _strip(g,'454849',(u,v),(u+1,v-.17),1.48,.22,1)
        for j in range(6):
            a=u+j/6
            b=v-.17*j/6
            _strip(g,STEEL,(a-.11,b-.71),(a+.11,b+.71),.067,.25)

    _pine(g,382,763,18.5,9)
    for i in range(6):g.shrub(346+i*7,753,g.height(346+i*7,753)-.4,3.8,2.56)


def _pine(g,x,y,h,r):
    """Mature pine with a bent trunk and open space below spreading lateral boughs."""
    rng=Random(round(x*100+y))
    z=g.height(x,y)-.4
    bark='4e382b'
    def trunk(t):
        return x+r*.13*sin(t*6),y+r*.095*sin(t*9),z+h*t
    for i in range(9):
        g.rod(bark,trunk(i/10),trunk((i+1)/10),h*(.019-.0016*i),8)
    for j in range(14):
        t=j/14
        a=j*2.4
        origin=trunk(.41+.46*t)
        reach=r*(1-.55*t)
        def bough(f,angle):
            return (origin[0]+reach*f*cos(angle),origin[1]+reach*f*sin(angle),
                    origin[2]+h*f*(.18-.08*t))
        elbow=bough(.42,a-.24)
        g.rod(bark,origin,elbow,h*.0075,6)
        for k in (-1,0,1):
            u,v,H=bough(.74 if k else 1,a+k*.39)
            g.rod(bark,elbow,(u,v,H),h*.0048,5)
            for m in range(4):
                w=r*rng.uniform(.13,.32)
                U,V=u+w*.58*cos(m*2.4),v+w*.58*sin(m*2.4)
                Z=H+rng.uniform(-.06,.09)*r
                ring=[]
                for n in range(7):
                    angle=tau*n/7
                    d=rng.uniform(.71,1.2)*w
                    ring.append((U+d*cos(angle),V+d*sin(angle),Z+rng.uniform(-.2,.24)*w))
                colour=rng.choice(['284630','38553a','364e33','233c2d','415b3c'])
                for i in range(7):
                    g.face(colour,ring[i-1],ring[i],(U,V,Z+w*.63))
                    g.face('203728',ring[i],ring[i-1],(U,V,Z-w*.37))
    g.obstacles.append([x-.64,x+.64,y-.64,y+.64,z,z+h*.7])


def _walk(g):
    """Small grey pavers and a continuous slotted drain on the uphill walk."""
    g.group('Garden approach')
    rng=Random(28)
    route=[(351,793),(366,786),(390,782),(430,776),(467,770),(507,758),(543,743),(556,726),(562,704)]
    for (x,y),(X,Y) in zip(route,route[1:]):
        dx,dy=X-x,Y-y
        n=ceil(hypot(dx,dy)/2)
        def p(i,j,h):
            u=x+i*dx/n+j*.54
            v=y+i*dy/n+j
            return u,v,g.height(u,v)+h
        for i in range(n):
            for j in range(-8,8):
                c=rng.choice(['9e9d95','b6b3ab','a9aaa6','b8b6ac','aba79f'])
                g.face(c,p(i,j,.119),p(i,j+1,.119),p(i+1,j+1,.119),p(i+1,j,.119))
                g.face('686766',p(i,j,.13),p(i,j+.031,.13),p(i+1,j+.031,.13),p(i+1,j,.13))
                g.face('686766',p(i,j,.13),p(i,j+1,.13),p(i+.014,j+1,.13),p(i+.014,j,.13))
            g.face('45494a',p(i,-9.5,.15),p(i+1,-9.5,.15),p(i+1,-8,.15),p(i,-8,.15))
            for k in range(5):
                g.face(STEEL,p(i+k*.2,-9.5,.189),p(i+k*.2+.042,-9.5,.189),
                       p(i+k*.2+.042,-8,.189),p(i+k*.2,-8,.189))
            if x<430:continue
            for h in (.54,3.21,4.51):
                g.rod(TIMBER,p(i,8,h),p(i+1,8,h),.173,5)
            for k in (0,.34,.68):
                g.rod('75503d',p(i+k,8,.24),p(i+k,8,3.28),.149,4)
            if not i%4:
                u,v,z=p(i,8,0)
                g.box('704a36',u-.35,u+.35,v-.35,v+.35,z-.56,z+4.81)
                g.box('393434',u-.41,u+.41,v-.41,v+.41,z+4.81,z+4.99)
            g.obstacles.append([*sorted([p(i,8,0)[0],p(i+1,8,0)[0]]),
                                *sorted([p(i,8,0)[1],p(i+1,8,0)[1]]),p(i,8,-.56)[2],p(i,8,4.61)[2]])
    for x,y in ((483,770),(524,708),(813,729),(954,736)):_lantern(g,x,y)
    _surface(g,'asphalt',448,542,580,600,.047)
    _surface(g,'asphalt',522,542,600,622,.047)
    _surface(g,'walk',688,722,438,488,.127)
    _surface(g,'asphalt',998,1044,182,218,.076)
    g.group('Garden bank')
    for i in range(19):
        u,v=572+i*2.66,737+rng.uniform(-3,2)
        h=g.height(u,v)
        _rock(g,rng,u,v,rng.uniform(1.3,3.1),h-.45)
        g.shrub(u,v+2.7,h-.65,3.57,rng.uniform(2.8,4.1))
    _pine(g,570,719,59,15.6)
    bare(g,543,727,43,13)
    bare(g,604,742,32,12)
    verge(g,519,715,18,22,240)
    verge(g,538,715,8,15,200)
    for i in range(5):
        u,v=533+3.2*i,736-3*i
        g.shrub(u,v,g.height(u,v)-.41,2.1,2.2)
    for u,v in ((555,710),(557,711)):
        g.drum('574439',u,v,g.height(u,v),g.height(u,v)+9,.14)
    g.box('4c3b35',554,558,709.7,711.45,-22,-19.15)
    for j in range(23):
        a,b=521+j,745-1.05*j
        _rock(g,rng,a,b,rng.uniform(.5,1.4),g.height(a,b))
    # The green fence turns in above the east edge of the garden.
    for i in range(13):
        a=741+i*2.75
        def post(y,k):
            return 570-2.4*(k/5)**3,y,g.height(570,y)+k*2.47
        for j in range(5):
            g.rod('336251',post(a,j),post(a,j+1),.15,5)
            if i<12:
                g.face('net',post(a,j),post(a+2.75,j),post(a+2.75,j+1),post(a,j+1))
                g.rod('365446',post(a,j),post(a+2.75,j),.07,5)
        if i<12:g.obstacles.append([569.8,570.2,a,a+2.75,g.height(570,a)-1,g.height(570,a)+11])

    _pine(g,626,743,39,13.8)


def _west_glass(g):
    # West stairwell. The existing brick fins and the round cut-outs remain.
    # Gold circular relief on the front wall beyond the seven tall lights.
    g.group('Main relief')
    brass='metal:ce9654'
    for i in range(48):
        def point(j,r):
            a=j*tau/48
            return 677+cos(a)*r,646.02,20+sin(a)*r
        g.rod(brass,point(i,5.53),point(i+1,5.53),.18,6)
        if i%4==0:
            g.rod(brass,point(i,4.92),point(i,6.05),.22,7)
            g.rod(brass,point(i,1),point(i+4,4.9),.098,5)
    g.rod(brass,(677,645,20),(677,646.3,20),1.23,16)
    g.group('West stairwell')
    x,y=580.75,585.9
    # A recessed switchback staircase with open steel balustrades, seen
    # through the middle of the darker glazed bays.
    g.box('rearbrick',590.1,591.2,563,644.9,5.4,41.9)
    for u in (596.5,638.5):
        g.drum('metal:57504d',589.74,u,6,41.74,.29)
        for z in (9,24,37):g.drum(STEEL,589.74,u,z,z+.31,.39)
    for u in (599.2,634.2):
        # Return the cut brick screens towards the corner above the stairwell.
        for i in range(18):
            x0=585+.32*i
            h=42+i*1.54
            g.box('rearbrick',x0,x0+.33,u,u+2.1,6,h)
            g.box('645d5b',x0,x0+.33,u,u+2.1,h,h+.24)
    for u in (590,601,613,626,636,649):
        g.box('light:d1e0e1',580.47,580.61,u,u+1.12,.71,.98)
    g.box('metal:33414f',580.18,580.42,585.94,652.73,-10.8,-10.59)
    for side in (584.5,653.48):
        g.box('b9babe',575,581,side-.76,side+.2,-28.6,10.8)
        g.obstacles.append([575,581,side-.76,side+.2,-28.6,10.8])
    for j in range(3):
        z=-23.6+j*8.26
        def tread(t):return 619.32+10.8*(t if j%2==0 else 1-t)
        for k in range(14):
            a,b=sorted((tread(k/14),tread((k+1)/14)))
            h=z+8.26*k/14
            g.box('466272',x-.44,x-.12,a,b,h-.59,h+.08)
            g.drum('metal:97aab2',x-.49,a,h-.15,h+3.39,.053,5)
        g.rod('metal:9baeb1',(x-.5,tread(0),z+3.18),(x-.5,tread(1),z+11.44),.113)
    for i in range(16):
        a=y+4.18*i
        g.box(STEEL,x-.68,x+.24,a,a+.23,-25.8,4.2)
        for k,(z,Z) in enumerate([(-25.91,-22),(-22,-9.8),(-9.8,3.92)]):
            mat=('glass:16252d','glass:2e4f62','glass:4a7085')[k]
            g.face(mat,(x,a,z),(x,a+4.18,z),(x,a+4.18,Z),(x,a,Z))
            g.box('metal:475861',x-.12,x+.11,a,a+4.18,z,z+.128)
        if i%2==0:g.box('glass:345262',x-.16,x-.13,a+.22,a+3.94,-21.67,-20.13)
    g.box('metal:bdc0b9',x-1.49,x+3.1,y-1.7,y+68.17,3.95,6.32)
    for a in (y-.8,y+67.1):
        g.box('b5b3ad',x-1.15,x+1.5,a,a+.66,-26,8.03)
        g.drum(STEEL,x-1.31,a-.07,-26,5.14,.22)
    for a in (599.1,627.5):
        g.drum('metal:775e50',590.52,a,4.2,40.4,.27,9)
        for h in (7.4,21,34,40):g.drum(STEEL,590.52,a,h,h+.31,.36,9)
    g.box('4e504f',580.21,582,585.9,653.04,-30,-25.87)
    g.drum('454744',556,619,-28.32,-28.1,1.51,22)
    for i in range(8):
        g.rod('metal:646563',(555,618.1+i*.27,-28.1),(557,618.1+i*.27,-28.1),.049,5)
    for j in range(11):
        _strip(g,'474849',(549,618+j*.16),(552,618+j*.16),.109,.17)
    _strip(g,'e3dfcd',(577,582),(577,655),.35,.19)
    for i in range(57):
        a=y-1.7+1.2*i
        h=g.height(578.29,a)+1.6
        H=g.height(578.29,a+1.2)+1.6
        g.rod('292928' if i%2 else 'edb538',(578.29,a,h),(578.29,a+1.2,H),.26,9)
        if i%6==0:g.drum('ddb344',578.29,a,h-2,h,.21,7)


def _canopy(g):
    # Shallow sprung sheet above the arched doors. An upswept transverse
    # return shades the ramp, supported on its edge by slim tubular columns.
    g.group('Arcade canopy')
    for j in range(7):
        x=822+j*18
        for y in (693,702):
            h=g.height(x,y)
            g.drum(IVORY,x,y,h-.3,-14,.26,9)
            g.drum(STEEL,x,y,h-.15,h+.6,.38,9)
            g.obstacles.append([x-.26,x+.26,y-.26,y+.26,h-.3,-14])
        for a in (693,702):
            g.rod(IVORY,(x,a,-17.2),(x,697.5,-14),.139)
            if j<6:g.rod(IVORY,(x,a,-15.23),(x+18,a,-15.23),.228)
        for k in range(8):
            def p(X,n):
                return X,692.7+1.26*n,-15.04+1.12*sin(pi*n/8)
            g.rod('d0cfc6',p(x,k),p(x,k+1),.126,6)
            if j<6:g.face('e2ddcd',p(x,k),p(x,k+1),p(x+18,k+1),p(x+18,k))
    for j in range(7):
        y=698+j*7.3
        def arch(k,v):
            return 817+k*1.64,v,-13.63+3.14*sin(pi*k/8)+.138*(v-698)
        for side in (0,8):
            a,b,z=arch(side,y)
            h=g.height(a,b)
            g.drum(IVORY,a,y,h-.14,z,.23,8)
            g.obstacles.append([a-.23,a+.23,y-.23,y+.23,h-.14,z])
            if j<6:g.rod(IVORY,arch(side,y),arch(side,y+7.3),.21)
        for k in range(8):
            g.rod(IVORY,arch(k,y),arch(k+1,y),.14,6)
            if j<6:g.face('eee7d8',arch(k,y),arch(k+1,y),arch(k+1,y+7.3),arch(k,y+7.3))
    for x in (842,914.5):
        for j in range(8):
            a=x-6+j*1.5
            g.face('234380',(a,691,-26),(a+1.5,691,-26),(a+1.5,694,-27.3),(a,694,-27.3))
            g.box('1d3971',a,a+1.5,693.93,694.06,-28.1,-27.3)


def _arrow(g,x,y,sgn):
    _strip(g,IVORY,(x,y-4*sgn),(x,y+1.51*sgn),1.18,.116,1)
    def point(u,v):
        return x+u,y+sgn*v,g.height(x+u,y+sgn*v)+.118
    g.face(IVORY,point(-2.14,1),point(2.14,1),point(0,4.7))


def _oneway(g):
    g.group('One way')
    _surface(g,'asphalt',832,934,708,836,.065)
    bare(g,825,821,48,19)
    for y in range(809,829,4):_strip(g,IVORY,(818,y),(839,y),1.86,.19,.6)
    _entry_steps(g)
    line=[(847,829),(864,814),(872,803),(878,788),(879,763),(879,722),(875,705)]
    for a,b in zip(line,line[1:]):_strip(g,'eabb53',a,b,.81,.105,1)
    for u,y in ((903,718),(907,751),(907,776),(861,744),(860,788)):
        _arrow(g,u,y,-1 if u>880 else 1)
    _strip(g,IVORY,(830,804),(878,804),1.28,.112)
    g.sign('drive.png',*((x,y,g.height(x,y)+.14) for x,y in ((884,793),(909,793),(909,786),(884,786))))
    g.group('Traffic bollards')
    for x in (879,926):
        for i in range(14):
            y=714+i*5.7
            if i>8 and i%2:continue
            z=g.height(x,y)
            g.box('343537',x-.6,x+.6,y-.58,y+.58,z-.16,z+.21)
            for h,H in ((.2,4.28),(2.4,2.82),(3.41,3.81)):
                g.drum('eb632f' if h<1 else IVORY,x,y,z+h,z+H,.25 if h<1 else .27,8)
    colours=['dfe2df','8b999e','e0e2df','283035','b1b3b6','303236']
    for i,paint in enumerate(colours):
        car(g,939,731+i*11.45,-pi/2,paint,i in (0,2,3))
    for i,paint in enumerate(colours[:3]):
        car(g,611+11.43*i,650,pi if i else 0,paint,i==1)


def _entry_steps(g):
    g.group('Arcade steps')
    for i in range(16):
        a=806-2*i
        h=-41+i*.39
        g.box('86563e',802,816,a-2,a,h-3.4,h)
        g.box('d5cbbc',802,816,a-.18,a,h-.12,h+.03)
        g.obstacles.append([802,816,a-2,a,h-3.4,h])
        for u in (802.2,815.8):
            g.box('67432f',u-.27,u+.27,a-.51,a,h,h+4.26)
            if i<15:g.rod('704a32',(u,a,h+4.1),(u,a-2,h+4.49),.2,5)
    rng=Random(4)
    for i in range(130):
        u,v=rng.uniform(817,831),rng.uniform(749,802)
        _rock(g,rng,u,v,rng.uniform(.68,2.7),g.height(u,v)-.32)
    verge(g,817,749,12,49,124)
    for x,y in [(811,772),(802,758),(818,741),(867,707),(901,704),(931,709)]:
        bare(g,x,y,36,12)
