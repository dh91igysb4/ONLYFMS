"""Eastern athletic terrace. Coordinates follow the shared campus grid, X east/Y south."""
from math import cos, pi, sin

from site_east_detail import approach, driving_bays, entry_pine, lettering, range_frame, south_wall, topiary
from site_vehicles import car

BASE = -13
SILVER = 'metal:9aa3a5'
LIGHT = 'e5e1d3'
ALLOY = 'metal:4b555b'
CHARCOAL = 'metal:273338'
GREEN = 'metal:528b36'
GLAZING = ('glass:48616a', 'glass:536974', 'glass:405760', 'glass:596d76')


def build(g):
    _changjo(g)
    _tennis(g)
    _clubhouse(g)
    _terrace(g)
    approach(g)


def _changjo(g):
    # The west entrance lines up with the low end of the ramp from the field.
    # Keep a 0.6 unit reveal behind the brick face at each window.
    B = g.box
    g.group('Changjo • west entrance and curtain wall')
    # Keep the core inside the pale wall caps and above the concrete footing.
    B('sandbrick',1102.4,1215.32,58.9,222.1,-11.6,40.9)
    B('sandbrick',1096.68,1102.4,58.9,197.4,-11.6,40.9)
    B('sandbrick',1096.68,1102.4,214.6,222.1,-11.6,40.9)
    B('sandbrick',1096.68,1102.4,197.4,214.6,1.1,41)
    B('concrete',1096,1216,56,226,BASE,-11.5)
    B('e2dcc8',1096,1216,56,59,-11.5,41)
    B('e2dcc8',1096,1216,222,226,-11.5,41)
    for west in (True,False):
        x, outside = (1096,-1) if west else (1216,1)
        def panel(mat,a,b,h,H,d=0,w=.2):
            back=x+(d-w)*outside
            front=x+d*outside
            B(mat,min(front,back),max(front,back),a,b,h,H)
        def glass(a,b,h,H,n,m,d):
            panel(CHARCOAL,a,b,h,H,d,.12)
            for i in range(n):
                for j in range(m):
                    l=a+(b-a)*i/n+.145
                    r=a+(b-a)*(i+1)/n-.145
                    z=h+(H-h)*j/m+.15
                    Z=h+(H-h)*(j+1)/m-.15
                    u=x+outside*(d+.045)
                    g.face('glass:253237' if d<-2 else GLAZING[(i+3*j+int(a))%4],(u,l,z),(u,r,z),(u,r,Z),(u,l,Z))
            for i in range(n+1):
                c=a+(b-a)*i/n
                panel(CHARCOAL,c-.122,c+.122,h,H,d+.3,.36)
            for j in range(m+1):
                z=h+(H-h)*j/m
                panel(CHARCOAL,a,b,z-.107,z+.107,d+.23,.28)
        panel('sandbrick',59,75,-11.5,41,0,.82)
        panel('sandbrick',217,222,-11.5,41,0,.82)
        for z in (7,24):
            panel(LIGHT,59,222,z-.55,z+.45,.13,.28)
        def bars(a,b,lo,hi,depth):
            for i in range(25):
                q=a+(b-a)*i/24
                panel('metal:949d9a',q-.041,q+.041,lo,hi,depth,.1)
            for z in (lo,lo+3,hi-.22):
                panel('metal:818b87',a,b,z,z+.17,depth+.04,.16)
        # The central portal has paired curtain walls above a granite spandrel.
        panel('b9b6ad',119,151,-11.5,45.7,1.04,1.82)
        for j in range(10):
            z=-10.9+5.52*j
            panel('85867e',119,151,z,z+.087,1.09,.08)
        for q in range(5):
            a=119.2+q*7.9
            panel('8e8d81',a,a+.083,-10.9,45.6,1.095,.1)
        for a in (121.3,136.95):
            glass(a,a+11.72,12.1,40.9,3,6,1.16)
            glass(a,a+11.72,-7.8,2.4,3,1,1.16)
            panel('7f827a',a-.3,a+12,2.5,2.92,1.94,.9)
            if west:bars(a,a+11.72,-7.8,2.4,1.82)
        panel(LIGHT,134.25,135.95,-11.3,45.5,1.4,.47)
        panel('878f93',118.8,151.2,42.2,45.7,2.52,3.31)
        panel('metal:455458',118.4,151.55,45.56,46.05,2.81,3.76)
        for k,a in enumerate((75,97,151,173,195)):
            for lo,hi in [(-11.5,-8),(2,12),(22,41)]:
                if not (west and k==4 and lo==-11.5):
                    panel('sandbrick',a,a+22,lo,hi,0,.84)
            for z in (-8,12):
                if west and k==4 and z==-8:continue
                panel('sandbrick',a,a+1.8,z,z+10,0,.84)
                panel('sandbrick',a+20.2,a+22,z,z+10,0,.84)
                glass(a+1.8,a+20.2,z,z+10,4,1,-.53)
                panel('metal:282d30',a+1.8,a+20.2,z+4.82,z+5.16,-.21,.4)
                if west:
                    if z<0:
                        bars(a+1.8,a+20.2,z,z+10,.13)
                    else:
                        # Projecting middle sash with a narrow upper vent.
                        for q in (a+8.9,a+13.1):
                            panel(CHARCOAL,q-.21,q+.21,z,z+10,.07,.62)
                        panel(CHARCOAL,a+9.05,a+13.03,z+7.15,z+7.44,.1,.64)
                panel(LIGHT,a+1.35,a+20.65,z-.55,z+.07,.42,1.15)
                panel('615f59',a+1.74,a+20.27,z+9.86,z+10.13,.19,.88)
            # Stepped green glass-block panels under the eaves.
            for c in (a+5.5,a+16.5):
                for half,lo,hi in [(3.41,32.35,38.85),(1.63,29.72,32.35),(.59,27.9,29.72)]:
                    panel('glass:4d7063',c-half,c+half,lo,hi,.12,.24)
                for i in range(5):
                    q=c+(i-2)*1.28
                    panel('a3b39e',q-.071,q+.071,27.9 if i==2 else 29.72 if i in (1,3) else 32.35,38.84,.19,.08)
                for i in range(5):
                    z=32.35+1.27*i
                    panel('a9b9a6',c-3.39,c+3.39,z,z+.13,.185,.08)
        for a in (59,151):
            b=119 if a==59 else 222
            panel('c4c1b5',a,b,38.95,41.84,2.54,3.3)
            panel(ALLOY,a-.08,b+.08,41.75,42.12,2.81,3.54)
            if west:
                for i in range(b-a):
                    u=a+i
                    g.face(SILVER,(1093.7,u,42.1),(1093.7,u+.11,42.1),
                           (1093.7,u+.11,46.34),(1093.7,u,46.34))
                panel(SILVER,a,b,46.23,46.39,2.4,.23)
        if west:
            glass(61.9,70.7,-12.7,-1,2,1,.25)
            panel(LIGHT,60.2,72.6,-.74,.7,5.1,5.3)
            for a in (195,214.6):
                panel('sandbrick',a,a+2.4,BASE,2.3,.1,1)
            glass(197.4,214.6,-10.28,1.2,4,1,-6.14)
            for a in (197.4,214.36):
                B('sandbrick',1096,1102.45,a,a+.24,-10.52,1.47)
            B('stone',1095.8,1102.38,197.4,214.6,-11.61,-10.42)
            B('614f3c',1096.02,1102.41,197.4,214.6,1.03,1.53)
            panel('27373a',195.6,216.4,.7,1.25,6.82,6.88)
            panel('metal:9ba3a8',194.15,218.3,1.21,6.52,7.19,7.35)
            panel(ALLOY,194.1,218.35,6.48,6.73,7.36,7.73)
            for i in range(6):
                a=194.22+4*i
                panel('metal:b5bdc2',a,a+3.91,1.4,6.33,7.36,.21)
            panel(ALLOY,194.07,218.4,1.13,1.42,7.4,7.63)
            # Paired door pulls, upper transom and non-slip threshold.
            for a in (205.53,206.47):
                panel(SILVER,a-.072,a+.072,-7.9,-3.46,-5.34,.28)
            panel('metal:939899',197.4,214.6,-1.77,-1.52,-5.68,.5)
            B('443f39',1095.79,1101.42,199,213,-10.45,-10.36)
            for j in range(9):
                a=199.68+j*1.41
                B('d49c36',1094.2,1095.62,a,a+1.38,-10.43,-10.32)
            for a in (199,206.0,213):
                B('light:f5efdf',1091.5,1092.95,a-.59,a+.59,.52,.74)
            for j in range(3):
                u=1082+2.5*j
                h=BASE+(1.2,2,2.6)[j]
                B('stone',u,1096,196,216,BASE-.06,h)
                B('b7b7ae',u-.05,u+.27,196,216,h-.1,h+.04)
            # Stone access ramp beside the stairs. Keep its kerbs off the driveway.
            for x,X,lift in ((1087.5,1088.2,1.54),(1088.2,1094.3,0),(1094.3,1095.08,1.54)):
                def plane(low,high):
                    return [(x,216,high),(X,216,high),(X,245,low),(x,245,low)]
                g.solid('stone',plane(BASE-.2,BASE-.2),plane(BASE+.16+lift,-10.4+lift))
                if lift:
                    g.solid(LIGHT,plane(BASE+.15+lift,-10.41+lift),plane(BASE+.29+lift,-10.27+lift))
            # The existing steps end at y=216. Match their landing with
            # 12 small rises of 4.45 cm, well below the walking step limit.
            for i in range(12):
                g.obstacles.append([1087.5,1095.08,216+29*i/12,216+29*(i+1)/12,
                                    BASE-.2,-10.4-2.44*(i+.5)/12])
            for a in (196.2,215.73):
                B('494846',1081.8,1084.6,a-1.37,a+1.37,-12.95,-10.02)
                topiary(g,1083.2,a,-10.05,1.73,5.95)
            for a in (74.3,151.72,218.45):
                g.drum('metal:a89a78',1095.51,a,-12.4,39,.34,10)
                for z in (-10,1,13,24,34):g.drum('metal:686353',1095.51,a,z,z+.28,.42,10)
        # Eastern and northern faces have sparse photographic coverage.
        panel('dad8ce',225.92,243.04,BASE,43.94,.07,1.14)
        if west:
            for a in (229.2,236.9):
                glass(a,a+5.4,-10.2,39.8,1,10,.19)
                bars(a,a+5.4,-10.2,-.1,.78)
            for i in range(11):
                z=-11.5+i*5.48
                panel('aba89f',225.96,242.85,z,z+.086,.11,.09)
            for a in (226.4,229,234.8,236.6,242.5):
                panel('a6a69e',a,a+.1,-11.44,43.18,.12,.12)
        else:
            for z in (-7,12,29):glass(230.1,238.4,z,z+8.6,2,1,.2)

    g.group('Changjo • barrel roof and curved south end')
    def arch(t,y,dx=0,dz=0):
        return (1156+(62+dx)*cos(t),y,41+(22.7+dz)*sin(t))
    for j in range(36):
        a=j*pi/36;b=(j+1)*pi/36
        g.face('metal:a3c7a7',arch(a,59),arch(b,59),arch(b,222),arch(a,222))
        for y,side in [(56,-1),(226,1)]:
            pa=arch(a,y,-2);pb=arch(b,y,-2)
            g.face('sandbrick' if side>0 else 'e5dfd1',(pa[0],y,41),(pb[0],y,41),pb,pa)
            g.face('e5dfd1',pa,pb,arch(b,59 if side<0 else 222),arch(a,59 if side<0 else 222))
            # A narrow continuous cap closes the curved rake.
            g.face('efebe0',arch(a,y+side*.12,-2.13,-.82),arch(b,y+side*.12,-2.13,-.82),
                   arch(b,y+side*.12,-1.2,.6),arch(a,y+side*.12,-1.2,.6))
        for y in range(64,220,8):
            g.face('metal:87ac90',arch(a,y,.12,.13),arch(b,y,.12,.13),
                   arch(b,y+.37,.12,.13),arch(a,y+.37,.12,.13))
    g.rod('ada79a',(1156,225.8,54),(1156,226.5,54),6.39,36)
    g.rod('glass:2b3c41',(1156,226.46,54),(1156,226.65,54),5.37,36)
    B(SILVER,1155.77,1156.23,226.58,226.89,48.6,59.4)
    B(SILVER,1150.6,1161.4,226.58,226.89,53.77,54.23)
    B('dad8ce',1096.5,1215.5,226,243,BASE,41)
    B('roof',1096.56,1215.44,225.91,243.1,40.91,42.03)
    south_wall(g)
    lettering(g)
    for x in (1126,1135,1164,1173):
        B('d8d7ca',x,x+7.36,228,234,42.03,46.65)
        g.drum('455057',x+3.68,231,46.65,46.81,2.58,14)


