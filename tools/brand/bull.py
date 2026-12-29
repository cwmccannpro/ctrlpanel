"""The load-screen bull: the logo's own shapes (bull.mjs) as solid plates, lit and animated in Blender.

  node tools/brand/bull.mjs bull.json
  blender -b --factory-startup -P tools/brand/bull.py -- bull.json <frames folder> [frame ...]

Writes a transparent PNG per frame. Named frames only render those, for a quick look. The last frame faces the
viewer and lines up with src/assets/brand/velvet-ox.svg, so the page can fade from one to the other.
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
data = json.loads(Path(args[0]).read_text())
out = Path(args[1])
only = [int(a) for a in args[2:]]

FPS, LAST, SIZE = 30, 72, 960
VIEW = 10.24  # the logo's 1024 px square, in scene units

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def at(v):
    return Vector((v[0] / 100, -v[2] / 100, -v[1] / 100))


def flip(v):
    return [-v[0], v[1], v[2]]


def material(name, **values):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, value in values.items():
        shader.inputs[key].default_value = value
    return mat, shader


velvet, shader = material('velvet', **{
    'Base Color': (0.020, 0.022, 0.027, 1), 'Roughness': 0.52, 'Specular IOR Level': 0.45,
    'Sheen Weight': 0.55, 'Sheen Roughness': 0.38, 'Sheen Tint': (0.62, 0.68, 0.80, 1)})
nodes, links = velvet.node_tree.nodes, velvet.node_tree.links
nap, bump, coords = nodes.new('ShaderNodeTexNoise'), nodes.new('ShaderNodeBump'), nodes.new('ShaderNodeTexCoord')
nap.inputs['Scale'].default_value = 46
nap.inputs['Detail'].default_value = 5
bump.inputs['Strength'].default_value = 0.10
bump.inputs['Distance'].default_value = 0.02
links.new(coords.outputs['Object'], nap.inputs['Vector'])
links.new(nap.outputs['Fac'], bump.inputs['Height'])
links.new(bump.outputs['Normal'], shader.inputs['Normal'])
bronze, _ = material('bronze', **{'Base Color': (0.86, 0.53, 0.29, 1), 'Metallic': 1.0, 'Roughness': 0.24,
                                  'Emission Color': (1.0, 0.62, 0.32, 1), 'Emission Strength': 0.10})
core, _ = material('core', **{'Base Color': (0.004, 0.004, 0.005, 1), 'Roughness': 0.9, 'Specular IOR Level': 0.1})

head = bpy.data.objects.new('head', None)
scene.collection.objects.link(head)


def add(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = head
    return obj


# ---- plates: neighbours in one group share corners, so they fold like one sheet ----
groups = {}
for plate in data['plates']:
    kind = {'temple': 'brow', 'lip': 'mouth', 'chin': 'mouth', 'throat': 'neck'}.get(plate['id'], plate['id'].split('-')[0])
    groups.setdefault(kind, []).append(plate['pts'])

for kind, sheets in groups.items():
    bm = bmesh.new()
    for pts in sheets + [[flip(v) for v in s] for s in sheets]:
        face = bm.faces.new([bm.verts.new(at(v)) for v in pts])
        face.normal_update()
        if face.normal.y > 0:
            face.normal_flip()
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4 or kind in ('muzzle', 'nose')],
                          quad_method='BEAUTY', ngon_method='BEAUTY')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.012)
    obj = add(kind, bm, velvet)
    solid = obj.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness, solid.offset = 0.15, -1
    edge = obj.modifiers.new('edge', 'BEVEL')
    edge.width, edge.segments, edge.limit_method, edge.angle_limit = 0.016, 2, 'ANGLE', math.radians(9)

    # A dark block just behind each group closes the gaps when the head is turned.
    if kind not in ('ear', 'eye'):
        for side in ((1,) if kind in ('crown', 'nose', 'muzzle', 'mouth', 'neck') else (1, -1)):
            bm = bmesh.new()
            for pts in sheets:
                for v in pts:
                    for x in ((v[0], -v[0]) if kind in ('crown', 'nose', 'muzzle', 'mouth', 'neck') else (v[0] * side,)):
                        for depth in (22, 170):
                            bm.verts.new(at([x * 0.97, v[1] * 0.985, v[2] - depth]))
            hull = bmesh.ops.convex_hull(bm, input=bm.verts)
            bmesh.ops.delete(bm, geom=list({g for g in hull['geom_unused'] + hull['geom_interior'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
            add(kind + '-core', bm, core)

# One block fills the middle of the skull, under the brows and eyes.
bm = bmesh.new()
for x, y, z in [(-150, -190, -10), (-172, -40, -20), (-160, 130, -10), (-90, 230, 20), (-95, -10, 48), (-70, 120, 60), (0, -60, 60), (0, 200, 110), (-120, 60, 30)]:
    for sx in (x, -x):
        for back in (0, 190):
            bm.verts.new(at([sx, y, z - back]))
hull = bmesh.ops.convex_hull(bm, input=bm.verts)
bmesh.ops.delete(bm, geom=list({g for g in hull['geom_unused'] + hull['geom_interior'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
add('skull', bm, core)

# ---- horns: a closed, tapering, four-sided solid ----
horn = data['horn']
for mirrored in (False, True):
    bm = bmesh.new()
    rings = []
    for a, b, c in zip(horn['outer'], horn['ridge'], horn['inner']):
        width = math.dist(a[:2], c[:2])
        back = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, min(a[2], c[2]) - width * 0.45]
        rings.append([bm.verts.new(at(flip(v) if mirrored else v)) for v in (a, b, c, back)])
    for r, s in zip(rings, rings[1:]):
        for i in range(4):
            bm.faces.new((r[i], r[(i + 1) % 4], s[(i + 1) % 4], s[i])).smooth = True
            bm.edges.get((r[i], s[i])).smooth = False  # the four long edges stay crisp
    bm.faces.new(rings[0])
    for edge in bm.faces[-1].edges if bm.faces.ensure_lookup_table() is None else ():
        edge.smooth = False
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add('horn', bm, velvet)

# ---- bronze trim: each line grows from its own start, horns first ----
lines = [(t, m) for t in data['trims'] for m in (False, True)] + [(data['spine'], False)]
for number, (trim, mirrored) in enumerate(lines):
    dense = []
    for a, b in zip(trim['pts'], trim['pts'][1:]):
        steps = max(1, round(math.dist(a, b) / 6))
        dense += [[a[k] + (b[k] - a[k]) * s / steps for k in range(3)] for s in range(steps)]
    dense.append(trim['pts'][-1])
    curve = bpy.data.curves.new('trim', 'CURVE')
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = '3D', 1, 2, True
    spline = curve.splines.new('POLY')
    spline.points.add(len(dense) - 1)
    for i, v in enumerate(dense):
        swell = trim['ends'] + (1 - trim['ends']) * max(0, math.sin(math.pi * i / (len(dense) - 1))) ** 0.7
        spline.points[i].co = (*at([v[0], v[1], v[2] + 1.2] if not mirrored else flip([v[0], v[1], v[2] + 1.2])), 1)
        spline.points[i].radius = trim['w'] * swell * 0.0058
    curve.materials.append(bronze)
    obj = bpy.data.objects.new('trim', curve)
    scene.collection.objects.link(obj)
    obj.parent = head
    begin = 2 + (number // 2) * 1.5
    curve.bevel_factor_end = 0
    curve.keyframe_insert('bevel_factor_end', frame=begin)
    curve.bevel_factor_end = 1
    curve.keyframe_insert('bevel_factor_end', frame=begin + 24)
    obj.hide_render = True
    obj.keyframe_insert('hide_render', frame=0)
    obj.hide_render = False
    obj.keyframe_insert('hide_render', frame=math.ceil(begin))


# ---- light ----
def area(name, place, size, power, colour, aim=(0, 0, 0)):
    lamp = bpy.data.lights.new(name, 'AREA')
    lamp.shape, lamp.size, lamp.size_y, lamp.energy, lamp.color = 'RECTANGLE', *size, power, colour
    obj = bpy.data.objects.new(name, lamp)
    obj.location = place
    obj.rotation_euler = (Vector(aim) - Vector(place)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)
    return obj


key = area('key', (-6, -9, 8), (5, 5), 1500, (0.93, 0.96, 1.0))
fill = area('fill', (7, -10, 0), (4, 8), 420, (1.0, 0.86, 0.72))
top = area('top', (0, 2.5, 10), (9, 2.5), 1000, (1.0, 0.92, 0.84))
rim = area('rim', (-9, 5, 1), (2, 9), 900, (1.0, 0.74, 0.50))
sweep = area('sweep', (-10, -7, 2), (0.9, 11), 1400, (1.0, 0.90, 0.78))
for lamp, begin, end, floor in ((key, 14, 52, 0.0), (fill, 22, 58, 0.05), (top, 6, 40, 0.1)):
    full = lamp.data.energy
    lamp.data.energy = full * floor
    lamp.data.keyframe_insert('energy', frame=begin)
    lamp.data.energy = full
    lamp.data.keyframe_insert('energy', frame=end)
world = bpy.data.worlds.new('world')
world.use_nodes = True
next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.006, 0.007, 0.009, 1)
scene.world = world

# ---- camera: starts close, ends far away and square on, where the view matches the flat mark ----
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.rotation_euler = (math.pi / 2, 0, 0)
camera.data.clip_end = 500
scene.collection.objects.link(camera)
scene.camera = camera


def ease(t):
    """Slow start, long soft landing."""
    t = min(1, max(0, t)) ** 0.82
    return t * t * t * (t * (6 * t - 15) + 10)


def pose(frame):
    turn = ease(frame / (LAST - 6))
    head.rotation_euler = (math.radians(9 * (1 - turn)), 0, math.radians(-46 * (1 - turn)))
    distance = 17 * (130 / 17) ** turn
    camera.location = (0, -distance, 0)
    camera.data.angle = 2 * math.atan(VIEW / 2 / distance)
    across = min(1, max(0, (frame - 20) / 40))
    sweep.location = (-11 + 22 * across, -7, 2)
    sweep.rotation_euler = (Vector((0, 0, 0)) - sweep.location).to_track_quat('-Z', 'Y').to_euler()
    sweep.data.energy = 1500 * math.sin(math.pi * across)
    rim.data.energy = 900 * (1 - 0.72 * turn)


# ---- render ----
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for backend in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        if any(d.type == backend for d in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == backend
            scene.cycles.device = 'GPU'
            break
    except TypeError:
        continue
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.fps, scene.frame_start, scene.frame_end = FPS, 0, LAST
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.use_persistent_data = True

out.mkdir(parents=True, exist_ok=True)
for frame in only or range(LAST + 1):
    scene.frame_set(frame)
    pose(frame)
    scene.render.filepath = str(out / f'bull_{frame:03d}.png')
    bpy.ops.render.render(write_still=True)
