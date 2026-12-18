"""From repository root: blender -b --factory-startup -P scripts/rotate-art/main-hall.py -- /tmp/hall [poses.json]
Builds the campus facade layer and an editable complete hall in the output directory.
Campus measurements use local (east, south, up) in 21.875 cm units. Blender uses metres.
"""
import bpy, json, math, random, sys, subprocess
from pathlib import Path
from mathutils import Euler, Vector
from collections import defaultdict

sys.path.insert(0,str(Path('scripts/rotate-art').resolve()))
from main_rear import add_rear
from main_setting import terrain, lane, vegetation, planting, site_details

args = sys.argv[sys.argv.index('--') + 1:]
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
base = Path('public/campus3d')
scene = json.loads((base/'scene.json').read_text())
m = scene['voxM']
main = next(b for b in scene['buildings'] if b['id']=='main')
det = json.loads((base/'b-main.det.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
parts = defaultdict(lambda: ([], [], []))
rng = random.Random(16)

def point(x,y,z):
    return (m*x,-m*y,m*z)

def rgb(c):
    return tuple(((v / 255 + .055) / 1.055)**2.4 for v in bytes.fromhex(c))

def box(name,c,x0,x1,y0,y1,z0,z1,angle=None,centre=(164,111)):
    vs,fs,cs = parts[name]
    i = len(vs)
    for z in (z0,z1):
        for x,y in ((x0,y0),(x0,y1),(x1,y1),(x1,y0)):
            if angle is not None:
                x,y = centre[0]+x*math.cos(angle)-y*math.sin(angle),centre[1]+x*math.sin(angle)+y*math.cos(angle)
            vs.append(point(x,y,z))
    for f in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
        fs.append([i+n for n in f])
        cs.append(rgb(c))

def frame(l,r,y,b,t,cols,split,west=False):
    # South-facing double rebate, aluminium cap, gasket and recessed reflective panes.
    def trim(x,X,z,Z,d=.31,c='383b3b'):
        box('Aluminium',c,x,X,y+.04,y+d,z,Z)
    mid = b+(t-b)*split
    for z in (b,mid,t-.24):
        # The lighter cap replaces the top lip, rather than sharing its face.
        trim(l,r,z,z+.19)
        trim(l-.012,r+.012,z+.19,z+.25,.35,'858780')
    for x in (l,r-.25):
        trim(x,x+.25,b,t)
    for k in range(cols):
        x=l+.24+(r-l-.48)*k/cols
        X=x+(r-l-.48)/cols
        if k: trim(x-.095,x+.095,b,mid if west else t)
        for j,(z,Z) in enumerate(((b+.21,mid),(mid+.22,t-.21))):
            if west and j and k: continue
            glass = rng.choice(['344950','435965','384d56']) if not j else rng.choice(['708793','627c89','7b9097'])
            box('Glazing',glass,x,r-.24 if west and j else X,y+.015,y+.08,z,Z)
    trim(l-.08,r+.08,b-.02,b+.10,.51,'85837d')

# Photo 01. The seven windows already have 1-unit deep recesses in the brick shell.
for x in (29.5,38.5,47.5,55.5,64.5,72.5,81.5):
    frame(x-2.5,x+2.5,109,42,53,2,.49,True)
    # Pale deep reveals on the side exposed to the sun.
    box('Stone','a18e73',x-2.51,x-2.37,109.24,110.01,42,52.96)
    box('Aluminium','181e22',x-2.39,x+2.4,109.15,109.8,52.65,52.98)
# Circular brick reveal and shaded return inside the opening in the roof screen.
def oculus(name,x,y,z,r,outer,depth):
    vs,fs,cs=parts[name]
    for i in range(56):
        idx=len(vs)
        for j in (i,i+1):
            a=math.tau*j/56
            for radius,v in ((outer,y+.04),(r,y+.11),(r,y-depth)):
                vs.append(point(x+math.cos(a)*radius,v,z+math.sin(a)*radius))
        fs.extend([[idx,idx+3,idx+4,idx+1],[idx+1,idx+4,idx+5,idx+2]])
        cs.extend([rgb(['695a50','6b5e59','60504b','5c504b','584843'][i%5]),rgb('332924')])
oculus('Oculus',17,101,78.4,4.65,6.88,2.9)
oculus('Upper oculus',36,50,88,7.72,9.92,9.98)

# Photo 26. Four projecting lights, returned jambs and weather caps.
for x in (117.3,127.3,137.2,146.8):
    box('Glazing','88938c',x-2.32,x+2.32,108.03,108.09,38,48)
    for a in (x-2.38,x+2.22):
        box('Aluminium','413e38',a,a+.16,106,108.21,38,48)
    for z in (38,47.78):
        box('Aluminium','4b4942',x-2.4,x+2.4,108.1,108.26,z,z+.22)
    for a in (x-2.21,x+1.78):
        box('Glazing','939d96',a,a+.43,108.092,108.094,38.24,47.7)
    box('Glazing','788787',x-1.77,x+1.77,108.092,108.094,46.33,47.7)
    for a in (x-1.96,x+1.86):
        box('Glazing','9fa8a1',a,a+.1,108.09,108.10,38.1,47.9)
    box('Stone','b8a98c',x-2.77,x+2.77,106,108.5,37.86,38.05)
# Narrow joints between soffit panels. The old western arcade lacked its piers and parapets.
for x in range(36,107,3):
    box('Stone','aaa292',x,x+.038,98,110,28.985,29.01)
for y in (101,104,107,110):
    box('Stone','aaa292',35,108,y,y+.045,28.985,29.01)
for x in range(109,151,3):
    box('Stone','948872',x,x+.035,104,107,28.985,29.005)
for x in (42,57,72,85,103):
    box('Aluminium','373a37',x,x+2.8,101,101.07,25.5,25.64)
for a,b in ((35,46),(55,69),(77,85)):
    box('Aluminium','555354',a,b,99,105.1,15,15.15)
for x in (52.5,88.5):
    for z in (8.9,18.1):
        for j in range(32):
            a=math.tau*j/32
            box('Stone','bfb7a9',1.69,1.74,-.171,.171,z,z+.12,a,(x,108.2))
# Mullions on the side of the west lobby and narrow metal sill.
for y in (110.1,113.8,117.8):
    box('Aluminium','bbbdb7',34,34.19,y,y+.22,0,30)
for y in (110.3,114):
    box('Glazing','193144',34.005,34.055,y,y+3.6,0,30)
for z in (9.1,21):
    box('Aluminium','9f9e99',0,34,118.38,118.51,z,z+.12)
    box('Aluminium','9f9e99',34.07,34.19,110,118,z,z+.12)
# Timber bays: staggered colour, mitred-looking vertical edge strips and soffit lights.
for l,r,y in ((95,110,98),(114,128.5,104),(135.4,149.5,104)):
    face=113.6 if l<110 else 110.4
    for i in range(11):
        z=13+i*.65
        col=rng.choice(['82634f','88664f','896853','84654e','85604d'] if l>110 else ['593e32','573c32','5c4033','65493a'])
        box('Cedar',col,l,r,face+.06,face+.31,z,z+.608)
        for a in (l-.18,r):
            box('Cedar',col,a,a+.18,y,face+.33,z,z+.608)
    for a in (l-.19,r-.13):
        box('Cedar','624032',a,a+.42,face+.22,face+.49,12.78,20.25)
    for z in (12.68,20.1):
        box('Cedar','503428',l,r,face+.1,face+.48,z,z+.24)
    box('Stone','c5bcad',l,r,face-.2,face+.36,20.24,20.37)
    box('Stone','c7bcad',l,r,y,face,12.32,12.76)
    box('Cedar','503428',l-.06,r+.06,y,face+.46,12.23,12.72)
    box('Stone','c6bdad',l+.32,r-.32,y,face-.32,12.19,12.25)
    box('Stone','c7bda8',l,r,y,y+1.3,12.6,14.35)
    if l>110:
        box('Stone','ded3bd',l-1.5,r+1.5,y,105.73,12.35,14.75)
        for xx in (l+.75,r-.75):
            box('Aluminium','554634',xx,xx+.055,face+.317,face+.367,12.98,20.14)
    for x in ((l+r)/2,):
        box('Aluminium','434440',x-.93,x+.93,face-4,face-2.4,12.15,12.2)
        box('Stone','c6bead',x-.84,x+.84,face-3.9,face-2.5,12.13,12.16)
for l,r,y in ((42,60,98),(76,104,98),(113,130,104),(134,150,104)):
    frame(l,r,y,0,28,4 if y==104 else 5,.85)
    if y==104:
        for x in range(l+1,r):
            box('Aluminium','9e9885',x,x+.036,104.13,104.2,20,27.76)
# Two paired entrance doors behind the projecting timber panels.
for x in (121.6,142):
    for a in (x-4,x,x+4):
        box('Aluminium','292c2e',a-.09,a+.09,104.31,104.52,0,11.3)
    for z in (.18,11.05):
        box('Aluminium','4f514f',x-4,x+4,104.25,104.54,z,z+.26)
    for dx in (-.45,.45):
        box('Aluminium','bfbdb0',x+dx-.055,x+dx+.055,104.53,104.69,3,6.3)
        for z in (3.2,6):
            box('Aluminium','7f807e',x+dx-.06,x+dx+.06,104.1,104.61,z,z+.12)
# West lobby curtain wall: replace painted horizontal and vertical bars.
frame(0,34,118,0,30,9,.74)
for i in range(9):
    x=34*i/9
    box('Aluminium','c1c2b9',x,x+.19,118.33,118.55,0,30)
# Classroom wing. Recover actual bay spacing after the site-plan squeeze from stone sills.
for item in det:
    if item['t']!='box': continue
    x,y,z,w,*_=item['p']
    if y!=106.5 or z not in (5.1,22.1,38.1): continue
    b,t={5.1:(6,15),22.1:(23,31),38.1:(39,48)}[z]
    half=(w-1.6)/2
    frame(x-half,x+half,106,b,t,2,.66)
    if z==22.1:
        frame(x-half-1,x+half+1,106,60,69,4,.53)
# Photo 35. Segmented curtain wall and operable vents inside the external tower rings.
for k in range(13):
    a=(k+.5)*math.pi/12
    for b,t in ((3,21),(21,37),(37,54),(54,72)):
        box('Glazing','89bfbe' if k in (9,10) else rng.choice(['65918b','7fa99e','385e55','80a796']),13.63,13.7,-1.58,1.58,b,t,a)
        box('Aluminium','282f31',13.66,13.91,-1.88,-1.58,b,t,a)
        box('Glazing','273b38',13.71,13.74,-1.52,-.96,b,t,a)
        box('Aluminium','232c30',13.66,13.82,-1.68,1.68,t-.24,t,a)
        z=b+3.4
        box('Aluminium','383f40',13.71,13.88,-1.65,1.65,z,z+.18,a)
        if k in (3,7,10,11):
            # Tilted vent at the bottom of each exposed stair landing.
            box('Aluminium','202321',13.92,14.33,-1.56,1.55,z+.1,z+.44,a)
            box('Aluminium','1a2325',13.92,14.12,-1.56,1.55,z+3.65,z+3.96,a)
            box('Glazing','344947',13.91,14.02,-1.36,1.35,z+.4,z+3.65,a)
            for v in (-1.45,1.25):
                box('Aluminium','222f31',13.68,13.97,v,v+.2,z,t,a)
            for h in (z,t-.25):
                box('Aluminium','222f31',13.68,13.97,-1.45,1.45,h,h+.24,a)

def plant_leaf(group,x,y,z,size,tone,tilt):
    # Folded leaves with two facets and a crease along the midrib.
    vs,fs,cs=parts[group]
    i=len(vs)
    az=tilt*2.3 if group!='Ivy' else tilt*.85
    for u,v,d in ((0,.9,0),(-.61,.14,0),(0,-.85,.28),(.61,.14,0)):
        du=u*math.cos(tilt)-v*math.sin(tilt)
        vs.append(point(x+size*(du*math.cos(az)-d*math.sin(az)),y+size*(du*math.sin(az)+d*math.cos(az)),
                        z+size*(v*math.cos(tilt)+u*math.sin(tilt))))
    fs.extend([[i,i+1,i+2],[i+2,i+3,i]])
    cs.extend([tone,tuple(c*.78 for c in tone)])

def hedges():
    # Three clipped bushes at the foot of the piloti in p01.
    for x,y,z,r in ((37,115,8.7,6),(65,114,9.8,6.6),(91,114,7.35,5.8)):
        for i in range(8):
            box('Bark','514335',.01,.64,-.26,.26,-.7,z-.5,math.tau*i/8,(x,y))
        for j in range(3500):
            a=rng.random()*math.tau
            b=rng.uniform(-1,1)
            radius=r*rng.uniform(.91,1.03)
            flat=radius*math.sqrt(1-b*b)
            color=rgb(rng.choice(['74602c','999342','777039','58602a','a89953']))
            plant_leaf('Boxwood', x+flat*math.cos(a),y+flat*math.sin(a),z+b*radius,
                       rng.uniform(.28,.53),tuple(v*(.72+b*.35) for v in color),a)
hedges()

def ivy():
    # In the live campus the existing leafCards renderer owns these points.
    for item in det:
        if item['t']!='leaf': continue
        for i in range(0,len(item['p']),6):
            x,y,z,nx,ny,nz=item['p'][i:i+6]
            for j in range(8):
                clr=rgb(rng.choice(['6a7d26','6f8828','a0a932','7a8c22','414e15','9baa33']))
                plant_leaf('Ivy',x+rng.uniform(-.7,.7),y+rng.uniform(.1,.9),
                           z+rng.uniform(-.6,.6),rng.uniform(.41,.86),clr,rng.uniform(-1.4,1.4))


    # The summer reference shows foliage up to the spandrel below the top storey.
    for i in range(6400):
        x=rng.uniform(177,273)
        z=rng.uniform(45,56)
        if z<48 and ((x-183+6.45)%12.9)<10.3: continue
        if z>54.4+.7*math.sin(x): continue
        plant_leaf('Ivy',x,rng.uniform(107.5,108.6),z,rng.uniform(.35,.74),
                   rgb(rng.choice(['879431','849529','61741e','afb44e'])),rng.uniform(-1.15,1.15))

def material(name):
    name=name.removeprefix("Base ")
    mat=bpy.data.materials.new(name)
    if name in ('Rear glass','Drum panes','East glass'): name='Glazing'
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value={'Glazing':.14,'Aluminium':.33,'Cedar':.62}.get(name,.87)
    bs.inputs['Metallic'].default_value={'Glazing':.32,'Aluminium':.5}.get(name,0)
    attr=nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Color'
    mat.node_tree.links.new(attr.outputs[0],bs.inputs[0])
    return mat

def cycles_detail(obj):
    # The glTF metallic/roughness exporter expects constant inputs. Add procedural
    # microsurface variation to the Blender scene only after exporting.
    mat=obj.data.materials[0]
    name=mat.name.split('.')[0]
    nodes=mat.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    if name in ['Glazing','Cedar','Aluminium','Stone']:
        tree=mat.node_tree
        coord=nodes.new('ShaderNodeTexCoord')
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=2.7 if name=='Glazing' else 18
        noise.inputs['Detail'].default_value=5
        tree.links.new(coord.outputs['Object'],noise.inputs['Vector'])
        rough=nodes.new('ShaderNodeMapRange')
        rough.inputs['To Min'].default_value=bs.inputs['Roughness'].default_value*.56
        rough.inputs['To Max'].default_value=bs.inputs['Roughness'].default_value*1.33
        tree.links.new(noise.outputs[0],rough.inputs[0])
        tree.links.new(rough.outputs[0],bs.inputs['Roughness'])
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.0015 if name=='Glazing' else .003
        tree.links.new(noise.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bs.inputs['Normal'])


def brick_texture():
    # 12 x 40 courses, physical pitch 215 x 67 mm. No source photos are embedded.
    import numpy as np
    seed=np.random.default_rng(26)
    y,x=np.indices((800,768))
    row=y//20
    u=(x+32*(row%2))%768
    col=u//64
    edge=np.minimum(u%64,y%20)
    tone=seed.uniform(.20,.65,(40,12,1))
    # Occasional fired ochre and charcoal bricks, pale recessed mortar.
    fired=seed.random((40,12))
    tone[fired<.075]=.15
    tint=seed.uniform(-.041,.041,(40,12,3))
    tint[fired>.86]+=[.14,.05,-.01]
    a=(tone+tint)[row,col]+seed.normal(0,.125,(*x.shape,1))
    joint=(u%64<2.6+seed.normal(0,.55,x.shape))|(y%20<2.4+seed.normal(0,.44,x.shape))
    a[joint]=.99+seed.normal(0,.12,(np.sum(joint),1))
    a[(edge==3)&~joint]*=.67
    # Wear and pitting span several pixels, surviving mip filtering at street distance.
    a+=seed.normal(0,.085,(200,192,1)).repeat(4,0).repeat(4,1)
    a[seed.random(y.shape)<.037]=1
    tile=bpy.data.images.new('Ivy masonry',width=768,height=800)
    tile.pixels.foreach_set(np.dstack([np.clip(a,0,1),np.ones(x.shape)]).astype('float32').ravel())
    tile.filepath_raw=str(out/'main-brick.jpg')
    tile.file_format='JPEG'
    tile.save()
    return tile

def masonry(obj):
    mesh=obj.data
    uv=mesh.uv_layers.new()
    for poly in mesh.polygons:
        nx,ny,nz=map(abs,poly.normal)
        center=poly.center
        drum=abs(math.hypot(center.x/m-175,-center.y/m-32.5)-16)<.08 and nz<.1
        a=math.atan2(-center.y/m-32.5,center.x/m-175)
        for k in poly.loop_indices:
            x,y,z=mesh.vertices[mesh.loops[k].vertex_index].co
            u=y if nx>ny else x
            if drum:
                theta=math.atan2(-y/m-32.5,x/m-175)
                u=(a+math.remainder(theta-a,math.tau))*16*m
            uv.data[k].uv=(u/2.58,(y if nz>.7 else z)/2.68)
    tree=obj.data.materials[0].node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.get('Ivy masonry') or brick_texture()
    mul=tree.nodes.new('ShaderNodeMixRGB')
    mul.blend_type='MULTIPLY'
    mul.inputs[0].default_value=1
    tree.links.new(next(n for n in tree.nodes if n.type=='VERTEX_COLOR').outputs[0],mul.inputs[1])
    tree.links.new(tex.outputs[0],mul.inputs[2])
    bs=tree.nodes.get('Principled BSDF')
    tree.links.new(mul.outputs[0],bs.inputs[0])
    bump=tree.nodes.new('ShaderNodeBump')
    bump.invert=True
    bump.inputs['Distance'].default_value=.009
    tree.links.new(tex.outputs[0],bump.inputs['Height'])
    tree.links.new(bump.outputs[0],bs.inputs['Normal'])

def timber(obj):
    import numpy as np
    seed=np.random.default_rng(101)
    y,x=np.indices((512,1024))
    grain=y+3*np.sin(x*.013+y*.05)+1.8*np.cos(x*.024-y*.041)
    value=.85+.08*np.cos(grain*.72)+.05*np.cos(grain*2.3)+seed.normal(0,.065,y.shape)
    for u,v in seed.uniform([0,0],[1024,512],(14,2)):
        r=np.hypot(.32*(x-u),y-v)
        value-=np.exp(-r*.1)*(.25+.35*np.cos(r*1.7))
    value+=.044*np.sin(x*.044+y*.017)+.032*np.cos(x*.063-y*.035)
    wood=bpy.data.images.new('Timber',width=1024,height=512)
    wood.pixels.foreach_set(np.dstack([np.clip(value,0,1)]*3+[np.ones(y.shape)]).astype('float32').ravel())
    wood.filepath_raw=str(out/'cedar.jpg')
    wood.file_format='JPEG'
    wood.save()
    tree=obj.data.materials[0].node_tree
    bs=tree.nodes.get('Principled BSDF')
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=wood
    mul=tree.nodes.new('ShaderNodeMixRGB')
    mul.blend_type='MULTIPLY'
    mul.inputs[0].default_value=1
    tree.links.new(next(n for n in tree.nodes if n.type=='VERTEX_COLOR').outputs[0],mul.inputs[1])
    tree.links.new(tex.outputs[0],mul.inputs[2])
    tree.links.new(mul.outputs[0],bs.inputs[0])

def build():
    for name,(vs,fs,cs) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vs,[],fs)
        mesh.update()
        obj=bpy.data.objects.new(name,mesh)
        s.collection.objects.link(obj)
        mesh.materials.append(material(name))
        layer=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        layer.data.foreach_set('color',[v for f,c in zip(fs,cs) for _ in f for v in (*c,1)])
        if name=='Cedar':
            uv=mesh.uv_layers.new()
            for i,loop in enumerate(mesh.loops):
                x,y,z=mesh.vertices[loop.vertex_index].co
                uv.data[i].uv=((x+y)/4.6,z/1.9)
        if name=='Base Brick':
            masonry(obj)
    parts.clear()

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(out/name),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_cameras=False,export_lights=False)

