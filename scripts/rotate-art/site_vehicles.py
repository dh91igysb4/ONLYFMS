"""Stationary campus vehicles. Axes are lateral, nose, up in the local frame."""
from math import cos, sin, pi


def car(g, x, y, heading, paint, suv=False):
    g.group('Parked cars')
    c, s = cos(heading), sin(heading)
    def xy(u, v):
        return x+c*u+s*v, y-s*u+c*v
    # Use both axles for the grade, so all tyres meet the road on a slope.
    h0, h1 = (g.height(*xy(0, v)) for v in (-6, 6))
    def p(u, v, h):
        return (*xy(u, v), (h0+h1)/2+(h1-h0)*v/12+h+.09)
    def ring(w, a, b, h):
        return [p(u, v, h) for u, v in ((-w+.71,a),(w-.71,a),(w,a+.8),(w,b-1),
                                          (w-.85,b),(-w+.85,b),(-w,b-1),(-w,a+.8))]
    black, trim, glass = '242630', 'metal:bfc1bf', 'glass:304154'
    g.solid(black, ring(3.77,-9.38,9.4,.74),ring(4.07,-9.77,9.75,1.4))
    waist=4.19 if suv else 3.71
    g.solid(paint,ring(4.07,-9.77,9.75,1.4),ring(4.13,-9.91,9.97,waist-.63))
    g.solid(paint,ring(4.13,-9.91,9.97,waist-.63),ring(3.96,-9.69,8.14,waist))
    rear, roof, height = (-9.44,-8.39,7.51) if suv else (-7.89,-4.71,6.23)
    g.solid(black,ring(3.9,rear,5.43,waist),ring(3.86,rear+.05,5.35,waist+.18))
    g.solid(glass,ring(3.86,rear+.05,5.35,waist+.18),ring(3.24,roof,1.96,height))
    g.solid(paint,ring(3.33,roof-.1,2.03,height),ring(2.97,roof+.46,1.6,height+.26))
    for side in (-1,1):
        u=side*4.14
        for v in (-6.21,6.23):
            g.rod('191a1f',p(u*.79,v,1.46),p(u*1.02,v,1.46),1.54,14)
            g.rod('metal:787b80',p(u*1.02,v,1.46),p(u*1.025,v,1.46),.99,12)
            for i in range(5):
                a=i*2*pi/5
                g.rod(trim,p(u*1.03,v,1.46),p(u*1.03,v+.89*cos(a),1.46+.89*sin(a)),.13,4)
        for v,V in ((rear+1.1,roof+.87),(-1.5,-1.5),(4.36,1.08)):
            g.rod(black if v==-1.5 else paint,p(side*3.89,v,waist+.13),p(side*3.24,V,height),.14,5)
        g.rod(black,p(side*3.8,3.9,waist+.22),p(side*4.53,3.65,waist+.4),.19,5)
        g.rod(paint,p(side*4.34,3.6,waist+.44),p(side*4.89,3.6,waist+.44),.29,6)
        for v in (-4.6,-.93):
            g.rod(trim,p(u,v,waist-.85),p(u,v+.9,waist-.85),.084,5)
        if suv:g.rod(trim,p(2.72*side,roof+.5,height+.28),p(2.72*side,1.44,height+.28),.088,5)
        for v,col in ((9.99,'metal:dadeda'),(-9.93,'a42129')):
            g.face(col,p(side*1.7,v,waist-1.47),p(side*3.26,v,waist-1.51),
                   p(side*3.26,v,waist-.72),p(side*1.7,v,waist-1.02))
    g.face(black,p(-2,10,1.44),p(2,10,1.44),p(1.53,10,waist-.99),p(-1.53,10,waist-.99))
    # A single parking envelope per vehicle, independent of paint or mesh batching.
    w,l=3.94*abs(c)+9.57*abs(s),3.94*abs(s)+9.57*abs(c)
    g.obstacles.append([x-w,x+w,y-l,y+l,min(h0,h1)-.1,max(h0,h1)+height+.34])


def shuttle(g, x, y, crosswise=False):
    """Yellow minibus parked parallel to the institute, with rounded roof."""
    g.group('School shuttle')
    yellow, glass, trim = 'edb92b', 'glass:223b43', 'metal:ced3cc'
    z = g.height(x, y) + .1

    def point(u,v,h):
        return (x-v,y+u,z+h) if crosswise else (x+u,y+v,z+h)
    def box(mat,u,U,v,V,h,H):
        if crosswise:g.box(mat,x-V,x-v,y+u,y+U,z+h,z+H)
        else:g.box(mat,x+u,x+U,y+v,y+V,z+h,z+H)

    def body(mat, w, h, W, H, r=13.85):
        def ring(a, b):
            return [point(s,t,b) for s,t in (
                (-r+.83,-a),(r-.83,-a),(r,-a+.74),(r,a-.74),
                (r-.83,a),(-r+.83,a),(-r,a-.74),(-r,-a+.74))]
        g.solid(mat,ring(w,h),ring(W,H))
    body('242833',4.43,.88,4.62,1.67)
    body(yellow,4.62,1.67,4.67,5.85)
    body(glass,4.67,5.85,4.39,10.24)
    body(yellow,4.39,10.24,4.09,11.48)
    body(yellow,4.09,11.48,3.71,11.78,13.5)
    box('e1e1d5',2,9,-2,2,11.77,12.44)
    for side in (-1,1):
        for u in (-12.94,-8.5,-4,0,4,8,12.94):
            colour = yellow if abs(u)>12 else '212728'
            g.rod(colour,point(u,side*4.67,5.77),point(u,side*4.39,10.43),.29 if abs(u)>12 else .1,6)
        g.rod('524837',point(-13,side*4.67,3.71),point(13,side*4.67,3.71),.11,6)
        for u in (-8.11,8.81):
            for r,a,b,col in [(1.61,3.71,4.8,'1e2021'),(.92,4.79,4.86,trim),(.48,4.86,4.92,'454747')]:
                g.rod(col,point(u,side*a,1.61),point(u,side*b,1.61),r,16)
        v=side*3.28
        box('b62e24',13.85,13.99,v-.49,v+.49,1.98,3.59)
        box(trim,-13.99,-13.85,v-.56,v+.56,2.54,3.58)
        for i,col in enumerate(('b43323','e8b921')):
            a=(3.32-i*.84)*side
            g.rod(col,point(13.84,a,10.95),point(14.03,a,10.95),.35,10)
    box('303535',13.85,13.95,-1.3,1.3,3,3.9)
    box('d5d8d7',13.95,14,-1.12,1.12,3.1,3.8)
    w,l=(4.69,13.81) if crosswise else (13.81,4.69)
    g.obstacles.append([x-w,x+w,y-l,y+l,z-.1,z+11.7])