def _tennis(g):
    """Span of the poles and total area follow the original enclosure. Cable
    interpolation lets the high mesh drape gently without thick geometric wires."""
    g.group('Green Club • court and net')
    B=g.box
    # The footprint used for collision extends a little under both neighbours.
    # Keep all steelwork outside the gym eaves and clubhouse wall.
    X,Y=1220.8,73.1
    width,length=1320.9-X,211.25-Y
    # The white tennis net sits towards the gym. Golf stalls back onto the clubhouse.
    cx,cy=1252.26,140.5
    h=BASE+.14
    B('grass',1216,1322.8,71.2,213.2,BASE-.16,h)
    for y in (cy-54.34,cy+54.34,cy-29.26,cy+29.26):
        w=25.1 if abs(y-cy)>40 else 18.8
        B('f6f5e8',cx-w,cx+w,y-.145,y+.145,h,h+.042)
    for dx in (-25.1,-18.8,0,18.8,25.1):
        run=29.26 if dx==0 else 54.34
        B('faf6e8',cx+dx-.14,cx+dx+.14,cy-run,cy+run,h,h+.045)
    for dy in (-54.34,53.55):
        B('f7f6e8',cx-.15,cx+.15,cy+dy,cy+dy+.8,h,h+.046)
    for x in (cx-29.25,cx+29.25):
        g.drum('e6e4d4',x,cy,h,h+4.98,.259,8)
        g.drum('metal:939f8e',x,cy,h,h+.23,.75,10)
    def top(u):return h+4.166+.77*((u-cx)/29.25)**2
    for j in range(12):
        x=cx-29.25+j*4.875;X1=x+4.875
        g.face('net',(x,cy,h),(X1,cy,h),(X1,cy,top(X1)),(x,cy,top(x)),
               uv=[(x*6,0),(X1*6,0),(X1*6,(top(X1)-h)*6),(x*6,(top(x)-h)*6)])
        g.face('faf8ed',(x,cy,top(x)-.26),(X1,cy,top(X1)-.26),(X1,cy,top(X1)),(x,cy,top(x)))
    for j in range(124):
        x=cx-29.25+j*58.5/124
        g.face('2e432e',(x,cy,h),(x+.045,cy,h),(x+.045,cy,top(x)),(x,cy,top(x)))
    B('edece2',cx-.09,cx+.09,cy-.1,cy+.1,h,h+4.18)

    g.group('Green Club • suspension mesh')
    range_frame(g,X,Y,width,length,h,GREEN)
    driving_bays(g,h)
    for j in range(6):
        x=1219+j*20
        g.tree(x,58,g.height(x,58),15.1,43+(j%3)*5)
        # Understory between the net and the rear embankment.
        g.tree(x-7,60,g.height(x-7,60),13.7,22+(j%2)*4)
        g.shrub(x,64,g.height(x,64),10.4,17.1)
        g.shrub(x+8,61,g.height(x+8,61),8.45,13.4+j%3)
    for j in range(10):
        y=78+16*j
        g.tree(1333,y,g.height(1333,y),13.1,37+(j%4)*5)
        g.shrub(1330,y,g.height(1330,y),10.85,15.4+j%3)
        if j%2==0:
            g.instances.append(('pine',1339,y+10,g.height(1339,y+10),12.4,49.2))


