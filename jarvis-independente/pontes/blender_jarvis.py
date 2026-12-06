"""Ponte do Jarvis para o Blender.

O Jarvis abre o Blender com este arquivo (blender --python blender_jarvis.py) e
passa a mandar comandos para ele. Também dá para instalar como complemento:
Editar > Preferências > Complementos > Instalar... e escolher este arquivo.

Só aceita comandos de uma lista fixa (nada de código arbitrário) e só escuta
conexões do próprio computador (127.0.0.1).
"""
bl_info = {
    "name": "Jarvis (ponte)",
    "author": "Jarvis",
    "version": (1, 0, 0),
    "blender": (2, 93, 0),
    "category": "System",
    "description": "Deixa o assistente Jarvis criar e mudar objetos por comando de voz",
}

import json
import math
import os
import random
import socket
import traceback
import unicodedata

import bpy
import bmesh  # depois do bpy

PORT = 9877
_server = None


# ------------------------------------------------------------ utilidades
def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").lower()


def material(color, name=None, emission=0.0, metallic=0.0, roughness=0.5):
    r, g, b = color
    mat = bpy.data.materials.new(name or "Jarvis_%02x%02x%02x" % (int(r * 255), int(g * 255), int(b * 255)))
    mat.diffuse_color = (r, g, b, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission:
            key = "Emission Color" if "Emission Color" in bsdf.inputs else "Emission"
            bsdf.inputs[key].default_value = (r, g, b, 1)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def link(obj):
    coll = bpy.context.scene.collection
    coll.objects.link(obj)
    return obj


def select_only(obj):
    try:
        bpy.context.view_layer.update()
        for o in bpy.context.scene.objects:
            if o is not None and o != obj:
                o.select_set(False)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
    except (RuntimeError, AttributeError, ReferenceError):
        pass  # seleção é só conveniência


def is_flat(o):
    return o.type == "MESH" and o.dimensions.z < 0.05 and max(o.dimensions.x, o.dimensions.y) > 6


def solids():
    return [o for o in bpy.context.scene.objects if o.type in ("MESH", "FONT") and not is_flat(o)]


def free_spot(size):
    """Um lugar livre ao lado do que já existe, para os objetos não nascerem um dentro do outro."""
    xs = [o.location.x + o.dimensions.x / 2 for o in solids()]
    x = (max(xs) + size * 0.75 + 0.5) if xs else 0.0
    return (x, 0.0, size / 2)


def mesh_object(kind, name, size=1.0, segments=48):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == "cube":
        bmesh.ops.create_cube(bm, size=size)
    elif kind == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, **{_radius_kw("create_uvsphere"): size / 2})
    elif kind in ("cylinder", "cone"):
        r2 = 0.0 if kind == "cone" else size / 2
        kw = {"cap_ends": True, "segments": segments, "depth": size}
        if _has_kw("create_cone", "radius1"):
            kw.update(radius1=size / 2, radius2=r2)
        else:
            kw.update(diameter1=size / 2, diameter2=r2)
        bmesh.ops.create_cone(bm, **kw)
    elif kind == "plane":
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size / 2)
    elif kind == "monkey":
        bmesh.ops.create_monkey(bm)
        bmesh.ops.scale(bm, vec=(size / 2, size / 2, size / 2), verts=bm.verts)
    elif kind == "torus":
        _torus(bm, size / 2, size / 6)
    elif kind == "ico":
        bmesh.ops.create_icosphere(bm, subdivisions=1, **{_radius_kw("create_icosphere"): size / 2})
    bm.to_mesh(me)
    bm.free()
    if kind in ("sphere", "cylinder", "cone", "torus", "monkey") and segments > 8:
        for p in me.polygons:
            p.use_smooth = True
    return link(bpy.data.objects.new(name, me))


def _has_kw(op, kw):
    try:
        return kw in getattr(bmesh.ops, op).__doc__
    except Exception:
        return False


