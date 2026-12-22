"""Shared mesh builder. Grid coordinates use east, south, up, with metres on export."""
from collections import defaultdict
from functools import lru_cache
from math import cos, sin, pi, tau
from mathutils import Vector
import bpy, random
import numpy as np

PERIOD={'rearbrick':12.8,'rose':14.65,'brick':12.8,'sandbrick':12.8,'stone':16,'concrete':20,'walk':24,
        'court':14.65,'asphalt':24,'grass':23,'turf':21,'turf2':21,'track':14,'roof':33,'net':1,'sand':19}

@lru_cache(None)
def color(hexval):
    c=hexval.split(':')[-1].lstrip('#')
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)

def mesh_obj(name,v,f,mat,uv=None,cols=None):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    mesh.materials.append(mat)
    if uv is not None:
        layer=mesh.uv_layers.new()
        layer.data.foreach_set('uv',np.asarray(uv,dtype='f').ravel())
    if cols is not None:
        layer=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        layer.data.foreach_set('color',np.asarray(cols,dtype='f').ravel())
    return ob

class Geometry:
    def __init__(self,assets,tmp,scale,H):
        self.assets,self.tmp,self.m,self.H=assets,tmp,scale,H
        self.rng=random.Random(191)
        self.parts=defaultdict(list)
        self.section='Site'
        self.mats={}
        self.instances=[]
        self.obstacles=[]
    def point(self,x,y,z):return (x*self.m,-y*self.m,z*self.m)
    def height(self,x,y):
        i,j=max(0,min(x*.5,self.H.shape[1]-1.001)),max(0,min(y*.5,self.H.shape[0]-1.001))
        a,b=int(i),int(j)
        f,g=i-a,j-b
        return float((self.H[b,a]*(1-f)+self.H[b,a+1]*f)*(1-g)+(self.H[b+1,a]*(1-f)+self.H[b+1,a+1]*f)*g)
    def group(self,name):self.section=name
    def mat(self,key):
        if key in self.mats:return self.mats[key]
        mat=self.mats[key]=bpy.data.materials.new('Site '+key)
        mat.use_nodes=True
        tree=mat.node_tree
        bs=tree.nodes['Principled BSDF']
        bs.inputs['Roughness'].default_value=.82
        if key in PERIOD or key.endswith('.png') or key=='ground':
            tex=tree.nodes.new('ShaderNodeTexImage')
            path=self.tmp/'materials'/(key+('.png' if key=='net' else '.jpg'))
            if key.endswith('.png'):
                path=self.tmp/'materials'/key
                if not path.is_file():path=self.assets/key
            if key=='ground':path=self.tmp/'materials'/'campus-ground.jpg'
            tex.image=bpy.data.images.load(str(path),check_existing=True)
            tree.links.new(tex.outputs[0],bs.inputs[0])
            if key=='net' or key.endswith('.png'):
                tree.links.new(tex.outputs['Alpha'],bs.inputs['Alpha'])
                mat.surface_render_method='DITHERED'
        else:
            vc=tree.nodes.new('ShaderNodeVertexColor')
            vc.layer_name='Color'
            tree.links.new(vc.outputs[0],bs.inputs[0])
            if key in ('glass','metal'):
                bs.inputs['Roughness'].default_value=.2 if key=='glass' else .38
                bs.inputs['Metallic'].default_value=.42
            if key=='light':
                bs.inputs['Emission Color'].default_value=(1,.86,.67,1)
                bs.inputs['Emission Strength'].default_value=.35
        return mat
    def face(self,mat,*points,uv=None):
        pts=list(dict.fromkeys(tuple(p) for p in points))
        if len(pts)<3:return
        key=mat if mat in PERIOD or mat.endswith('.png') else mat.split(':')[0] if ':' in mat else 'paint'
        if key in PERIOD:
            if uv is None:
                size=PERIOD[key]
                d=(Vector(pts[1])-Vector(pts[0])).cross(Vector(pts[-1])-Vector(pts[0]))
                if abs(d.z)>max(abs(d.x),abs(d.y)):uv=[(x/size,-y/size) for x,y,z in pts]
                else:uv=[((x+y)/size,z/size) for x,y,z in pts]
            elif len(uv)!=len(pts):uv=uv[:len(pts)]
        elif not key.endswith('.png'):uv=None
        self.parts[self.section,key].append((pts,uv,None if uv is not None else color(mat)))
    def solid(self,mat,bottom,top):
        self.face(mat,*bottom)
        self.face(mat,*top[::-1])
        for i in range(len(bottom)):
            self.face(mat,bottom[i-1],top[i-1],top[i],bottom[i])
    def box(self,mat,x,X,y,Y,z,Z):
        def ring(h):return [(x,y,h),(X,y,h),(X,Y,h),(x,Y,h)]
        self.solid(mat,ring(z),ring(Z))
    def rod(self,mat,p,q,r,n=8):
        a,b=Vector(p),Vector(q)
        d=(b-a).normalized()
        e=d.orthogonal().normalized()
        f=d.cross(e)
        ring=[r*(cos(i*tau/n)*e+sin(i*tau/n)*f) for i in range(n)]
        self.solid(mat,[a+v for v in ring],[b+v for v in ring])
    def drum(self,mat,x,y,z,Z,r,n=20):
        self.rod(mat,(x,y,z),(x,y,Z),r,n)
    def sign(self,filename,*pts):
        self.face(filename,*pts,uv=[(0,0),(1,0),(1,1),(0,1)])
    def shrub(self,x,y,z,r,h):
        rng=self.rng
        for j in range(5):
            a=j*2.4
            xx=x+(.44*r*cos(a) if j else 0)
            yy=y+(.44*r*sin(a) if j else 0)
            c=rng.choice(['3f5726','576e32','627939','3c592b','35502b'])
            def band(t,rad):
                return [(xx+cos(i*tau/7+t)*r*rad,yy+sin(i*tau/7+t)*r*rad,z+h*t*rng.uniform(.92,1.07)) for i in range(7)]
            rings=[band(.035,.35),band(.5,.62),band(.94 if not j else .72,.39)]
            for lo,hi in zip(rings,rings[1:]):
                for i in range(7):self.face(c,lo[i-1],hi[i-1],hi[i],lo[i])
            self.face(c,*rings[-1][::-1])
    def tree(self,x,y,z,r,h):
        self.instances.append(('tree',x,y,z,r,h))
    def flush(self):
        for (section,key),faces in self.parts.items():
            v=[];f=[];uv=[];cs=[];idx={}
            for pts,coords,col in faces:
                ids=[]
                for pt in pts:
                    if pt not in idx:
                        idx[pt]=len(v)
                        v.append(self.point(*pt))
                    ids.append(idx[pt])
                f.append(ids)
                if coords is not None:uv.extend(coords)
                else:cs.extend([col]*len(ids))
            ob=mesh_obj(section+' • '+key,v,f,self.mat(key),uv if uv else None,cs if cs else None)
        self.parts.clear()