def _clubhouse(g):
    g.group('Green Club • clubhouse and entry')
    B=g.box
    tile='3a3939'
    def rake(a,b,c,d):
        g.face(tile,a,b,c,d)
        g.rod('metal:383435',a,b,.34,6)
    B('sandbrick',1232.8,1340.8,213.2,257.2,BASE,4)
    B('e4d7cb',1232.7,1340.87,213.5,257.46,-10.72,-10.31)
    B('edeadf',1232.52,1340.96,213.03,257.43,BASE,-11.2)
    B('e6dcc7',1232.53,1340.9,213.1,257.56,-9.8,-9.44)
    for x in (1232.8,1340.8):
        g.face('sandbrick',(x,213.2,4),(x,257.2,4),(x,235.2,12.5))
    for y in (210.2,260.2):
        rake((1230.8,y,4),(1342.8,y,4),(1342.8,235.2,12.5),(1230.8,235.2,12.5))
        for x in (1230.8,1342.8):
            g.face('52483f',(x,y,3.22),(x,y,4.01),(x,235.2,12.51),(x,235.2,11.72))
        for j in range(1,14):
            u=y+(235.2-y)*j/14;z=4+8.5*j/14+.025
            g.face('393734',(1230.8,u,z),(1342.8,u,z),(1342.8,u+.07,z+.036),(1230.8,u+.07,z+.036))
    g.rod('3d3938',(1230.8,235.2,12.54),(1342.8,235.2,12.54),.47,8)
    # Entrance offset is inferred from the photograph. The return is shallow.
    B('sandbrick',1232.8,1254.8,257.2,261.2,BASE,4.19)
    g.face('sandbrick',(1232.8,261.2,4.19),(1254.8,261.2,4.19),(1243.8,261.2,10.1))
    # Close the gable's return above the main roof and the pale soffit below it.
    for x in (1232.8,1254.8):
        g.face('sandbrick',(x,257.2,4.1),(x,261.2,4.1),(1243.8,261.2,10.25),(1243.8,257.2,10.25))
    g.face('af9e8d',(1231.1,263.12,3.52),(1256.5,263.12,3.52),(1243.8,263.12,10.28))
    B('b9ad98',1231.1,1256.5,261.2,263.16,3.26,3.52)
    for x in (1231.1,1256.5):
        rake((x,263.2,3.61),(1243.8,263.2,10.45),(1243.8,240,10.45),(x,240,3.61))
        g.rod('322f2e',(x,263.2,3.45),(1243.8,263.2,10.28),.52,6)
    B('eee9dc',1232.7,1254.9,261.17,261.43,BASE,-11.25)
    B('9c9b8f',1238.6,1249.0,261.15,261.56,-11.48,-.8)
    for x in (1238.9,1243.91):
        B('e9e8dd',x,x+4.77,261.55,261.68,-11.36,-1.17)
        g.drum(ALLOY,x+(4.08 if x<1243 else .51),261.82,-6.45,-4.93,.119,6)
    B(LIGHT,1238.25,1249.3,261.05,262.6,-1.15,-.72)
    g.obstacles.append([1232.8,1254.8,257.2,261.2,BASE,4.18])
    for j in range(2):
        g.obstacles.append([1234.5,1252,261.2,264.5+j*1.42,BASE-.06,-11.35-.8*j])
        B('stone',1234.5,1252,261.2,264.5+j*1.42,BASE-.06,-11.35-.8*j)
    B('958779',1261.5,1277.0,257.17,257.58,-6.25,.27)
    B('625f55',1261.78,1276.72,257.53,257.68,-6.03,.05)
    g.sign('sign-greenclub.png',(1262.86,257.78,-4.9),(1275.88,257.78,-4.9),
           (1275.88,257.78,-1.38),(1262.86,257.78,-1.38))
    for x,y in [(1242,261.2),(1244,261.2),(1258,257.2),(1274,257.2),(1289,257.2)]:
        B('414140',x-.53,x+.53,y,y+1.6,1.07,1.58)
        B('e6e6ce',x-.46,x+.46,y+1.59,y+1.67,1.1,1.45)
    B('dbdacd',1234.46,1237.58,261.21,261.42,-5.2,-.14)
    for z in (-4.2,-3.52,-2.84,-2.16,-1.48):
        B('748083',1234.76,1237.28,261.42,261.52,z,z+.15)
    g.drum(ALLOY,1232.56,261.51,BASE,4.1,.25,8)
    g.drum(ALLOY,1255.16,257.8,BASE,4.1,.25,8)
    # Retain the secondary entrance in the surveyed collision hull.
    B('sandbrick',1278.8,1294.8,257.2,261.2,BASE,1.03)
    B('metal:454947',1282.21,1291.38,261.14,261.37,BASE+.72,-1.09)
    for x in (1282.61,1286.99):
        B('glass:4a5650',x,x+4.02,261.35,261.49,BASE+1.26,-1.42)
    B('metal:3a3938',1278.32,1295.21,256.6,262.31,1.02,1.71)
    # Auxiliary building at the southeast corner, clipped to the scene boundary.
    B('dfd7be',1296.8,1342,247.2,297.2,BASE,6)
    B('968679',1296.59,1342,247.1,297.4,BASE,-10.63)
    # The west side is a low brick screen under a green steel canopy.
    B('brick',1295.8,1296.85,257.3,297.33,BASE,-3.74)
    B('8c796a',1295.49,1296.9,257.1,297.45,-3.76,-3.28)
    B('glass:354d46',1296.41,1296.88,257.1,297.32,-3.3,2.47)
    for y in (258,269,278,286,296.8):
        B('metal:447764',1295.94,1296.7,y,y+.31,-3.56,3.1)
    B('metal:417864',1292.16,1297.1,256.2,297.73,1.64,2.52)
    B('74a895',1292.01,1292.18,256.16,297.82,1.85,2.5)
    for y in (276.72,294.05):
        B('sandbrick',1294.05,1296.87,y,y+2.68,BASE,1.73)
        B('b9b1a0',1293.84,1296.95,y-.24,y+2.93,.86,1.72)
    for y in (279.4,286.72):
        B('cfccc0',1295.11,1295.93,y,y+7.25,BASE+.31,1.15)
        for z in (-11.72,-6.91,-1.76):
            B('696f65',1295.02,1295.16,y+.47,y+6.78,z,z+1.59)
            for i in range(6):
                u=y+.46+1.045*i
                for d in (-1,1):
                    a,b=(u,u+1.04) if d<0 else (u+1.04,u)
                    g.face('d2d4c7',(1294.96,a,z),(1294.96,b,z+1.51),
                           (1294.96,b,z+1.74),(1294.96,a,z+.23))
    for x in (1303,1315,1327):
        B('5a5451',x,x+7.4,297.1,297.55,-8,1.15)
        B('glass:475758',x+.3,x+7.1,297.53,297.64,-7.7,.8)
    outline=[(1294,244,6),(1343,244,6),(1343,300,6),(1294,300,6)]
    B('d7cabb',1294,1343,244,300,5.25,6)
    for j in range(4):
        g.face('955146',outline[j-1],outline[j],(1319,272,15))
        g.rod('774339',outline[j],(1319,272,15),.29,6)
        for step in range(1,16):
            t=step/16
            def layer(pt,h):
                return (pt[0]*(1-h)+1319*h,pt[1]*(1-h)+272*h,6.08+9*h)
            g.face('763c33',layer(outline[j-1],t),layer(outline[j],t),
                   layer(outline[j],t+.01),layer(outline[j-1],t+.01))
    B('ded2c2',1314,1324,269,275,13.6,16.2)