def _radius_kw(op):
    return "radius" if _has_kw(op, "radius") else "diameter"


def _torus(bm, major, minor, seg=48, rings=16):
    verts = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []
        for j in range(rings):
            b = 2 * math.pi * j / rings
            r = major + minor * math.cos(b)
            row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), minor * math.sin(b))))
        verts.append(row)
    for i in range(seg):
        for j in range(rings):
            bm.faces.new((verts[i][j], verts[(i + 1) % seg][j], verts[(i + 1) % seg][(j + 1) % rings],
                          verts[i][(j + 1) % rings]))


NAMES = {"cube": "Cubo", "sphere": "Esfera", "cylinder": "Cilindro", "cone": "Cone", "plane": "Plano",
         "monkey": "Macaco", "torus": "Rosca", "ico": "Pedra"}


def find(name):
    """Acha um objeto pelo nome em português (ex.: 'cubo', 'esfera 2', 'ultimo')."""
    objs = list(bpy.context.scene.objects)
    if not objs:
        return None
    q = fold(name).strip()
    if q in ("", "ultimo", "ultima", "isso", "ele", "ela", "selecionado", "selecionada"):
        act = bpy.context.view_layer.objects.active
        return act or objs[-1]
    for o in objs:
        if fold(o.name) == q:
            return o
    m = [o for o in objs if fold(o.name).startswith(q.split()[0])]
    num = [int(t) for t in q.split() if t.isdigit()]
    if m and num and num[0] <= len(m):
        return m[num[0] - 1]
    return m[-1] if m else None


# ------------------------------------------------------------ comandos
def cmd_add(a):
    kind = a.get("kind", "cube")
    count = max(1, min(int(a.get("count", 1)), 50))
    size = float(a.get("size", 2.0))
    color = a.get("color")
    made = []
    x0, y0, z0 = free_spot(size)
    for i in range(count):
        name = a.get("name") or NAMES.get(kind, "Objeto")
        if kind == "text":
            cu = bpy.data.curves.new(name="Texto", type="FONT")
            cu.body = a.get("text") or "Jarvis"
            cu.size = size
            cu.extrude = size * 0.08
            cu.align_x = "CENTER"
            obj = link(bpy.data.objects.new("Texto", cu))
            obj.rotation_euler = (math.radians(90), 0, 0)
        elif kind == "light":
            ld = bpy.data.lights.new("Luz", type=a.get("lightType", "POINT"))
            ld.energy = 1000 if ld.type == "POINT" else 4
            obj = link(bpy.data.objects.new("Luz", ld))
            obj.location = (4, -4, 6)
            made.append(obj)
            continue
        elif kind == "camera":
            obj = link(bpy.data.objects.new("Câmera", bpy.data.cameras.new("Câmera")))
            obj.location = (12, -12, 8)
            look_at(obj, (0, 0, 1))
            bpy.context.scene.camera = obj
            made.append(obj)
            continue
        else:
            obj = mesh_object(kind, name, size)
        if kind == "plane":
            others = solids()
            cx = sum(o.location.x for o in others) / len(others) if others else 0.0
            obj.location = (cx + i * size * 1.05, 0, 0)
        else:
            obj.location = (x0 + i * size * 1.4, y0, z0)
        if color:
            obj.data.materials.append(material(color, emission=a.get("emission", 0), metallic=a.get("metallic", 0)))
        made.append(obj)
    if made:
        select_only(made[-1])
    return {"created": [o.name for o in made]}


def look_at(obj, target):
    from mathutils import Vector
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def cmd_color(a):
    o = find(a.get("target", ""))
    if not o or not hasattr(o.data, "materials"):
        return {"error": "Não achei esse objeto."}
    o.data.materials.clear()
    o.data.materials.append(material(a["color"], emission=a.get("emission", 0), metallic=a.get("metallic", 0)))
    return {"object": o.name}


