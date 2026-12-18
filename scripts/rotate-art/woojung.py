"""Blender 5 • GSHS dormitory 1, local metric model and calibrated photo crops."""
from pathlib import Path
from math import pi, radians, sin, cos
import bpy, sys, json, gzip, struct
from mathutils import Euler, Vector
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
assets=here.parents[1]/'public/campus3d'
cfg=json.loads((assets/'scene.json').read_text())
dorm=next(b for b in cfg['buildings'] if b['id']=='dorm1')
m=cfg['voxM']
ox,oy=dorm['x'],dorm['y']
tmp,out,mode,*keys=sys.argv[sys.argv.index('--')+1:]
tmp,out=Path(tmp).resolve(),Path(out).resolve()
out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def point(x,y,z):
    return (x*m,-y*m,z*m)
def obj(name,v,f,mat):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    o=bpy.data.objects.new(name,mesh)
    s.collection.objects.link(o)
    mesh.materials.append(mat)
    return mesh
def context(include):
    mats={}
    for part in json.loads((tmp/'base.json').read_text()):
        if part['id'] not in include or not part['triangles']:continue
        k=part['mat']
        if k not in mats:
            mat=mats[k]=bpy.data.materials.new('Context '+str(k))
            mat.use_nodes=True
            nt=mat.node_tree
            shader=nt.nodes['Principled BSDF']
            shader.inputs['Roughness'].default_value=.28 if k==2 else .78
            vc=nt.nodes.new('ShaderNodeVertexColor')
            vc.layer_name='Color'
            nt.links.new(vc.outputs[0],shader.inputs[0])
        v=[];cs=[]
        for tri,c in part['triangles']:
            v.extend(tri)
            cs.extend([*c,1]*3)
        mesh=obj(part['id'],v,[(i,i+1,i+2) for i in range(0,len(v),3)],mats[k])
        layer=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        layer.data.foreach_set('color',cs)
def export(path):
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
        export_vertex_color='ACTIVE',export_cameras=False,export_lights=False)
raw=gzip.decompress((assets/'terrain.bin.gz').read_bytes())
tw,th=struct.unpack_from('<II',raw)
heights=memoryview(raw)[8:].cast('h')
def ground(i,j):
    return heights[j*tw+i]*.25
if mode=='base':
    context(['dorm1'])
else:
    from woo_geometry import build
    def offline(path):
        context(['astair'])
        export(path)
    build(obj,point,assets,tmp,ground,ox,oy,mode,export,offline,out)
context(['study','areum','dorm2','field'] + (['astair'] if mode!='final' else []))
if mode=='base':
    from main_setting import terrain
    terrain(assets,dorm,point)
s.render.engine='CYCLES'
s.cycles.samples=3 if mode!='final' else 16
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.image_settings.file_format='JPEG'
s.render.image_settings.quality=96
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world.use_nodes=True
nt=s.world.node_tree
sky=nt.nodes.new('ShaderNodeValToRGB')
tex=nt.nodes.new('ShaderNodeTexCoord')
split=nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(tex.outputs['Generated'],split.inputs[0])
neg=nt.nodes.new('ShaderNodeMath')
neg.operation='MULTIPLY'
neg.inputs[1].default_value=1
nt.links.new(split.outputs[2],neg.inputs[0])
nt.links.new(neg.outputs[0],sky.inputs[0])
path=nt.nodes.new('ShaderNodeLightPath')
mix=nt.nodes.new('ShaderNodeMixRGB')
nt.links.new(path.outputs['Is Camera Ray'],mix.inputs[0])
nt.links.new(sky.outputs[0],mix.inputs[2])
nt.links.new(mix.outputs[0],nt.nodes['Background'].inputs[0])
r=sky.color_ramp
r.elements[1].position=.85
r.elements.new(.24)
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.data.angle=.065
def light(key):
    colors=[(1.12,1.32,1.6),(.65,.96,1.55),(.21,.48,1.04)]
    direction=(-.71,.28,-.96)
    sun.data.energy=4.4
    sun.data.color=(1,.90,.79)
    s.view_settings.exposure=-.70
    if key in ('west','landing'):direction=(.77,.5,-.61)
    if key in ('p03','p31'):
        colors=[(1.1,.63,.31),(.40,.51,.66),(.21,.3,.5)]
        sun.data.energy=.27
        direction=(1,.3,-.16)
        s.view_settings.exposure=-1.75 if key=='p03' else -.76
    if key in ('p17','p05'):
        colors=[(.66,.76,1.2),(.43,.62,1.29),(.24,.27,.56)] if key=='p05' else [(1,1.2,1.35),(.81,.93,1.07),(.55,.67,.87)]
        sun.data.energy=.08 if key=='p05' else .5
        s.view_settings.exposure=.07 if key=='p05' else -.2
    if key=='p17':s.view_settings.exposure=-.74
    if key=='p05':
        sun.data.energy=1.0
        sun.data.color=(.7,.74,1)
        direction=(-1,.3,-.52)
    if key.startswith('d'):
        colors=[(1.4,1.54,1.75),(.9,1.16,1.43),(.52,.75,1.1)]
        direction=(.7,.38,-1)
        sun.data.energy=2.35
        s.view_settings.exposure=-.04
    mix.inputs[1].default_value=(*colors[1],1)
    if key=='p03' or key=='p31':
        mix.inputs[1].default_value=(.34,.43,.54,1)
        colors[0]=(1.78,1.21,.83)
        colors[1]=(.77,.8,.84)
    if key=='p05':
        mix.inputs[1].default_value=(.60,.72,.99,1)
        colors[0]=(.56,.77,1.6)
    for p,c in zip(r.elements,colors):p.color=(*c,1)
    sun.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler()
    for mat in (bpy.data.materials.get(name) for name in ('Lit1','Lit2')):
        if mat:
            mat.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.16 if key=='p05' else .32 if key in ('p03','p31') else 0
