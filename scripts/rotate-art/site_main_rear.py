"""Photo 021. Main hall, north return facing the study hall landing."""
from math import cos, sin, tau

ALUMINIUM = 'metal:abb5bc'
COPING = 'c5c7c6'
MASONRY = 'rearbrick'


def build(g):
    g.group('Main north return')
    _curtain_wall(g)
    _screen(g)
    _planters(g)


def _curtain_wall(g):
    # Turn the glazing back to the existing west elevation (photo 027).
    # Stop well short of the covered bridge and of its native doorway.
    x0, x1, y0, y1 = 580.8, 644, 556.6, 585.9
    floor = g.height(x0, y0)
    g.box('253643', x0,x1, y0,559.21, floor-.1,4.4)
    g.box('253643', x0,591.03, y0+.05,y1, floor-.1,4.4)
    g.obstacles.extend([[x0,x1,y0,559.21,floor,4.4],
                        [x0,591.03,559.21,y1,floor,4.4]])

    # Narrow transoms behind continuous aluminium mullions.
    heights = (floor+.4, -21.2, -15.6, -4.2, 2.6, 4.32)
    glass = ('324b5b','36526b','32618d','365e8b','2c567e')
    for north, start, end, count in ((True,x0,x1,20), (False,y0,y1,13)):
        def panel(mat,a,b,d,D,z,Z):
            if north:
                g.box(mat, a,b, y0-D,y0-d, z,Z)
            else:
                g.box(mat, x0-D,x0-d, a,b, z,Z)

        width = (end-start)/count
        for i in range(count+1):
            a = start+i*width
            panel(ALUMINIUM,a-.095,a+.095,.04,.38,floor,4.32)
            if i==count:
                break
            b = a+width
            for j,(z,Z) in enumerate(zip(heights,heights[1:])):
                panel('glass:'+glass[j],a,b,0,.07,z,Z)
                panel('metal:344b61',a,b,.06,.18,z,z+.093)
            if north and i in (2,3):
                panel('glass:478fa8',a+.28,b-.28,.07,.13,-18.6,-6.82)
                panel('metal:273d4a',a+.15,b-.15,.13,.21,-17.8,-17.2)
        for j in range(count//2):
            a = start+(end-start)*j/(count//2)
            panel('989ea3',a,a+.055,1.92,1.98,4.33,6.89)

    g.box(COPING,579.1,x1+.35, y0-1.92,559.3,4.32,6.9)
    g.box(COPING,578.88,591.2, y0-1.91,584.19,4.32,6.89)
    g.box('91989e',579.07,x1+.36,y0-1.96,y0-1.58,4.22,4.4)
    g.box('91989e',578.83,579.17,y0-1.87,584.2,4.22,4.4)


def _screen(g):
    # The rear elevation has a blank brick spandrel in place of the
    # repeated square windows in the coarse shell. Keep the original roof
    # and both triangular fins behind this return.
    cx, cz = 600.87, 29.24
    y, back = 557.41,559.12
    r, margin = 4.26, 5.44
    h = 49.35
    g.box(MASONRY,591,644,y,559.22,6.83,cz-margin)
    g.box(MASONRY,591,644,y,559.22,cz+margin,41.99)
    g.box(MASONRY,591,cx-margin,y,559.22,cz-margin,cz+margin)
    g.box(MASONRY,cx+margin,644,y,559.22,cz-margin,cz+margin)
    g.box(MASONRY,591,618,y,559.22,41.99,h)
    g.box('696463',590.93,618.06,y-.07,559.28,h,h+.24)

    # A circular reveal with individually placed radial bricks, a shaded
    # soffit, and pale glazing recessed against the retained inner wall.
    def ring(i, radius, depth):
        a = tau*i/64
        scale = radius if radius else margin/max(abs(cos(a)),abs(sin(a)))
        return cx+scale*cos(a), depth, cz+scale*sin(a)

    # Cool diffuse light from the high window, independent of the warm lamps.
    glass = g.mat('clerestory').node_tree.nodes['Principled BSDF']
    glass.inputs['Emission Color'].default_value = (.59,.78,1,1)
    glass.inputs['Emission Strength'].default_value = .44
    for i in range(64):
        j = i+1
        g.face(MASONRY,ring(i,0,y),ring(i,r+.73,y),ring(j,r+.73,y),ring(j,0,y))
        mat = ('63575a','514648','6c5e60','594e51','645858')[i%5]
        g.face(mat,ring(i,r+.73,y),ring(i,r,y-.09),ring(j,r,y-.09),ring(j,r+.73,y))
        g.face('423a40',ring(i,r,y-.09),ring(i,r,back),ring(j,r,back),ring(j,r,y-.09))
        g.face('clerestory:b7d8ee',(cx,back,cz),ring(j,r,back),ring(i,r,back))

    # Shallow ledge with a returned white picket railing below the opening.
    g.box(MASONRY,595,625,555.48,y+.08,6.84,26.02)
    g.box('807a79',594.74,625.23,555.16,y+.21,25.92,26.36)
    g.box('524e4e',594.72,625.27,555.1,y+.23,25.83,25.97)
    white = 'e0e0d9'
    for i in range(42):
        x = 598.6+i*.63
        g.box(white,x-.07,x+.07,555.42,555.56,26.36,29.08)
    g.box(white,598.49,624.58,555.36,555.6,29,29.16)
    for x in (598.55,624.43):
        g.box(white,x-.102,x+.102,555.39,555.61,26.36,29.1)
        g.box(white,x-.102,x+.102,555.47,y,29,29.16)
        for yy in (556.12,556.71,557.23):
            g.box(white,x-.073,x+.073,yy-.07,yy+.07,26.36,29.08)


def _planters(g):
    floor = g.height(588,555)
    g.box('concrete',580.38,614.6,552.78,556.62,floor-.1,-25.12)
    g.box('b4b3b0',580.23,614.71,552.67,556.45,-25.12,-24.75)
    g.obstacles.append([580.23,614.71,552.67,556.45,floor,-24.75])
    for x in (586,598.62,610.28):
        g.drum('505052',x,554.48,-24.75,-22.55,1.33,10)
        g.drum('3d3f44',x,554.48,-22.8,-22.38,1.47,10)
        g.shrub(x,554.48,-22.56,2.1,4.78)
        g.obstacles.append([x-1.36,x+1.36,553.12,555.84,-24.75,-18.14])
    # The low black and yellow protection bar wraps the end of the planter.
    for i in range(11):
        y = 552.54+1.18*i
        g.rod('28282a' if i%2 else 'e4ad3c',(579.41,y,floor+2),(579.41,y+1.18,floor+2),.19)
        if i%5==0:
            g.drum('e4ad3c',579.41,y,floor,floor+2,.19,8)
    g.obstacles.append([579.22,579.6,552.35,565.55,floor,floor+2.19])