def cmd_scale(a):
    o = find(a.get("target", ""))
    if not o:
        return {"error": "Não achei esse objeto."}
    f = float(a.get("factor", 1.5))
    o.scale = tuple(s * f for s in o.scale)
    return {"object": o.name}


def cmd_move(a):
    o = find(a.get("target", ""))
    if not o:
        return {"error": "Não achei esse objeto."}
    dx, dy, dz = a.get("delta", (0, 0, 0))
    o.location = (o.location.x + dx, o.location.y + dy, o.location.z + dz)
    return {"object": o.name}


def cmd_rotate(a):
    o = find(a.get("target", ""))
    if not o:
        return {"error": "Não achei esse objeto."}
    o.rotation_euler.z += math.radians(float(a.get("degrees", 45)))
    return {"object": o.name}


def cmd_delete(a):
    o = find(a.get("target", ""))
    if not o:
        return {"error": "Não achei esse objeto."}
    name = o.name
    bpy.data.objects.remove(o, do_unlink=True)
    return {"object": name}


def cmd_clear(a):
    keep = ("CAMERA", "LIGHT") if a.get("keepCameraLight") else ()
    n = 0
    for o in list(bpy.context.scene.objects):
        if o.type not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
            n += 1
    return {"removed": n}


def cmd_info(a):
    objs = [o.name for o in bpy.context.scene.objects]
    return {"objects": objs, "file": bpy.data.filepath or ""}


def ensure_camera_light():
    sc = bpy.context.scene
    if not sc.camera:
        cmd_add({"kind": "camera"})
    if not any(o.type == "LIGHT" for o in sc.objects):
        sun = bpy.data.lights.new("Sol", type="SUN")
        sun.energy = 3
        o = link(bpy.data.objects.new("Sol", sun))
        o.rotation_euler = (math.radians(50), 0, math.radians(30))
    # enquadra tudo (menos o chão)
    objs = solids()
    if objs and sc.camera:
        x0 = min(o.location.x - o.dimensions.x / 2 for o in objs)
        x1 = max(o.location.x + o.dimensions.x / 2 for o in objs)
        y0 = min(o.location.y - o.dimensions.y / 2 for o in objs)
        y1 = max(o.location.y + o.dimensions.y / 2 for o in objs)
        z1 = max(o.location.z + o.dimensions.z / 2 for o in objs)
        cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, z1 / 2
        span = max(x1 - x0, y1 - y0, z1, 2.0)
        d = span * 1.15 + 4
        sc.camera.location = (cx + d * 0.35, cy - d, cz + d * 0.45)
        look_at(sc.camera, (cx, cy, cz))


