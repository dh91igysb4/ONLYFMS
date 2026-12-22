"""021: the upper walkway at the west end of the study hall footbridge."""
from math import cos, sin, tau
from random import Random

from site_west import _rail


def build(g):
    g.group('Study landing')
    # South retaining wall bends back before the bridge. Leave the service
    # lane at its original height and cover the interpolated edge of the grid.
    g.box('concrete',593.3,641,521.8,523.96,-28.37,-5)
    g.box('concrete',638.08,640.3,522,536,-28.37,-5)
    g.box('concrete',593.28,594.1,505,523.96,-28.37,-5)
    g.box('concrete',593.3,600,504.8,506.1,-14,-5)
    g.box('asphalt',593.36,638.05,523.97,541,-28.33,-28.19)
    g.obstacles.extend([[593.3,640,521.8,523.96,-28.33,-5],
                        [638.08,640,522,536,-28.33,-5],
                        [593.28,594.1,505,522,-28.33,-5],
                        [593.3,600,504.8,506.1,-14,-5]])
    # The covered path turns along the end of the upper dining room.
    g.box('walk',593.35,640,505,522.1,-5.16,-4.95)
    g.box('walk',593.35,628.8,487.9,505,-5.16,-4.95)
    g.box('6d5146',593.35,611.6,487.33,488.2,-13,7.8)
    g.box('concrete',593.35,611.6,488.2,505,-13,-5.16)
    g.obstacles.append([593.35,611.6,487.33,488.2,-13,7.8])
    g.obstacles.append([593.35,628.8,488.2,505,-13,-5.01])
    g.box('asphalt',553.8,593.39,536,587,-28.45,-28.182)
    g.box('asphalt',593.36,638,541,557,-28.45,-28.19)
    g.drum('a44e3a',575,544,-28.18,-24.5,.25,8)
    g.drum('ecddd2',575,544,-26.7,-26.12,.27,8)
    g.drum('5c4c44',575,544,-28.18,-27.91,.78,8)
    g.box('walk',640,691.7,505,535.3,-5.16,-4.95)
    g.box('stone',593.4,595.1,505,522.1,-4.96,-4.87)
    g.box('334f46',624.62,629.4,505,515,-4.94,-4.801)
    g.box('stone',638,657,535.2,536,-5.1,-4.82)
    g.box('stone',673.5,692,535.2,536,-5.1,-4.82)
    g.box('5b4a38',600,632.09,515.1,523.8,-5.03,-4.88)
    g.box('b5ab97',600,632.1,514.78,515.19,-5,-4.65)
    g.box('b5ab97',631.7,632.2,515,523.78,-5,-4.65)
    g.box('stone',593.29,638.04,523.3,524.04,-5.12,-4.57)
    g.box('stone',637.92,638.72,524,536,-5.1,-4.57)
    for a,b in [((631.4,523.73,-4.56),(638.35,523.73,-4.56)),
                ((638.35,523.73,-4.56),(638.35,535.6,-4.56)),
                ((638.35,535.6,-4.81),(656.71,535.6,-4.81)),
                ((673.55,535.6,-4.81),(691.5,535.6,-4.81))]:
        _rail(g,a,b,4.16,1.3)
        g.obstacles.append([min(a[0],b[0])-.14,max(a[0],b[0])+.14,
                            min(a[1],b[1])-.14,max(a[1],b[1])+.14,a[2],a[2]+4.16])
    g.obstacles.append([600,632.15,515.1,523.3,-5,-.76])
    g.box('b1a890',593.37,603,522.9,523.95,-4.68,-2.39)
    g.obstacles.append([593.37,603,522.9,523.95,-4.68,-2.39])
    # Seen from the lower road in 025, the guard and pipe follow the wall.
    for h in (-4.17,-3.24,-.73):
        g.rod('metal:aca9a2',(600,524.03,h),(631.65,524.03,h),.084,7)
    for i in range(7):
        u=600+i*5.25
        g.rod('metal:c2bfba',(u,524.03,-4.66),(u,524.03,-.52),.107,7)
        if i==6: break
        def loop(a):
            return (u+2.63+2.52*cos(a),524.05,-2.05+.96*sin(a*2))
        for j in range(20):
            g.rod('metal:c5c4bf',loop(j*tau/20),loop((j+1)*tau/20),.054,5)
    g.rod('b89755',(593.46,524.19,-8.67),(638.17,524.19,-8.67),.21,8)
    _pavers(g)
    _balcony(g)
    _hedge(g)


