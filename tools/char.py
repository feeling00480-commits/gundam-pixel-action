"""node tools/char-source.mjs then blender -b --factory-startup -P tools/char.py"""
import bpy, bmesh, math, json, numpy as np
from pathlib import Path
from mathutils import Vector
from collections import defaultdict
root=Path(__file__).resolve().parents[1]
unit=json.loads((root/'review/char-source.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
def xyz(p): return Vector((p[0],-p[1],p[2]))
def mat(name,c):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*[v**2.2 for v in c],1)
    m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=m.diffuse_color
    return m
red=mat('Vermilion',(.75,.22,.2))
wine=mat('Oxblood',(.39,.065,.085))
steel=mat('Graphite',(.27,.31,.35))
silver=mat('Machined rim',(.5,.54,.55))
dark=mat('Exhaust',(.075,.09,.115))
white=mat('Ivory band',(.92,.9,.83))
pink=mat('Monoeye',(1,.29,.66))
paint=mat('Commander armor',(1,1,1))
img=bpy.data.images.load(str(root/'review/zaku0.png'))
img.colorspace_settings.name='Non-Color'
d=np.array(img.pixels[:]).reshape(-1,4)
r,g,b=d[:,:3].T.copy()
light=(g>.39)&(g>=r*.96)&(g>=b)
deep=(g<=.39)&(g>r*1.05)&(g>b*1.05)
d[light,:3]=g[light,None]*[1.07,.29,.27]
d[deep,:3]=g[deep,None]*[1.55,.26,.32]
gray=(~light)&(~deep)&(g>.1)&(r<.4)
d[gray,:3]=g[gray,None]*[.78,.92,1.13]
# Convert the painted sRGB palette to linear values before packing.
out=bpy.data.images.new('Char armor',width=img.size[0],height=img.size[1])
d[:,:3]=np.maximum(d[:,:3],0)**2.2
out.pixels[:]=d.flatten()
out.pack()
tree=paint.node_tree
tex=tree.nodes.new('ShaderNodeTexImage')
tex.image=out
tree.links.new(tex.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
parts=defaultdict(list)
bones=unit['bones']
for part in unit['parts']:
    name=part['name']
    if name not in bones or name=='backpack':continue
    pts=part['points']
    v={}
    ids=[v.setdefault(tuple(xyz(p)),len(v)) for p in pts]
    me=bpy.data.meshes.new(name)
    me.from_pydata(list(v),[],[ids[i:i+3] for i in range(0,len(ids),3)])
    uv=me.uv_layers.new()
    for l,p in zip(uv.data,pts):l.uv=(p[3],1-p[4])
    me.materials.append(paint)
    # Split real armor faces so the white identification stripes remain flush.
    if part['id'] in (35,37,38,40,47,25,27):
        axis=0 if name.startswith('upperArm') else 2
        lo,hi=(10.65,11.57) if axis==0 else (24.13,24.47)
        if part['id']==27:lo,hi=-hi,-lo
        me.materials.append(white)
        bm=bmesh.new()
        bm.from_mesh(me)
        normal=Vector((1,0,0) if axis==0 else (0,0,1))
        for value in (lo,hi):
            bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],plane_co=normal*value,plane_no=normal,dist=.0001)
        for face in bm.faces:
            if lo<face.calc_center_median()[axis]<hi:face.material_index=1
        bm.to_mesh(me)
        bm.free()
    ob=bpy.data.objects.new(name,me)
    scene.collection.objects.link(ob)
    parts[name].append(ob)
def register(ob,m):
    ob.data.materials.append(m)
    parts[bone].append(ob)
    return ob
def box(p,size,m,bevel=.09,tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(p))
    ob=register(bpy.context.object,m)
    ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=ob.modifiers.new('Chamfer','BEVEL')
        mod.width=bevel
        mod.segments=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.rotation_euler.x=tilt
    return ob
def cone(p,v,r0,r1,length,m,n=12):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r0,radius2=r1,depth=length,location=xyz(p))
    ob=register(bpy.context.object,m)
    ob.rotation_euler=xyz(v).to_track_quat('Z','Y').to_euler()
    return ob
def bell(p,d,r):
    v=Vector(d).normalized()
    for offset,a,b,l,m in [(0,.63,.94,1.34,steel),(.65,.96,1,.21,silver),(.78,.83,.83,.09,dark),(.84,.46,.46,.05,wine)]:
        cone(Vector(p)+v*offset*r,v,a*r,b*r,l*r,m)