def _terrace(g):
    """Finish laid over the existing terrain. Preserve the east ramp and the
    shared 13-unit drop from the sports field to the two entrance aprons."""
    g.group('Changjo • sidewalk, slope and parking')
    B=g.box
    def tile(mat,x,y,X,Y):
        def p(a,b):return (a,b,g.height(a,b)+.065)
        a,b,c,d=p(x,y),p(X,y),p(X,Y),p(x,Y)
        g.face(mat,a,b,d)
        g.face(mat,b,c,d)
    def section(mat,x,X,y,Y):
        for u in range(x,X,2):
            for v in range(y,Y,2):
                tile(mat,u,v,min(u+2,X),min(v+2,Y))
    # Final metres of the field approach descend and turn south at the entrance.
    for x in range(1024,1096,2):
        for y in range(100,268,2):
            road=(1058<=x<1086 and y<188) or (x<1086 and 173<=y<227+.19*(x-1024)) or (
                1061+.346*(y-203)<x<1084+.29*(y-203) and y>=203)
            if road:tile('asphalt',x,y,x+2,y+2)
            elif x>=1086:
                tile('walk',x,y,x+2,y+2)
    # Wrap the south edge of the east parking ramp into the forecourt.
    section('asphalt',1096,1102,258,298)
    # Flare from the service road into the marked parking bays.
    def edge(y):
        return 1084+.16*(y-298)+max(0,y-346)*1.19
    for y in range(298,364,2):
        # Taper the paved edge without the stair-step left by a rectangular grid.
        x=2*int(max(edge(y),edge(y+2))//2)+2
        section('asphalt',x,1118,y,y+2)
        corners=((edge(y),y),(x,y),(x,y+2),(edge(y+2),y+2))
        g.face('asphalt',*((a,b,g.height(a,b)+.065) for a,b in corners))
    # The surveyed centreline of the service drive ends at (1132,302).
    # Tie the last four rows of the apron into that grade instead of bridging it.
    B('asphalt',1102,1247,256.01,294,BASE-.12,BASE+.095)
    section('asphalt',1102,1248,294,298)
    section('asphalt',1118,1156,298,302)
    B('asphalt',1247,1296.64,257.57,297.85,BASE-.11,BASE+.09)
    section('walk',1096,1102,247,258)
    B('walk',1102,1216,242.9,256.01,BASE-.15,BASE+.14)
    for x in range(1102,1235,11):
        B('f2eee2',x-.14,x+.14,256.31,276.54,BASE+.1,BASE+.164)
        if x<1234:
            for u in (x+1.4,x+6):
                B('2e3030',u,u+3.72,258.5,259.55,BASE+.12,BASE+.8)
                for i in (.13,2.21):
                    B('e7b33c',u+i,u+i+1.36,258.43,259.62,BASE+.22,BASE+.87)
    B('edece2',1102,1234.12,256.22,256.48,BASE+.099,BASE+.149)
    B('edece2',1170,1294.5,297.38,297.65,BASE+.099,BASE+.149)
    # Curved curb and hedge at the inside of the right turn.
    for i in range(12):
        def corner(angle,r):
            t=angle*pi/24
            x=1169.5-r*cos(t)
            y=317.5-r*sin(t)
            return (x,y,g.height(x,y))
        for r,R,z,col in ((19.9,20.92,.75,'concrete'),(21.68,22.07,.159,'ebe8da')):
            pts=[corner(i,r),corner(i+1,r),corner(i+1,R),corner(i,R)]
            g.solid(col,[(x,y,h-.1) for x,y,h in pts],[(x,y,h+z) for x,y,h in pts])
        if i%2==0:
            x,y,z=corner(i,17.84)
            g.shrub(x,y,z,2.87,3.02)
    for x in range(1168,1225,5):
        g.shrub(x,300.4,g.height(x,300.4),3.07,3.24)
    entry_pine(g,1180,302.6)
    for x in (1214,1259):
        g.instances.append(('pine',x,317,g.height(x,317),13.55,32+(x%3)*2.8))
    for x in (1305,1321,1337):
        g.instances.append(('pine',x,302,g.height(x,302),15.2,43+(x%3)*3.3))
    g.instances.append(('tree',1337,203,g.height(1337,203),19.8,50))
    for x in range(1228,1290,6):
        g.shrub(x,300.5,g.height(x,300.5),3.55,3.14)
    # Raised green apron and brick planter beside the clubhouse.
    B('concrete',1255,1296.36,258.06,279.12,BASE+.1,BASE+.74)
    B('356e54',1255.47,1296.12,258.31,278.71,BASE+.73,BASE+.87)
    B('brick',1291.78,1296.65,261.21,276,BASE+.85,-6.13)
    B('9b8776',1291.54,1296.67,261.18,276.24,-6.15,-5.71)
    for y in (263,267,271,275):g.shrub(1294,y,-5.67,2.36,4.5)
    # Trimmed conifers flank the curved end, leaving open access to the net.
    for x,y,r,h in ((1130,253,3.44,16.8),(1172,253,3.68,10.35),
                    (1179,252,3.71,7.2),(1210,249,3.97,11.34),(1228,249,3.74,10.51)):
        topiary(g,x,y,BASE+.11,r,h)
    for j in range(16):
        y=94+j*6.37
        g.shrub(1086.7,y,g.height(1086.7,y),3.56,2.94)
    for y in (77,99,118,135,150,166,182):
        z=g.height(1091,y)
        topiary(g,1091,y,z,4.51,11.6+y%4)
    B('grass',1086,1093,90,188,BASE-.31,BASE+.19)
    # The brick landing and drain run along the feet of the three steps.
    for y in range(192,221,2):
        for x in (1076,1078,1080):
            z,Z=g.height(x,y)+.21,g.height(x+2,y)+.21
            g.face('sandbrick',(x,y,z),(x+2,y,Z),(x+2,y+2,g.height(x+2,y+2)+.21),
                   (x,y+2,g.height(x,y+2)+.21))
    for y in range(96,241,2):
        a,b=g.height(1076,y)+.16,g.height(1076,y+2)+.16
        g.face('484d4b',(1075.4,y,a),(1076,y,a),(1076,y+2,b),(1075.4,y+2,b))
        if y<192:
            g.face('d3d1bd',(1074.7,y,a),(1075,y,a),(1075,y+2,b),(1074.7,y+2,b))
    for j in range(10):
        y=223+j*2.8
        g.shrub(1085.5,y,g.height(1085.5,y),2.19,2.48)
    # Broken white edge line along the access road.
    for y in range(108,240,7):
        x=1073.4
        z,Z=g.height(x,y)+.26,g.height(x,y+4)+.26
        g.face('eeeadf',(x,y,z),(x+.32,y,z),(x+.32,y+4,Z),(x,y+4,Z))
    # Low stainless wheel stop returned into the pavement at both ends.
    def rail(x):
        return x,216.5,g.height(x,216.5)+2.21
    for x in (1049.25,1055.25):
        g.drum(SILVER,x,216.5,g.height(x,216.5),rail(x)[2],.19,7)
    g.rod(SILVER,rail(1049.25),rail(1055.25),.22,8)
    for x,col in ((1054.41,'b34028'),(1054.64,'daa537')):
        g.rod(col,rail(x),rail(x+.14),.23,8)
    for x,y in ((1062.4,216.9),(1069.4,216.9)):
        z=g.height(x,y)
        g.drum('metal:185190',x,y,z,z+4.02,.29,8)
        for h in (3.29,3.62):
            g.drum(LIGHT,x,y,z+h,z+h+.16,.31,8)
    for x,y in ((1050,124),(1053,151),(1080,305)):
        g.tree(x,y,g.height(x,y),9.3,34.7)
    # All vehicles remain in the marked bays, clear of the access ramp.
    for x,heading,paint,suv in (
        (1118.5,pi,'b4b1aa',False),(1129.5,pi,'d5d7d3',True),
        (1140.5,pi,'ecece6',True),(1151.5,0,'23242b',True),
        (1217.5,0,'292a2c',False)):
        car(g,x,266.4,heading,paint,suv)
        if heading==pi:
            # Bumper trim, licence plate surround and tailgate lights.
            B('metal:4c5350',x-1.41,x+1.41,276.29,276.5,-10.85,-9.96)
            B('e8e6dc',x-1.21,x+1.21,276.5,276.57,-10.74,-10.08)
            for a in (-3.27,2.85):
                B('982029',x+a,x+a+.42,276.18,276.45,-11.09,-9.37)
            B('metal:54585b',x-3.2,x+3.2,276.15,276.46,-11.64,-11.37)
    car(g,1241,306,-pi/2,'303130')