def _pavers(g):
    # Alternating rows of grey and warm buff interlocking blocks.
    rng = Random(21)
    g.box('514d49',594,644,505,515,-4.956,-4.932)
    g.box('514d49',594,628,490.5,505,-4.956,-4.932)
    for row in range(-26,18):
        y = 505+row*.56
        palette = ('b09b76','af9a77','b09c77') if 4<=row<=9 else ('807f76','8b8a81','8a8782')
        for j in range(47):
            x=594+j*1.08+(row%2)*.54
            if row<0 and x>=628: continue
            g.face(rng.choice(palette),(x,y,-4.922),(x,y+.515,-4.922),
                   (x+1.025,y+.532,-4.922),(x+1.025,y,-4.922))
    for i in range(64):
        # Direction strips end with a raised-dot tile where the path turns.
        x,y=(605+i*1.36,513.55) if i<44 else (605,513.55-(i-43)*1.36)
        g.box('c28923',x-.674,x+.674,y-.674,y+.674,-4.94,-4.87)
        if not i:
            for a in (-.43,0,.43):
                for b in (-.43,0,.43):
                    g.drum('e9b448',x+a,y+b,-4.87,-4.82,.107,8)
        else:
            for u in (-.46,-.15,.15,.46):
                a,b = (0,u) if i<44 else (u,0)
                dx,dy = (.57,.072) if i<44 else (.072,.57)
                g.box('d3992b',x+a-dx,x+a+dx,y+b-dy,y+b+dy,-4.87,-4.824)
    g.drum('716250',601,504.57,-4.97,-4.88,1.34,20)
    g.drum('9a8160',601,504.57,-4.88,-4.87,1.19,20)
    for j in range(-3,4):
        g.box('775f43',600.41,601.59,504.55+j*.25,504.6+j*.25,-4.87,-4.85)


def _balcony(g):
    # The south corner of the yellow wing projects over the path.
    g.box('4c4945',592.4,616.1,488,500.4,8.2,9.65)
    g.box('887f74',592.4,628.4,487.96,500.4,7.92,8.26)
    g.box('b8bbb8',592.4,616.11,500.4,500.74,7.96,9.83)
    g.box('4a3733',595.6,610.8,488.17,488.69,-5,7.9)
    for x in (596,600,604,608):
        g.box('glass:425459',x,x+3.69,488.69,488.88,-4.45,6.95)
        g.box('metal:aeaaa2',x-.15,x+.15,488.73,488.97,-4.95,7.31)
    g.box('d6b778',607.2,650,504.7,508.12,6.48,8.43)
    g.box('e1c486',607.2,650,507.72,508.13,8.42,14.3)
    g.box('ecd9ac',607.2,607.74,503.16,507.9,8.4,14.3)
    g.box('ddbf84',607.2,650,507.46,508.47,7.52,8.29)
    g.box('b39563',607.2,650,507.86,508.16,7.35,7.52)
    _rail(g,(607.36,507.88,14.29),(649.8,507.88,14.29),3.46,.88)
    _rail(g,(607.36,502.91,14.29),(607.36,507.88,14.29),3.46,.88)
    for x in (607.81,621.5,635.9,648.5):
        g.box('e4c486',x-.48,x+.48,504.82,507.81,5.94,6.57)
    g.obstacles.append([607.2,650,504.7,508.12,6.48,14.3])


def _hedge(g):
    # Upright, irregular sprays give the row of junipers a scalloped outline.
    rng=Random(123)
    sprays=Random(219)
    for j in range(26):
        if j<11:
            x,y=602.6+j*2.72,517.35 if j<6 else 518.48
            height=rng.uniform(5.47,7.21) if j<6 else rng.uniform(3.85,4.63)
        elif j<23:
            x,y=602.2+(j-11)*2.61,521.71
            height=5.48 if j in (16,19) else rng.uniform(3.66,4.45)
        else:
            x,y=629.7+(j-23)*.94,522.85
            height=4.66+(j-23)*.09
        y+=rng.uniform(-.26,.32)
        if 19<=j<=22:
            height+=.43
            y+=.47
        colors=('132e19','2a4a1b','3e5b23','647622','768d2a') if j<6 else ('0f2717','142d17','163416','1b3e17','27491a')
        juniper(g,x,y,-5,height,colors,rng,sprays,j<6)


def juniper(g,x,y,base,height,colors,rng,sprays,lime=False):
    for k in range(9):
        a=k*2.4
        radius=0 if k==0 else rng.uniform(.85,1.74)
        px,py=x+radius*cos(a),y+radius*sin(a)
        h=height*(1-.15*radius)+rng.uniform(-.46,.31)
        size=rng.uniform(.74,1.08)
        def crown(z,r):
            return [(px+size*r*cos(i*tau/7+z)*rng.uniform(.88,1.09),
                     py+size*r*sin(i*tau/7+z)*rng.uniform(.88,1.09),base+h*z)
                    for i in range(7)]
        rings=[crown(.015,.55),crown(.38,1),crown(.68,.78),crown(.89,.47),crown(.96,.12)]
        for level,(lo,hi) in enumerate(zip(rings,rings[1:])):
            for i in range(7):
                g.face(colors[level+rng.randrange(2)],lo[i-1],hi[i-1],hi[i],lo[i])
        g.face(colors[-1],*rings[-1][::-1])
        # Conifer sprays form the outer silhouette, with new growth on top.
        for t in range(19):
            a=t*2.4+k
            z=.27+.61*t/18
            r=size*min(1,1.67-1.35*z)
            dx,dy=cos(a),sin(a)
            x0,y0,z0=px+dx*r,py+dy*r,base+z*h
            spread=sprays.uniform(.45,.81)
            length=sprays.uniform(.91,1.48)
            def corner(side,up):
                return (x0-side*dy*spread+(.27*dx-.11*dy)*up,y0+side*dx*spread+(.27*dy+.11*dx)*up,z0+up*length)
            mat='juniper-lime.png' if lime and t>8 else 'juniper.png'
            g.sign(mat,corner(1,0),corner(-1,0),corner(-1,1),corner(1,1))
