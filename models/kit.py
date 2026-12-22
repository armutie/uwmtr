"""Shared materials and shape helpers for build_boat.py and build_truck.py."""
import bpy, math, sys
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.0
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


M = dict(
    pvc=mat("pvc", (0.78, 0.79, 0.80), 0.38),
    acrylic=mat("acrylic", (0.80, 0.90, 1.0), 0.06, alpha=0.20),
    edge=mat("acrylic_edge", (0.72, 0.90, 1.0), 0.15, alpha=0.62),
    lid=mat("lid", (0.85, 0.90, 0.96), 0.05, alpha=0.18),
    lidrim=mat("lid_rim", (0.70, 0.76, 0.84), 0.12, alpha=0.55),
    shell=mat("enclosure", (0.60, 0.62, 0.64), 0.45),
    inner=mat("enclosure_inner", (0.34, 0.36, 0.38), 0.6),
    rubber=mat("rubber", (0.018, 0.018, 0.021), 0.62),
    print=mat("printed", (0.030, 0.030, 0.034), 0.72),
    steel=mat("steel", (0.62, 0.63, 0.65), 0.26, 1.0),
    blue=mat("shroud", (0.022, 0.050, 0.33), 0.34),
    red=mat("prop", (0.62, 0.022, 0.018), 0.28),
    cable=mat("cable", (0.012, 0.012, 0.014), 0.45),
    mask=mat("soldermask", (0.055, 0.030, 0.20), 0.38),
    piblue=mat("pi_mask", (0.012, 0.070, 0.27), 0.40),
    gold=mat("gold", (0.83, 0.58, 0.24), 0.30, 1.0),
    chip=mat("chip", (0.016, 0.016, 0.018), 0.42),
    tin=mat("tin", (0.70, 0.71, 0.73), 0.30, 1.0),
    white=mat("connector", (0.75, 0.75, 0.72), 0.5),
    battery=mat("battery", (0.035, 0.036, 0.042), 0.5),
    label=mat("battery_label", (0.80, 0.095, 0.030), 0.5),
    glass=mat("lens", (0.010, 0.012, 0.030), 0.04),
    lens=mat("lidar_lens", (0.05, 0.16, 0.15), 0.05, 0.6),
    lidar=mat("lidar_shell", (0.022, 0.022, 0.026), 0.42, 0.4),
    pcb=mat("pcb_black", (0.012, 0.013, 0.020), 0.45),
    green=mat("pcb_green", (0.012, 0.110, 0.045), 0.42),
    ceramic=mat("ceramic", (0.62, 0.52, 0.36), 0.55),
    copper=mat("copper", (0.72, 0.30, 0.12), 0.35, 1.0),
    yellow=mat("wire_yellow", (0.80, 0.50, 0.02), 0.5),
    paint=mat("paint", (0.50, 0.49, 0.43), 0.30, 0.65),
    trim=mat("trim", (0.20, 0.21, 0.22), 0.45, 0.3),
    tint=mat("tint", (0.012, 0.014, 0.018), 0.08),
)


# ---------- helpers ----------
def finish(o, material, bevel=0.0, seg=2, smooth=True):
    if material:
        o.data.materials.clear()
        o.data.materials.append(M[material])
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, seg, "ANGLE"
        b.angle_limit = math.radians(40)
        b.harden_normals = True
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return o


def cube(size, loc, material, bevel=0.0015, seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material, bevel, seg)


AX = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}


def cyl(r, h, loc, material, axis="z", verts=48, bevel=0.0, seg=2):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=loc, rotation=AX[axis])
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, material, bevel, seg)


def lathe(profile, loc, material, axis="x", steps=56):
    """Closed (r, h) profile spun around an axis."""
    n, verts, faces = len(profile), [], []
    for i in range(steps):
        a = 2 * math.pi * i / steps
        for r, h in profile:
            c, s = r * math.cos(a), r * math.sin(a)
            verts.append({"x": (h, c, s), "y": (c, h, s), "z": (c, s, h)}[axis])
    for i in range(steps):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            c, d = ((i + 1) % steps) * n + (j + 1) % n, ((i + 1) % steps) * n + j
            faces.append((a, b, c, d))
    me = bpy.data.meshes.new("lathe")
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new("lathe", me)
    scene.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return finish(o, material)


