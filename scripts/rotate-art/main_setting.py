"""Photographic context. These objects stay out of both GLB exports."""
import bpy
import gzip
import math
import struct


def terrain(base, main, point):
    blob=gzip.decompress((base/'terrain.bin.gz').read_bytes())
    w,h=struct.unpack_from('<II',blob)
    z=memoryview(blob)[8:].cast('h')
    pos=[]
    faces=[]
    uv=[]
    step=2
    nx=len(range(172,617,step))
    for j in range(36,540,step):
        for i in range(172,617,step):
            n=len(pos)
            height=z[j*w+i]/4
            if 518<i*2<826 and 680<=j*2<=765:
                height=min(height,-28.3)
            if 681<=i*2<=742 and 375<j*2<552:
                height=min(height,max(-28.4,10-(j*2-375)*.252))
            pos.append(point(i*2-main['x'],j*2-main['y'],height-main['z']-.04))
            uv.append((i/(w-1),1-j/(h-1)))
            if j>36 and i>172:
                faces.append([n-nx-1,n-1,n,n-nx])
    mesh=bpy.data.meshes.new('Campus terrain')
    mesh.from_pydata(pos,[],faces)
    mesh.update()
    layer=mesh.uv_layers.new()
    layer.data.foreach_set('uv',[c for face in faces for i in face for c in uv[i]])
    obj=bpy.data.objects.new('Campus terrain',mesh)
    mat=bpy.data.materials.new('Campus ground')
    mat.use_nodes=True
    tree=mat.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str((base/'ground.jpg').resolve()))
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.96
    tree.links.new(tex.outputs[0],bs.inputs[0])
    noise=tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=12
    coord=tree.nodes.new('ShaderNodeTexCoord')
    tree.links.new(coord.outputs['Object'],noise.inputs[0])
    bump=tree.nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value=.012
    tree.links.new(noise.outputs[0],bump.inputs['Height'])
    tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    mesh.materials.append(mat)
    return obj


def lane(box,plant_leaf,rgb,rng):
    # North retaining wall beside the stairs and a narrow strip of light paving.
    for x in range(126,236,8):
        h=max(6.4,10.1-(max(x,142)-142)*.24)
        box('Lane','d7cdbc',x,x+7.99,-9,-5,-3,h)
        box('Lane','e0d9c3',x-.05,x+8,-5.7,-4.77,h,h+.32)
        box('Lane','696253',x,x+.11,-5.02,-4.93,-2,h)
    for i in range(13):
        box('Lane','acaa9c',126,132,-10,-1.5-i*.62,-2,-1.6+i*.72)
    box('Lane','a5a098',132,133,-9,-1.5,-2,4.4)
    box('Lane','f4921e',137,137.7,-5,-4.32,-2,6)
    for i in range(2):
        box('Lane','aa9c8e',143+i*43,143.42+i*43,-10,-9.6,9,25-i*5)
    box('Lane','9d9786',220,234,-38,1.5,-2,22)
    box('Lane','ded6bd',261,280,-35,42,-4,26)
    box('Lane','685849',144,147,-5,-2,-2,1)
    box('Lane','5a4839',139,146,-10.5,-9.85,24.25,24.72)
    for x in (139,145):
        box('Lane','aeb3b5',x-1,x+1,-10.7,-9.56,24.56,24.98)
    for x in range(220,235,2):
        box('Lane','68635e',x,x+.11,-.11,.23,19,26)
    for z in (24,26):
        box('Lane','888782',220,235,-.22,.26,z,z+.18)
    for x in range(142,209):
        h=max(6.7,10.7-(x-142)*.24)
        for j in range(34):
            tone=rgb(rng.choice(['446017','788329','576822']))
            plant_leaf('Lane',x+rng.random(),rng.uniform(-8,-5.3),h+rng.uniform(.1,3.4),rng.uniform(.48,1.3),tone,rng.uniform(0,6))
    for i in range(26000):
        a=rng.uniform(174,282)
        z=rng.uniform(2,82.1)
        ar=math.radians(a)
        r=rng.uniform(16,16.86)
        if z<14+6*math.sin(11*ar)+2.7*math.cos(20*ar) and a<240: continue
        if any(abs(a-w)<4.2 for w in (190,205,220,235)) and abs((z-1.5)%17-8.5)<4.5:continue
        plant_leaf('Seasonal vine',175+r*math.cos(ar),32.5+r*math.sin(ar),z,
                   rng.uniform(.43,1.04),rgb(rng.choice(['637527','657a29','555f20','748a24','4a591b'])),ar+rng.uniform(-.7,.7))
    for a in (190,205,220,235):
        for z,t in ((23,28.5),(29,31)):
            box('Lit windows','fff1b6',16.106,16.126,-.74,.74,z,t,math.radians(a),(175,32.5))


def vegetation(tree,point,group,x,y,z,r,sy=1,sz=1):
    t=tree.copy()
    t.name=group+' tree'
    scale=r/20
    t.scale=(scale,scale*sy,scale*sz)
    t.location=point(x-581,y-535.2,z+26)
    return t