def cmd_render(a):
    ensure_camera_light()
    sc = bpy.context.scene
    folder = os.path.join(os.path.expanduser("~"), "Jarvis", "blender")
    os.makedirs(folder, exist_ok=True)
    i = 1
    while os.path.exists(os.path.join(folder, f"render-{i:03d}.png")):
        i += 1
    path = os.path.join(folder, f"render-{i:03d}.png")
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    if a.get("quick", True):
        sc.render.resolution_percentage = 50
        engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
        sc.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else (
            "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else sc.render.engine)
    try:
        bpy.ops.render.render(write_still=True)
    except RuntimeError:
        # sem placa de vídeo compatível com o EEVEE: tenta o Cycles no processador
        sc.render.engine = "CYCLES"
        sc.cycles.device = "CPU"
        sc.cycles.samples = 32
        bpy.ops.render.render(write_still=True)
    return {"path": path}


def cmd_save(a):
    folder = os.path.join(os.path.expanduser("~"), "Jarvis", "blender")
    os.makedirs(folder, exist_ok=True)
    name = "".join(c for c in (a.get("name") or "cena") if c.isalnum() or c in " -_").strip() or "cena"
    path = bpy.data.filepath or os.path.join(folder, name + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=path)
    return {"path": path}


# ------------------------------------------------------------ cenas prontas
def add_at(kind, name, size, loc, color, scale=None, rot=None, **mat):
    o = mesh_object(kind, name, size)
    o.location = loc
    if scale:
        o.scale = scale
    if rot:
        o.rotation_euler = rot
    if color:
        o.data.materials.append(material(color, **mat))
    return o


def offset():
    x, _, _ = free_spot(4)
    return x


def scene_snowman(a):
    x = offset()
    white, black, orange = (0.95, 0.97, 1), (0.02, 0.02, 0.02), (1, 0.35, 0.05)
    add_at("sphere", "Boneco base", 2.4, (x, 0, 1.1), white)
    add_at("sphere", "Boneco meio", 1.7, (x, 0, 2.9), white)
    add_at("sphere", "Boneco cabeça", 1.2, (x, 0, 4.2), white)
    add_at("cone", "Nariz", 0.6, (x, -0.75, 4.2), orange, rot=(math.radians(90), 0, 0), scale=(0.35, 0.35, 1))
    for dx in (-0.2, 0.2):
        add_at("sphere", "Olho", 0.14, (x + dx, -0.52, 4.4), black)
    for z in (2.6, 3.0, 3.4):
        add_at("sphere", "Botão", 0.16, (x, -0.83, z), black)
    add_at("cylinder", "Chapéu aba", 1.3, (x, 0, 4.75), black, scale=(1, 1, 0.08))
    add_at("cylinder", "Chapéu", 0.8, (x, 0, 5.15), black, scale=(1, 1, 1))
    return {"scene": "boneco de neve"}


def scene_tree(a):
    x = offset()
    add_at("cylinder", "Tronco", 1, (x, 0, 1), (0.35, 0.2, 0.08), scale=(0.5, 0.5, 2))
    green = (0.1, 0.5, 0.15)
    for i, (s, z) in enumerate([(3.2, 2.8), (2.5, 4.0), (1.8, 5.1)]):
        add_at("cone", f"Copa {i + 1}", s, (x, 0, z), green)
    return {"scene": "árvore"}


def scene_house(a):
    x = offset() + 1
    add_at("cube", "Casa paredes", 4, (x, 0, 2), (0.95, 0.85, 0.65))
    roof = mesh_object("cone", "Casa telhado", 4, segments=4)
    roof.location = (x, 0, 5)
    roof.scale = (1.5, 1.5, 0.55)
    roof.rotation_euler.z = math.radians(45)
    roof.data.materials.append(material((0.7, 0.15, 0.1)))
    add_at("cube", "Porta", 1, (x, -2.01, 0.9), (0.4, 0.22, 0.1), scale=(0.9, 0.05, 1.8))
    for dx in (-1.1, 1.1):
        add_at("cube", "Janela", 1, (x + dx, -2.01, 2.6), (0.6, 0.85, 1), scale=(0.7, 0.05, 0.7), emission=0.5)
    add_at("plane", "Gramado", 14, (x, 0, 0.02), (0.2, 0.55, 0.2))
    return {"scene": "casa"}


def scene_solar(a):
    x = offset() + 4
    add_at("sphere", "Sol", 3, (x, 0, 3), (1, 0.75, 0.1), emission=8)
    planets = [(0.5, 3.0, (0.7, 0.7, 0.7)), (0.8, 4.4, (0.9, 0.7, 0.4)), (0.9, 6.0, (0.2, 0.45, 1)),
               (0.6, 7.5, (0.9, 0.3, 0.15)), (1.8, 10.0, (0.85, 0.65, 0.45))]
    for i, (s, r, c) in enumerate(planets):
        ang = random.uniform(0, 2 * math.pi)
        add_at("sphere", f"Planeta {i + 1}", s, (x + r * math.cos(ang), r * math.sin(ang), 3), c)
    return {"scene": "sistema solar"}


def scene_table(a):
    x = offset() + 1
    wood = (0.55, 0.33, 0.15)
    add_at("cube", "Mesa tampo", 1, (x, 0, 1.6), wood, scale=(3, 1.8, 0.15))
    for dx in (-1.3, 1.3):
        for dy in (-0.75, 0.75):
            add_at("cylinder", "Mesa perna", 1, (x + dx, dy, 0.77), wood, scale=(0.15, 0.15, 1.5))
    return {"scene": "mesa"}


def scene_rocket(a):
    x = offset()
    add_at("cylinder", "Foguete corpo", 1, (x, 0, 2.5), (0.92, 0.92, 0.95), scale=(1.2, 1.2, 4), metallic=0.6)
    add_at("cone", "Foguete ponta", 1.2, (x, 0, 5.1), (0.85, 0.1, 0.1), scale=(1, 1, 1.4))
    for i in range(3):
        a_ = i * 2 * math.pi / 3
        add_at("cube", "Aleta", 1, (x + 0.7 * math.cos(a_), 0.7 * math.sin(a_), 0.8), (0.85, 0.1, 0.1),
               scale=(0.08, 0.8, 1.2), rot=(0, 0, a_))
    add_at("sphere", "Janela", 0.6, (x, -0.58, 3.6), (0.3, 0.7, 1), scale=(1, 0.3, 1), emission=1)
    add_at("cone", "Fogo", 1, (x, 0, 0), (1, 0.45, 0.05), rot=(math.radians(180), 0, 0), emission=6)
    return {"scene": "foguete"}


SCENES = {"snowman": scene_snowman, "tree": scene_tree, "house": scene_house, "solar": scene_solar,
          "table": scene_table, "rocket": scene_rocket}


def cmd_scene(a):
    fn = SCENES.get(a.get("name"))
    if not fn:
        return {"error": "Não conheço essa cena."}
    r = fn(a)
    ensure_camera_light()
    return r


COMMANDS = {"add": cmd_add, "color": cmd_color, "scale": cmd_scale, "move": cmd_move, "rotate": cmd_rotate,
            "delete": cmd_delete, "clear": cmd_clear, "info": cmd_info, "render": cmd_render, "save": cmd_save,
            "scene": cmd_scene, "ping": lambda a: {"pong": True}}


# ------------------------------------------------------------ servidor local
def _handle(conn):
    conn.settimeout(5)
    buf = b""
    while not buf.endswith(b"\n"):
        chunk = conn.recv(65536)
        if not chunk:
            break
        buf += chunk
    try:
        req = json.loads(buf or b"{}")
        fn = COMMANDS.get(req.get("cmd"))
        if not fn:
            resp = {"ok": False, "error": "comando desconhecido"}
        else:
            result = fn(req.get("args") or {})
            resp = {"ok": "error" not in result, **result}
    except Exception:
        traceback.print_exc()
        resp = {"ok": False, "error": traceback.format_exc(limit=2).strip().splitlines()[-1]}
    try:
        conn.sendall((json.dumps(resp, ensure_ascii=False) + "\n").encode())
    finally:
        conn.close()


def _poll():
    if _server is None:
        return None
    for _ in range(5):
        try:
            conn, _ = _server.accept()
        except (BlockingIOError, socket.timeout):
            break
        except OSError:
            return None
        conn.setblocking(True)
        _handle(conn)
    return 0.15


def register():
    global _server
    if _server is not None:
        return
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if os.name != "nt":  # permite reabrir logo depois de fechar o Blender
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        s.bind(("127.0.0.1", PORT))
    except OSError:
        print("Jarvis: outra janela do Blender já está ligada ao Jarvis.")
        s.close()
        return
    s.listen(5)
    s.setblocking(False)
    _server = s
    bpy.app.timers.register(_poll, persistent=True)
    print(f"Jarvis: Blender conectado (porta {PORT}).")


def unregister():
    global _server
    if bpy.app.timers.is_registered(_poll):
        bpy.app.timers.unregister(_poll)
    if _server:
        _server.close()
        _server = None


if __name__ == "__main__":
    register()
