"""Builds the Test Platform truck and exports it for the website.

Run (from the repo root):
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b -P models/build_truck.py -- models/truck.raw.glb [preview.png]
  npx gltf-transform optimize models/truck.raw.glb public/models/truck.glb --compress meshopt \\
    --simplify false --palette false --join false --flatten false --instance false --prune false

Blender axes: +X forward, +Y left, +Z up. Metres. X = 0 is halfway between the bumpers, Z = 0 the floor.
Length, width, wheelbase, overhangs and LiDAR size come from the test-rover repo. The rest is from photos.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

args = sys.argv[sys.argv.index("--") + 1:]
OUT, PREVIEW = args[0], args[1] if len(args) > 1 else None

SHIFT = -0.0875                       # rear axle
RX, FX = SHIFT, SHIFT + 0.20
W, ROOF, R = 0.145, 0.158, 0.0305
FRONT, BACK = SHIFT + 0.25, SHIFT - 0.075
CAB_BACK = SHIFT + 0.128


def prism(pts, y0, y1, material, bevel=0.0, seg=2):
    """Side-view outline (x, z) pulled from y0 to y1."""
    n = len(pts)
    v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me = bpy.data.meshes.new("prism"); me.from_pydata(v, [], f)
    o = bpy.data.objects.new("prism", me); scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    return finish(o, material, bevel, seg)


def lean(z):
    """Half width of the cab at height z: the glasshouse narrows toward the roof."""
    return W / 2 - max(0, z - 0.088) * 0.15


def side(pts, s, out, material, thick=0.0012):
    """Flat panel lying on the cab's side."""
    n = len(pts)
    v = [(x, s * (lean(z) + out), z) for x, z in pts] + [(x, s * (lean(z) + out - thick), z) for x, z in pts]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    me = bpy.data.meshes.new("side"); me.from_pydata(v, [], f)
    o = bpy.data.objects.new("side", me); scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    return finish(o, material, smooth=False)


def arch(cx, r, z, a0=172, a1=8, n=14):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), z + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# ---------- cab ----------
WS0, WS1 = (FRONT - 0.004, 0.092), (FRONT - 0.040, ROOF - 0.006)      # windscreen, bottom and top
outline = [(CAB_BACK, 0.030)] + [(CAB_BACK, ROOF - 0.004), (CAB_BACK + 0.006, ROOF), (WS1[0] - 0.012, ROOF), WS1, WS0, (FRONT, 0.084), (FRONT, 0.030)]
outline += list(reversed(arch(FX, 0.0375, 0.026)))
cab = prism(outline, -W / 2, W / 2, "paint")
for v in cab.data.vertices:
    if v.co.z > 0.088:
        v.co.y = math.copysign(lean(v.co.z), v.co.y)
finish(cab, "paint", 0.0035, 3)
b = [cab]
slope = math.atan2(WS0[0] - WS1[0], WS1[1] - WS0[1])
nx, nz = math.cos(slope), math.sin(slope)
length = math.hypot(WS0[0] - WS1[0], WS1[1] - WS0[1])


def on_glass(t, out):
    return WS1[0] + (WS0[0] - WS1[0]) * t + nx * out, WS1[1] + (WS0[1] - WS1[1]) * t + nz * out


