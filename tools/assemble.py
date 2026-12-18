"""Run Blender in background with factory settings after node tools/prepare.mjs."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector
from collections import defaultdict

root = Path(__file__).resolve().parents[1]
data = json.loads((root/'review/source.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.color_type = 'TEXTURE'
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'WORLD'
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x = 1800
scene.render.resolution_y = 1500
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.025,.03,.045)

def xyz(p):
    return Vector((p[0], -p[1], p[2]))

def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

gear = collection('05 | Equipment')
offsets = {'zaku':(-34,0,53),'gouf':(34,0,53),'gm':(-34,0,0),'gundam':(34,0,0)}
for idx,(key,unit) in enumerate(data.items()):
    bones = unit['bones']
    mats = []
    for i,src in enumerate(unit['materials']):
        mat = bpy.data.materials.new(key+str(i))
        mat.use_nodes = True
        tree = mat.node_tree
        shader = tree.nodes.get('Principled BSDF')
        if 'path' in src:
            tex = tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(str(root/src['path']))
            tex.image.pack()
            tex.location = (-400,200)
            tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
            tree.nodes.active = tex
        else:
            mat.diffuse_color = src['color']
            shader.inputs['Base Color'].default_value = src['color']
            if key=='saber':
                shader.inputs['Emission Color'].default_value = src['color']
                shader.inputs['Emission Strength'].default_value = 3
        mats.append(mat)
    if bones:
        c = collection('0%d | %s' % (idx+1,key))
        arm = bpy.data.armatures.new(key)
        rig = bpy.data.objects.new(key,arm)
        c.objects.link(rig)
        rig.location = offsets[key]
        rig.show_in_front = False
        arm.display_type = 'STICK'
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for name,(parent,p) in bones.items():
            bone = arm.edit_bones.new(name)
            bone.head = xyz(p)
            successor = next((q for par,q in bones.values() if par==name and q!=p),None)
            direction = (1 if name.endswith('L') else -1,0,0) if name.startswith(('hand','shoulder')) else (0,0,1)
            bone.tail = xyz(successor) if successor else bone.head + Vector(direction)*2
            if parent: bone.parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
    groups = defaultdict(list)
    for part in unit['parts']:
        groups[part['name'] if part['name'] not in bones else part['name']+'.%03d'%part['id']].append(part)
    for label,parts in groups.items():
        name = parts[0]['name']
        mesh = bpy.data.meshes.new(key+'.'+label)
        points = [p for part in parts for p in part['points']]
        positions = {}
        indices = [positions.setdefault(tuple(xyz(p)),len(positions)) for p in points]
        mesh.from_pydata(list(positions),[],[indices[i:i+3] for i in range(0,len(points),3)])
        for mat in mats: mesh.materials.append(mat)
        uv = mesh.uv_layers.new()
        for loop,p in zip(uv.data,points): loop.uv = (p[3],1-p[4])
        for poly,m in zip(mesh.polygons,[p['m'] for p in parts for _ in range(len(p['points'])//3)]):
            poly.material_index = m
        mesh.update()
        obj = bpy.data.objects.new(mesh.name,mesh)
        if name in bones:
            c.objects.link(obj)
            obj.parent = rig
            obj.parent_type = 'BONE'
            obj.parent_bone = name
            b = arm.bones[name]
            transform = b.matrix_local.copy()
            transform.translation = b.tail_local
            obj.matrix_parent_inverse = transform.inverted()
        else:
            gear.objects.link(obj)
            obj.location = (len(gear.objects)*36-160,0,-35)

bpy.context.view_layer.update()
for key in offsets:
    rig = bpy.data.objects[key]
    for obj in rig.children:
        assert (obj.matrix_world.translation-rig.location).length < .001, obj.name
    skirt = next(o for o in rig.children if o.parent_bone=='pelvis')
    hand = next(o for o in rig.children if o.parent_bone=='handR')
    before = hand.matrix_world.copy()
    pose = rig.pose.bones['upperArmR']
    pose.rotation_mode = 'XYZ'
    pose.rotation_euler.x = .6
    bpy.context.view_layer.update()
    assert (skirt.matrix_world.translation-rig.location).length < .001
    assert (hand.matrix_world.translation-before.translation).length > .1
    pose.rotation_euler.x = 0
    bpy.context.view_layer.update()
    print(key,len(rig.children),'rig verified')

# GM paint is local to its copy of the shield.
gm_shield = bpy.data.objects['gundam.shield'].copy()
gm_shield.data = gm_shield.data.copy()
gm_shield.name = 'gm.shield'
gear.objects.link(gm_shield)
gm_shield.location = (-124,0,-65)
gm_shield.data.materials.clear()
for label,color in [('Ivory',(.81,.71,.52,1)),('Orange',(.88,.15,.03,1)),('Frame',(.06,.065,.065,1))]:
    mat=bpy.data.materials.new('GM.'+label)
    mat.diffuse_color=color
    gm_shield.data.materials.append(mat)
for poly in gm_shield.data.polygons:
    poly.material_index = 2 if poly.center.x<.6 else int(poly.center.y< -3.8)
gear.hide_viewport = gear.hide_render = True
cam = bpy.data.cameras.new('Front')
cam.type = 'ORTHO'
cam.ortho_scale = 132
scene.camera = bpy.data.objects.new('Front',cam)
scene.collection.objects.link(scene.camera)
scene.camera.location = (0,-200,48)
scene.camera.rotation_euler = (math.pi/2,0,0)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'TEXTURE'
        space.overlay.show_overlays = False
        space.region_3d.view_perspective = 'CAMERA'
        space.region_3d.view_camera_zoom = 8
scene.render.filepath = str(root/'review/front.png')
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'review/T-Pose.blend'))
bpy.ops.render.render(write_still=True)

# Use separate views to check the backs, grip points and detached equipment.
from mathutils import Euler
def shoot(label, target, direction, width):
    cam.ortho_scale = width
    scene.camera.location = Vector(target) + Vector(direction).normalized()*210
    scene.camera.rotation_euler = (Vector(target)-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(root/('review/'+label+'.png'))
    bpy.ops.render.render(write_still=True)

scene.render.resolution_x = 1300
scene.render.resolution_y = 1050
shoot('back',(0,0,48),(0,1,0),132)
gear.hide_render = False
for c in scene.collection.children:
    if c!=gear: c.hide_render = True
centers = {'gun':(-42,20),'axe':(-15,21),'sword':(9,20),'gatling':(38,20),
           'saber':(-42,-15),'shield':(-12,-15),'rifle':(14,-15),'supplyLauncher':(40,-15)}

for ob in gear.objects:
    if ob == gm_shield:
        ob.hide_render = True
        continue
    name = ob.name.split('.')[1]
    x,z = centers[name]
    if name in ('gun','saber','rifle','shield','supplyLauncher','sword','gatling'):
        ob.rotation_euler.z = 1.18
    elif name == 'axe': ob.rotation_euler.z = 1.4
    center = sum((Vector(v) for v in ob.bound_box),Vector())/8
    ob.location = Vector((x,0,z))-ob.rotation_euler.to_matrix()@center
shoot('equipment',(0,0,1),(0,-1,.23),116)

# Apply the exact game matrices in a transient render scene after saving the neutral rigs.
from mathutils import Matrix
def world(joint, pivot=(0,0,0)):
    r=joint['r']
    reflection=Matrix.Diagonal((1,-1,1))
    rotation=reflection @ Matrix((r[:3],r[3:6],r[6:])).transposed() @ reflection
    m=rotation.to_4x4()
    m.translation=xyz(joint['p'])-rotation @ xyz(pivot)
    return m

scene.render.resolution_x = 960
scene.render.resolution_y = 960
poses=json.loads((root/'review/poses.json').read_text())
children={key:[(obj,obj.parent_bone) for obj in bpy.data.objects[key].children] for key in offsets}
for label,frame in poses.items():
    key=frame['id']
    for ob in gear.objects: ob.hide_render=True
    for c in scene.collection.children:
        c.hide_render=c!=gear and not c.name.endswith('| '+key)
    for obj,bone in children[key]:
        obj.parent=None
        obj.matrix_world=world(frame['joints'][bone],data[key]['bones'][bone][1])
        if key=='zaku' and obj.name.endswith(('.017','.020')):
            child='shin'+bone[-1]
            relative=obj.matrix_world.inverted() @ world(frame['joints'][child],data[key]['bones'][child][1])
            if 'rest' not in obj:
                obj['rest']=[tuple(v.co) for v in obj.data.vertices]
            for v,rest in zip(obj.data.vertices,obj['rest']):
                p=Vector(rest)
                v.co=p.lerp(relative@p,max(0,min(1,(20.5-p.z)/8)))
    for name,joint in frame['equipment'].items():
        source='saber' if name=='saber' else 'gundam' if name in ('rifle','supplyLauncher') else key
        obj=bpy.data.objects[source+'.'+name]
        obj.hide_render=False
        obj.matrix_world=world(joint)
    direction=(.85,-1,.38) if key=='gm' else (-.75,-1,.37)
    shoot(label,(0,-3,22),direction,69 if key=='gouf' else 52)