def cable(points, r, material="cable"):
    cu = bpy.data.curves.new("cable", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = "3D", r, 3, 10
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.use_fill_caps = True
    o = bpy.data.objects.new("cable", cu)
    scene.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, material)


def part(name, objs, origin):
    """Joins objects into one named part whose pivot is `origin`."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    scene.cursor.location = origin
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    # An empty carries the pivot, because mesh compression rewrites the mesh node's own transform.
    o.name = name + "_mesh"
    bpy.ops.object.empty_add(location=origin)
    e = bpy.context.object
    e.name = name
    o.parent = e
    o.location = (0, 0, 0)
    return e


def bolt(x, y, z, r=0.005):
    return [cyl(r * 1.7, 0.0012, (x, y, z + 0.0006), "steel", verts=24),
            cyl(r, 0.0045, (x, y, z + 0.0032), "steel", verts=24, bevel=0.0008),
            cyl(r * 0.5, 0.0004, (x, y, z + 0.0056), "chip", verts=6)]


def shell(size, center, wall, axis_open, bevel):
    """Open box. Returns the shell and its darker inside."""
    o = cube(size, center, "shell", 0)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    ax = Vector(axis_open)
    for p in o.data.polygons:
        p.select = p.normal.dot(ax) > 0.9
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.inset(thickness=wall)
    bpy.ops.mesh.extrude_region_move(TRANSFORM_OT_translate={"value": -ax * (abs(Vector(size).dot(ax)) - wall)})
    bpy.ops.object.mode_set(mode="OBJECT")
    return finish(o, "shell", bevel, 3)


def header(x, y, z, n, rows=2, pitch=0.00254):
    o = [cube((n * pitch, rows * pitch, 0.0025), (x, y, z + 0.00125), "chip", 0)]
    for i in range(n):
        for r in range(rows):
            o.append(cube((0.0007, 0.0007, 0.008), (x + (i - (n - 1) / 2) * pitch, y + (r - (rows - 1) / 2) * pitch, z + 0.005), "gold", 0))
    return o


def board(name, size, center, material, fill):
    x, y, z = center
    t = 0.0016
    b = [cube((*size, t), (x, y, z), material, 0.0)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            px, py = x + sx * (size[0] / 2 - 0.004), y + sy * (size[1] / 2 - 0.004)
            b.append(cyl(0.0030, 0.0002, (px, py, z + t / 2 + 0.0001), "gold", verts=24))
            b.append(cyl(0.0017, 0.0006, (px, py, z + t / 2 + 0.0002), "chip", verts=16))
    b += fill(x, y, z + t / 2)
    return part(name, b, center)


def passives(x, y, z, cols, rows, dx, dy):
    o = []
    for i in range(cols):
        for j in range(rows):
            px, py = x + i * dx, y + j * dy
            o.append(cube((0.0022, 0.0014, 0.0009), (px, py, z + 0.00045), "chip" if (i + j) % 3 else "tin", 0))
            o.append(cube((0.0032, 0.0014, 0.0006), (px, py, z + 0.0003), "tin", 0))
    return o


def pi_fill(x, y, z):
    o = [cube((0.021, 0.021, 0.0022), (x - 0.006, y, z + 0.0011), "tin", 0.0004)]
    o += [cube((0.013, 0.010, 0.0011), (x + 0.017, y + 0.007 * s, z + 0.0006), "chip", 0) for s in (-1, 1)]
    o += [cube((0.017, 0.0155, 0.0135), (x + 0.042, y + dy, z + 0.0068), "tin", 0.0005) for dy in (-0.021, -0.003)]
    o += [cube((0.017, 0.0135, 0.0155), (x + 0.042, y + 0.017, z + 0.0078), "tin", 0.0005)]
    o += header(x - 0.012, y + 0.032, z, 20)
    o += [cube((0.015, 0.0075, 0.0055), (x - 0.030 + k * 0.018, y - 0.033, z + 0.0028), "tin", 0.0005) for k in range(2)]
    o += passives(x - 0.034, y - 0.018, z, 4, 7, 0.0045, 0.0052)
    return o


def d1r(x, y, z):
    """Seyond D1R LiDAR, facing +X. (x, y) is its centre and z its underside. 45 x 92 x 37 mm."""
    c = z + 0.0185
    o = [cube((0.034, 0.080, 0.037), (x, y, c), "lidar", 0.002, 3),
         cube((0.005, 0.090, 0.036), (x - 0.004, y, c), "lidar", 0.001),
         cube((0.006, 0.060, 0.024), (x + 0.0195, y, c), "lidar", 0.0028, 3)]
    for s in (-1, 1):
        o.append(lathe([(0.0001, 0.0), (0.0096, 0.0), (0.0096, 0.0016), (0.0082, 0.0016), (0.0078, 0.0006), (0.0001, 0.0006)],
                       (x + 0.0222, y + s * 0.0155, c), "steel", steps=40))
        o.append(lathe([(0.0001, 0.0018), (0.004, 0.0015), (0.0078, 0.0007), (0.0001, 0.0005)], (x + 0.0222, y + s * 0.0155, c), "lens", steps=40))
        for k in range(5):
            o.append(cube((0.026, 0.0065, 0.0022), (x, y + s * 0.0425, c - 0.012 + k * 0.006), "lidar", 0.0004))
        for dz in (-0.0145, 0.0145):
            o.append(cyl(0.0022, 0.012, (x - 0.004, y + s * 0.043, c + dz), "steel", "x", 16, 0.0004))
    return o


def bracket(x, y, z, w, h, depth):
    """The printed sensor mount: an upright plate, a foot behind it and a triangular brace at each end."""
    o = [cube((0.0045, w, h), (x, y, z + h / 2), "print", 0.0012), cube((depth, w, 0.0045), (x - depth / 2, y, z + 0.00225), "print", 0.0012)]
    for s in (-1, 1):
        yy = y + s * (w / 2 - 0.002)
        v = [(px, yy + t, pz) for t in (-0.002, 0.002) for px, pz in ((x, z), (x - depth, z), (x - depth, z + 0.006), (x, z + h))]
        me = bpy.data.meshes.new("brace")
        me.from_pydata(v, [], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
        b = bpy.data.objects.new("brace", me)
        scene.collection.objects.link(b)
        o.append(finish(b, "print", 0.0006))
        o += bolt(x - depth * 0.55, y + s * w * 0.12, z + 0.0045, 0.0026)
        o += [cyl(0.0022, 0.002, (x - 0.0030, y + s * w * 0.40, z + h * q), "steel", "x", 14) for q in (0.3, 0.8)]
    return o


def export(out, preview, cams, hide=()):
    tris = 0
    for o in scene.objects:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    print("PARTS", sorted(o.name for o in scene.objects), "TRIS", tris)

    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True,
                              export_texcoords=False, export_animations=False)

    if preview:
        scene.render.engine = "BLENDER_EEVEE"
        w = bpy.data.worlds.new("w"); scene.world = w
        w.use_nodes = True
        w.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.40, 0.60, 1)
        w.node_tree.nodes["Background"].inputs[1].default_value = 0.9
        sun = bpy.data.lights.new("s", "SUN"); sun.energy = 4; sun.angle = 0.2
        so = bpy.data.objects.new("s", sun); so.rotation_euler = (0.7, 0.3, 0.5); scene.collection.objects.link(so)
        cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); scene.collection.objects.link(co); scene.camera = co
        cam.lens = 60
        scene.render.resolution_x, scene.render.resolution_y = 1200, 800
        scene.view_settings.view_transform = "AgX"
        for i, (pos, tgt) in enumerate(cams):
            co.location = pos
            co.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
            for h in hide:
                bpy.data.objects[h].hide_render = i >= 2
            scene.render.filepath = preview.replace(".png", f"_{i}.png")
            bpy.ops.render.render(write_still=True)
