"""Builds the search-robot model and exports it for the website.

Run (from the repo root):
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b -P models/build_boat.py -- models/boat.raw.glb [preview.png]
  npx gltf-transform optimize models/boat.raw.glb public/models/boat.glb --compress meshopt \\
    --simplify false --palette false --join false --flatten false --instance false --prune false

Blender axes: +X bow, +Y port, +Z up. Metres. Z = 0 is the waterline.
Every top-level object is one part that the site can move by name, so keep the
names in PARTS in step with src/scene/stage.ts.
Dimensions are estimated from photos. Change them here when you measure the boat.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

args = sys.argv[sys.argv.index("--") + 1:]
OUT = args[0]
PREVIEW = args[1] if len(args) > 1 else None

DECK_L, DECK_W, DECK_T = 0.95, 0.60, 0.010
HULL_R, HULL_L, HULL_Y = 0.068, 1.00, 0.215
DECK_Z = HULL_R + 0.022
BOX = (0.36, 0.29, 0.165)          # main enclosure, without the lid
BOX_X = -0.07
CAM = (0.105, 0.165, 0.150)        # camera enclosure
CAM_X = 0.345

# ---------- deck ----------
deck = cube((DECK_L, DECK_W, DECK_T), (0, 0, DECK_Z), "acrylic", 0)
deck.data.materials.append(M["edge"])
for p in deck.data.polygons:
    p.material_index = 0 if abs(p.normal.z) > 0.5 else 1
bits = [deck]
SADDLES = (-0.33, 0.33)
for x in SADDLES:
    for s in (-1, 1):
        for dx in (-0.028, 0.028):
            for dy in (-0.045, 0.045):
                bits += bolt(x + dx, s * HULL_Y + dy, DECK_Z + DECK_T / 2)
part("Deck", bits, (0, 0, DECK_Z))

# ---------- hulls ----------
for tag, s in (("L", 1), ("R", -1)):
    y = s * HULL_Y
    b = [lathe([(HULL_R, -HULL_L / 2), (HULL_R, HULL_L / 2), (HULL_R - 0.004, HULL_L / 2), (HULL_R - 0.004, -HULL_L / 2)],
               (0, y, 0), "pvc")]
    for e in (-1, 1):
        x = e * HULL_L / 2
        R = HULL_R + 0.0045
        b.append(lathe([(0.0001, e * 0.016), (R - 0.010, e * 0.016), (R - 0.003, e * 0.012), (R, e * 0.004),
                        (R, -e * 0.052), (R - 0.004, -e * 0.054), (HULL_R - 0.002, -e * 0.054), (0.0001, -e * 0.004)],
                       (x, y, 0), "rubber"))
        # moulded X ribs on the end cap
        for a in (45, 135):
            r = cube((0.006, 0.112, 0.007), (0, 0, 0), "rubber", 0.0015)
            r.rotation_euler = (math.radians(a), 0, 0)
            r.location = (x + e * 0.0175, y, 0)
            b.append(r)
        # worm-drive hose clamp
        cx = x - e * 0.032
        b.append(lathe([(R + 0.0002, -0.006), (R + 0.0016, -0.006), (R + 0.0016, 0.006), (R + 0.0002, 0.006)], (cx, y, 0), "steel"))
        b.append(cube((0.015, 0.022, 0.009), (cx, y + s * 0.030, R - 0.002), "steel", 0.002))
        b.append(cyl(0.0042, 0.030, (cx, y + s * 0.034, R + 0.002), "steel", "y", 20, 0.0008))
    # printed saddles between hull and deck
    for x in SADDLES:
        w, h = 0.112, 0.060
        z0 = DECK_Z - DECK_T / 2
        pts = [(-w / 2, z0), (w / 2, z0)]
        for i in range(25):
            a = math.radians(38 + (142 - 38) * i / 24)
            pts.append((HULL_R * 1.004 * math.cos(a), HULL_R * 1.004 * math.sin(a)))
        verts = [(dx, py, pz) for dx in (-0.045, 0.045) for py, pz in pts]
        n = len(pts)
        faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        me = bpy.data.meshes.new("saddle"); me.from_pydata(verts, [], faces)
        o = bpy.data.objects.new("saddle", me); scene.collection.objects.link(o)
        o.location = (x, y, 0)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
        b.append(finish(o, "print"))
    part("Hull" + tag, b, (0, y, 0))

# ---------- thrusters ----------
TX, TZ = -0.43, -0.150
for tag, s in (("L", 1), ("R", -1)):
    y = s * HULL_Y
    b = [lathe([(0.050, -0.022), (0.0535, -0.018), (0.0545, 0.0), (0.052, 0.022), (0.049, 0.026), (0.0465, 0.022),
                (0.0455, 0.0), (0.0465, -0.018)], (TX, y, TZ), "blue", steps=72)]
    b.append(lathe([(0.0001, 0.082), (0.007, 0.080), (0.0145, 0.068), (0.0175, 0.050), (0.0175, 0.012), (0.016, 0.008), (0.0001, 0.008)],
                   (TX, y, TZ), "rubber", steps=40))
    for k in range(3):                                  # stator vanes
        a = math.radians(90 + 120 * k)
        v = cube((0.020, 0.0035, 0.034), (0, 0, 0), "blue", 0.001)
        v.rotation_euler = (a - math.pi / 2, 0, 0)
        v.location = (TX + 0.017, y - 0.031 * math.cos(a), TZ + 0.031 * math.sin(a))
        b.append(v)
    b.append(cube((0.046, 0.020, 0.040), (TX + 0.004, y, TZ + 0.069), "print", 0.003))
    b.append(cube((0.075, 0.062, 0.012), (TX + 0.004, y, -HULL_R - 0.004), "print", 0.003))
    b.append(lathe([(HULL_R + 0.0002, -0.006), (HULL_R + 0.0018, -0.006), (HULL_R + 0.0018, 0.006), (HULL_R + 0.0002, 0.006)],
                   (TX + 0.032, y, 0), "steel"))
    part("Thruster" + tag, b, (TX, y, TZ))

    # propeller: three twisted blades and a hub
    verts, faces = [], []
    NR, NC = 12, 8
    for k in range(3):
        base = len(verts)
        for i in range(NR):
            t = i / (NR - 1)
            r = 0.010 + t * 0.0335
            chord = 0.030 * (0.62 + 0.75 * t) * (1 - 0.55 * t ** 6)
            pitch = math.atan2(0.017, r) * s
            for j in range(NC):
                u = (j / (NC - 1) - 0.5) * chord
                a = math.radians(120 * k) + (u * math.cos(pitch)) / r
                camber = 0.0016 * (1 - (2 * j / (NC - 1) - 1) ** 2)
                verts.append((u * math.sin(pitch) + camber, r * math.cos(a), r * math.sin(a)))
        for i in range(NR - 1):
            for j in range(NC - 1):
                q = base + i * NC + j
                faces.append((q, q + 1, q + NC + 1, q + NC))
    me = bpy.data.meshes.new("blades"); me.from_pydata(verts, [], faces)
    blades = bpy.data.objects.new("blades", me); scene.collection.objects.link(blades)
    blades.location = (TX - 0.002, y, TZ)
    sol = blades.modifiers.new("t", "SOLIDIFY"); sol.thickness = 0.0016; sol.offset = 0
    finish(blades, "red")
    hub = lathe([(0.0001, -0.020), (0.006, -0.018), (0.0115, -0.010), (0.0125, 0.006), (0.0001, 0.006)], (TX, y, TZ), "red", steps=32)
    part("Prop" + tag, [blades, hub], (TX, y, TZ))


# ---------- enclosures ----------
def latch(x, y, z, sx):
    return [cube((0.030, 0.007, 0.044), (x, y + sx * 0.0045, z), "steel", 0.002),
            cube((0.034, 0.010, 0.013), (x, y + sx * 0.005, z - 0.026), "shell", 0.003),
            cyl(0.0024, 0.036, (x, y + sx * 0.009, z + 0.018), "steel", "x", 16)]


def gland(x, y, z, sx):
    return [cyl(0.0125, 0.010, (x + sx * 0.005, y, z), "rubber", "x", 6, 0.0012),
            lathe([(0.0001, 0.0), (0.0115, 0.0), (0.0115, sx * 0.011), (0.0070, sx * 0.018), (0.0001, sx * 0.018)],
                  (x + sx * 0.010, y, z), "rubber", steps=32)]


z0 = DECK_Z + DECK_T / 2
L, W, H = BOX
cz = z0 + H / 2
b = [shell(BOX, (BOX_X, 0, cz), 0.006, (0, 0, 1), 0.007)]
# rim flange and gasket
top = z0 + H
rim = [cube((L + 0.014, 0.010, 0.012), (BOX_X, s * (W / 2 + 0.002), top - 0.006), "shell", 0.002) for s in (-1, 1)]
rim += [cube((0.010, W + 0.014, 0.012), (BOX_X + s * (L / 2 + 0.002), 0, top - 0.006), "shell", 0.002) for s in (-1, 1)]
b += rim
b.append(cube((L - 0.016, W - 0.016, 0.003), (BOX_X, 0, z0 + 0.014), "inner", 0))   # back plate
for s in (-0.10, 0.10):
    b += latch(BOX_X + s, -W / 2, top - 0.030, -1)
for gy in (-0.085, 0.0, 0.085):
    b += gland(BOX_X - L / 2, gy, z0 + 0.105, -1)
b += gland(BOX_X + L / 2, 0.0, z0 + 0.080, 1)
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = BOX_X + sx * (L / 2 + 0.013), sy * (W / 2 - 0.040)
        b.append(cube((0.028, 0.026, 0.005), (x, y, z0 + 0.0025), "shell", 0.0015))
        b += bolt(x + sx * 0.003, y, z0 + 0.005, 0.004)
part("Box", b, (BOX_X, 0, z0))

# clear lid, hinged on the port side
lz = top + 0.013
lid = cube((L + 0.012, W + 0.012, 0.0045), (BOX_X, 0, lz + 0.011), "lid", 0.001)
b = [lid]
for s in (-1, 1):
    b.append(cube((L + 0.014, 0.0055, 0.024), (BOX_X, s * (W / 2 + 0.0045), lz), "lidrim", 0.0015))
    b.append(cube((0.0055, W + 0.003, 0.024), (BOX_X + s * (L / 2 + 0.0045), 0, lz), "lidrim", 0.0015))
b.append(cube((L - 0.004, 0.004, 0.004), (BOX_X, W / 2 - 0.004, lz - 0.009), "rubber", 0))
b.append(cube((L - 0.004, 0.004, 0.004), (BOX_X, -W / 2 + 0.004, lz - 0.009), "rubber", 0))
b.append(cube((0.004, W - 0.010, 0.004), (BOX_X + L / 2 - 0.004, 0, lz - 0.009), "rubber", 0))
b.append(cube((0.004, W - 0.010, 0.004), (BOX_X - L / 2 + 0.004, 0, lz - 0.009), "rubber", 0))
for hx in (-0.11, 0.11):
    b.append(cyl(0.0048, 0.052, (BOX_X + hx, W / 2 + 0.010, top), "shell", "x", 20, 0.001))
    b.append(cyl(0.0022, 0.062, (BOX_X + hx, W / 2 + 0.010, top), "steel", "x", 12))
part("BoxLid", b, (BOX_X, W / 2 + 0.010, top))

# camera enclosure, clear face forward
CL, CW, CH = CAM
ccz = z0 + CH / 2 + 0.004
b = [shell(CAM, (CAM_X, 0, ccz), 0.0045, (1, 0, 0), 0.006)]
fx = CAM_X + CL / 2
b.append(cube((0.004, CW + 0.006, CH + 0.006), (fx + 0.012, 0, ccz), "lid", 0.001))
for s in (-1, 1):
    b.append(cube((0.022, 0.005, CH + 0.008), (fx + 0.004, s * (CW / 2 + 0.003), ccz), "lidrim", 0.001))
    b.append(cube((0.022, CW + 0.001, 0.005), (fx + 0.004, 0, ccz + s * (CH / 2 + 0.003)), "lidrim", 0.001))
    b.append(cube((0.030, 0.008, 0.030), (fx - 0.006, s * (CW / 2 + 0.0055), ccz), "steel", 0.002))
# camera module
b.append(cube((0.004, 0.040, 0.040), (fx - 0.026, 0, ccz + 0.012), "mask", 0.0005))
b.append(cube((0.012, 0.022, 0.022), (fx - 0.018, 0, ccz + 0.012), "chip", 0.001))
b.append(lathe([(0.0001, 0.0), (0.0100, 0.0), (0.0105, 0.012), (0.0085, 0.014), (0.0075, 0.010), (0.0001, 0.011)],
               (fx - 0.012, 0, ccz + 0.012), "chip", steps=40))
b.append(lathe([(0.0001, 0.0125), (0.0040, 0.0122), (0.0074, 0.0106), (0.0001, 0.009)], (fx - 0.012, 0, ccz + 0.012), "glass", steps=40))
b.append(cube((0.006, 0.060, 0.090), (fx - 0.031, 0, ccz - 0.012), "print", 0.002))
b.append(cube((0.050, 0.060, 0.006), (fx - 0.052, 0, z0 + 0.012), "print", 0.002))
b += gland(CAM_X - CL / 2, 0.0, z0 + 0.050, -1)
part("CameraBox", b, (CAM_X, 0, z0))

# ---------- cables ----------
b = []
for s in (-1, 1):
    gx, gz = BOX_X - L / 2 - 0.028, z0 + 0.105
    b.append(cable([(gx, s * 0.085, gz), (gx - 0.050, s * 0.105, gz - 0.012), (gx - 0.105, s * 0.150, z0 + 0.018),
                    (-DECK_L / 2 - 0.018, s * 0.150, DECK_Z - 0.012), (-DECK_L / 2 + 0.010, s * 0.165, -0.075),
                    (TX + 0.055, s * (HULL_Y - 0.030), TZ + 0.050), (TX + 0.045, s * (HULL_Y - 0.006), TZ + 0.012)], 0.0042))
b.append(cable([(BOX_X + L / 2 + 0.028, 0, z0 + 0.080), (BOX_X + L / 2 + 0.055, 0.012, z0 + 0.050),
                (CAM_X - CL / 2 - 0.050, 0.012, z0 + 0.034), (CAM_X - CL / 2 - 0.026, 0, z0 + 0.050)], 0.0036))
part("Cables", b, (BOX_X, 0, z0))

# ---------- inside the enclosure ----------
bz = z0 + 0.017


def power_fill(x, y, z):
    o = [cyl(0.0063, 0.013, (x - 0.026 + i * 0.015, y + 0.020, z + 0.0065), "tin", verts=32, bevel=0.0008) for i in range(3)]
    o += [cube((0.0125, 0.0125, 0.0062), (x - 0.020 + i * 0.019, y - 0.002, z + 0.0031), "chip", 0.0008) for i in range(3)]
    o += [cube((0.017, 0.012, 0.010), (x + 0.032, y + dy, z + 0.005), "white", 0.0006) for dy in (-0.019, 0.019)]
    o += passives(x - 0.034, y - 0.022, z, 9, 2, 0.0052, 0.0050)
    return o


def sonar_fill(x, y, z):
    o = [cube((0.012, 0.012, 0.0014), (x - 0.008, y, z + 0.0007), "chip", 0.0002),
         cube((0.0065, 0.0065, 0.0012), (x + 0.012, y + 0.010, z + 0.0006), "chip", 0.0002)]
    o += [cube((0.024, 0.017, 0.0036), (x + 0.020, y - 0.012, z + 0.0018), "tin", 0.0005)]
    o += [cyl(0.0032, 0.010, (x - 0.041, y + dy, z + 0.0040), "gold", "x", 24) for dy in (-0.014, 0.0, 0.014)]
    o += [cube((0.006, 0.0075, 0.0070), (x - 0.034, y + dy, z + 0.0035), "gold", 0.0004) for dy in (-0.014, 0.0, 0.014)]
    o += passives(x - 0.024, y - 0.020, z, 5, 3, 0.0050, 0.0050)
    o += passives(x + 0.006, y + 0.018, z, 6, 2, 0.0050, 0.0046)
    return o


board("Compute", (0.100, 0.075), (BOX_X + 0.105, -0.055, bz + 0.012), "piblue", pi_fill)
board("BoardPower", (0.090, 0.066), (BOX_X - 0.055, -0.070, bz + 0.012), "mask", power_fill)
board("BoardSonar", (0.090, 0.066), (BOX_X - 0.055, -0.070, bz + 0.040), "mask", sonar_fill)
b = [cube((0.150, 0.075, 0.046), (BOX_X + 0.060, 0.080, bz + 0.024), "battery", 0.004, 3),
     cube((0.110, 0.0756, 0.0465), (BOX_X + 0.060, 0.080, bz + 0.024), "label", 0.004, 3)]
b.append(cable([(BOX_X - 0.015, 0.075, bz + 0.030), (BOX_X - 0.050, 0.060, bz + 0.040), (BOX_X - 0.060, 0.0, bz + 0.040), (BOX_X - 0.050, -0.045, bz + 0.026)], 0.0022, "label"))
b.append(cable([(BOX_X - 0.015, 0.085, bz + 0.030), (BOX_X - 0.060, 0.070, bz + 0.036), (BOX_X - 0.070, 0.0, bz + 0.036), (BOX_X - 0.060, -0.045, bz + 0.026)], 0.0022, "cable"))
part("Battery", b, (BOX_X + 0.060, 0.080, bz))

# ---------- the rest of the box: motor control, sensors, power ----------
def small(name, objs, origin):
    return part(name, objs, origin)


def pcb(size, x, y, z, m):
    o = [cube((*size, 0.0016), (x, y, z), m, 0)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(cyl(0.0019, 0.0020, (x + sx * (size[0] / 2 - 0.003), y + sy * (size[1] / 2 - 0.003), z), "gold", verts=16))
    return o


AFT, PORT = BOX_X - 0.137, 0.112
# two speed controllers, one per thruster
b = []
for y in (PORT, PORT - 0.036):
    b += [cube((0.056, 0.027, 0.010), (AFT, y, bz + 0.006), "chip", 0.003, 3)]
    b += [cube((0.034, 0.0022, 0.005), (AFT, y - 0.009 + k * 0.0045, bz + 0.0125), "tin", 0.0004) for k in range(5)]
    b += [cyl(0.004, 0.012, (AFT + 0.034, y + dy, bz + 0.007), "battery", "x", 20, 0.0006) for dy in (-0.006, 0.006)]
    for k, m in enumerate(("label", "yellow", "piblue")):
        dy = (k - 1) * 0.007
        b.append(cable([(AFT - 0.028, y + dy, bz + 0.006), (AFT - 0.036, y + dy * 0.6, bz + 0.030), (BOX_X - L / 2 + 0.008, 0.085 + dy * 0.4, z0 + 0.105)], 0.0014, m))
small("Escs", b, (AFT, PORT - 0.018, bz))

# ESP32 development board
x, y, z = AFT + 0.002, 0.034, bz + 0.010
b = pcb((0.055, 0.028), x, y, z, "pcb")
b += [cube((0.018, 0.016, 0.0031), (x - 0.014, y, z + 0.0024), "tin", 0.0004), cube((0.0065, 0.016, 0.0009), (x - 0.0262, y, z + 0.0013), "pcb", 0)]
b += [cube((0.0065, 0.0078, 0.0030), (x + 0.0255, y, z + 0.0022), "tin", 0.0005), cube((0.006, 0.005, 0.0012), (x + 0.010, y, z + 0.0014), "chip", 0)]
b += [cube((0.0035, 0.0035, 0.002), (x + 0.021, y + s * 0.009, z + 0.0018), "white", 0.0003) for s in (-1, 1)]
b += header(x - 0.001, y + 0.0125, z - 0.0008, 18, 1) + header(x - 0.001, y - 0.0125, z - 0.0008, 18, 1)
small("Esp32", b, (x, y, z))

# buck converters
b = []
for y in (0.120, 0.088):
    x, z = BOX_X - 0.064, bz + 0.006
    x -= 0.012
    b += pcb((0.046, 0.024), x, y, z, "piblue")
    b += [lathe([(0.0032, 0.0005), (0.0075, 0.0005), (0.0082, 0.0030), (0.0075, 0.0060), (0.0032, 0.0060)], (x + 0.004, y, z), "copper", "z", 32)]
    b += [cyl(0.0042, 0.0105, (x + s * 0.0165, y - 0.004, z + 0.006), "tin", verts=28, bevel=0.0006) for s in (-1, 1)]
    b += [cube((0.0095, 0.0085, 0.0040), (x - 0.008, y + 0.004, z + 0.0028), "chip", 0.0004), cube((0.0085, 0.0042, 0.0050), (x + 0.015, y + 0.0085, z + 0.0033), "piblue", 0.0003)]
small("Bucks", b, (BOX_X - 0.076, 0.104, bz))

# BNO055 breakout
x, y, z = BOX_X - 0.078, 0.052, bz + 0.008
b = pcb((0.027, 0.020), x, y, z, "piblue")
b += [cube((0.0052, 0.0038, 0.0011), (x, y, z + 0.0013), "chip", 0.0002), cube((0.0032, 0.0016, 0.0009), (x + 0.007, y + 0.002, z + 0.0012), "tin", 0)]
b += header(x, y - 0.0080, z - 0.0008, 8, 1)
small("Imu", b, (x, y, z))

# GNSS receiver with a patch antenna
x, y, z = BOX_X + 0.1565, 0.098, bz + 0.010
b = pcb((0.030, 0.040), x, y, z, "pcb") + [cube((0.025, 0.025, 0.0045), (x, y + 0.004, z + 0.0032), "ceramic", 0.0004),
    cube((0.019, 0.019, 0.0003), (x, y + 0.004, z + 0.0056), "tin", 0), cyl(0.0012, 0.0010, (x + 0.002, y + 0.002, z + 0.0060), "tin", verts=12),
    cube((0.012, 0.004, 0.004), (x, y - 0.0165, z + 0.0028), "white", 0.0004)]
small("Gnss", b, (x, y, z))

# terminal strip, standoffs and wiring
b = [cube((0.070, 0.016, 0.010), (BOX_X - 0.080, 0.012, bz + 0.005), "chip", 0.001)]
for k in range(6):
    b.append(cyl(0.0034, 0.0014, (BOX_X - 0.108 + k * 0.0112, 0.012, bz + 0.0105), "tin", verts=20))
def run(m, r, *pts):
    b.append(cable([(BOX_X + px, py, bz + pz) for px, py, pz in pts], r, m))
run("label", 0.0014, (-0.100, 0.112, 0.008), (-0.092, 0.070, 0.022), (-0.108, 0.030, 0.020), (-0.108, 0.014, 0.012))
run("cable", 0.0014, (-0.100, 0.076, 0.008), (-0.094, 0.050, 0.020), (-0.097, 0.026, 0.018), (-0.097, 0.014, 0.012))
run("label", 0.0014, (-0.053, 0.118, 0.010), (-0.040, 0.098, 0.034), (-0.046, 0.040, 0.026), (-0.074, 0.014, 0.012))
run("yellow", 0.0010, (-0.120, 0.022, 0.014), (-0.118, 0.046, 0.030), (-0.122, 0.062, 0.026), (-0.112, 0.076, 0.012))
run("yellow", 0.0010, (-0.128, 0.022, 0.014), (-0.126, 0.056, 0.034), (-0.128, 0.092, 0.028), (-0.112, 0.110, 0.012))
run("white", 0.0010, (-0.078, 0.044, 0.012), (-0.060, 0.030, 0.026), (0.000, 0.012, 0.018), (0.050, -0.006, 0.030), (0.074, -0.022, 0.022))
run("piblue", 0.0010, (-0.074, 0.044, 0.012), (-0.056, 0.026, 0.024), (0.000, 0.006, 0.016), (0.052, -0.012, 0.028), (0.079, -0.022, 0.022))
run("cable", 0.0020, (0.1565, 0.080, 0.012), (0.1640, 0.046, 0.024), (0.1680, 0.000, 0.026), (0.1660, -0.050, 0.024), (0.1560, -0.058, 0.021))
run("cable", 0.0026, (0.165, 0.000, 0.066), (0.160, -0.006, 0.056), (0.168, -0.030, 0.040), (0.1560, -0.038, 0.022))
part("Wiring", b, (BOX_X, 0, bz))

# LiDAR on top of the camera enclosure. Planned: not on the real boat yet.
top = ccz + CH / 2
b = bracket(CAM_X + 0.012, 0, top, 0.118, 0.050, 0.058)
b += d1r(CAM_X + 0.0345, 0, top + 0.008)
b.append(cable([(CAM_X + 0.030, 0.046, top + 0.026), (CAM_X + 0.016, 0.074, top + 0.024), (CAM_X - 0.050, 0.080, top - 0.020), (CAM_X - 0.090, 0.030, z0 + 0.080), (BOX_X + L / 2 + 0.004, 0.040, z0 + 0.080)], 0.0036))
part("Lidar", b, (CAM_X, 0, top))

# Pivot for the KiCad thruster board, which the site loads from its own file.
bpy.ops.object.empty_add(location=(BOX_X - 0.055, -0.070, bz + 0.068))
bpy.context.object.name = "ThrusterBoardMount"

export(OUT, PREVIEW, [((1.5, -1.35, 0.95), (0, 0, 0.04)), ((1.3, -0.75, 0.50), (0.25, 0, 0.14)), ((-0.30, -0.36, 0.62), (-0.06, 0, 0.12)), ((-0.42, 0.02, 0.62), (-0.10, 0.04, 0.12))], ["BoxLid_mesh"])
