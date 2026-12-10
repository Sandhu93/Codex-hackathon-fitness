# Studio renders of the three case styles. Run inside Blender: RENDER=['A_pebble'] (set by the caller).
import bpy, bmesh, math, os, zipfile
from mathutils import Vector

HERE = os.environ.get('CASE_DIR') or r'D:\ProgramData\TechEmbers\Codex_hackathon\hardware\enclosure'
MESH = os.path.join(HERE, 'meshes')
BLEND = os.path.join(HERE, 'case_styles.blend')
S = 0.001 * 0.8                      # mm to metres, shown at 80 % of the prototype size
CX, CY, ZB = 57.5, 45.0, -15.2
STYLES = ['A_pebble', 'B_band', 'C_panel']
STOP_AT = {'A_pebble': (74, 37, 17.0), 'B_band': (76, 36, 16.4), 'C_panel': (76, 36, 16.8)}
SLOT_Y = {'A_pebble': 99, 'B_band': 96, 'C_panel': 96}

def lin(h):
    c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= 0.04045 else ((x+0.055)/1.055)**2.4 for x in c) + (1.0,)

def mat(name, col, rough=0.5, metal=0.0, emit=None, strength=0.0, coat=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit)
        b.inputs['Emission Strength'].default_value = strength
    return m

def material_for(style, part):
    if part == 'top':     return mat('shell', 'E2DED6', 0.58)
    if part == 'base':    return mat('graphite', '34383D', 0.55)
    if part == 'light':   return mat('light', '1E8F78', 0.25, emit='18D6AC', strength=0.85)
    if part == 'stop':    return mat('stop', 'C9433A', 0.38, coat=0.2)
    if part == 'band':    return mat('teal', '3A9A8E', 0.34, metal=0.45)
    if part == 'panel':   return mat('glass', '0E1114', 0.22)
    if part == 'ring':    return mat('ring', 'C4C9CE', 0.28, metal=1.0)
    if part == 'grommet': return mat('rubber', '1B1D1F', 0.75)
    return mat('knob', '8D949B', 0.4, metal=0.6)

def link(obj, col):
    for c in list(obj.users_collection): c.objects.unlink(obj)
    col.objects.link(obj)

def place(x, y, z):
    return Vector(((x-CX)*S, (y-CY)*S, (z-ZB)*S))

def ribbon(col, name, ys, sgn):
    # flat 50 mm strap leaving one slot and settling on the table
    pts = [(ys, ZB+3.2), (ys+sgn*1.5, ZB+5.4), (ys+sgn*7, ZB+5.2), (ys+sgn*13, ZB+2.2), (ys+sgn*22, ZB+0.9), (ys+sgn*52, ZB+0.9)]
    bm = bmesh.new(); rows = []
    for y, z in pts:
        rows.append([bm.verts.new(place(CX+dx, y, z)) for dx in (-25, 25)])
    for a, b in zip(rows, rows[1:]): bm.faces.new((a[0], a[1], b[1], b[0]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    so = ob.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 1.8*S; so.offset = 0
    ob.modifiers.new('soft', 'BEVEL').width = 0.5*S
    ob.data.materials.append(mat('strap', '4A4F55', 0.9))

def area(name, loc, power, size, colour=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = colour
    o = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def build():
    if not os.path.isdir(MESH):
        zipfile.ZipFile(os.path.join(HERE, 'case_styles_meshes.zip')).extractall(MESH)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    for style in STYLES:
        col = bpy.data.collections.new(style); sc.collection.children.link(col)
        for f in sorted(os.listdir(os.path.join(MESH, style))):
            if not f.endswith('.stl'): continue
            bpy.ops.wm.stl_import(filepath=os.path.join(MESH, style, f))
            ob = bpy.context.selected_objects[0]
            part = f[:-4]; ob.name = f'{style}_{part}'
            ob.data.transform(__import__('mathutils').Matrix.Translation((-CX, -CY, -ZB)))
            ob.data.transform(__import__('mathutils').Matrix.Scale(S, 4))
            for p in ob.data.polygons: p.use_smooth = True
            ob.data.set_sharp_from_angle(angle=math.radians(32))
            ob.data.materials.clear(); ob.data.materials.append(material_for(style, part))
            link(ob, col)
        x, y, z = STOP_AT[style]
        t = bpy.data.curves.new(style+'_stoptext', 'FONT'); t.body = 'STOP'; t.size = 5.2*S
        t.align_x = 'CENTER'; t.align_y = 'CENTER'; t.extrude = 0.12*S
        to = bpy.data.objects.new(style+'_stoptext', t); col.objects.link(to)
        to.location = place(x, y, z+0.12); t.materials.append(mat('ink', 'FFF8F0', 0.6))
        half = SLOT_Y[style]/2 + 8.0
        ribbon(col, style+'_strap_front', CY-half, -1)
        ribbon(col, style+'_strap_rear', CY+half, 1)
    bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, -0.00005))
    bpy.context.object.data.materials.append(mat('table', 'A7A199', 0.85))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.8, 0.82, 0.85, 1); bg.inputs[1].default_value = 0.30
    area('key', (-0.34, -0.10, 0.28), 1.5, 0.30, (1.0, 0.95, 0.88))
    area('fill', (0.30, -0.12, 0.14), 0.3, 0.30, (0.88, 0.93, 1.0))
    area('rim', (0.10, 0.28, 0.20), 0.9, 0.14)
    cam = bpy.data.cameras.new('cam'); cam.lens = 85
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = -0.12
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)

def gpu():
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try: pr.compute_device_type = kind
            except TypeError: continue
            pr.get_devices()
            devs = [d for d in pr.devices if d.type == kind]
            if devs:
                for d in pr.devices: d.use = d.type == kind
                bpy.context.scene.cycles.device = 'GPU'
                return kind
    except Exception as e:
        return 'CPU (%s)' % e
    return 'CPU'

def shoot(style, view, w, h, samples):
    sc = bpy.context.scene; co = sc.camera
    for s in STYLES: bpy.data.collections[s].hide_render = (s != style)
    az, el, dist = {'hero': (-34, 38, 0.50), 'top': (0, 89.5, 0.52), 'left': (-72, 27, 0.46)}[view]
    az, el = math.radians(az), math.radians(el)
    target = Vector((0, 0, 0.012))
    co.location = target + Vector((math.sin(az)*math.cos(el), -math.cos(az)*math.cos(el), math.sin(el)))*dist
    co.rotation_euler = (target-co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.cycles.samples = samples; sc.cycles.use_denoising = True
    path = os.path.join(HERE, 'renders', f'{style}_{view}.png')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path

if not os.path.exists(BLEND) or globals().get('REBUILD'):
    build()
device = gpu()
done = [shoot(st, v, 1400, 1050, 64) for st in globals().get('RENDER', []) for v in globals().get('VIEWS', ['hero'])]
result = {'device': device, 'rendered': done}