add_rear(box)
build()
export('main-facade.glb')
masonry(bpy.data.objects['Rear brick'])
timber(bpy.data.objects['Cedar'])
ivy()
subprocess.run(['node','scripts/rotate-art/main-shell.mjs',str(out/'shell.json'),'field','podium','study','dorm1','library','dining'],check=True)
shell=json.loads((out/'shell.json').read_text())
for batch in shell:
    if batch['id']!='main':continue
    name=['Stone','Brick','Glazing','Roof','Aluminium','Membrane','Ivy','Solar'][batch['mat']]
    vs,fs,cs=parts['Base '+name]
    for tri,c in batch['triangles']:
        fs.append(list(range(len(vs),len(vs)+3)))
        vs.extend(tri)
        if name=='Brick': c=[c[0]*4.20,c[1]*4.56,c[2]*3.80]
        if name=='Stone' and min(c)>.72: c=[c[0]*.82,c[1]*.78,c[2]*.66]
        cs.append(c)
build()
for it in det:
    if it['t']!='img': continue
    x,y,b,t,w,_=it['p']
    bpy.ops.mesh.primitive_plane_add(size=1,location=point(x,y,(b+t)/2),rotation=(math.pi/2,0,0))
    obj=bpy.context.object
    obj.scale=(w*m,(t-b)*m,1)
    obj.name=it['src']
    mat=bpy.data.materials.new(obj.name)
    mat.use_nodes=True
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str((base/obj.name).resolve()))
    bs=mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.44
    bs.inputs['Metallic'].default_value=.48 if obj.name=='logo-main-hall.png' else .22
    for key in ['Color','Alpha']:
        mat.node_tree.links.new(tex.outputs[key],bs.inputs['Base Color' if key=='Color' else key])
    obj.data.materials.append(mat)
    for layer in range(1,3):
        side=obj.copy()
        s.collection.objects.link(side)
        side.location.y+=.034*layer
