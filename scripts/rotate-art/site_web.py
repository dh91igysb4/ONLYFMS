"""Bake only the site's web meshes over the grid prepared by site-bake.mjs."""
import gzip
import json
from pathlib import Path
import struct
import sys
import tempfile

import bpy
import numpy as np

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
from site_mesh import Geometry, planting
import site_east, site_field, site_front, site_paths

work = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
assets = here.parents[1] / 'public' / 'campus3d'
cfg = json.loads((assets / 'scene.json').read_text())
w, h = (n // cfg['step'] for n in cfg['size'])
grid = np.fromfile(work / 'site-heights.f32', dtype='<f4').reshape(h, w)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
g = Geometry(assets, work, cfg['voxM'], grid)
site_paths.build(g, web=True)
g.flush()
for module in (site_field, site_east, site_front):
    module.build(g)
    g.flush()

# Blossom trees at the field edge are separate from the game's native trees.
for i, (x, y) in enumerate(((803,512),(818,510),(837,508),(854,510),(910,511),(934,504),(954,506),
                           (990,475),(998,450),(997,421),(998,390),(1001,360),(999,332),(995,306),(1002,282))):
    if x > 980:
        x = 1014 + i % 3
    height = 30 + i % 4 * 1.9 if x > 980 or x < 925 else 21
    g.instances.append(('cherry', x, y, g.height(x, y) - .32, 12 + i % 4, height))
planting(g, cfg)

# The refined plaza is level. The collision deck in b-pavilion.bin.gz is two
# grid units above the building origin, while the offline deck sits at -47.24.
pavilion = next(b for b in cfg['buildings'] if b['id'] == 'pavilion')
for obj in scene.objects:
    # Adjoining rails share their end posts. Strip duplicate faces before the
    # glTF triangulator runs, retaining UVs and per-corner colour attributes.
    if obj.type == 'MESH' and obj.data.validate(clean_customdata=False):
        obj.data.update()
    if obj.name.startswith('Garden hexagon'):
        obj.location.z += (pavilion['z'] + 2.08 + 47.24) * g.m
    obj.select_set(obj.type == 'MESH' and not obj.name.startswith(('Historic track', 'Summer ivy')))
tag = next(obj for obj in scene.objects if obj.name.startswith('Pitch •'))
tag['campusSurface'] = 2

# Keep the offline site.glb intact, and publish only a verified gzip stream.
with tempfile.TemporaryDirectory(dir=work) as temp:
    path = Path(temp) / 'site-web.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True,
        export_extras=True, export_vertex_color='ACTIVE', export_cameras=False,
        export_lights=False, use_selection=True)
    raw = path.read_bytes()
    magic, version, size, length = struct.unpack_from('<4sIII', raw)
    assert magic == b'glTF' and version == 2 and size == len(raw)
    doc = json.loads(raw[20:20 + length])
    assert sum(node.get('extras', {}).get('campusSurface') == 2 for node in doc['nodes']) == 1
    assert all('bufferView' in image for image in doc['images'])
    packed = gzip.compress(raw, compresslevel=9, mtime=0)
    assert gzip.decompress(packed) == raw
    target = assets / 'site.glb.gz'
    target.write_bytes(packed)
    print(target, len(packed), 'bytes,', len(doc['nodes']), 'nodes')
