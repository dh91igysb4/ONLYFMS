"""Eastern athletic terrace. Coordinates follow the shared campus grid, X east/Y south."""
from math import cos, pi, sin, sqrt

BASE = -13
SILVER = 'metal:9aa3a5'
LIGHT = 'e5e1d3'
ALLOY = 'metal:4b555b'
CHARCOAL = 'metal:273338'
GREEN = 'metal:296b52'
GLAZING = ('glass:303f45', 'glass:35464e', 'glass:29383f', 'glass:40515a')


def build(g):
    _changjo(g)
    _tennis(g)
    _clubhouse(g)
    _terrace(g)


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
                    g.face(GLAZING[(i+3*j+int(a))%4],(u,l,z),(u,r,z),(u,r,Z),(u,l,Z))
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
        # Central stone portal has two full-height gridded panes.
        panel('b9b6ad',119,151,-11.5,45.7,1.04,1.82)
        for j in range(10):
            z=-10.9+5.52*j
            panel('85867e',119,151,z,z+.087,1.09,.08)
        for q in range(5):
            a=119.2+q*7.9
            panel('8e8d81',a,a+.083,-10.9,45.6,1.095,.1)
        for a in (121.3,136.95):
            glass(a,a+11.72,-6.4,36.9,3,7,1.16)
            for h in (5,22):
                panel('898e8b',a-.3,a+12,h,h+1.55,1.61,.5)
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
                panel('metal:282d30',a+1.8,a+20.2,z+2.16,z+2.36,-.21,.39)
                panel(LIGHT,a+1.35,a+20.65,z-.55,z+.07,.42,1.15)
                panel('615f59',a+1.74,a+20.27,z+9.86,z+10.13,.19,.88)
            # Stepped green glass-block panels under the eaves.
            for c in (a+5.5,a+16.5):
                for half,lo,hi in [(3.41,32.35,38.85),(1.63,29.72,32.35),(.59,27.9,29.72)]:
                    panel('glass:4d7063',c-half,c+half,lo,hi,.12,.24)
                for i in range(5):
                    q=c+(i-2)*1.28
                    panel('74907c',q-.054,q+.054,27.9 if i==2 else 29.72 if i in (1,3) else 32.35,38.84,.19,.08)
                for i in range(5):
                    z=32.35+1.27*i
                    panel('728572',c-3.39,c+3.39,z,z+.094,.185,.08)
        for a in (59,151):
            b=119 if a==59 else 222
            panel('c4c1b5',a,b,38.95,41.84,2.54,3.3)
            panel(ALLOY,a-.08,b+.08,41.75,42.12,2.81,3.54)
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
            g.sign('sign-changjo.png',(1088.72,197.4,1.71),(1088.72,214.95,1.71),
                   (1088.72,214.95,6.1),(1088.72,197.4,6.1))
            for a in (199,206.0,213):
                B('light:f5efdf',1091.5,1092.95,a-.59,a+.59,.52,.74)
            for j in range(3):
                u=1082+2.5*j
                h=BASE+(1.2,2,2.6)[j]
                B('stone',u,1096,196,216,BASE-.06,h)
                B('b7b7ae',u-.05,u+.27,196,216,h-.1,h+.04)
            # Sloping stone wing, planters and the exterior air conditioner.
            B('concrete',1082,1096,216,221.6,-13.02,-10.31)
            B('e5e1d5',1081.91,1096.2,215.9,221.7,-10.32,-10.02)
            for a in (196.2,216):
                g.drum('695548',1083.2,a,-12.3,-10.12,1.38,9)
                g.shrub(1083.2,a,-10.14,1.75,3.61)
            B('cbcaba',1090.5,1094,221.5,228,-12.85,-8.21)
            g.rod('45494b',(1090.15,224.7,-10.57),(1090.52,224.7,-10.57),1.82,18)
            for j in range(9):
                u=223.1+.4*j
                B('c4c2b9',1090.01,1090.18,u,u+.073,-12.2,-8.94)
            for a in (74.3,151.72,218.45):
                g.drum('metal:a89a78',1095.51,a,-12.4,39,.34,10)
                for z in (-10,1,13,24,34):g.drum('metal:686353',1095.51,a,z,z+.28,.42,10)
        # Eastern and northern faces have sparse photographic coverage.
        panel('dad8ce',225.92,242.92,BASE,43.6,.07,1)
        if west:
            for a in (229.2,236.9):glass(a,a+5.4,-10.2,39.8,1,7,.19)
        else:
            for z in (-7,12,29):glass(230.1,238.4,z,z+8.6,2,1,.2)

    g.group('Changjo • barrel roof and curved south end')
    def arch(t,y,dx=0,dz=0):
        return (1156+(62+dx)*cos(t),y,41+(19+dz)*sin(t))
    for j in range(36):
        a=j*pi/36;b=(j+1)*pi/36
        g.face('metal:a3c7a7',arch(a,59),arch(b,59),arch(b,222),arch(a,222))
        for y,side in [(56,-1),(226,1)]:
            pa=arch(a,y,-2);pb=arch(b,y,-2)
            g.face('e5dfd1',(pa[0],y,41),(pb[0],y,41),pb,pa)
            g.face('e5dfd1',pa,pb,arch(b,y-side*3),arch(a,y-side*3))
            # A narrow continuous cap closes the curved rake.
            g.face('efebe0',arch(a,y+side*.12,-2.13,-.82),arch(b,y+side*.12,-2.13,-.82),
                   arch(b,y+side*.12,-1.2,.6),arch(a,y+side*.12,-1.2,.6))
        for y in range(64,220,8):
            g.face('metal:87ac90',arch(a,y,.12,.13),arch(b,y,.12,.13),
                   arch(b,y+.37,.12,.13),arch(a,y+.37,.12,.13))
    g.rod('ada79a',(1156,225.8,52),(1156,226.5,52),6.39,36)
    g.rod('glass:2b3c41',(1156,226.46,52),(1156,226.65,52),5.37,36)
    B(SILVER,1155.77,1156.23,226.58,226.89,46.6,57.4)
    B(SILVER,1150.6,1161.4,226.58,226.89,51.77,52.23)
    B('dad8ce',1096.5,1215.5,226,243,BASE,41)
    B('roof',1096.56,1215.44,225.91,243.1,40.91,42.03)
    def front(x):
        return 47.5+sqrt(204.5**2-(x-1156)**2)
    for i in range(24):
        x=1096+5*i;X=x+5
        y=front(x);Y=front(X)
        for h,H,offset,mat in [(BASE,-11.5,.11,'827f73'),(-11.5,43.6,0,'dedcd2'),(7,7.62,.22,'f0ede2'),
                               (24,24.62,.22,'f0ede2'),(43.58,43.96,.26,LIGHT)]:
            g.face(mat,(x,y+offset,h),(X,Y+offset,h),(X,Y+offset,H),(x,y+offset,H))
        g.face('roof',(x,242.01,42),(X,242.01,42),(X,Y,42),(x,y,42))
        g.face(LIGHT,(x,y-1,43.89),(X,Y-1,43.89),(X,Y+.23,43.89),(x,y+.23,43.89))
        g.face(LIGHT,(x,y-1,42),(X,Y-1,42),(X,Y-1,43.89),(x,y-1,43.89))
        g.drum(SILVER,x,y-.4,43.8,48.9,.127,6)
        for h in (46.23,48.9):
            g.rod(SILVER,(x,y-.4,h),(X,Y-.4,h),.126,6)
    for z in (-7,12,29):
        B(CHARCOAL,1150,1162,251.6,252.26,z,z+8.65)
        for x in (1150.47,1156.22):
            B('glass:435353',x,x+5.33,252.25,252.34,z+.5,z+8.17)
        B('dad5c3',1149.72,1162.28,251.9,252.72,z-.52,z)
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
    X,Y=1218.4,71.2
    width,length=1322.8-X,212.1-Y
    # Court west of the centre of the enclosure, toward Changjo as in photo 15.
    cx,cy=1248,141
    h=BASE+.14
    B('grass',1216,X+width,Y,213.2,BASE-.16,h)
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
    for j in range(12):
        x=cx-29.25+j*4.875;X1=x+4.875
        def top(u):return h+4.166+.77*((u-cx)/29.25)**2
        g.face('net',(x,cy,h),(X1,cy,h),(X1,cy,top(X1)),(x,cy,top(x)),
               uv=[(x*6,0),(X1*6,0),(X1*6,(top(X1)-h)*6),(x*6,(top(x)-h)*6)])
        for r in range(1,8):
            g.rod('324139',(x,cy,h+r*.5),(X1,cy,h+r*.5),.029,4)
        g.face('faf8ed',(x,cy,top(x)-.26),(X1,cy,top(X1)-.26),(X1,cy,top(X1)),(x,cy,top(x)))
    for j in range(124):
        x=cx-29.25+j*58.5/124
        g.rod('2e432e',(x,cy,h),(x,cy,top(x)-.1),.026,4)
    B('edece2',cx-.09,cx+.09,cy-.1,cy+.1,h,h+4.18)

    g.group('Green Club • suspension mesh')
    def upper(x,y):
        u=(x-X)/width;v=(y-Y)/length
        return 46-8.9*sin(pi*u)**2-2.35*sin(pi*v)**2-1.07*sin(4*pi*u)**2-1.1*sin(5*pi*v)**2
    def steel(x,y):
        high=upper(x,y)
        for dx,dy in ((-.69,-.5),(.69,-.5),(0,.8)):
            g.rod(GREEN,(x+dx,y+dy,h),(x+dx*.55,y+dy*.55,high),.15,5)
        for k in range(9):
            def side(i):
                f=i/9
                return (x+(-1)**i*(.69-.31*f),y-.52+.22*f,h+f*(high-h))
            g.rod('metal:226046',side(k),side(k+1),.094,4)
        g.drum(GREEN,x,y,h,h+.54,1.06,6)
    for j in range(5):
        for y in (Y,Y+length):steel(X+j*width/4,y)
    for j in range(1,5):
        for x in (X,X+width):steel(x,Y+length*j/5)
    # North, approach, and both side nets with green windscreen at the base.
    for edge in range(4):
        count=16 if edge<2 else 20
        def point(u):
            if edge<2:return (X+u*width,Y+edge*length)
            return (X+(edge-2)*width,Y+u*length)
        for j in range(count):
            a=point(j/count); b=point((j+1)/count)
            # Offset both sets of reinforcement from the lower windscreen,
            # the safety net and each other. One step is 14 mm at scene scale.
            dx,dy=(.39 if edge==2 else -.39,0) if edge>=2 else (0,.39 if edge==0 else -.39)
            def layer(p,step):
                return (p[0]+dx*step/6,p[1]+dy*step/6)
            if edge!=3:
                g.face('275946',(*a,h),(*b,h),(*b,-6.46),(*a,-6.46))
            A=(*a,upper(*a));C=(*b,upper(*b))
            u,v=layer(a,1),layer(b,1)
            g.face('net',(*u,h),(*v,h),(*v,C[2]),(*u,A[2]))
            # A secondary fine windscreen follows the suspension grid.
            g.face('net',(a[0]+dx,a[1]+dy,h),(b[0]+dx,b[1]+dy,h),
                   (b[0]+dx,b[1]+dy,C[2]),(a[0]+dx,a[1]+dy,A[2]),
                   uv=[(j*26,0),((j+1)*26,0),((j+1)*26,3.4*(C[2]-h)),(j*26,3.4*(A[2]-h))])
            # Wide woven reinforcement stays legible at a distance.
            for i in range(5):
                q=(j+i/5)/count
                m=point(q);n=point(q+.003/count*5)
                u,v=layer(m,2),layer(n,2)
                g.face('267353',(*u,h),(*v,h),(*v,upper(*n)),(*u,upper(*m)))
            u,v=layer(a,3),layer(b,3)
            for i in range(1,30):
                z=h+(A[2]-h)*i/30;Z=h+(C[2]-h)*i/30
                g.face('387a5e',(*u,z),(*v,Z),(*v,Z+.102),(*u,z+.102))
            for z in (5,20):
                g.rod('275c4b',(*a,z),(*b,z),.056,4)
            g.rod(GREEN,A,C,.1,4)
    for i in range(16):
        for j in range(20):
            def roof(q,s):
                x=X+q*width/16;y=Y+s*length/20
                return (x,y,upper(x,y))
            a,b,c,d=roof(i,j),roof(i+1,j),roof(i+1,j+1),roof(i,j+1)
            g.face('net',a,b,c,d)
            if i%4==0:g.rod(GREEN,a,d,.065,4)
            if j%4==0:g.rod(GREEN,a,b,.065,4)
    # Target hung on the back screen.
    for radius,tone in ((4,'e1d7b0'),(3.33,'376758'),(2.28,'eee7c9'),(1.6,'a95e46'),(.92,'efe3cb')):
        g.rod(tone,(cx,Y+.28,24.2),(cx,Y+.73-.095*radius,24.2),radius,24)
    for j in range(6):
        x=1219+j*20
        g.tree(x,58,g.height(x,58),15.1,43+(j%3)*5)
        # Understory between the net and the rear embankment.
        g.tree(x-7,60,g.height(x-7,60),13.7,22+(j%2)*4)
        g.shrub(x,64,g.height(x,64),10.4,17.1)
        g.shrub(x+8,61,g.height(x+8,61),8.45,13.4+j%3)
    for j in range(6):
        y=87+22*j
        g.tree(1333,y,g.height(1333,y),10.1,41+j*3)


