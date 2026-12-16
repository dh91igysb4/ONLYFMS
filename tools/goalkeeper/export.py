"""Build the editable keeper model and bake its two mesh parts for Three.js.

Run Angelo in background mode with --python-exit-code 1 --python export.py.
Add -- /path/to/model.blend to save an editable master before baking.
Open that master in background mode before --python to re-export edits.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Color, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import arm
import hand

OUT = HERE.parents[1] / 'src/games/goalkeeper/keeper.glb'


def linear(hex_color):
    return Color([c / 255 for c in bytes.fromhex(hex_color[1:])]).from_srgb_to_scene_linear()


def finish(mat):
    # Keep both Solid viewport and material previews accurate.
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = mat.roughness
    mat.use_backface_culling = True


def build(name, module, offset):
    vertices, polygons, slots, materials = [], [], [], []

    def emit(label, points, faces, color, roughness):
        start = len(vertices)
        # Blender is Z up. The glTF exporter converts back to Y up.
        vertices.extend((x, -z, y) for x, y, z in points)
        polygons.extend(tuple(start + i for i in face) for face in faces)
        slots.extend([len(materials)] * len(faces))
        mat = bpy.data.materials.new(label)
        mat.diffuse_color = (*linear(color), 1)
        mat.roughness = roughness
        finish(mat)
        materials.append(mat)

    module.build(emit)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], polygons)
    if mesh.validate():
        raise ValueError(f'Invalid geometry in {name}')
    for mat in materials:
        mesh.materials.append(mat)
    for poly, slot in zip(mesh.polygons, slots):
        poly.material_index = slot
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location.z = offset
    bpy.context.collection.objects.link(obj)
    if name == 'Glove':
        obj.shape_key_add(name='Open')
        grip = obj.shape_key_add(name='Grip')
        grip.value = 0
        for p in grip.data:
            x, depth, length = p.co
            # Curl from the knuckles with progressively more bend at the tips.
            d = max(0.0, length - .042)
            a = min(1.0, d / .104)
            angle = .74 * a
            p.co.z = length + d * (math.cos(angle / 2) - 1) + depth * math.sin(angle)
            p.co.y = depth * math.cos(angle) - d * math.sin(angle / 2)
            p.co.x = x * (1 - .13 * a) + .017 * max(0, min(1, (-x - .058) / .035))
    return obj


def bake(obj):
    """Pack layered materials into one draw call, with soft contact shadows."""
    mesh = obj.data
    mesh.update()
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    swatches = [(m.diffuse_color[:3], m.roughness) for m in mesh.materials]
    attr = mesh.color_attributes.new(name='Finish', type='FLOAT_COLOR', domain='POINT')
    uv = mesh.uv_layers.new(name='Surface')
    # The panel meshes are disjoint. Each vertex has exactly one fabric.
    colors = [None] * len(mesh.vertices)
    for p in mesh.polygons:
        for i in p.vertices:
            colors[i] = swatches[p.material_index]
    rays = []
    for i in range(24):
        r = math.sqrt((i + .5) / 24)
        rays.append((r * math.cos(i * 2.4), r * math.sin(i * 2.4), math.sqrt(1 - r*r)))
    for v in mesh.vertices:
        n = v.normal
        u = n.orthogonal().normalized()
        w = n.cross(u)
        start = v.co + n * .00017
        occlusion = 0
        for x, y, z in rays:
            dist = tree.ray_cast(start, x*u + y*w + z*n, .022)[3]
            if dist is not None:
                occlusion += 1 - dist / .022
        ao = 1 - .75 * occlusion / len(rays)
        rgb, _ = colors[v.index]
        attr.data[v.index].color = (*(c * ao for c in rgb), 1)
    for loop in mesh.loops:
        # Lookup coordinates for the tiny shared roughness ramp.
        uv.data[loop.index].uv = (colors[loop.vertex_index][1], .5)
    mesh.materials.clear()
    mat = bpy.data.materials.new(obj.name + ' finish')
    mat.diffuse_color = (1, 1, 1, 1)
    mat.roughness = .65
    finish(mat)
    mesh.materials.append(mat)
    mesh.update()


if not bpy.app.background:
    raise RuntimeError('Run in background mode to keep the artist scene untouched')
if bpy.data.filepath:
    objects = [bpy.data.objects[name] for name in ('Sleeve', 'Glove')]
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = [build('Sleeve', arm, 0), build('Glove', hand, .365)]
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'MATERIAL'
                space.overlay.show_overlays = False
                space.region_3d.view_location = (0, 0, .235)
                space.region_3d.view_distance = .85
                space.region_3d.view_rotation = (0, 0, .70710678, .70710678)
    bpy.context.view_layer.objects.active = objects[1]
    if '--' in sys.argv:
        path = Path(sys.argv[sys.argv.index('--')+1]).resolve()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)

bpy.ops.object.select_all(action='DESELECT')
for obj in objects:
    bake(obj)
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', use_selection=True,
                          export_vertex_color='ACTIVE', export_morph=True, export_yup=True,
                          export_animations=False, export_cameras=False, export_lights=False)
print('Keeper export', OUT, OUT.stat().st_size)