def terrain(g, with_pitch=False, pitch_left=794):
    # Flat blocks use a single quad. Slopes use the same diagonal as the runtime.
    h,w=g.H.shape
    F=[]
    block=8
    for y in range(0,h-1,block):
        for x in range(0,w-1,block):
            X=min(x+block,w-1);Y=min(y+block,h-1)
            # Pitch and track form a continuous surface with a one-cell apron.
            # Match the runtime cutout. Preserve the height grid for walking.
            def covered(a,b,A,B):
                return with_pitch and pitch_left<=2*a and 2*A<=996 and 182<=2*b and 2*B<=496
            if covered(x,y,X,Y):continue
            boundary=with_pitch and 2*x<996 and 2*X>pitch_left and 2*y<496 and 2*Y>182
            if not boundary and np.ptp(g.H[y:Y+1,x:X+1])==0:
                F.append((y*w+x,Y*w+x,Y*w+X,y*w+X))
            else:
                for b in range(y,Y):
                    for a in range(x,X):
                        if covered(a,b,a+1,b+1):continue
                        i=b*w+a
                        F.extend(((i,i+w,i+1),(i+1,i+w,i+w+1)))
    ids=np.unique(np.fromiter((i for f in F for i in f),dtype='i'))
    index={int(i):j for j,i in enumerate(ids)}
    V=[g.point(2*(i%w),2*(i//w),g.H.flat[i]) for i in ids]
    UV=[(i%w/(w-1),1-i//w/(h-1)) for f in F for i in f]
    mesh_obj('Topography',V,[[index[i] for i in f] for f in F],g.mat('ground'),UV)

def planting(g,cfg,extra=False):
    """Instanced crowns and branch clusters in local unit space."""
    rng=random.Random(82)
    kinds={}
    def template(kind):
        pine=kind=='pine'
        V=[];F=[];C=[]
        def ring(x,y,z,r,n=6):
            k=len(V)
            for i in range(n):
                a=tau*i/n+z*.62
                s=r*rng.uniform(.84,1.20)
                V.append((x+s*cos(a),y+s*sin(a),z))
            return list(range(k,k+n))
        def connect(a,b,c):
            for i in range(len(a)):
                F.append((a[i-1],a[i],b[i],b[i-1]))
                C.extend([color(c)]*4)
        connect(ring(0,0,0,.044),ring(0,0,.82,.014),'59402e')
        palette={'pine':['1f3928','2a4930','3f5f39','274225'],'tree':['4f6327','455d21','628130','2f4c21','729038'],'cherry':['e5c4ce','f6d9e6','dfc7c3','bfa0aa']}[kind]
        for j in range(28):
            t=j/28
            r=(1-t)**.54
            x=.73*r*cos(2.4*j);y=.73*r*sin(2.4*j)
            z=.4+t*.54+rng.uniform(-.055,.048)
            if pine:x*=.83;y*=.83
            c=rng.choice(palette)
            size=(.37 if pine else .41)*(1-t*.53)
            a=ring(x,y,z-.077,size*.58);b=ring(x,y,z,size)
            d=ring(x,y,z+.105,size*.56)
            connect(a,b,c);connect(b,d,c)
            connect(ring(0,0,z-.19,.024,4),ring(x,y,z,.008,4),'5d4734')
            for row in (a[::-1],d):
                F.append(row);C.extend([color(c)]*len(row))
            # Irregular, small faceted sprays break up silhouettes seen from the ground.
            for l in range(27):
                angle=l*2.4
                px=x+size*cos(angle)*rng.uniform(.67,1.16)
                py=y+size*sin(angle)*rng.uniform(.67,1.16)
                pz=z+rng.uniform(-.082,.098)
                a0=rng.uniform(0,tau)
                k=len(V);span=rng.uniform(.058,.14)
                V.extend([(px,py,pz+.039),(px+span*cos(a0),py+span*sin(a0),pz-.014),
                          (px+span*cos(a0+1.79),py+span*sin(a0+1.79),pz-.045)])
                F.append((k,k+1,k+2))
                C.extend([color(rng.choice(palette))]*3)
        ob=mesh_obj('Grove '+kind,V,F,g.mat('foliage'),cols=C)
        ob.data.polygons.foreach_set('use_smooth',[True]*len(F))
        return ob
    for kind,x,y,z,r,h in g.instances:
        if kind in kinds:
            ob=kinds[kind].copy()
            bpy.context.scene.collection.objects.link(ob)
        else:
            kinds[kind]=ob=template(kind)
        ob.location=g.point(x,y,z)
        ob.scale=(r*g.m,r*g.m,h*g.m)
        ob.rotation_euler[2]=rng.random()*tau
    g.instances.clear()