def _clubhouse(g):
    g.group('Green Club • clubhouse and entry')
    B=g.box
    tile='474341'
    def rake(a,b,c,d):
        g.face(tile,a,b,c,d)
        g.rod('metal:383435',a,b,.34,6)
    B('brick',1232.8,1340.8,213.2,257.2,BASE,4)
    B('e4d7cb',1232.7,1340.87,213.5,257.46,-10.72,-10.31)
    B('edeadf',1232.52,1340.96,213.03,257.43,BASE,-11.2)
    B('e6dcc7',1232.53,1340.9,213.1,257.56,-9.8,-9.44)
    for x in (1232.8,1340.8):
        g.face('brick',(x,213.2,4),(x,257.2,4),(x,235.2,12.5))
    for y in (210.2,260.2):
        rake((1230.8,y,4),(1342.8,y,4),(1342.8,235.2,12.5),(1230.8,235.2,12.5))
        for j in range(1,14):
            u=y+(235.2-y)*j/14;z=4+8.5*j/14+.025
            g.face('393734',(1230.8,u,z),(1342.8,u,z),(1342.8,u+.07,z+.036),(1230.8,u+.07,z+.036))
    g.rod('3d3938',(1230.8,235.2,12.54),(1342.8,235.2,12.54),.47,8)
    # Entrance offset is inferred from the photograph. The return is shallow.
    B('brick',1232.8,1254.8,257.2,261.2,BASE,4)
    g.face('brick',(1232.8,261.2,4),(1254.8,261.2,4),(1243.8,261.2,10.1))
    for x in (1231.1,1256.5):
        rake((x,263.2,3.61),(1243.8,263.2,10.45),(1243.8,240,10.45),(x,240,3.61))
        g.rod('322f2e',(x,263.2,3.45),(1243.8,263.2,10.28),.52,6)
    B('eee9dc',1232.7,1254.9,261.17,261.43,BASE,-11.25)
    B('9c9b8f',1238.6,1249.0,261.15,261.56,-11.48,-.8)
    for x in (1238.9,1243.91):
        B('e9e8dd',x,x+4.77,261.55,261.68,-11.36,-1.17)
        g.drum(ALLOY,x+(4.08 if x<1243 else .51),261.82,-6.45,-4.93,.119,6)
    B(LIGHT,1238.25,1249.3,261.05,262.6,-1.15,-.72)
    for j in range(2):
        B('stone',1234.5,1252,261.2,264.5+j*1.42,BASE-.06,-11.35-.8*j)
    B('505354',1261.5,1277.0,257.17,257.58,-6.25,.27)
    B('384342',1261.78,1276.72,257.53,257.68,-6.03,.05)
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
    # Auxiliary building at the southeast corner, clipped to the scene boundary.
    B('dfd7be',1296.8,1342,247.2,297.2,BASE,6)
    B('968679',1296.59,1342,247.1,297.4,BASE,-10.63)
    for y in (254,266,278,290):
        B('5a5451',1296.48,1296.8,y,y+5.8,-8,1.15)
        B('glass:435254',1296.39,1296.54,y+.3,y+5.5,-7.6,.74)
    for x in (1303,1315,1327):
        B('5a5451',x,x+7.4,297.1,297.55,-8,1.15)
        B('glass:475758',x+.3,x+7.1,297.53,297.64,-7.7,.8)
    outline=[(1294,244,6),(1343,244,6),(1343,300,6),(1294,300,6)]
    B('d7cabb',1294,1343,244,300,5.25,6)
    for j in range(4):
        g.face('955146',outline[j-1],outline[j],(1319,272,15))
        g.rod('774339',outline[j],(1319,272,15),.29,6)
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
            road=(x<1086 and 187+.095*(x-1024)<=y<211+.19*(x-1024)) or (
                1061+.346*(y-203)<x<1084+.29*(y-203) and y>=203)
            if road:tile('asphalt',x,y,x+2,y+2)
            elif x>=1066 and x<1086 and y<190:
                tile('grass',x,y,x+2,y+2)
            elif x>=1086:
                tile('walk',x,y,x+2,y+2)
    # Wrap the south edge of the east parking ramp into the forecourt.
    section('asphalt',1096,1102,258,298)
    B('asphalt',1102,1247,256.01,297.85,BASE-.12,BASE+.095)
    B('asphalt',1247,1296.64,257.57,297.85,BASE-.11,BASE+.09)
    section('walk',1096,1102,247,258)
    B('walk',1102,1216,251.86,256.01,BASE-.15,BASE+.14)
    for x in range(1102,1254,11):
        B('f2eee2',x-.14,x+.14,256.31,275.7,BASE+.1,BASE+.164)
        if x<1241:
            for u in (x+1.4,x+6):
                B('2e3030',u,u+3.72,258.5,259.55,BASE+.12,BASE+.8)
                for i in (.13,2.21):
                    B('e7b33c',u+i,u+i+1.36,258.43,259.62,BASE+.22,BASE+.87)
    for y in (256.22,297.38):
        B('edece2',1102,1245.2,y,y+.26,BASE+.099,BASE+.149)
    B('ece8d8',1244.81,1245.22,276.1,297.61,BASE+.099,BASE+.145)
    # Raised green apron and brick planter beside the clubhouse.
    B('concrete',1255,1296.36,258.06,279.12,BASE+.1,BASE+.74)
    B('356e54',1255.47,1296.12,258.31,278.71,BASE+.73,BASE+.87)
    B('brick',1287.4,1296.65,258,276,BASE+.85,-6.13)
    B('9b8776',1286.95,1296.67,257.92,276.24,-6.15,-5.71)
    for y in (261,266,271,275):g.shrub(1291,y,-5.67,3.56,4.5)
    for k in range(4):
        x=1160+14*k
        g.shrub(x,253.95,BASE+.14,1.98,2.76)
    for x in (1219.2,1223.42,1227.3,1230.62):
        g.shrub(x,255.19,BASE+.2,2.53,3.74 if x<1227 else 5.01)
    for j in range(13):
        y=110+j*6.29
        x=1077+2.6*sin(j)
        g.shrub(x,y,g.height(x,y)-.64,5.31,4.27+j%3)
    for j in range(17):
        y=96+j*5.46
        g.shrub(1086.7,y,g.height(1086.7,y),3.56,2.94)
    for y in (76,95,115,137,161,174,185,225):
        z=g.height(1092,y)
        g.shrub(1092,y,z,3.17,4.92)
    for y in (195.9,214.9):
        z=g.height(1078,y)
        for d in (0,2.72):
            g.drum('metal:77797b',1078,y+d,z,z+1.84,.108,7)
        g.rod('d4604e',(1078,y,z+1.84),(1078,y+2.72,z+1.84),.14)
    B('grass',1086,1093,90,188,BASE-.31,BASE+.19)
    # Low red and white parking barriers.
    for x,y in [(1084,187),(1085,223)]:
        z=g.height(x,y)
        g.drum('414043',x,y,z,z+.17,1.24,8)
        g.drum('c9543b',x,y,z+.16,z+3.22,.48,8)
        g.drum(LIGHT,x,y,z+2.13,z+2.7,.51,8)
    for x,y in [(1073,124),(1084,305)]:
        g.tree(x,y,g.height(x,y),9.3,34.7)
