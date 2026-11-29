# Esqueleto y vuelo del murciélago (v2). Uso: blender -b -P rig_v2.py -- [--preview]
# Genera bat-work/murcielago-v2.glb; luego `python optimizar_glb.py` lo deja liviano en public/bat/.
# Ejes de Blender: X = envergadura, Z = cabeza, -Y = vientre (hacia donde empuja la bajada).
import bpy, math, sys, os
from mathutils import Vector, Quaternion

SRC = os.path.expanduser(r'~\Downloads\Meshy_AI_Obsidian_Batwing_Embl_1115203036_generate.glb')
OUT = os.path.dirname(os.path.abspath(__file__))
FRAMES, FPS = 32, 48          # un aleteo = 0,67 s a velocidad 1
D = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
mesh.name = 'Murcielago'
bpy.context.view_layer.objects.active = mesh
mesh.select_set(True)
dec = mesh.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.17
bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.object.shade_smooth()
while mesh.data.uv_layers: mesh.data.uv_layers.remove(mesh.data.uv_layers[0])
print('verts', len(mesh.data.vertices))

mat = bpy.data.materials.new('NegroObsidiana'); mat.use_nodes = True
b = mat.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1)
b.inputs['Roughness'].default_value = 0.55
mat.diffuse_color = (0.012, 0.012, 0.014, 1)
mesh.data.materials.clear(); mesh.data.materials.append(mat)

# ---------- huesos: (nombre, inicio (x,z), fin (x,z), padre) ----------
AXIS = [('Torax', (0, -0.24), (0, -0.02), None),
        ('Cuello', (0, -0.02), (0, 0.06), 'Torax'),
        ('Cabeza', (0, 0.06), (0, 0.18), 'Cuello'),
        ('Lumbar', (0, -0.24), (0, -0.46), 'Torax'),
        ('Cola1', (0, -0.46), (0, -0.68), 'Lumbar'),
        ('Cola2', (0, -0.68), (0, -0.93), 'Cola1')]
EARS = [('Oreja', (0.06, 0.11), (0.09, 0.23), 'Cabeza')]
FINGERS = {  # nudillo y punta de cada dedo (lado derecho)
    'II':  ((0.50, 0.70), (0.78, 0.92)),
    'III': ((0.57, 0.62), (0.90, 0.59)),
    'IV':  ((0.50, 0.33), (0.76, 0.10)),
    'V':   ((0.34, 0.20), (0.50, 0.00)),
}
SHOULDER, ELBOW, WRIST = (0.12, -0.12), (0.27, 0.12), (0.27, 0.43)
WING = [('Humero', SHOULDER, ELBOW, 'Torax'), ('Radio', ELBOW, WRIST, 'Humero')]
for n, (knuckle, tip) in FINGERS.items():
    WING += [(f'Dedo{n}a', WRIST, knuckle, 'Radio'), (f'Dedo{n}b', knuckle, tip, f'Dedo{n}a')]

arm_data = bpy.data.armatures.new('Esqueleto'); arm = bpy.data.objects.new('Esqueleto', arm_data)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
segs = {}
def bone(name, head, tail, parent):
    e = eb.new(name); e.head = Vector((head[0], 0, head[1])); e.tail = Vector((tail[0], 0, tail[1]))
    if parent: e.parent = eb[parent]
    segs[name] = (head, tail)
for n, h, t, p in AXIS: bone(n, h, t, p)
for side, s in (('R', 1), ('L', -1)):
    mx = lambda q: (s * q[0], q[1])
    for n, h, t, p in EARS: bone(f'{n}.{side}', mx(h), mx(t), p)
    for n, h, t, p in WING: bone(f'{n}.{side}', mx(h), mx(t), p if p == 'Torax' else f'{p}.{side}')
bpy.ops.object.mode_set(mode='OBJECT')
print('huesos', len(arm_data.bones))

# ---------- pesos: tronco por altura, ala por distancia a cada hueso ----------
def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def dist(p, a, b):
    ax, az = a; bx, bz = b; dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz)))
    return math.hypot(p[0] - ax - t * dx, p[1] - az - t * dz)

