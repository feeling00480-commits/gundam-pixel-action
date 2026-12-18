import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

OUT_DIR = r"C:\Users\191528\.gemini\antigravity\scratch\mecha-ruins-demo\assets\models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_mat(name, rgb, metallic=0.15, roughness=0.55, emissive=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    lin = tuple(srgb_to_lin(v) for v in rgb) + (1.0,)
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emissive is not None:
        elin = tuple(srgb_to_lin(v) for v in emissive) + (1.0,)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = elin
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


def add_box(name, size, loc=(0, 0, 0), rot_deg=(0, 0, 0), mat=None, bevel_w=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel_w > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_w
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_cyl(name, r1, r2, depth, loc=(0, 0, 0), rot_deg=(0, 0, 0), segs=14, mat=None, bevel_w=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel_w > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_w
        mod.segments = 1
        bpy.ops.object.modifier_apply(modifier="Bevel")
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=14, rings=10, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported {path} ({os.path.getsize(path)} bytes)")


# ==============================================================================
# 1. EFSF 180mm GROUND CANNON (08th MS Team: Top Curved Magazine + D-Handle + Long Barrel!)
#    Origin (0,0,0) = Right-hand pistol grip, +Y = forward barrel, +Z = up
# ==============================================================================
def build_cannon_180mm():
    clear_scene()
    m_dark = make_mat("c_dark", (0.20, 0.22, 0.25), metallic=0.68, roughness=0.38)
    m_mid  = make_mat("c_mid",  (0.30, 0.33, 0.37), metallic=0.62, roughness=0.40)
    m_lt   = make_mat("c_lt",   (0.42, 0.45, 0.49), metallic=0.72, roughness=0.32)
    m_bore = make_mat("c_bore", (0.07, 0.08, 0.09), metallic=0.20, roughness=0.80)

    # Pistol grip at (0,0,0) + trigger guard
    add_box("cannon__grip", (1.3, 1.8, 3.6), loc=(0, -0.3, -1.0), rot_deg=(-14, 0, 0), mat=m_dark, bevel_w=0.12)
    add_box("cannon__guard", (0.9, 2.2, 0.5), loc=(0, 1.0, -1.6), mat=m_dark)

    # Stepped breech receiver & rear stock strut (matches ROBOT Spirits / HGUC 180mm Cannon!)
    add_box("cannon__receiver", (2.5, 11.8, 3.3), loc=(0, 4.2, 2.1), mat=m_mid, bevel_w=0.22)
    add_box("cannon__breech_top", (2.1, 7.6, 1.3), loc=(0, 2.5, 3.8), mat=m_dark, bevel_w=0.15)
    add_box("cannon__stock", (2.1, 6.2, 2.5), loc=(0, -4.2, 1.7), rot_deg=(-8, 0, 0), mat=m_dark, bevel_w=0.18)
    add_box("cannon__stock_pad", (2.4, 1.4, 3.1), loc=(0, -7.4, 1.4), mat=m_mid, bevel_w=0.15)

    # Iconic TALL TOP-MOUNTED CURVED BOX MAGAZINE (Signature silhouette of the 180mm Cannon!)
    add_box("cannon__mag_base", (2.0, 5.2, 2.6), loc=(0, 3.4, 5.2), rot_deg=(-6, 0, 0), mat=m_mid, bevel_w=0.16)
    add_box("cannon__mag_upper", (1.9, 5.4, 4.6), loc=(0, 2.6, 8.4), rot_deg=(-15, 0, 0), mat=m_mid, bevel_w=0.16)
    add_box("cannon__mag_rib_l", (0.35, 3.6, 6.4), loc=(1.02, 2.9, 7.1), rot_deg=(-12, 0, 0), mat=m_dark)
    add_box("cannon__mag_rib_r", (0.35, 3.6, 6.4), loc=(-1.02, 2.9, 7.1), rot_deg=(-12, 0, 0), mat=m_dark)

    # Forward D-Shaped Top Carry / Stabilizer Handle (right in front of magazine)
    add_box("cannon__dh_back", (0.7, 0.7, 2.8), loc=(0, 8.2, 5.0), mat=m_dark, bevel_w=0.08)
    add_box("cannon__dh_front", (0.7, 0.7, 2.8), loc=(0, 12.8, 5.0), mat=m_dark, bevel_w=0.08)
    add_box("cannon__dh_bar", (0.95, 5.6, 0.85), loc=(0, 10.5, 6.4), mat=m_lt, bevel_w=0.12)

    # Forward stabilizer grip + under-barrel recoil damper cylinder
    add_box("cannon__fore_block", (2.6, 5.4, 2.2), loc=(0, 11.4, 1.7), mat=m_dark, bevel_w=0.18)
    add_box("cannon__side_grip", (2.2, 1.3, 1.3), loc=(1.4, 9.5, 1.4), rot_deg=(0, 8, -8), mat=m_dark, bevel_w=0.10)
    add_cyl("cannon__recoil_tube", 0.68, 0.68, 9.6, loc=(0, 16.5, 0.75), rot_deg=(90, 0, 0), segs=12, mat=m_lt)
    add_cyl("cannon__recoil_cap", 0.85, 0.72, 1.4, loc=(0, 21.5, 0.75), rot_deg=(90, 0, 0), segs=12, mat=m_dark)

    # Stepped heavy barrel trunnion + long slender 180mm cannon barrel + flared slotted muzzle brake!
    add_cyl("cannon__trunnion", 1.55, 1.35, 4.8, loc=(0, 12.5, 2.45), rot_deg=(90, 0, 0), segs=14, mat=m_mid)
    add_cyl("cannon__collar", 1.25, 1.15, 2.8, loc=(0, 16.0, 2.45), rot_deg=(90, 0, 0), segs=14, mat=m_dark)
    add_cyl("cannon__barrel", 0.90, 0.84, 14.2, loc=(0, 24.2, 2.45), rot_deg=(90, 0, 0), segs=14, mat=m_mid)
    add_cyl("cannon__sleeve", 1.24, 1.20, 3.6, loc=(0, 31.2, 2.45), rot_deg=(90, 0, 0), segs=14, mat=m_lt)
    add_cyl("cannon__muzzle", 1.38, 1.28, 3.2, loc=(0, 34.4, 2.45), rot_deg=(90, 0, 0), segs=14, mat=m_dark)
    add_cyl("cannon__bore", 0.82, 0.82, 0.6, loc=(0, 36.0, 2.45), rot_deg=(90, 0, 0), segs=12, mat=m_bore)

    export_glb("cannon_180mm.glb")


# ==============================================================================
# 2. EFSF 380mm ROCKET LAUNCHER / HYPER BAZOOKA (Matches user's Gunpla reference!)
#    Origin (0,0,0) = Right-hand grip socket (shares Zaku shoulder bazooka hold pose!)
# ==============================================================================
def build_efsf_bazooka():
    clear_scene()
    m_body = make_mat("bz_body", (0.62, 0.65, 0.63), metallic=0.22, roughness=0.50)  # Light military sage-gray tube
    m_hi   = make_mat("bz_hi",   (0.73, 0.76, 0.74), metallic=0.25, roughness=0.45)
    m_dark = make_mat("bz_dark", (0.24, 0.27, 0.30), metallic=0.65, roughness=0.38)  # Dark gunmetal muzzle & grip
    m_mid  = make_mat("bz_mid",  (0.38, 0.41, 0.44), metallic=0.55, roughness=0.42)
    m_lens = make_mat("bz_lens", (0.30, 0.85, 1.00), metallic=0.10, roughness=0.12, emissive=(0.25, 0.82, 1.0))
    m_bore = make_mat("bz_bore", (0.06, 0.07, 0.08), metallic=0.20, roughness=0.85)

    # Tube centerline sits at Z=+3.8 right above shoulder!
    tz = 3.8

    # Main chunky cylindrical launch tube
    add_cyl("bazooka__tube", 2.10, 2.10, 24.0, loc=(0, 1.2, tz), rot_deg=(90, 0, 0), segs=16, mat=m_body)
    add_cyl("bazooka__band_mid", 2.26, 2.26, 1.6, loc=(0, 4.5, tz), rot_deg=(90, 0, 0), segs=16, mat=m_hi)

    # Wide banded dark-gunmetal front muzzle collar (signature detail of reference photo!)
    add_cyl("bazooka__muzzle_neck", 2.38, 2.38, 2.2, loc=(0, 13.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_mid)
    add_cyl("bazooka__muzzle_ring", 2.68, 2.62, 3.8, loc=(0, 16.6, tz), rot_deg=(90, 0, 0), segs=16, mat=m_dark)
    add_cyl("bazooka__muzzle_lip", 2.48, 2.35, 1.0, loc=(0, 18.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_mid)
    add_cyl("bazooka__bore", 1.75, 1.75, 0.6, loc=(0, 19.3, tz), rot_deg=(90, 0, 0), segs=14, mat=m_bore)

    # Front rectangular receiver block & upper optical scope rail (matches middle-right photo!)
    add_box("bazooka__housing", (4.5, 9.6, 2.8), loc=(0, 7.6, tz - 0.8), mat=m_hi, bevel_w=0.22)
    add_box("bazooka__rail_top", (2.2, 9.2, 1.4), loc=(0, 8.6, tz + 2.4), mat=m_mid, bevel_w=0.16)
    add_box("bazooka__scope_pod", (1.6, 5.2, 1.5), loc=(1.35, 9.5, tz + 2.2), mat=m_dark, bevel_w=0.14)
    add_box("bazooka__scope_lens", (1.1, 0.5, 1.0), loc=(1.35, 12.2, tz + 2.2), mat=m_lens)

    # Lower right-hand pistol grip at (0, 0, 0) + forward left-hand support bar
    add_box("bazooka__grip_base", (2.2, 5.8, 1.6), loc=(0, 2.6, 1.5), mat=m_dark, bevel_w=0.14)
    add_box("bazooka__grip", (1.4, 2.1, 3.8), loc=(0, 0.0, -0.5), rot_deg=(-16, 0, 0), mat=m_dark, bevel_w=0.12)
    add_box("bazooka__fore_grip", (1.3, 1.8, 3.2), loc=(1.6, 4.4, 0.0), rot_deg=(0, 10, 0), mat=m_dark, bevel_w=0.10)

    # Flared rear venturi exhaust cone + 6 vertical stabilizer fins + chunky rear bell (signature photo detail!)
    add_cyl("bazooka__venturi_neck", 2.08, 1.55, 2.4, loc=(0, -11.6, tz), rot_deg=(90, 0, 0), segs=16, mat=m_mid)
    add_cyl("bazooka__venturi_cone", 1.55, 2.58, 4.4, loc=(0, -14.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_body)
    for k in range(6):
        ang = k * (math.pi / 3.0)
        fx = math.cos(ang) * 2.15
        fz = tz + math.sin(ang) * 2.15
        add_box(f"bazooka__fin_{k}", (0.36, 4.0, 1.15), loc=(fx, -14.8, fz), rot_deg=(0, math.degrees(-ang) + 90, 0), mat=m_hi)
    add_cyl("bazooka__rear_bell", 2.62, 2.62, 4.0, loc=(0, -18.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_hi)
    add_cyl("bazooka__rear_bore", 1.95, 1.95, 0.6, loc=(0, -20.8, tz), rot_deg=(90, 0, 0), segs=14, mat=m_bore)

    export_glb("efsf_bazooka.glb")


# ==============================================================================
# 3. MS-06J ZAKU II DUAL 3-TUBE LEG MISSILE PODS (Mounted in shinL / shinR local space!)
#    Shin knee pivot = (0,0,0), ankle = Z=-12.16, outer calf = X=±3.68
# ==============================================================================
def build_zaku_leg_pods():
    clear_scene()
    m_olive = make_mat("zp_olive", (0.44, 0.56, 0.30), metallic=0.10, roughness=0.60)
    m_dark  = make_mat("zp_dark",  (0.28, 0.37, 0.19), metallic=0.12, roughness=0.64)
    m_steel = make_mat("zp_steel", (0.20, 0.23, 0.26), metallic=0.68, roughness=0.38)
    m_tube  = make_mat("zp_tube",  (0.11, 0.12, 0.14), metallic=0.40, roughness=0.65)
    m_red   = make_mat("zp_red",   (0.84, 0.22, 0.18), metallic=0.15, roughness=0.40)

    for side_name, s in [("podL", 1.0), ("podR", -1.0)]:
        # Dual dark-steel ankle mounting bands wrapping cleanly around Zaku's lower calf
        add_cyl(f"{side_name}__strap_top", 3.55, 3.45, 0.85, loc=(0, 0.15, -7.2), segs=16, mat=m_steel)
        add_cyl(f"{side_name}__strap_bot", 3.85, 3.72, 0.90, loc=(0, 0.15, -10.6), segs=16, mat=m_steel)

        # Mounting strut connecting outer calf strap to armored 3-tube pod
        add_box(f"{side_name}__mount", (1.6, 3.0, 4.6), loc=(s * 3.85, 0.0, -8.9), mat=m_dark, bevel_w=0.12)

        # Main beveled olive-green 3-tube pod casing (angled slightly outward along calf flare!)
        px = s * 5.25
        add_box(f"{side_name}__casing", (2.65, 4.65, 6.20), loc=(px, 0.0, -9.0), rot_deg=(0, s * 7.0, 0), mat=m_olive, bevel_w=0.26)
        add_box(f"{side_name}__cap_top", (2.85, 4.85, 0.55), loc=(px - s * 0.35, 0.0, -5.9), rot_deg=(0, s * 7.0, 0), mat=m_dark, bevel_w=0.10)
        add_box(f"{side_name}__cap_bot", (2.85, 4.85, 0.55), loc=(px + s * 0.35, 0.0, -12.1), rot_deg=(0, s * 7.0, 0), mat=m_dark, bevel_w=0.10)
        add_box(f"{side_name}__back_vent", (2.15, 0.55, 5.20), loc=(px, -2.35, -9.0), rot_deg=(0, s * 7.0, 0), mat=m_steel)
        add_box(f"{side_name}__front_face", (2.15, 0.45, 5.40), loc=(px, 2.25, -9.0), rot_deg=(0, s * 7.0, 0), mat=m_tube)

        # 3 stacked launch tubes + crimson-red missile warheads peeking out the front!
        for idx, dz in enumerate([-7.25, -9.0, -10.75]):
            ox = px + s * ((dz + 9.0) * -0.12)
            add_cyl(f"{side_name}__tube_{idx}", 0.72, 0.72, 0.75, loc=(ox, 2.38, dz), rot_deg=(90, 0, 0), segs=12, mat=m_steel)
            add_sphere(f"{side_name}__warhead_{idx}", 0.56, loc=(ox, 2.55, dz), scale=(1.0, 1.35, 1.0), segs=12, rings=8, mat=m_red)

    export_glb("zaku_leg_pods.glb")


# ==============================================================================
# 4. HT-01B MAGELLA ATTACK TANK (Classic ZEON Military Sage-Olive Green!)
#    Same hull__* / turret__* scale & layout as magella.sculta so game.js drops right in!
# ==============================================================================
def build_magella_green():
    clear_scene()
    # Authentic Zeon weathered military green palette from user's reference image!
    m_grn    = make_mat("mag_grn",    (0.42, 0.54, 0.39), metallic=0.10, roughness=0.58)
    m_grn_hi = make_mat("mag_grn_hi", (0.54, 0.66, 0.49), metallic=0.10, roughness=0.52)
    m_grn_dk = make_mat("mag_grn_dk", (0.29, 0.39, 0.27), metallic=0.12, roughness=0.62)
    m_gun    = make_mat("mag_gun",    (0.18, 0.21, 0.22), metallic=0.72, roughness=0.36)
    m_gun_hi = make_mat("mag_gun_hi", (0.34, 0.38, 0.40), metallic=0.76, roughness=0.30)
    m_glass  = make_mat("mag_glass",  (0.32, 0.48, 0.60), metallic=0.12, roughness=0.14)

    # --- 1. MAGELLA BASE (hull__*) ---
    add_box("hull__bridge", (14.4, 21.0, 5.4), loc=(0, -4.5, 4.6), mat=m_grn_dk, bevel_w=0.6)
    add_cyl("hull__pedestal", 6.2, 5.4, 3.4, loc=(0, -4.5, 8.4), segs=16, mat=m_grn)
    for s, tag in [(-1, "r"), (1, "l")]:
        add_box(f"hull__pontoon_{tag}", (8.8, 34.4, 5.4), loc=(s * 11.2, 1.0, 3.8), mat=m_grn, bevel_w=0.7)
        add_box(f"hull__nose_{tag}", (7.8, 8.0, 4.4), loc=(s * 11.2, 19.2, 3.6), rot_deg=(-18, 0, 0), mat=m_grn_hi, bevel_w=0.5)
        add_box(f"hull__deck_{tag}", (6.8, 8.8, 3.6), loc=(s * 11.2, -13.0, 7.6), mat=m_grn_dk, bevel_w=0.4)
        add_box(f"hull__sidebox1_{tag}", (1.6, 5.2, 3.0), loc=(s * 15.8, 5.5, 4.6), mat=m_grn_hi, bevel_w=0.25)
        add_box(f"hull__sidebox2_{tag}", (1.6, 5.2, 3.0), loc=(s * 15.8, -4.5, 4.6), mat=m_grn_hi, bevel_w=0.25)
        add_cyl(f"hull__exhaust_{tag}", 1.15, 1.15, 4.2, loc=(s * 11.2, -17.8, 7.2), rot_deg=(90, 0, 0), segs=10, mat=m_gun)
        add_box(f"hull__track_{tag}", (6.6, 36.8, 3.4), loc=(s * 11.2, 1.0, 1.7), mat=m_gun, bevel_w=0.45)

    # Central 3-barrel nose autocannon
    add_box("hull__mg_mount", (10.2, 8.8, 5.0), loc=(0, 7.5, 4.5), mat=m_gun, bevel_w=0.45)
    for ox, tag in [(-2.8, "1"), (0.0, "2"), (2.8, "3")]:
        add_cyl(f"hull__mg_barrel_{tag}", 0.92, 0.88, 10.0, loc=(ox, 15.5, 4.5), rot_deg=(90, 0, 0), segs=10, mat=m_gun_hi)

    # --- 2. MAGELLA TOP (turret__*) ---
    add_box("turret__body", (10.6, 23.4, 6.2), loc=(0, -1.5, 3.2), mat=m_grn, bevel_w=0.8)
    add_box("turret__wing_r", (14.4, 8.8, 2.2), loc=(-10.8, -4.5, 3.2), rot_deg=(0, -5, 22), mat=m_grn_hi, bevel_w=0.4)
    add_box("turret__wing_l", (14.4, 8.8, 2.2), loc=( 10.8, -4.5, 3.2), rot_deg=(0,  5, -22), mat=m_grn_hi, bevel_w=0.4)
    add_box("turret__tip_r", (2.0, 8.4, 8.8), loc=(-17.8, -7.2, 6.0), rot_deg=(14, 14, 8), mat=m_grn, bevel_w=0.35)
    add_box("turret__tip_l", (2.0, 8.4, 8.8), loc=( 17.8, -7.2, 6.0), rot_deg=(14, -14, -8), mat=m_grn, bevel_w=0.35)
    add_box("turret__tailfin", (2.0, 10.8, 9.8), loc=(0, -10.8, 9.8), rot_deg=(22, 0, 0), mat=m_grn_hi, bevel_w=0.35)
    add_box("turret__cupola", (7.8, 15.0, 4.0), loc=(0, -1.5, 6.4), rot_deg=(-5, 0, 0), mat=m_grn_dk, bevel_w=0.6)
    # Bubble canopy dome on top of Magella Top
    add_sphere("turret__canopy", 3.6, loc=(0, 1.5, 8.2), scale=(1.0, 1.35, 0.72), segs=14, rings=10, mat=m_glass)

    # Long green 175mm recoilless cannon barrel with stepped bands & rear engine thrusters
    add_cyl("turret__collar", 2.95, 2.65, 8.2, loc=(0, 12.2, 3.5), rot_deg=(90, 0, 0), segs=14, mat=m_grn_dk)
    add_cyl("turret__barrel_mid", 2.25, 2.05, 11.5, loc=(0, 21.5, 3.5), rot_deg=(90, 0, 0), segs=14, mat=m_grn)
    add_cyl("turret__barrel_tip", 1.90, 1.80, 13.5, loc=(0, 33.0, 3.5), rot_deg=(90, 0, 0), segs=14, mat=m_grn_hi)
    add_cyl("turret__muzzle", 2.15, 2.15, 2.6, loc=(0, 40.2, 3.5), rot_deg=(90, 0, 0), segs=14, mat=m_gun_hi)
    add_cyl("turret__thruster_r", 2.4, 2.1, 4.2, loc=(-3.2, -13.6, 4.0), rot_deg=(90, 0, 0), segs=12, mat=m_gun)
    add_cyl("turret__thruster_l", 2.4, 2.1, 4.2, loc=( 3.2, -13.6, 4.0), rot_deg=(90, 0, 0), segs=12, mat=m_gun)

    export_glb("magella.glb")


# ==============================================================================
# 5. ZEON MS-06J 280mm ZAKU BAZOOKA (Origin/HGUC 2nd-from-top Reference!)
#    Origin (0,0,0) = Right-hand pistol grip, left foregrip at (1.65, 4.4, 0.0)
# ==============================================================================
def build_zaku_bazooka():
    clear_scene()
    m_dark  = make_mat("zb_dark",  (0.16, 0.18, 0.21), metallic=0.68, roughness=0.38)
    m_mid   = make_mat("zb_mid",   (0.26, 0.29, 0.33), metallic=0.62, roughness=0.40)
    m_steel = make_mat("zb_steel", (0.58, 0.62, 0.66), metallic=0.78, roughness=0.28)
    m_pink  = make_mat("zb_pink",  (0.95, 0.24, 0.56), metallic=0.10, roughness=0.14, emissive=(0.95, 0.22, 0.55))
    m_bore  = make_mat("zb_bore",  (0.05, 0.06, 0.07), metallic=0.20, roughness=0.85)

    tz = 3.1
    # Long slender dark-gunmetal launch tube
    add_cyl("bazooka__rear_tube", 1.38, 1.45, 16.0, loc=(0, -8.5, tz), rot_deg=(90, 0, 0), segs=16, mat=m_dark)
    add_cyl("bazooka__mid_sleeve", 1.72, 1.68, 9.2, loc=(0, 2.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_mid)
    add_cyl("bazooka__front_tube", 1.46, 1.42, 11.2, loc=(0, 12.6, tz), rot_deg=(90, 0, 0), segs=16, mat=m_dark)

    # Bright steel accent collar + gently flared muzzle bell (signature Origin detail!)
    add_cyl("bazooka__ring_silver", 1.56, 1.56, 0.65, loc=(0, 17.8, tz), rot_deg=(90, 0, 0), segs=16, mat=m_steel)
    add_cyl("bazooka__muzzle_flare", 1.46, 1.82, 4.4, loc=(0, 20.4, tz), rot_deg=(90, 0, 0), segs=16, mat=m_dark)
    add_cyl("bazooka__bore", 1.35, 1.35, 0.6, loc=(0, 22.7, tz), rot_deg=(90, 0, 0), segs=14, mat=m_bore)

    # Reinforced receiver side blocks + upper-left cylindrical optical sensor scope (pink lens!)
    add_box("bazooka__recv_box", (3.2, 7.6, 2.3), loc=(0, 2.2, tz - 0.55), mat=m_mid, bevel_w=0.18)
    add_cyl("bazooka__scope_mount", 0.65, 0.65, 1.6, loc=(1.1, 5.0, tz + 1.0), rot_deg=(0, 42, 0), segs=10, mat=m_dark)
    add_cyl("bazooka__scope_body", 0.92, 0.98, 4.6, loc=(1.75, 5.4, tz + 1.45), rot_deg=(90, 0, 0), segs=14, mat=m_mid)
    add_cyl("bazooka__scope_hood", 1.04, 1.04, 0.8, loc=(1.75, 7.8, tz + 1.45), rot_deg=(90, 0, 0), segs=14, mat=m_dark)
    add_cyl("bazooka__scope_lens", 0.72, 0.72, 0.4, loc=(1.75, 8.2, tz + 1.45), rot_deg=(90, 0, 0), segs=12, mat=m_pink)

    # Right-hand pistol grip at (0,0,0) with closed D-shaped trigger guard loop!
    add_box("bazooka__grip_r", (1.25, 1.75, 3.6), loc=(0, -0.1, -0.35), rot_deg=(-14, 0, 0), mat=m_dark, bevel_w=0.10)
    add_box("bazooka__guard_bot", (0.85, 3.4, 0.55), loc=(0, 1.3, -2.05), mat=m_dark, bevel_w=0.06)
    add_box("bazooka__guard_front", (0.85, 0.65, 3.3), loc=(0, 2.85, -0.55), rot_deg=(14, 0, 0), mat=m_dark, bevel_w=0.06)

    # Left-hand forward vertical foregrip at (1.65, 4.4, 0.0)
    add_box("bazooka__fore_hinge", (2.1, 1.6, 1.2), loc=(0.85, 4.5, 1.45), mat=m_mid, bevel_w=0.08)
    add_box("bazooka__fore_grip", (1.15, 1.55, 3.3), loc=(1.65, 4.4, -0.25), rot_deg=(14, 0, 0), mat=m_dark, bevel_w=0.10)

    # Iconic 3-lobe scalloped clover-leaf flared rear exhaust bell!
    add_cyl("bazooka__tail_collar", 1.62, 1.50, 1.8, loc=(0, -16.6, tz), rot_deg=(90, 0, 0), segs=14, mat=m_mid)
    for k in range(3):
        ang = k * (2.0 * math.pi / 3.0) + math.pi / 6.0
        lx = math.cos(ang) * 0.72
        lz = tz + math.sin(ang) * 0.72
        add_cyl(f"bazooka__lobe_{k}", 0.95, 1.42, 4.6, loc=(lx, -19.2, lz), rot_deg=(90, 0, 0), segs=12, mat=m_dark)
    add_cyl("bazooka__tail_bore", 1.30, 1.30, 0.6, loc=(0, -21.5, tz), rot_deg=(90, 0, 0), segs=12, mat=m_bore)

    export_glb("zaku_bazooka.glb")


# ==============================================================================
# 6. ZEON MS-06J ASR-78 ANTI-SHIP RIFLE (Origin Char's Zaku Reference!)
#    Origin (0,0,0) = Right-hand pistol grip, left hand under handguard (0.4, 8.8, 0.35)
# ==============================================================================
def build_zaku_asr():
    clear_scene()
    m_dark   = make_mat("asr_dark",   (0.18, 0.20, 0.23), metallic=0.66, roughness=0.38)
    m_mid    = make_mat("asr_mid",    (0.32, 0.35, 0.39), metallic=0.60, roughness=0.40)
    m_silver = make_mat("asr_silver", (0.72, 0.75, 0.78), metallic=0.75, roughness=0.28)
    m_olive  = make_mat("asr_olive",  (0.31, 0.39, 0.23), metallic=0.15, roughness=0.58)  # Iconic olive-green angled mag!
    m_pink   = make_mat("asr_pink",   (0.95, 0.24, 0.56), metallic=0.10, roughness=0.14, emissive=(0.95, 0.22, 0.55))
    m_bore   = make_mat("asr_bore",   (0.05, 0.06, 0.07), metallic=0.20, roughness=0.85)

    # Rear stock + pistol grip at (0,0,0)
    add_box("asr__grip", (1.25, 1.75, 3.5), loc=(0, -0.2, -0.75), rot_deg=(-16, 0, 0), mat=m_dark, bevel_w=0.10)
    add_box("asr__guard", (0.8, 2.0, 0.45), loc=(0, 1.0, -1.6), mat=m_dark)
    add_box("asr__stock", (1.7, 6.2, 2.3), loc=(0, -4.1, 1.65), rot_deg=(-6, 0, 0), mat=m_dark, bevel_w=0.14)
    add_box("asr__buttpad", (2.0, 1.2, 3.0), loc=(0, -7.2, 1.4), mat=m_mid, bevel_w=0.12)

    # Chunky angled receiver + silver bolt knob + iconic OLIVE-GREEN angled box magazine!
    add_box("asr__receiver", (2.3, 9.6, 3.4), loc=(0, 3.4, 2.0), mat=m_mid, bevel_w=0.18)
    add_box("asr__recv_top", (1.9, 8.8, 1.1), loc=(0, 3.8, 3.8), mat=m_dark, bevel_w=0.12)
    add_cyl("asr__bolt_knob", 0.55, 0.55, 2.9, loc=(0, 2.2, 2.4), rot_deg=(0, 90, 0), segs=10, mat=m_silver)
    add_box("asr__mag_well", (1.9, 3.8, 1.4), loc=(0, 4.6, 0.2), rot_deg=(14, 0, 0), mat=m_dark, bevel_w=0.10)
    add_box("asr__magazine", (1.65, 3.5, 4.8), loc=(0, 5.2, -2.1), rot_deg=(18, 0, 0), mat=m_olive, bevel_w=0.12)

    # Upper-left cylindrical sniper scope (pink lens!)
    add_cyl("asr__scope_body", 0.85, 0.90, 7.0, loc=(1.35, 7.6, 4.15), rot_deg=(90, 0, 0), segs=14, mat=m_dark)
    add_cyl("asr__scope_front", 1.02, 1.02, 1.2, loc=(1.35, 11.4, 4.15), rot_deg=(90, 0, 0), segs=14, mat=m_mid)
    add_cyl("asr__scope_lens", 0.72, 0.72, 0.4, loc=(1.35, 12.0, 4.15), rot_deg=(90, 0, 0), segs=12, mat=m_pink)

    # Long rectangular flat handguard / shroud + bright silver side cooling plate + folded bipod!
    add_box("asr__handguard", (2.15, 16.4, 2.55), loc=(0, 16.2, 2.55), mat=m_mid, bevel_w=0.18)
    add_box("asr__hg_rail", (1.55, 15.8, 0.75), loc=(0, 16.2, 3.95), mat=m_dark, bevel_w=0.08)
    add_box("asr__hg_under", (1.65, 12.0, 0.95), loc=(0, 14.0, 1.05), mat=m_dark, bevel_w=0.10)
    # Bright silver louvered cooling plates on both sides right behind mid-handguard (matching Image 3!)
    add_box("asr__cool_l", (0.35, 5.6, 1.55), loc=(1.12, 11.4, 2.55), mat=m_silver, bevel_w=0.06)
    add_box("asr__cool_r", (0.35, 5.6, 1.55), loc=(-1.12, 11.4, 2.55), mat=m_silver, bevel_w=0.06)
    # Front gas block + folded under-barrel bipod rod
    add_box("asr__gas_block", (2.25, 2.8, 2.6), loc=(0, 24.8, 2.45), mat=m_dark, bevel_w=0.12)
    add_cyl("asr__bipod_rod", 0.36, 0.36, 5.2, loc=(0, 23.8, 1.05), rot_deg=(90, 0, 0), segs=10, mat=m_mid)

    # Long slender sniper barrel extending forward to large wedge-shaped 3-slotted anti-tank muzzle brake!
    add_cyl("asr__barrel", 0.56, 0.52, 10.6, loc=(0, 30.8, 2.65), rot_deg=(90, 0, 0), segs=12, mat=m_mid)
    add_box("asr__brake_base", (1.75, 5.4, 2.35), loc=(0, 38.0, 2.75), mat=m_dark, bevel_w=0.16)
    add_box("asr__brake_wedge", (1.45, 5.6, 1.15), loc=(0, 37.6, 4.05), rot_deg=(-12, 0, 0), mat=m_mid, bevel_w=0.12)
    # 3 recessed vertical recoil vents along both sides of the muzzle brake!
    for idx, vy in enumerate([36.3, 37.9, 39.5]):
        add_box(f"asr__slot_{idx}", (1.92, 0.72, 1.35), loc=(0, vy, 2.75), mat=m_bore)
    add_cyl("asr__bore", 0.58, 0.58, 0.5, loc=(0, 40.8, 2.65), rot_deg=(90, 0, 0), segs=10, mat=m_bore)

    export_glb("zaku_asr.glb")


# ==============================================================================
# 7. MS-06S CHAR'S ZAKU II SHOULDER-SHIELD 5-TUBE MISSILE / ROCKET POD RACK
#    Mounted in shoulderR local space (outer red shield face at Z=+4.04,
#    X: -11.76..+3.89 along shield height, Y: -3.53..+2.33 front-to-back!)
# ==============================================================================
def build_char_shield_pod():
    clear_scene()
    m_rack  = make_mat("cp_rack",  (0.21, 0.25, 0.31), metallic=0.58, roughness=0.42)
    m_hi    = make_mat("cp_hi",    (0.35, 0.40, 0.47), metallic=0.65, roughness=0.34)
    m_rim   = make_mat("cp_rim",   (0.52, 0.57, 0.64), metallic=0.72, roughness=0.28)
    m_dark  = make_mat("cp_dark",  (0.12, 0.14, 0.18), metallic=0.62, roughness=0.44)
    m_bore  = make_mat("cp_bore",  (0.05, 0.06, 0.08), metallic=0.20, roughness=0.85)

    cy = -0.60   # Exact front-to-back center of Char's red shoulder shield
    z_base = 4.02  # Flush onto outer shield face (Z = 4.04)

    # Dual mounting brackets clamping cleanly onto the red shoulder shield
    add_box("pod__clamp_top", (1.8, 5.1, 0.75), loc=(-0.8, cy, z_base + 0.15), mat=m_dark, bevel_w=0.08)
    add_box("pod__clamp_bot", (1.8, 5.1, 0.75), loc=(-7.6, cy, z_base + 0.15), mat=m_dark, bevel_w=0.08)

    # Main beveled dark blue-gunmetal 5-tube rack housing
    add_box("pod__casing", (10.6, 4.45, 2.05), loc=(-4.2, cy, z_base + 1.25), mat=m_rack, bevel_w=0.20)
    add_box("pod__cap_top", (0.55, 4.65, 2.15), loc=(1.15, cy, z_base + 1.25), mat=m_hi, bevel_w=0.08)
    add_box("pod__cap_bot", (0.55, 4.65, 2.15), loc=(-9.55, cy, z_base + 1.25), mat=m_hi, bevel_w=0.08)

    # 4 structural divider ribs along the outer face (+Z) between the 5 tubes
    for idx, rx in enumerate([-7.2, -5.2, -3.2, -1.2]):
        add_box(f"pod__rib_{idx}", (0.34, 4.65, 0.45), loc=(rx, cy, z_base + 2.28), mat=m_hi, bevel_w=0.05)

    # 5 stacked circular rocket/missile tubes running front-to-back (Y axis) with crisp front & rear rims + dark bores!
    for idx, tx in enumerate([-8.2, -6.2, -4.2, -2.2, -0.2]):
        tz = z_base + 1.28
        add_cyl(f"pod__tube_{idx}", 0.84, 0.84, 4.70, loc=(tx, cy, tz), rot_deg=(90, 0, 0), segs=14, mat=m_dark)
        # Front (+Y) beveled metallic ring + recessed dark bore
        add_cyl(f"pod__frim_{idx}", 0.74, 0.74, 0.36, loc=(tx, cy + 2.38, tz), rot_deg=(90, 0, 0), segs=14, mat=m_rim)
        add_cyl(f"pod__fbore_{idx}", 0.48, 0.48, 0.30, loc=(tx, cy + 2.48, tz), rot_deg=(90, 0, 0), segs=12, mat=m_bore)
        # Rear (-Y) beveled metallic ring + recessed dark exhaust socket (matches back reference!)
        add_cyl(f"pod__rrim_{idx}", 0.74, 0.74, 0.36, loc=(tx, cy - 2.38, tz), rot_deg=(90, 0, 0), segs=14, mat=m_hi)
        add_cyl(f"pod__rbore_{idx}", 0.48, 0.48, 0.30, loc=(tx, cy - 2.48, tz), rot_deg=(90, 0, 0), segs=12, mat=m_bore)

    export_glb("char_shield_pod.glb")


if __name__ == "__main__":
    build_cannon_180mm()
    build_efsf_bazooka()
    build_zaku_leg_pods()
    build_magella_green()
    build_zaku_bazooka()
    build_zaku_asr()
    build_char_shield_pod()
    print("ALL BLENDER ASSETS BUILT SUCCESSFULLY!")
