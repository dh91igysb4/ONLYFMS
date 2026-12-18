"""Dorm 1 in campus grid coordinates (east, south, up). No photographs in the mesh."""
from collections import defaultdict
from math import pi, sin, cos, sqrt, exp, hypot
import bpy, random
from mathutils import Vector

def build(obj, point, assets, tmp, ground, ox, oy, mode, export, offline, out):
    rng = random.Random(58)
    # texture period in grid units. One course is about 7 cm high.
    tiles={'rose':(14.65,14.1),'court':(14.65,14.65),'walk':(24,24),
           'stone':(16,16),'roof':(33,33),'turf':(21,21),'lawn':(17,17)}
    palette={'trim':'e5dfcc','edge':'faf7ee','joint':'837d71','basalt':'625e5a','slate':'374043',
             'rail':'303336','rubber':'171d20','seam':'354f49','zinc':'2f4540','copper':'566e69',
             'pane':'425767','blue':'526878','smoke':'31414a','silver':'aab3b4','teal':'395955',
             'Lit1':'879188','Lit2':'637375','sill':'c2bdb0','earth':'615143','chalk':'efece1',
             'moss':'516527','olive':'75853a','leaf':'35502b','cedar':'223f2b','twig':'574739'}
    groups=defaultdict(list)
    mats={}
    section='Envelope'
    def material(key):
        if key in mats:return mats[key]
        mat=mats[key]=bpy.data.materials.new(key)
        mat.use_nodes=True
        nt=mat.node_tree
        bs=nt.nodes['Principled BSDF']
        bs.inputs['Roughness'].default_value=.83
        if key in tiles or key=='sign':
            t=nt.nodes.new('ShaderNodeTexImage')
            t.image=bpy.data.images.load(str(assets/'sign-dorm1.png' if key=='sign' else tmp/(key+'.jpg')))
            nt.links.new(t.outputs['Color'],bs.inputs[0])
            if key=='sign':
                nt.links.new(t.outputs['Alpha'],bs.inputs['Alpha'])
                mat.surface_render_method='DITHERED'
        else:
            rgb=[(int(palette[key][i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
            bs.inputs[0].default_value=rgb
            mat.diffuse_color=rgb
            if key in ('pane','blue','smoke','teal','Lit1','Lit2'):
                bs.inputs['Roughness'].default_value=.17
                bs.inputs['Metallic'].default_value=.31
            if key.startswith('Lit'):
                bs.inputs['Emission Color'].default_value=(1,.81,.39,1) if key=='Lit1' else (.72,.89,1,1)
            if key in ('silver','zinc','slate','seam','rail','copper'):
                bs.inputs['Metallic'].default_value=.4
                bs.inputs['Roughness'].default_value=.39
        return mat
    def flush():
        for (area,key),polys in groups.items():
            vs=[];fs=[];uv=[];indices={}
            for poly,coords in polys:
                f=[]
                for p in poly:
                    if p not in indices:
                        indices[p]=len(vs)
                        vs.append(point(*p))
                    f.append(indices[p])
                fs.append(f)
                if coords:uv.extend(coords)
            mesh=obj(area+' • '+key,vs,fs,material(key))
            if area in ('Canopy','Garden') and key in ('leaf','moss','olive','cedar'):
                mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
            if uv:
                layer=mesh.uv_layers.new()
                layer.data.foreach_set('uv',[a for pair in uv for a in pair])
        groups.clear()
    def face(key,*pts,uv=None):
        pts=tuple(dict.fromkeys(map(tuple,pts)))
        if len(pts)<3:return
        if key in tiles and uv is None:
            x,y,z=tiles[key][0],tiles[key][1],tiles[key][1]
            normal=(Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[2])-Vector(pts[0]))
            if abs(normal.z)>max(abs(normal.x),abs(normal.y)):
                uv=[(i/x,-j/y) for i,j,k in pts]
            else:uv=[((i+j)/x,k/z) for i,j,k in pts]
        groups[section,key].append((pts,uv))
    def solid(key,b,t):
        face(key,*b)
        face(key,*t[::-1])
        for i in range(len(b)):
            face(key,b[i-1],t[i-1],t[i],b[i])
    def box(key,x,X,y,Y,z,Z):
        def layer(h):return [(x,y,h),(X,y,h),(X,Y,h),(x,Y,h)]
        solid(key,layer(z),layer(Z))
    def rod(key,p,q,r,n=6):
        a=Vector(p);b=Vector(q)
        d=(b-a).normalized()
        e=d.cross(Vector((1,0,0) if abs(d.x)<.9 else (0,1,0))).normalized()
        f=e.cross(d)
        ring=[r*(cos(i*2*pi/n)*e+sin(i*2*pi/n)*f) for i in range(n)]
        solid(key,[tuple(a+v) for v in ring],[tuple(b+v) for v in ring])
    def drum(key,x,y,z,Z,r,n=40):
        a=[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n)) for i in range(n)]
        b=[(*p,z) for p in a];t=[(*p,Z) for p in a]
        face(key,*b);face(key,*t[::-1])
        for i in range(n):
            u,v=[j*2*pi*r/(14.65*n) for j in [i-1,i]]
            uv=[(v,z/14.1),(v,Z/14.1),(u,Z/14.1),(u,z/14.1)] if key=='rose' else None
            face(key,b[i],t[i],t[i-1],b[i-1],uv=uv)
    def arc(key,R,r,z,Z,wave=0,top=None):
        # 90° sector, with a small rounded bay on the balcony centreline.
        def p(i,d,h):
            a=i*pi/80+pi/2
            d+=wave*exp(-((i-20)/6.1)**2) if d>10 else 0
            return (38+d*cos(a),81+d*sin(a),h)
        for i in range(40):
            def ring(h,D):
                return [p(i,r,h),p(i,D,h),p(i+1,D,h),p(i+1,r,h)]
            b=ring(z,R);t=ring(Z,top if top else R)
            face(key,*b);face(key,*t[::-1])
            face(key,b[1],t[1],t[2],b[2])
            if r:face(key,b[3],t[3],t[0],b[0])
            if i==0:face(key,b[0],t[0],t[1],b[1])
            if i==39:face(key,b[2],t[2],t[3],b[3])
    # Face coordinate u runs horizontally, d is outward. Openings have continuous
    # masonry returns to the actual recessed glass, including the top of the arch.
    def facade(side,axis,centres,span,rows=(11.5,30.5,47.5,64.5),tower=False):
        nx,ny={'E':(1,0),'W':(-1,0),'N':(0,-1)}[side]
        def p(u,d,z):return (axis+nx*d,u,z) if nx else (u,axis+ny*d,z)
        def rect(key,a,b,d,D,z,Z):
            c=p(a,d,z);e=p(b,D,Z)
            box(key,min(c[0],e[0]),max(c[0],e[0]),min(c[1],e[1]),max(c[1],e[1]),z,Z)
        for index,c in enumerate(centres):
            half=span*(.225 if tower else .348)
            L=c-half;R=c+half
            bottom=0
            for level,h in enumerate(rows):
                if side=='W' and h<20:continue
                spring=h-.36
                sill=h-(5.55 if not tower else 6.6)
                rise=2.09 if not tower else 1.55
                rad=(half**2+rise**2)/(2*rise)
                def arch(u):return spring+sqrt(max(0,rad**2-(u-c)**2))-rad+rise
                def panel(k,a,b,d,z,Z):
                    face(k,p(a,d,z),p(b,d,z),p(b,d,Z),p(a,d,Z))
                def band(k,a,b,lo,hi,d,D):
                    za=arch(a);zb=arch(b)
                    solid(k,[p(a,d,za+lo),p(b,d,zb+lo),p(b,D,zb+lo),p(a,D,za+lo)],
                          [p(a,d,za+hi),p(b,d,zb+hi),p(b,D,zb+hi),p(a,D,za+hi)])
                top=h+4.8 if level==len(rows)-1 else h+7.5
                panel('rose',c-span/2,c+span/2,0,bottom,sill)
                for a,b in [(c-span/2,L),(R,c+span/2)]:
                    panel('rose',a,b,0,sill,top)
                    rect('trim',a,b,-.1,.24,h-.36,h+.42)
                lit=(side=='E' and ((index,level) in {(2,3),(1,2),(0,2),(1,1),(0,1),(2,0),(1,0),(0,0),(7,0),(6,0),(5,0)}))
                pane='Lit1' if lit else rng.choice(['smoke','teal','pane','blue'])
                # Panels above the opening follow a circular segment, not a staircase.
                subdivisions=12
                for j in range(subdivisions):
                    a=L+(R-L)*j/subdivisions;b=L+(R-L)*(j+1)/subdivisions
                    face('rose',p(a,0,arch(a)),p(b,0,arch(b)),p(b,0,top),p(a,0,top))
                    band('trim',a,b,0,.78,-.92,.26)
                    band('rubber',a,b,-.24,.01,-.94,-.71)
                    glass=pane if j<6 or not lit or index!=1 else 'Lit2'
                    face(glass,p(a,-.91,sill),p(b,-.91,sill),p(b,-.91,arch(b)),p(a,-.91,arch(a)))
                for u in (L,R):
                    face('rose',p(u,0,sill),p(u,-1,sill),p(u,-1,spring),p(u,0,spring))
                    rect('rubber',u-.11,u+.11,-.97,-.71,sill,spring)
                rect('rubber',c-.11,c+.11,-.96,-.71,sill,arch(c))
                rect('rail',L,R,-.95,-.75,sill,sill+.28)
                rect('sill',L-.26,R+.26,-1,.52,sill-.44,sill)
                rect('joint',L-.21,R+.21,-.04,.24,sill-.64,sill-.44)
                if not tower:
                    rect('rail',L,R,-.9,-.7,sill+2.44,sill+2.64)
                    for dh in (.68,1.17,1.78,2.36):
                        rect('rail' if dh<2 else 'rubber',L,R,-.02,.12,sill+dh,sill+dh+.175)
                    for j in (1,3,5,7):
                        u=L+2*half*j/8
                        rect('rail',u-.05,u+.05,-.02,.14,sill+.17,sill+2.54)
                bottom=top
    # Grid and storey heights follow the walkable campus shell.
    # Project the stone plinth beyond the face of the masonry.
    box('basalt',37.92,88.08,3.92,151.08,0,2.7)
    # Recess the backing walls behind the full window depth.
    box('rubber',39.12,86.88,5.2,149.8,1,69.42)
    box('rose',38,88,150.3,151,0,69.35)
    facade('E',88,[14.5+i*18 for i in range(8)],18)
    facade('N',4,[39.5+(i+.5)*47/3 for i in range(3)],47/3)
    facade('W',38,[14.5+i*18 for i in range(8)],18)
    for h in (11.5,30.5,47.5,64.5):
        box('trim',38,88,150.8,151.31,h-.36,h+.42)
    section='Piers'
    for x,y,r in [(x,y,4) for x in (39.5,86.5) for y in (5.5,149.5)]+[(88.5,95.5,3)]:
        drum('rose',x,y,.6,69.4,r)
        drum('basalt',x,y,0,1.1,r+.08)
        for h in (11.5,30.5,47.5,64.5):
            drum('trim',x,y,h-.36,h+.42,r+.18)
    def pier(x,X,y,Y):
        box('rose',x,X,y,Y,0,69.28)
        for h in (11.5,30.5,47.5,64.5):
            box('trim',x-.07,X+.08,y-.09,Y+.09,h-.36,h+.42)
    for i in range(1,8):
        a=5.5+i*18
        if i!=5:pier(87.96,90,a-1.77,a+1.77)
        if i>5:pier(36,38.03,a-1.77,a+1.77)
    for i in (1,2):
        a=39.5+i*47/3
        pier(a-1.65,a+1.65,2.1,4.1)
    def badge(south,c,h,w):
        def p(t,z):return (c+t,151.4,h+z) if south else (88.09,c-t,h+z)
        face('sign',p(-w/2,0),p(w/2,0),p(w/2,w*.328),p(-w/2,w*.328),uv=[(0,0),(1,0),(1,1),(0,1)])
    badge(False,122.5,52.15,9.25)
    badge(True,63,48.65,12)
    section='South vestibule'
    box('teal',47,79,151,154,0,15.1)
    for i in range(9):
        x=47+4*i
        box('silver',x-.11,x+.11,153.98,154.22,0,15.1)
    for z in (.2,10.5,14.8):
        box('rail',47,79,154.01,154.23,z,z+.22)
    for i in range(8):
        x=47+4*i
        solid('blue',[(x,151,17),(x+4,151,17),(x+4,156.3,15),(x,156.3,15)],
              [(x,151,17.1),(x+4,151,17.1),(x+4,156.3,15.1),(x,156.3,15.1)])
        rod('silver',(x,151,17.1),(x,156.3,15.1),.1)
    box('rail',46.86,79.14,156.2,156.42,14.64,15.16)
    section='West tower'
    box('rose',21.1,54,37.3,81,0,82.3)
    facade('W',20,[43.5,58.5,73.5],15,(11.5,30.5,47.5,64.5,77.5),True)
    facade('N',36,[28.5,45.5],17,(11.5,30.5,47.5,64.5,77.5),True)
    box('rose',20,21.25,80.8,81,0,82.3)
    rod('trim',(30,80.9,76),(30,81.5,76),3,32)
    rod('smoke',(30,81.51,76),(30,81.56,76),2.35,32)
    section='Curved entrance'
    for h in (21,37,54):
        arc('smoke',8.26,0,h,h+12.5)
        for j in range(7):
            a=pi/2+j*pi/12
            x,y=38+8.29*cos(a),81+8.29*sin(a)
            drum('silver',x,y,h,h+12.5,.13,8)
            if j in (2,4):drum('trim',x,y,h,h+12.5,.23,8)
        for z in (h+.28,h+9.6,h+12.3):arc('silver',8.41,8.12,z,z+.14)
    for j in (-1,1):
        a=pi*.75+.045*j
        drum('silver',38+8.7*cos(a),81+8.7*sin(a),24,27,.085,8)
    arc('trim',9.2,0,33,34.3)
    for z in (37,54):
        arc('slate',16.8,0,z-1.45,z-.88,3.7)
        arc('trim',17,0,z-.88,z,3.75)
        arc('trim',17,16.35,z,z+6.3,3.75)
        arc('silver',17.14,16.2,z+6.3,z+6.55,3.75)
    arc('trim',19,0,69.16,70.4)
    arc('zinc',19,0,70.4,76.7,top=10)
    arc('zinc',10,0,76.68,76.77)
    for j in range(17):
        a=pi/2+pi*j/32
        def rp(r,z):return (38+r*cos(a),81+r*sin(a),z)
        rod('seam',rp(19,70.42),rp(10,76.8),.066)
    section='Granite steps'
    arc('stone',15,0,9.9,21.08)
    for i in range(12):
        h=21-(i+1)*11/12
        a=15+i*19/12
        b=a+19/12
        arc('stone',b,a,9.82,h+.05)
        arc('sill',b+.04,b-.18,h-.11,h+.08)
        for j in range(1,6):
            angle=pi/2+j*pi/12
            def seam(r):return (38+r*cos(angle),81+r*sin(angle),h+.055)
            rod('joint',seam(a),seam(b-.18),.022,4)
    # The north half of the roof steps out to clear the large round pier.
    section='Standing seam'
    box('basalt',35,91.7,1,154,68.9,69.3)
    box('trim',34.8,92,0,155,69.3,70.2)
    box('edge',34.6,92.25,-.3,155.3,70.16,70.47)
    box('basalt',90,94.36,1,99.5,68.9,69.3)
    box('trim',91,94.4,0,99.5,69.3,70.2)
    box('edge',91,94.6,-.25,99.73,70.18,70.48)
    box('roof',42,85,7,148,69,74.62)
    box('zinc',34.98,40,80,102,70.38,74.56)
    def sheet(a,b,c,d,count,material='zinc'):
        face(material,a,b,c,d)
        for j in range(count+1):
            def along(u,v):return tuple(p+(q-p)*j/count for p,q in zip(u,v))
            rod('seam',along(a,b),along(d,c),.075,4)
    sheet((35,0,70.46),(35,155,70.46),(43,147,77),(43,8,77),75)
    sheet((35,155,70.46),(92,155,70.46),(84,147,77),(43,147,77),26)
    sheet((35,0,70.46),(94.4,0,70.46),(84,8,77),(43,8,77),26)
    sheet((94.4,0,70.46),(94.4,99.5,70.46),(84,95.5,77),(84,8,77),46)
    sheet((92,97,70.46),(92,155,70.46),(84,147,77),(84,95.5,77),28)
    face('zinc',(94.4,99.5,70.46),(92,99.5,70.46),(92,97,70.46),(84,95.5,77))
    for x in (42.85,84):
        box('seam',x-.26,x+.26,7.8,147.2,74.56,77.2)
    for y in (8,147):box('seam',42.75,84.25,y-.25,y+.25,74.56,77.21)
    box('trim',16.8,57.2,32.8,84.2,82.14,83.07)
    solid('slate',[(17,33,83),(57,33,83),(57,84,83),(17,84,83)],
          [(35,51,87),(39,51,87),(39,66,87),(35,66,87)])
    for x in (17,57):
        for y in (33,84):
            rod('slate',(x,y,83),(35 if x==17 else 39,51 if y==33 else 66,87),.1)
    drum('silver',37,58.5,87,92,1.35,18)
    drum('trim',37,58.5,92,92.57,1.66,18)
    drum('basalt',61,120,74.61,75.37,3,16)
    drum('rail',61,120,75,96,.24,10)
    drum('silver',61,120,96,97,.73,12)
    for i in range(4):
        x=51+i*4.6
        box('silver',x,x+4,12,17,74.6,79.6)
        drum('rail',x+2,14.5,79.6,79.72,1.6,16)
        for j in range(6):box('rail',x+.4,x+3.6,16.98,17.08,75+.62*j,75.22+.62*j)
    for y in (39,82,142):
        box('rail',91.7,92.2,y-1,y+1,69.91,70.44)
        rod('silver',(92,y,70.47),(91,y,72.53),.12)
        box('slate',90.8,91.7,y-1,y+1,72,72.95)
    # Both straight flights match the direction and rise of the walk mesh.
    section='Terraces'
    for east,start,z1,n,run,lo,hi in [(True,758.4,0,13,22.857,342.4,368),(False,409.6,-3,17,29.714,700.8,723.2)]:
        for i in range(n):
            a=start+i*run/n;b=start+(i+1)*run/n
            h=10-i*(10-z1)/(n-1)
            def tread(k,u,v,z,Z):
                if east:box(k,u-ox,v-ox,lo-oy,hi-oy,z,Z)
                else:box(k,lo-ox,hi-ox,u-oy,v-oy,z,Z)
            tread('stone',a,b,z1-.2,h+.12)
            tread('sill',b-.24,b+.06,h-.12,h+.15)
    # The campus terrain is shared with the collision system. Overlay only the
    # material/step finish in the live version. The offline GLB adds the full site.
    def terrain(detail):
        for i in range(337,455):
            for j in range(81,232):
                x,y=i*2,j*2
                court=694<=x<742 and 256<=y<410
                paved=742<=x<782 and 340<=y<410
                path=784<=x<816 and 184<=y<452
                local=court or paved or path or (782<=x<786 and 260<=y<410)
                if local!=detail:continue

                key='court' if court and y<382 else 'stone' if court or paved else 'walk' if path or y<186 else 'turf' if x>=816 else 'lawn'
                def p(di,dj):
                    xx=x+di*2; yy=y+dj*2
                    h=ground(i+di,j+dj)
                    if 700<=xx<=735 and 266<=yy<=300 and hypot(xx-734.4,yy-266)<=34:
                        h=9.88
                    if 760<=xx<=780 and 344<=yy<=366:h=min(h,10-(xx-758.4)*7/16-1.0)
                    if 702<=xx<=722 and 412<=yy<=438:h=min(h,10-(yy-409.6)*7/16-1.0)
                    if detail:h+=.05
                    return (xx-ox,yy-oy,h)
                a,b,c,d=p(0,0),p(1,0),p(1,1),p(0,1)
                face(key,a,d,b)
                face(key,b,d,c)
    terrain(True)
    # Retaining surfaces correspond to the 25 -> 10 and 10 -> -13 changes
    # in the survey grid. Keep the passage beside the covered stairs open.
    box('stone',-6,20.02,69,71.23,9.8,25.12)
    box('sill',-6.18,20.02,68.68,71.42,25.12,25.59)
    box('stone',-4.6,-2.35,71,222,-13.4,9.98)
    box('sill',-4.7,-2.32,71.44,222,9.98,10.24)
    box('walk',-6,20,56,69,24.92,25.1)
    for u in range(6):
        drum('rail',u*2.8+5,70.91,25.4,29.8,.091,6)
    for z in (26.25,27.28,28.36,29.77):
        rod('rail',(5,70.91,z),(19.96,70.91,z),.116)
    # Twin exposed side cheeks and capping of the straight descent.
    for y in (156,183):
        for i in range(13):
            x=62.02+i*22.857/13
            h=10-i*10/12
            box('basalt',x,x+1.76,y,y+.72,-.18,h+.33)
            box('sill',x,x+1.76,y-.12,y+.85,h+.33,h+.61)
    for x in (4.18,26.9):
        rod('silver',(x,224,15),(x,254,2),.13)
        for i in range(5):
            y=224+7.5*i;h=15-3.25*i
            rod('silver',(x,y,h-5.54),(x,y,h),.12)

    section='Garden'
    def shrub(x,y,z,r,height):
        # irregular layered canopy, with small darker tufts below the crown
        for k in range(3 if section=='Canopy' else 16):
            a=k*2.4
            rad=(k/(3 if section=='Canopy' else 16))**.5
            px=x+r*.68*rad*cos(a);py=y+r*.68*rad*sin(a)
            pz=z+height*(.31+.41*(1-rad**2))
            w=r*rng.uniform(.32,.54)
            key=rng.choice(['leaf','moss','olive'] if k<10 else ['leaf','moss','cedar'])
            rings=[]
            for j in range(3):
                ring=[]
                for l in range(6):
                    q=l*pi/3+j*.43
                    rr=w*rng.uniform(.8,1.2)*(.68 if j!=1 else 1)
                    ring.append((px+rr*cos(q),py+rr*sin(q),pz+(j-1)*.29*height+rng.uniform(-.08,.08)*height))
                rings.append(ring)
            face(key,*rings[0]);face(key,*rings[-1][::-1])
            for low,high in zip(rings,rings[1:]):
                for l in range(6):face(key,low[l-1],high[l-1],high[l],low[l])
    for x,y,r in [(4,118,3.7),(31,123,4),(32,140,4),(6,167,4),(5,178,3.6),
                  (12,205,4.5),(38,207,5),(44,189,5),(55,199,6),(78,201,6),(30,157,4)]:
        drum('earth',x,y,10,10.21,r*.8,12)
        shrub(x,y,10.17,r,r*1.38)
    for y in [13,27,43,59,72,93,107,123,140,149]:
        shrub(94,y,2,3.4,6.8)
    box('basalt',97,97.7,5,153,1.97,2.6)
    box('sill',97,97.86,5,153,2.59,2.86)
    for y in [34,77,110,151]:
        box('joint',98,116,y,y+.92,2.07,2.1)
        for i in range(29):
            x=98+i*.62
            box('rail',x,x+.24,y+.12,y+.81,2.1,2.14)
    # Low planting beds frame the paved paths visible south of the steps.
    box('lawn',36,84,185,219,9.91,10.24)
    for x in (35.5,84):
        box('sill',x,x+.48,185,219,9.8,10.63)
    box('sill',35.5,84.48,184.5,185,9.8,10.63)
    for x,y in [(37,188),(48,187),(59,189),(71,191),(59,214),(71,212),(38,218)]:
        shrub(x,y,10.3,4.2,4.1)
    for x,y in [(11,150),(32,181),(26,213)]:
        drum('basalt',x,y,9.96,10.16,1.2,18)
        for k in range(5):
            box('joint',x-.6,x+.6,y-.6+.27*k,y-.52+.27*k,10.15,10.19)
    # South bicycle stands and lamps are inferred furnishings.
    for i in range(10):
        x=40.4+1.91*i
        for y in (161,166):drum('silver',x,y,10,13.14,.09,6)
        rod('rail',(x,161,13.07),(x,166,13.07),.135,6)
    for x,y in [(3,153),(31,192)]:
        drum('slate',x,y,10,11.5,.65,8)
        drum('silver',x,y,11,29,.224,8)
        rod('silver',(x,y,28.72),(x+2.45,y,30.42),.15)
        box('slate',x+1.9,x+4.1,y-.6,y+.6,30,30.63)
        box('Lit2',x+2,x+4,y-.51,y+.51,29.91,30.01)
    # Field-side mechanical enclosure and roof lights.
    box('silver',92,96,84,93,2,9.8)
    for i in range(7):
        box('rail',95.94,96.05,84.5+i*1.19,85.2+i*1.19,5.2,9.24)
    for y in (11,141):
        for n in (0,1):
            rod('rail',(89,y+2*n,73),(88,y+2*n,76),.117)
            box('slate',87.8,88.66,y+2*n-.86,y+2*n+.86,75.1,76.6)
            box('Lit2',88.63,88.72,y+2*n-.74,y+2*n+.74,75.22,76.49)
    section='Canopy'
    # Tree crowns: scattered outer leaves around a branched silhouette.
    for x,y,size in [(48,200,.91),(72,198,1.02),(77,218,.68),(3,206,.7)]:
        def branch(p,angle,length,depth):
            d=length*(.72 if depth<3 else .22)
            tip=(p[0]+d*cos(angle),p[1]+d*sin(angle),p[2]+length*rng.uniform(.65,1))
            rod('twig',p,tip,.06*length,6)
            if depth:
                for j in range(3):
                    branch(tip,angle+j*2.1+rng.uniform(-.42,.42),length*rng.uniform(.57,.77),depth-1)
            else:
                cx,cy,cz=tip
                shrub(cx,cy,cz-length*.44,length*1.07,length*1.18)
                for _ in range(28):
                    a=rng.random()*6.28;w=rng.uniform(.45,1.09)*length
                    px,py,pz=cx+w*cos(a),cy+w*sin(a),cz+length*rng.uniform(-.43,.66)
                    face(rng.choice(['leaf','cedar','olive','moss']),(px,py,pz),(px+.28,py-.41,pz+.39),(px+cos(a)*.74,py+sin(a)*.74,pz+.18))
        branch((x,y,10.12),0,12.5*size,3)

    flush()
    if mode=='final':export(assets/'dorm1.glb')
    section='Terrain'
    terrain(False)
    # Cut faces around the standalone survey patch.
    for i,j,di,dj,n in [(337,81,0,1,151),(455,81,0,1,151),(337,81,1,0,118),(337,232,1,0,118)]:
        for u in range(n):
            a,b=i+di*u,j+dj*u
            x,y=a*2-ox,b*2-oy
            X,Y=x+di*2,y+dj*2
            face('basalt',(x,y,ground(a,b)),(X,Y,ground(a+di,b+dj)),(X,Y,-16),(x,y,-16))
    box('basalt',674-ox,910-ox,162-oy,464-oy,-17,-16)
    # Show the edge of the field, entry from the lower yard and retaining faces.
    box('chalk',119.62,120.19,1,279,.05,.1)
    box('chalk',119.62,219,1,1.56,.05,.1)
    flush()
    if mode=='final':offline(out/'Woojung-1.glb')
    # Extend the grass only while photographing across the existing field.
    section='Field extension'
    box('turf',213.6,280,-1,299,-.5,.04)
    flush()
    # Fine mortar at grazing angles. The GLB keeps the embedded colour maps.
    for key in ['rose','stone','court','walk','roof']:
        tree=mats[key].node_tree
        tex=next(n for n in tree.nodes if n.type=='TEX_IMAGE')
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.41 if key=='rose' else .2
        bump.inputs['Distance'].default_value=.011
        bump.invert=key=='rose'
        tree.links.new(tex.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],tree.nodes['Principled BSDF'].inputs['Normal'])