groups = {b.name: mesh.vertex_groups.new(name=b.name) for b in arm_data.bones}
AXIAL = ['Cola2', 'Cola1', 'Lumbar', 'Torax', 'Cuello', 'Cabeza']
CUTS = [-0.68, -0.46, -0.22, -0.03, 0.05]
for v in mesh.data.vertices:
    x, z = v.co.x, v.co.z; ax = abs(x); side = 'R' if x >= 0 else 'L'
    # ancho de la zona rígida del cuerpo según la altura (cola, tronco, cabeza, aro)
    head = smooth(-0.10, 0.00, z) * (1 - smooth(0.24, 0.31, z))
    ring = smooth(0.24, 0.31, z)
    lo = 0.09 + 0.02 * head - 0.08 * ring
    hi = 0.25 - 0.08 * head - 0.17 * ring
    body = 1 - smooth(lo, hi, ax)
    body = max(body, 1 - smooth(-0.56, -0.42, z))
    w = {}
    ups = [smooth(c - 0.05, c + 0.05, z) for c in CUTS]
    for i, name in enumerate(AXIAL):
        k = (ups[i - 1] if i > 0 else 1.0) * (1 - ups[i] if i < len(CUTS) else 1.0)
        if k * body > 0.001: w[name] = k * body
    ear = smooth(0.12, 0.18, z) * (1 - smooth(0.25, 0.28, z)) * (1 - smooth(0.12, 0.15, ax)) * smooth(0.015, 0.04, ax)
    if ear > 0.001 and 'Cabeza' in w:
        w[f'Oreja.{side}'] = w['Cabeza'] * ear; w['Cabeza'] *= 1 - ear
    wing = 1 - body
    if wing > 0.001:
        p = (x, z)
        near = sorted(((1 / (dist(p, *segs[f'{n}.{side}']) + 0.03) ** 4, f'{n}.{side}') for n, *_ in WING), reverse=True)[:3]
        total = sum(k for k, _ in near)
        for k, name in near: w[name] = wing * k / total
    top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    total = sum(k for _, k in top)
    for name, k in top: groups[name].add([v.index], k / total, 'REPLACE')
mesh.parent = arm
mod = mesh.modifiers.new('Armature', 'ARMATURE'); mod.object = arm

# ---------- animación (rotaciones expresadas en ejes del modelo) ----------
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
pb = arm.pose.bones
rest = {p.name: p.bone.matrix_local.to_quaternion() for p in pb}

def turn(name, x=0.0, y=0.0, z=0.0):
    q = Quaternion((0, 0, 1), D(z)) @ Quaternion((0, 1, 0), D(y)) @ Quaternion((1, 0, 0), D(x))
    pb[name].rotation_quaternion = rest[name].inverted() @ q @ rest[name]

def move(name, vec):
    pb[name].location = rest[name].inverted() @ Vector(vec)

def wing(name, side, flap=0.0, fold=0.0, twist=0.0):
    """flap + = hacia el vientre (bajada) · fold + = abre/sube la punta, - = pliega hacia la cola · twist = ángulo de ataque."""
    s = 1 if side == 'R' else -1
    turn(f'{name}.{side}', x=twist, y=-s * fold, z=-s * flap)

DOWN = 0.54                    # la bajada dura más que la subida
def stroke(ph):                # +1 ala arriba, -1 ala abajo
    ph %= 1.0
    if ph < DOWN: return math.cos(math.pi * ph / DOWN)
    return -math.cos(math.pi * (ph - DOWN) / (1 - DOWN))
def folding(ph):               # 0 extendida (bajada) → 1 recogida (mitad de la subida)
    ph %= 1.0
    start = DOWN - 0.06
    if ph < start: return 0.0
    return math.sin(math.pi * (ph - start) / (1 - start)) ** 1.35
def wave(ph, lag=0.0): return math.sin(2 * math.pi * (ph - lag))

#             plegado proximal, plegado distal, retraso de cada dedo
HAND = {'II': (-30, -34, 0.00), 'III': (-20, -28, 0.02), 'IV': (-6, -14, 0.04), 'V': (6, 8, 0.06)}