s.world=bpy.data.worlds.new('Day')
s.world.use_nodes=True
world=s.world.node_tree
bg=world.nodes.get('Background')
direction=world.nodes.new('ShaderNodeTexCoord')
xyz=world.nodes.new('ShaderNodeSeparateXYZ')
world.links.new(direction.outputs['Normal'],xyz.inputs[0])
sky=world.nodes.new('ShaderNodeValToRGB')
flip=world.nodes.new('ShaderNodeMath')
flip.operation='ABSOLUTE'
world.links.new(xyz.outputs['Z'],flip.inputs[0])
world.links.new(flip.outputs[0],sky.inputs[0])
cloud=world.nodes.new('ShaderNodeTexNoise')
cloud.inputs['Scale'].default_value=5.2
cloud.inputs['Detail'].default_value=6
world.links.new(direction.outputs['Normal'],cloud.inputs['Vector'])
haze=world.nodes.new('ShaderNodeMapRange')
haze.inputs['From Min'].default_value=.4
haze.inputs['From Max'].default_value=.72
world.links.new(cloud.outputs['Fac'],haze.inputs[0])
blend=world.nodes.new('ShaderNodeMixRGB')
world.links.new(haze.outputs[0],blend.inputs[0])
world.links.new(sky.outputs[0],blend.inputs[1])
blend.inputs[2].default_value=(.89,.91,1,1)
world.links.new(blend.outputs[0],bg.inputs[0])
horizon,zenith=sky.color_ramp.elements
zenith.position=.88
sky.color_ramp.elements.new(.36)
horizon,mid,zenith=sky.color_ramp.elements
def daylight(key):
    # Light directions estimated independently from eaves and projecting sills.
    warm=key=='p26'
    tower=key=='p35'
    haze.inputs['To Max'].default_value=.104 if warm else .025 if tower else .012
    horizon.color=(.2,.45,1,1) if not warm else (.42,.57,.85,1)
    mid.color=(.145,.345,1.03,1) if not warm else (.42,.54,.78,1)
    zenith.color=(.038,.094,.24,1) if tower else (.054,.179,.705,1) if not warm else (.16,.26,.52,1)
    sun.rotation_euler=Vector((-.07 if warm else .66 if tower else -.95,1,-.52 if warm else -.64 if tower else -.91)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=8.65 if warm else 4.5 if tower else 4.4
    sun.data.color=(1,.855,.67) if warm else (1,.98,.84) if tower else (1,.94,.82)
    sun.data.angle=.018
    s.view_settings.exposure=-.52 if warm else -.53 if tower else -.41
    blend.inputs[2].default_value=(.89,.91,1,1)
    if key in ('p31','p13','p03','p00','q4'):
        horizon.color=(1.20,.64,.36,1)
        mid.color=(.55,.6,.71,1)
        zenith.color=(.14,.29,.51,1)
        sun.data.color=(1,.57,.27)
        sun.rotation_euler=Vector((.81,.7,-.16)).to_track_quat('-Z','Y').to_euler()
        sun.data.energy=.38 if key!='q4' else 5.6
        s.view_settings.exposure=-1.08 if key!='q4' else -.38
        haze.inputs['To Max'].default_value=.20
        if key=='p13':
            mid.color=(.91,.5,.36,1)
            zenith.color=(.30,.20,.32,1)
            haze.inputs['To Max'].default_value=.65
            blend.inputs[2].default_value=(.21,.18,.23,1)
    elif key=='p06':
        horizon.color=(.1,.072,.057,1)
        mid.color=(.026,.029,.049,1)
        zenith.color=(.004,.007,.018,1)
        sun.data.energy=0
        haze.inputs['To Max'].default_value=0
    elif key in ('aug','p11','p04','b3','b5'):
        horizon.color=(1.47,1.47,1.4,1)
        mid.color=(.64,.78,1.02,1)
        zenith.color=(.21,.37,.69,1)
        blend.inputs[2].default_value=(1.69,1.49,1.15,1) if key=='aug' else (1.5,1.52,1.49,1)
        haze.inputs['To Max'].default_value=.89 if key=='aug' else .54
        sun.data.energy=.48 if key=='aug' else 2.4
        s.view_settings.exposure=-1.23 if key=='aug' else -.45
    elif key in ('p33','p16','b2','b4','q3'):
        sun.rotation_euler=Vector((-.72,-.45,-.63) if key in ('p33','p16') else (-.42,.7,-.98)).to_track_quat('-Z','Y').to_euler()
        haze.inputs['To Max'].default_value=.2
        mid.color=(.24,.49,1.0,1)
        if key=='p33':
            sun.rotation_euler=Vector((.63,-.68,-1.3)).to_track_quat('-Z','Y').to_euler()
            sun.data.energy=3.15
            s.view_settings.exposure=-.16
            horizon.color=(.68,.81,1,1)
            mid.color=(.26,.58,1.21,1)
            haze.inputs['To Max'].default_value=.024
    if key=='p16':
        haze.inputs['To Max'].default_value=.055
    if key in ('p04','p16','p33'):
        sun.rotation_euler=Vector((.32,-.84,-.91)).to_track_quat('-Z','Y').to_euler()
    if key=='p09':
        sun.rotation_euler=Vector((-.52,-.48,-.64)).to_track_quat('-Z','Y').to_euler()
        haze.inputs['To Max'].default_value=.65
    if key=='p11':
        haze.inputs['To Max'].default_value=.24

bpy.ops.object.light_add(type='SUN',rotation=Vector((.45,1,-1.1)).to_track_quat('-Z','Y').to_euler())
sun=bpy.context.object
daylight('p01')
bpy.ops.object.camera_add()
cam=s.camera=bpy.context.object
cam.data.sensor_fit='HORIZONTAL'
s.render.engine='CYCLES'
s.cycles.samples=16
s.cycles.max_bounces=4
s.cycles.transparent_max_bounces=24
s.cycles.use_denoising=True
s.render.image_settings.file_format='JPEG'
s.render.image_settings.quality=97
s.view_settings.view_transform='Standard'
def pose(p):
    w,h,x,y,z,yaw,pitch,roll,f=p
    cam.location=point(x-main['x'],z-main['y'],y-main['z'])
    cam.rotation_euler=(Euler((math.pi/2,0,0)).to_matrix() @ Euler(tuple(math.radians(q) for q in (pitch,-yaw,roll)),'ZXY').to_matrix()).to_euler()
    cam.data.lens=36*f/w
    s.render.resolution_x=w
    s.render.resolution_y=h
poses=json.loads(Path('scripts/rotate-art/main-views.json').read_text())
if len(args)>1 and args[1]!='-': poses.update(json.loads(Path(args[1]).read_text()))
# Refitted to the corners, seven window reveals and emblem in the ground photos.
poses['p01']=[1280, 960, 699.318, -22.161, 701.565, -36.786, 32.391, -1.245, 965.686]
poses['p26']=[735, 980, 720.744, -17.886, 661.629, -28.607, 41.14, -2.805, 724.852]
poses['p35']=[735, 980, 680.034, -18.648, 688.061, 73.596, 38.451, -5.003, 758.944]
poses['hall']=[1500,850,770,99,1020,0,-13,0,1090]
poses['front']=[1400,800,755,20,860,-19,0,0,1130]

(out/'views.json').write_text(json.dumps({k:v for k,v in poses.items() if k not in ('front','hall')},indent=2))
pose(poses['p01'])
export('Ivy-Main-Hall.glb')
for obj in s.objects:
    if obj.type=='MESH': cycles_detail(obj)

# Neutral ground bounce in the photographic comparisons only.
bpy.ops.mesh.primitive_plane_add(size=170,location=(42,-24,-.35))
ground=bpy.context.object
ground.name='Ground bounce'
pavement=bpy.data.materials.new('Pavement')
pavement.diffuse_color=(.22,.205,.17,1)
ground.data.materials.append(pavement)
# Approximate the tree visible in the lower right of the summer photograph.
# Keep context separate from the exported building and other viewpoints.
def summer_canopy():
    clusters=[]
    for i in range(120):
        a=rng.uniform(0,math.tau)
        h=rng.uniform(-1,1)
        r=17*math.sqrt(1-h*h)
        clusters.append((251+r*math.cos(a),142+r*math.sin(a),26+13*h))
    for x,y,z in clusters:
        for i in range(300):
            a=rng.random()*math.tau
            h=rng.uniform(-1,1)
            r=rng.uniform(1,5)*math.sqrt(1-h*h)
            tone=rgb(rng.choice(['657722','7e8c28','4f6318','586727','9da94a']))
            plant_leaf('Summer canopy',x+r*math.cos(a),y+r*math.sin(a),z+h*4.5,
                       rng.uniform(.67,1.34),tone, a)
    build()
    tree=bpy.data.objects['Summer canopy']
    return tree
tree=summer_canopy()
# Reflected treeline behind the camera. Share the canopy mesh with the summer view.
for j,(x,y,z) in enumerate([(30,181,25),(66,185,22),(104,182,32),(140,182,29),(169,169,26),(200,172,31),(214,144,23)]):
    reflecting=tree.copy()
    reflecting.name='Reflected canopy %02d'%j
    reflecting.location=point(x-251,y-142,z-26)
    reflecting.visible_camera=False
    reflecting.visible_shadow=False
    reflecting.visible_diffuse=False
    reflecting.hide_viewport=True
    s.collection.objects.link(reflecting)
# Keep the photographic surroundings separate from the editable building.
before=set(s.objects)
for batch in shell:
    if batch['id']=='main':continue
    vs,fs,cs=parts['Setting '+batch['id']]
    for tri,c in batch['triangles']:
        fs.append(list(range(len(vs),len(vs)+3)))
        vs.extend(tri)
        cs.append(c)
lane(box,plant_leaf,rgb,rng)
site_details(box,rng)
planting(parts,plant_leaf,point,rgb,rng,'Broadleaf',['475525','627138','405827','374a1b','53662b'])
planting(parts,plant_leaf,point,rgb,rng,'Blossom',['f0d6d6','d4aeb4','e5c4c2','e3d1d0','c2a3a0'])
build()
masonry(bpy.data.objects['Lane wall'])
context={obj.name:obj for obj in set(s.objects)-before}
for obj in context.values():s.collection.objects.unlink(obj)
context['Campus terrain']=terrain(base,main,point)
lamp=bpy.data.lights.new('Path light','POINT')
lamp.energy=2830
lamp.color=(1,.94,.72)
lamp.shadow_soft_size=1.15
context['Lamp']=bpy.data.objects.new('Path light',lamp)
context['Lamp'].location=point(144,8,22)
bs=context['Lit windows'].data.materials[0].node_tree.nodes.get('Principled BSDF')
bs.inputs['Emission Color'].default_value=(1,1,.79,1)
bs.inputs['Emission Strength'].default_value=3.4
road=context['Road']
nt=road.data.materials[0].node_tree
noise=nt.nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=13
noise.inputs['Detail'].default_value=6
coord=nt.nodes.new('ShaderNodeTexCoord')
nt.links.new(coord.outputs['Object'],noise.inputs[0])
ramp=nt.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position=.21
ramp.color_ramp.elements[0].color=(.068,.065,.06,1)
ramp.color_ramp.elements[1].position=.78
ramp.color_ramp.elements[1].color=(.26,.255,.241,1)
nt.links.new(noise.outputs[0],ramp.inputs[0])
nt.links.new(ramp.outputs[0],nt.nodes['Principled BSDF'].inputs[0])
trees={
    'Outline':[(764,519,7,13),(789,507,9,16),(814,522,9,20),(838,525,4,15)],
    'Pitch':[(x,525,5+r*.39,r) for x,r in ((780,11),(814,14),(837,11),(929,13),(955,16),(982,11),(1022,21))],
    'Frame':[(701,732,28,16),(683,739,18,19),(688,706,1,12)],
    'Front':[(590,746,7,33),(639,750,4,24),(762,736,8,24),(775,750,12,30),(806,703,6,18),(834,722,8,24),(860,694,3,17),(905,689,7,18),(959,728,6,30)],
    'Parking':[(670,763,-9,22),(696,765,3,27),(778,735,-4,21),(850,764,-7,28),(940,732,1,31),(628,749,9,28),(667,751,8,27),(765,741,13,33),(815,747,8,30),(886,725,12,35),(927,733,6,24)],
    'Entry':[(709,719,10,26),(660,727,10,30),(611,728,7,25),(713,731,-15,19),(677,729,-10,20),(629,731,-7,23),(556,735,1,35),(578,734,14,36)],
    'Lane':[(725,508,-11,11),(742,514,-7,10),(761,517,-3,12),(793,519,-1,14),(825,509,6,20),(726,532,-21,4.2),(753,524,-13,10),(791,529,-14,9),(810,516,-8,14)],
    'Spring':[(743,510,3,11),(763,515,6,14),(787,515,8,17)],
    'Rise':[(655,510,1,29),(672,521,-7,17),(748,508,-2,21),(768,477,17,35),(750,416,32,25),(679,422,12,15),(678,477,-3,16),(681,522,-12,17),(740,522,-7,14),(743,437,3,13),(660,457,5,23)],
    'Border':[(1024,yy,12,16) for yy in range(234,480,25)],
    'Terrace':[(655,482,16,24),(668,410,30,14),(697,515,-4,12),(738,508,0,11),(745,470,-3,24)],
    'High':[(953,754,5,33),(922,802,10,29),(835,780,-4,32),(711,790,4,37),(686,808,7,45),(634,812,11,40)],
    'East':[(1050,766,-24,15),(1042,778,-15,13),(1031,765,-19,15),(1051,742,-13,17),(1016,734,-18,23),(1009,755,-14,13),(1014,721,-12,15),(982,743,-13,18),(991,709,-18,21),(978,693,-12,16)],
}
groups={name:[vegetation(context['Blossom' if name in ('Spring','East') else 'Broadleaf'],point,name,*t) for t in locs] for name,locs in trees.items()}
names={'p26':'Entrance','p35':'Glass tower','p11':'Parking','p13':'Dusk entrance',
       'p16':'Drum from pitch','p33':'Spring lane','p06':'Summer lane','p00':'West sunset',
       'p03':'East sunset','p04':'Podium','p09':'Pitch balcony','p31':'Pitch at dusk',
       'q3':'Entrance steps','q4':'Upper pitch','b1':'West elevation','b2':'West roof',
       'b3':'Southeast low','b4':'Southeast high','b5':'East stair','aug':'Upper landing'}
def surroundings(key,variant):
    if key in ('p26','p35','p01'):return
    objects=['Campus terrain']
    stands=[]
    if key in ('p00','p03','p04','p09','p31','q4','p16'):
        objects+=['Setting field','Setting podium','Setting dorm1','Setting study','Setting dining']
        stands+=['Pitch']
        if key!='p16':objects+=['Horizon']
        if key=='p16':stands+=['Outline']
        if key in ('p31','p09','q4'):stands+=['Border']
        if key=='p09':objects+=['Balcony']
    if key in ('p33','p06'):
        objects=['Lane','Road','Lane wall']
        if key=='p33':stands+=['Spring']
        stands+=['Lane']
    if key in ('p06','aug'):objects+=['Seasonal vine']
    if key=='p06':objects+=['Lit windows','Lamp']
    if key=='aug':
        stands+=['Rise','Terrace']
        objects+=['Walk','Terrace']
    if key in ('p13','b4','b5','b2','b3','q3'):
        objects+=['Setting library','Setting dining','Setting study']
    if key=='p11':
        stands+=['Parking']
        objects+=['Crossing']
    if key=='q3':stands+=['Frame']
    if key=='p13':stands+=['Entry','Parking']
    if key=='b5':stands+=['East']
    if key in ('q3','b3','p13','b2','b4','p11'):objects+=['Apron']
    if key in ('b4','b2'):stands+=['Front','High']
    if key=='b3':variant.collection.objects.unlink(bpy.data.objects['Ivy'])
    for name in objects:variant.collection.objects.link(context[name])
    for group in stands:
        for obj in groups[group]:variant.collection.objects.link(obj)
    variant.collection.objects.unlink(ground)

master=s
master.name='01 | West facade'
shots={'p01':master}
def save_view(key,title):
    variant=master.copy()
    variant.use_fake_user=True
    variant.name=title
    variant.world=master.world.copy()
    for obj in (cam,sun):
        twin=obj.copy()
        twin.data=obj.data.copy()
        variant.collection.objects.unlink(obj)
        variant.collection.objects.link(twin)
        twin.name=title.split(' | ')[1]+' '+obj.type
        if obj==cam:variant.camera=twin
    if key!='p35':variant.collection.objects.unlink(tree)
    surroundings(key,variant)
    variant.render.filepath='//'+key+'.jpg'
    shots[key]=variant

for key,title in names.items():
    pose(poses[key])
    daylight(key)
    save_view(key,key.removeprefix('p').upper()+' | '+title)
pose(poses['p01'])
daylight('p01')
master.collection.objects.unlink(tree)
master.render.filepath='//p01.jpg'
cam.name='West facade CAMERA'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Ivy-Main-Hall.blend'))
for key in (args[2:] or [*shots,'front','hall']):
    if key=='--export-only': break
    variant=shots.get(key,master)
    if key not in shots:
        pose(poses[key])
        daylight(key)
    variant.render.filepath=str(out/(key+'.jpg'))
    bpy.ops.render.render(scene=variant.name,write_still=True)