bone='head'
box((0,1.47,42.16),(.76,1.04,.78),wine)
blade=cone((0,1.03,43.86),(0,-.25,1),.62,.025,4.22,red,4)
blade.scale.x=.53
for i in range(2):box((0,1.32-i*.085,42.86+i*.34),(.32,.81-i*.12,.105),wine,.015,-.32)
cone((0,2.96,40.3),(0,1,0),.5,.45,.18,pink)
bone='backpack'
box((0,-5.08,34.56),(8.8,3.9,8.54),steel,.56)
box((0,-6.88,36.5),(7.9,1.5,3.74),steel,.4)
box((0,-7.66,37.1),(2.95,.16,1.32),dark)
for i in range(3):box((0,-7.8,36.68+i*.42),(2.55,.16,.14),silver,.025)
box((0,-5.55,39.6),(3.82,.65,.48),steel)
for s in [-1,1]:
    box((s*1.7,-5.55,39.08),(.47,.65,1.22),steel)
    cone((s*4.26,-5.57,36.45),(s,0,0),1.97,1.78,1.38,steel)
    cone((s*5,-5.57,36.45),(s,0,0),1.41,1.34,.15,dark)
    box((s*2.06,-7.39,33.14),(3.15,1.6,3.96),steel,.31)
    box((s*2.06,-8.18,33.26),(2.18,.25,2.73),dark)
    for i in range(3):box((s*2.06,-8.41,32.36+i*.86),(1.92,.43,.39),wine,.05,-.31)
    box((s*3.87,-5.12,30.18),(.47,2.23,3.5),steel,.16)
    bell((s*2,-6.14,30.15),(0,-.53,-1),1.43)
for s in [-1,1]:
    bone='shin'+('L' if s==1 else 'R')
    x=s*3.75
    box((x,-3.52,10.6),(5.23,3.65,8.35),wine,.74)
    box((x,-4.6,11.2),(4.68,2.33,6.17),red,.57)
    box((x,-5.82,11.51),(2.89,.32,3.69),wine,.14)
    for i in range(3):box((x,-6.03,10.64+i*.81),(2.1,.23,.37),dark,.04)
    box((x+s*3.18,-1.56,10.16),(2.13,4.7,7.28),red,.58)
    box((x+s*4.25,-1.51,11.7),(.27,2.13,1.36),wine)
    for y in [-2.02,-1.05]:cone((x+s*4.43,y,11.73),(s,0,0),.38,.36,.2,dark)
    bell((x,-4.91,7.17),(0,-.69,-1),1.28)
    bell((x+s*3.35,-2.25,6.8),(s*.61,-.3,-1),1.03)
    box((x+s*1.94,-4.5,6.96),(.63,1.56,4.69),red,.18,-.18)
    for i in range(8):
        t=i/7
        cone((x+s*(2.35+1.05*math.sin(t*math.pi)), -3.15-2*t,14.75-4*t),(s*.45*math.cos(t*math.pi),-.5,-1),.5,.47,.53,red,10)
bpy.ops.object.select_all(action='DESELECT')
for name,group in parts.items():
    for ob in group:ob.select_set(True)
    bpy.context.view_layer.objects.active=group[0]
    if len(group)>1:bpy.ops.object.join()
    ob=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    ob.name=ob.data.name=name
    ob.select_set(False)
bpy.ops.export_scene.gltf(filepath=str(root/'assets/models/hero_char.glb'),export_format='GLB',export_yup=True,export_cameras=False,export_animations=False)
arm=bpy.data.armatures.new('High Mobility')
rig=bpy.data.objects.new('Char Custom',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,(parent,p) in bones.items():
    b=arm.edit_bones.new(name)
    b.head=xyz(p)
    q=next((a for par,a in bones.values() if par==name and a!=p),None)
    b.tail=xyz(q) if q else b.head+Vector((0,0,1.5))
    if parent:b.parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for name in bones:
    ob=bpy.data.objects[name]
    ob.parent=rig
    ob.parent_type='BONE'
    ob.parent_bone=name
    b=arm.bones[name]
    M=b.matrix_local.copy()
    M.translation=b.tail_local
    ob.matrix_parent_inverse=M.inverted()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'review/Char.blend'))