views=json.loads((here/'woojung-views.json').read_text())
cameras={}
for k,v in views.items():
    w,h,x,y,z,yaw,pitch,roll,f=v['pose']
    u,t,cw,ch=v['crop']
    cam=bpy.data.cameras.new(k)
    o=bpy.data.objects.new(k,cam)
    s.collection.objects.link(o)
    o.location=point(x-ox,z-oy,y)
    o.rotation_euler=(Euler((pi/2,0,0)).to_matrix()@Euler(tuple(radians(q) for q in (pitch,-yaw,roll)),'ZXY').to_matrix()).to_euler()
    cam.sensor_fit='HORIZONTAL'
    cam.lens=36*f/cw
    cam.shift_x=(u+cw/2-w/2)/cw
    cam.shift_y=-(t+ch/2-h/2)/cw
    cameras[k]=(o,cw,ch)
for k,eye,aim,lens in [('hall',(259,113,249),(55,31,84),41),('west',(-73,83,184),(27,37,91),39),
                       ('east',(204,23,202),(85,36,83),35),('landing',(11,18,150),(25,36,92),31),
                       ('site',(174,358,411),(52,16,120),40)]:
    cam=bpy.data.cameras.new(k)
    o=bpy.data.objects.new(k,cam)
    s.collection.objects.link(o)
    o.location=point(eye[0],eye[2],eye[1])
    o.rotation_euler=(Vector(point(aim[0],aim[2],aim[1]))-o.location).to_track_quat('-Z','Y').to_euler()
    cam.lens=lens
    cameras[k]=(o,1550,1040)
def setup(k):
    for o in s.objects:
        if o.name.startswith('dorm2'):o.hide_render=(k=='p31')
        if o.name.startswith('study'):o.hide_render=(k in ('west','landing'))
        if o.name.startswith('astair'):o.hide_render=(k=='landing')
    s.camera,w,h=cameras[k]
    size=(1760 if k not in views else 1152) if mode=='final' else 540
    s.render.resolution_x=round(w*size/max(w,h))
    s.render.resolution_y=round(h*size/max(w,h))
    light(k)
    if k in ('p03','p31','p05'):
        s.view_settings.exposure+=.16
    s.render.filepath=str(out/(k+'.jpg'))
if mode=='final':
    setup('hall')
    bpy.ops.file.pack_all()
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_perspective='CAMERA'
                area.spaces.active.shading.color_type='TEXTURE'
    s.render.filepath='//hall.jpg'
    # Store calibrated views with their own aspect, exposure, sky and cutaways.
    for k in views:
        setup(k)
        shot=bpy.data.scenes.new('Match '+k)
        shot.world=s.world.copy()
        shot.use_fake_user=True
        shot.render.engine=s.render.engine
        shot.render.resolution_x=s.render.resolution_x
        shot.render.resolution_y=s.render.resolution_y
        shot.view_settings.view_transform=s.view_settings.view_transform
        shot.view_settings.look=s.view_settings.look
        shot.view_settings.exposure=s.view_settings.exposure
        shot.cycles.samples=s.cycles.samples
        shot.cycles.max_bounces=s.cycles.max_bounces
        shot.cycles.use_denoising=True
        shot.render.image_settings.file_format='JPEG'
        shot.render.filepath='//'+k+'.jpg'
        for item in s.objects:
            if item.hide_render or item.type=='CAMERA' and item!=s.camera:continue
            ref=item
            if item==sun:
                ref=item.copy()
                ref.data=item.data.copy()
            elif item.type=='MESH' and item.active_material.name.startswith('Lit'):
                ref=item.copy()
                ref.material_slots[0].link='OBJECT'
                ref.material_slots[0].material=item.active_material.copy()
            shot.collection.objects.link(ref)
        shot.camera=s.camera
    setup('hall')
    s.name='Woojung 1'
    s.render.filepath='//hall.jpg'
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Woojung-1.blend'),compress=True)
for k in keys or list(cameras):
    setup(k)
    bpy.ops.render.render(write_still=True)