def fly(ph):
    for side in 'RL':
        wing('Humero', side, flap=4 - 34 * stroke(ph), fold=4 * stroke(ph) - 12 * folding(ph), twist=9 * wave(ph, 0.02))
        wing('Radio', side, flap=-15 * stroke(ph - 0.07), fold=-24 * folding(ph - 0.03), twist=6 * wave(ph, 0.08))
        for n, (fa, fb, lag) in HAND.items():
            c = folding(ph - 0.05 - lag * 0.5)
            wing(f'Dedo{n}a', side, flap=-12 * stroke(ph - 0.12 - lag) + 5 * c, fold=fa * c)
            wing(f'Dedo{n}b', side, flap=-17 * stroke(ph - 0.19 - lag) + 8 * c, fold=fb * c + 3 * wave(ph * 2, lag * 4))
    lift = -math.cos(2 * math.pi * (ph - 0.06))          # el cuerpo sube cuando las alas bajan
    move('Torax', (0, -0.02 * wave(ph, 0.1), 0.065 * lift))
    turn('Torax', x=6 * wave(ph, 0.12), y=1.5 * wave(ph * 2, 0.1))
    turn('Cuello', x=-4 * wave(ph, 0.14))                # la cabeza se mantiene estable
    turn('Cabeza', x=-4 * wave(ph, 0.18), z=2 * wave(ph, 0.4))
    turn('Lumbar', x=-8 * wave(ph, 0.22))
    turn('Cola1', x=-11 * wave(ph, 0.32))
    turn('Cola2', x=-15 * wave(ph, 0.42), y=3 * wave(ph * 2, 0.2))
    for side, s in (('R', 1), ('L', -1)): turn(f'Oreja.{side}', x=5 * wave(ph, 0.25), y=s * 3 * wave(ph * 2, 0.3))

def glide(ph):
    for side in 'RL':
        wing('Humero', side, flap=-14 + 4 * wave(ph), twist=3 * wave(ph, 0.2))
        wing('Radio', side, flap=-3 * wave(ph, 0.1), fold=-5)
        for n, (fa, fb, lag) in HAND.items():
            wing(f'Dedo{n}a', side, flap=4 + 3 * wave(ph * 2, lag * 3), fold=fa * 0.12)
            wing(f'Dedo{n}b', side, flap=6 + 5 * wave(ph * 3, lag * 5), fold=fb * 0.12)
    move('Torax', (0, 0, 0.012 * wave(ph)))
    turn('Cabeza', z=3 * wave(ph, 0.3))
    turn('Cola1', x=3 * wave(ph, 0.2)); turn('Cola2', x=5 * wave(ph, 0.35))

def dive(ph):
    for side in 'RL':
        wing('Humero', side, flap=-14, fold=-44 + 2 * wave(ph * 3))
        wing('Radio', side, flap=-8, fold=-46)
        for n, (fa, fb, lag) in HAND.items():
            wing(f'Dedo{n}a', side, flap=-4, fold=fa * 1.2 + 2 * wave(ph * 4, lag * 3))
            wing(f'Dedo{n}b', side, flap=-6 + 3 * wave(ph * 4, lag * 6), fold=fb * 1.15)
    turn('Cabeza', x=-6); turn('Cola1', x=6); turn('Cola2', x=8 + 3 * wave(ph * 3))

actions = {}
for name, fn in (('Volar', fly), ('Planear', glide), ('Picada', dive)):
    arm.animation_data_clear(); arm.animation_data_create()
    act = bpy.data.actions.new(name); arm.animation_data.action = act
    prev = {}
    for f in range(FRAMES + 1):
        for p in pb:
            p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
        fn(f / FRAMES)
        for p in pb:
            if p.name in prev: p.rotation_quaternion.make_compatible(prev[p.name])
            prev[p.name] = p.rotation_quaternion.copy()
            p.keyframe_insert('rotation_quaternion', frame=f + 1)
            if p.name == 'Torax': p.keyframe_insert('location', frame=f + 1)
    act.use_fake_user = True
    actions[name] = act
bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene
sc.frame_start, sc.frame_end, sc.render.fps = 1, FRAMES + 1, FPS
arm.animation_data.action = actions['Volar']

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if args and args[0] == '--preview':
    folder = args[1]
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x = sc.render.resolution_y = 360
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.85, 0.85, 0.85); sc.display.shading.background_type = 'WORLD'
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.5
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    # vista como en la web: de frente y desde arriba (el murciélago vuela hacia el espectador)
    tilt = D(52)
    co.location = (0, -5 * math.cos(tilt), 5 * math.sin(tilt)); co.rotation_euler = (D(90) - tilt, 0, 0)
    for name, act in actions.items():
        arm.animation_data.action = act
        for f in range(1, FRAMES + 1, 4):
            sc.frame_set(f); sc.render.filepath = os.path.join(folder, f'{name}_{f:02d}.png'); bpy.ops.render.render(write_still=True)
else:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'murcielago-v2.blend'))
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); mesh.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'murcielago-v2.glb'), export_format='GLB', use_selection=True,
                              export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                              export_apply=False, export_yup=True)
print('LISTO')