def planting(parts,plant_leaf,point,rgb,rng,name,palette):
    """Branched crown mesh, instanced at measured gaps along each elevation."""
    vs,fs,cs=parts[name]
    def branch(start,end,r):
        from mathutils import Vector
        t=(Vector(end)-Vector(start)).normalized()
        a=t.orthogonal().normalized()
        b=t.cross(a)
        i=len(vs)
        for pos,radius in ((start,r),(end,r*.68)):
            for j in range(6):
                angle=math.tau*j/6
                vs.append(point(*(Vector(pos)+radius*(math.cos(angle)*a+math.sin(angle)*b))))
        for j in range(6):
            k=(j+1)%6
            fs.append([i+j,i+j+6,i+k+6,i+k])
            cs.append(rgb('534637'))
    branch((0,0,-72),(0,0,-6),1.03)
    for i in range(20):
        a=i*2.4
        r=rng.uniform(6,13)
        h=rng.uniform(-6,10)
        x,y=r*math.cos(a),r*math.sin(a)
        p=(x*.45,y*.45,h*.4-3)
        branch((0,0,-11),p,.52)
        branch(p,(x,y,h),.37)
        for j in range(8):
            b=rng.uniform(0,math.tau)
            d=rng.uniform(1,6)
            top=(x+d*math.cos(b),y+d*math.sin(b),h+rng.uniform(-2,4))
            branch((x,y,h),top,.15)
            tone=rgb(rng.choice(palette))
            for k in range(155):
                t=rng.uniform(0,math.tau)
                dz=rng.uniform(-1,1)
                dr=rng.uniform(.7,3.8)*math.sqrt(1-dz*dz)
                f=rng.uniform(.65,1.32)
                plant_leaf(name,top[0]+dr*math.cos(t),top[1]+dr*math.sin(t),top[2]+dz*2.7,
                           rng.uniform(.26,.76),tuple(c*f for c in tone),t)


def site_details(box,rng):
    box('Road','787878',70,260,-23,59,-3,-1.83)
    box('Road','bfbcb6',101,236,-7,-5,-1.85,-1.47)
    for y in range(32):
        for x in range(-17,18):
            a=128+x*1.15+y%2*.575
            b=-179+y*.6
            box('Walk',rng.choice(['875946','97604a','885440','95604a','915946']),
                a,a+1.134,b,b+.581,35.85,36.06)
    for j in range(-8,9):
        for i in range(2):
            box('Walk','b9b1a5',126+j*3,128.96+j*3,-160+i*2.5,-157.54+i*2.5,35.8,36.09)
    # Balcony rail visible in the high field reference.
    for x in range(260,340,2):
        box('Balcony','282526',x,x+.15,-349.1,-348.91,56,70)
    for z in (63,67,70):
        box('Balcony','393432',260,340,-349.18,-348.81,z,z+.28)
    # Distant skyline is a scale cue only.
    for x in range(310,1290,32):
        h=rng.uniform(120,195)
        y=rng.uniform(306,364)
        c=rng.choice(['d7d8d9','c3c6c5','c8c9c5'])
        box('Horizon',c,x,x+29,y,y+32,-10,h)
        box('Horizon','b5b8b9',x+6,x+23,y+4,y+24,h,h+4.3)
        for k in range(3,int(h)-3,10):
            for i in range(4):
                box('Horizon','7d909d',x+3+6*i,x+7+6*i,y-.2,y,k,k+5)
    for x in (-18,12,52):
        box('Crossing','d7d2c6',x,x+11,110,207,-2.31,-2.12)
        box('Crossing','9c5450',x+.55,x+10.45,110,207,-2.13,-2.06)

    # Roof and terrace of the adjacent building framing the view down the steps.
    box('Terrace','c6b180',47,89,-97,21,3,59)
    box('Terrace','8e8167',52,89,-97,22,57,60)
    box('Terrace','eedbb0',89,94,-99,20,39,45)
    for i in range(26):
        box('Terrace','363333',47+i*1.88,49+i*1.88,-101,23,82-.85*i,83-.85*i)
    for i in range(14):
        box('Terrace','514438',89,89.5,-97+i*8,-96.65+i*8,45,58)
    for i in range(12):
        box('Terrace','534e43',89,89.32,-96,18,45+i,45.13+i)

    # Slightly pitched fill at the return of the main entrance apron.
    box('Apron','958c7f',109,186,118,146,-4.5,-2.3)
    box('Apron','938671',179,186,111,138,-2.75,-.13)
    for i in range(6):
        box('Apron','b2a797',179,184,136+i*1.35,137.4+i*1.35,-2.8,-.32-i*.39)
    for i in range(4):
        box('Apron','bcb3a4',150,179,139.79,141.18+i*1.65,-2.81,-.36-i*.57)
    for i in range(6):
        box('Apron','cbc6bc',149.97+i*5,150+i*5,139.79,141.18,-.4,-.32)

    box('Lane wall','865f51',189,211,13.0,21,0,16.5)
    box('Lane','bcae9c',188.9,211.1,12.95,21,16.48,16.86)