def windscreen(t0, t1, w0, w1, out, m):
    (xa, za), (xb, zb) = on_glass(t0, out), on_glass(t1, out)
    (xc, zc), (xd, zd) = on_glass(t0, out - 0.002), on_glass(t1, out - 0.002)
    v = [(xa, -w0, za), (xa, w0, za), (xb, w1, zb), (xb, -w1, zb), (xc, -w0, zc), (xc, w0, zc), (xd, w1, zd), (xd, -w1, zd)]
    me = bpy.data.meshes.new("ws"); me.from_pydata(v, [], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    o = bpy.data.objects.new("ws", me); scene.collection.objects.link(o)
    return finish(o, m, 0.0008, 2)


b += [windscreen(0.07, 0.97, lean(ROOF) - 0.007, W / 2 - 0.008, 0.0006, "trim"), windscreen(0.11, 0.93, lean(ROOF) - 0.010, W / 2 - 0.011, 0.0012, "tint")]
for y in (0.004, -0.040):                                              # wipers
    (xa, za), (xb, zb) = on_glass(0.95, 0.003), on_glass(0.48, 0.003)
    b.append(cable([(xa, y, za), (xb, y + 0.034, zb)], 0.0009, "print"))
for s in (-1, 1):
    win = [(CAB_BACK + 0.016, 0.098), (CAB_BACK + 0.016, ROOF - 0.013), (WS1[0] - 0.014, ROOF - 0.013), (WS0[0] - 0.018, 0.098)]
    b.append(side(win, s, 0.0006, "tint"))
    rail = [(CAB_BACK + 0.013, 0.095), (CAB_BACK + 0.013, 0.0975), (WS0[0] - 0.015, 0.0975), (WS0[0] - 0.0135, 0.095)]
    b.append(side(rail, s, 0.0010, "trim"))
    for x in (CAB_BACK + 0.011, WS0[0] - 0.012):                       # door gaps
        b.append(cube((0.0010, 0.001, 0.046), (x, s * W / 2, 0.070), "trim", 0))
    b.append(cube((0.013, 0.0024, 0.0040), (CAB_BACK + 0.024, s * W / 2, 0.083), "trim", 0.0006))
    b.append(cube((0.042, 0.0012, 0.0045), (CAB_BACK + 0.023, s * W / 2, 0.052), "trim", 0.0004))
    b.append(cube((0.004, 0.0015, 0.012), (CAB_BACK + 0.0055, s * lean(0.128), 0.128), "trim", 0.0004))
    # headlight
    b.append(cube((0.004, 0.026, 0.024), (FRONT + 0.0010, s * 0.054, 0.063), "print", 0.002, 3))
    b.append(lathe([(0.0001, 0.0), (0.0095, 0.0), (0.0095, 0.0030), (0.0082, 0.0032), (0.0001, 0.0014)], (FRONT + 0.0020, s * 0.054, 0.063), "steel", steps=36))
    b.append(cube((0.003, 0.012, 0.005), (FRONT + 0.0085, s * 0.052, 0.036), "white", 0.0008))
b.append(cube((0.0025, 0.080, 0.012), (FRONT + 0.0004, 0, 0.064), "print", 0.001))
b.append(cube((0.012, W + 0.004, 0.015), (FRONT + 0.0030, 0, 0.037), "print", 0.003, 3))
for k in range(7):                                                     # pressed roof ribs
    b.append(cube((0.052, 0.0016, 0.0012), ((CAB_BACK + WS1[0]) / 2 - 0.002, -0.048 + k * 0.016, ROOF + 0.0002), "paint", 0.0005))
part("Cab", b, (0, 0, 0.03))

# ---------- chassis and bed ----------
b = [cube((0.300, 0.044, 0.012), (0.0, 0, 0.034), "print", 0.002), cube((0.050, 0.040, 0.026), (RX + 0.050, 0, 0.040), "chip", 0.003),
     cyl(0.0045, 0.110, (RX, 0, R), "steel", "y", 20), cyl(0.0035, 0.110, (FX, 0, R), "steel", "y", 20),
     cyl(0.013, 0.030, (RX + 0.022, 0, 0.040), "steel", "x", 32, 0.001)]
b.append(cube((0.024, 0.040, 0.022), (FX - 0.045, 0, 0.050), "battery", 0.002))                                  # steering servo
bx0, bx1, floor = BACK, CAB_BACK - 0.005, 0.062
bl, bc = bx1 - bx0, (bx0 + bx1) / 2
b.append(cube((bl, W, 0.004), (bc, 0, floor - 0.002), "paint", 0.0006))
for k in range(9):
    b.append(cube((bl - 0.010, 0.0035, 0.0010), (bc, -0.056 + k * 0.014, floor + 0.0004), "paint", 0.0004))
for s in (-1, 1):
    b.append(cube((bl, 0.003, 0.031), (bc, s * (W / 2 - 0.0015), floor + 0.0135), "paint", 0.0008))
    b.append(cube((bl, 0.0045, 0.0035), (bc, s * (W / 2 - 0.0008), floor + 0.0285), "paint", 0.001))
    b.append(cube((bl - 0.004, 0.0010, 0.0050), (bc, s * W / 2, floor + 0.012), "trim", 0.0003))
    for x in (bx0 + 0.018, bx1 - 0.018):
        b.append(cube((0.011, 0.0030, 0.0045), (x, s * W / 2, floor + 0.003), "steel", 0.0006))
    b.append(cube((0.044, 0.010, 0.020), (RX + 0.072, s * 0.058, 0.048), "paint", 0.0015))                       # side box
    b.append(cube((0.0020, 0.024, 0.022), (RX - 0.040, s * 0.056, 0.040), "print", 0.0006))                      # mud flaps
    b.append(cube((0.004, 0.018, 0.010), (bx0 - 0.001, s * 0.052, 0.050), "label", 0.001))
b.append(cube((0.003, W, 0.031), (bx0 + 0.0015, 0, floor + 0.0135), "paint", 0.0008))
b.append(cube((0.003, W, 0.031), (bx1 - 0.0015, 0, floor + 0.0135), "paint", 0.0008))
b.append(cube((0.007, 0.110, 0.008), (bx0 + 0.004, 0, 0.041), "print", 0.0015))
part("Chassis", b, (0, 0, 0.03))

# ---------- wheels ----------
for name, x, s in (("WheelFL", FX, 1), ("WheelFR", FX, -1), ("WheelRL", RX, 1), ("WheelRR", RX, -1)):
    y = s * 0.0595
    T = 0.0105
    b = [lathe([(0.0205, -T), (R - 0.003, -T), (R - 0.0006, -T + 0.002), (R, -T + 0.005), (R, T - 0.005), (R - 0.0006, T - 0.002), (R - 0.003, T), (0.0205, T)], (x, y, R), "rubber", "y", 56)]
    f = s * (T - 0.0010)
    b.append(lathe([(0.0001, f - s * 0.0050), (0.0165, f - s * 0.0050), (0.0185, f), (0.0210, f), (0.0210, -f), (0.0190, -f), (0.0001, f - s * 0.0090)], (x, y, R), "steel", "y", 48))
    b.append(lathe([(0.0001, f + s * 0.0004), (0.0040, f), (0.0052, f - s * 0.0055), (0.0001, f - s * 0.0055)], (x, y, R), "steel", "y", 24))
    for k in range(8):
        a = math.pi / 4 * k
        b.append(cyl(0.0024, 0.0006, (x + 0.0120 * math.cos(a), y + f - s * 0.0049, R + 0.0120 * math.sin(a)), "chip", "y", 16))
    part(name, b, (x, y, R))

# ---------- roof mount, LiDAR and camera ----------
lx = CAB_BACK + 0.044
b = bracket(lx, 0, ROOF + 0.001, 0.156, 0.052, 0.050)
part("Mount", b, (lx, 0, ROOF))
ly, lz = 0.026, ROOF + 0.010
b = d1r(lx + 0.0225, ly, lz)
b.append(cable([(lx + 0.018, ly + 0.046, lz + 0.018), (lx + 0.008, 0.094, lz + 0.012), (lx - 0.040, 0.100, lz - 0.040), (BACK + 0.120, 0.082, floor + 0.050),
                (BACK + 0.070, 0.045, floor + 0.056), (BACK + 0.085, 0.000, floor + 0.062), (BACK + 0.125, 0.004, floor + 0.064), (BACK + 0.135, 0.050, floor + 0.060),
                (BACK + 0.095, 0.074, floor + 0.056), (BACK + 0.040, 0.060, floor + 0.040), (BACK + 0.018, 0.020, floor + 0.022)], 0.0030))
part("Lidar", b, (lx, ly, ROOF))
cy, cz = -0.050, ROOF + 0.028
b = [cube((0.0016, 0.032, 0.032), (lx + 0.0065, cy, cz), "green", 0), cube((0.008, 0.016, 0.016), (lx + 0.0110, cy, cz), "chip", 0.0008),
     lathe([(0.0001, 0.0), (0.0070, 0.0), (0.0074, 0.010), (0.0060, 0.012), (0.0001, 0.009)], (lx + 0.0145, cy, cz), "chip", steps=36),
     lathe([(0.0001, 0.0125), (0.0030, 0.0120), (0.0056, 0.0105), (0.0001, 0.008)], (lx + 0.0145, cy, cz), "glass", steps=36)]
b += [cyl(0.0014, 0.005, (lx + 0.0050, cy + sy * 0.0135, cz + sz * 0.0135), "gold", "x", 12) for sy in (-1, 1) for sz in (-1, 1)]
b.append(cable([(lx - 0.002, cy + 0.008, cz - 0.010), (lx - 0.024, cy + 0.012, cz - 0.014), (lx - 0.052, cy + 0.006, ROOF - 0.012), (lx - 0.070, cy + 0.010, floor + 0.046), (BACK + 0.112, -0.030, floor + 0.026)], 0.0015))
part("Camera", b, (lx, cy, cz))

# ---------- in the bed ----------
px, py, pz = BACK + 0.058, -0.027, floor + 0.010
b = [cube((0.100, 0.075, 0.0016), (px, py, pz), "piblue", 0)] + pi_fill(px, py, pz + 0.0008)
b += [cyl(0.0024, 0.009, (px + sx * 0.046, py + sy * 0.0335, pz - 0.0045), "gold", verts=6) for sx in (-1, 1) for sy in (-1, 1)]
part("Compute", b, (px, py, pz))
tx, ty = bx1 - 0.045, 0.048
b = [cube((0.084, 0.034, 0.024), (tx, ty, floor + 0.0125), "battery", 0.003, 3), cube((0.054, 0.0345, 0.0245), (tx, ty, floor + 0.0125), "label", 0.003, 3)]
b.append(cable([(tx - 0.042, ty + 0.005, floor + 0.016), (tx - 0.060, ty + 0.004, floor + 0.024), (px + 0.040, py + 0.050, floor + 0.024), (px + 0.034, py + 0.036, floor + 0.016)], 0.0018, "label"))
b.append(cable([(tx - 0.042, ty - 0.003, floor + 0.016), (tx - 0.056, ty - 0.006, floor + 0.022), (px + 0.034, py + 0.046, floor + 0.022), (px + 0.028, py + 0.036, floor + 0.016)], 0.0018))
part("Battery", b, (tx, ty, floor))

# The pistol-grip remote, lying on its side behind the cab, with its potentiometer wires brought out.
rx, ry, rz = bx1 - 0.040, -0.026, floor + 0.020
b = [cube((0.066, 0.040, 0.036), (rx, ry, rz), "print", 0.008, 4), cube((0.030, 0.026, 0.002), (rx + 0.012, ry, rz + 0.0182), "trim", 0.0008)]
grip = cube((0.030, 0.062, 0.028), (0, 0, 0), "print", 0.010, 4)
grip.rotation_euler = (math.radians(-7), 0, math.radians(14)); grip.location = (rx + 0.006, ry + 0.046, rz + 0.013)
b.append(grip)
b.append(cube((0.020, 0.018, 0.026), (rx + 0.020, ry + 0.082, rz + 0.017), "print", 0.006, 3))
b.append(lathe([(0.0055, 0.0), (0.0165, 0.0), (0.0190, 0.003), (0.0190, 0.013), (0.0170, 0.016), (0.0070, 0.016), (0.0055, 0.013)], (rx - 0.016, ry - 0.004, rz + 0.018), "rubber", "z", 48))
b += [cube((0.002, 0.003, 0.010), (rx - 0.016 + 0.0190 * math.cos(k * math.pi / 8), ry - 0.004 + 0.0190 * math.sin(k * math.pi / 8), rz + 0.026), "rubber", 0.0004) for k in range(16)]
b.append(cube((0.006, 0.013, 0.009), (rx - 0.030, ry + 0.028, rz + 0.012), "rubber", 0.002))
part("Remote", b, (rx, ry, rz))
dx, dy, dz = BACK + 0.030, 0.042, floor + 0.008
b = [cube((0.040, 0.030, 0.0016), (dx, dy, dz), "green", 0), cube((0.024, 0.018, 0.0016), (dx, dy, dz + 0.004), "piblue", 0), cube((0.0050, 0.0040, 0.0011), (dx, dy, dz + 0.0053), "chip", 0.0002)]
b += header(dx, dy + 0.0075, dz + 0.0045, 6, 1) + header(dx, dy - 0.0075, dz + 0.0045, 6, 1)
for m, k, e in (("yellow", -1, -0.006), ("white", 0, 0.0), ("green", 1, 0.006)):          # DAC outputs to the remote
    b.append(cable([(dx + k * 0.004, dy + 0.0075, dz + 0.012), (dx + 0.020 + k * 0.004, dy + 0.012, dz + 0.034), (dx + 0.070, dy - 0.004 + e, dz + 0.046), (rx - 0.050, ry + 0.026 + e, rz + 0.026), (rx - 0.030, ry + 0.014 + e, rz + 0.004)], 0.0011, m))
for m, k in (("label", 0), ("piblue", 1), ("cable", 2)):                                     # I2C and power from the Pi
    b.append(cable([(dx - 0.004 + k * 0.004, dy - 0.0075, dz + 0.012), (dx + k * 0.004, dy - 0.018, dz + 0.024), (px - 0.034 + k * 0.0025, py + 0.040, pz + 0.018), (px - 0.034 + k * 0.0025, py + 0.032, pz + 0.009)], 0.0010, m))
part("Dac", b, (dx, dy, dz))
ix, iy, iz = BACK + 0.076, 0.061, floor + 0.013                        # BNO055, standing on its edge
b = [cube((0.027, 0.0016, 0.020), (ix, iy, iz), "piblue", 0), cube((0.0052, 0.0011, 0.0038), (ix, iy - 0.0013, iz), "chip", 0.0002), cube((0.030, 0.007, 0.004), (ix, iy, floor + 0.002), "print", 0.0006)]
part("Imu", b, (ix, iy, iz))

export(OUT, PREVIEW, [((0.62, 0.42, 0.42), (0.0, 0, 0.09)), ((0.55, -0.50, 0.20), (0.0, 0, 0.09)), ((-0.32, 0.24, 0.40), (-0.03, 0, 0.08)), ((-0.6, 0.5, 0.25), (0, 0, 0.09))])
