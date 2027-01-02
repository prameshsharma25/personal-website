"""Original reference-inspired Ren and George models. No personal photos are shipped.
Run: .local/blender-python/bin/python scripts/generate-veilrun-george.py
Blender Z-up / -Y forward; glTF exports Y-up / +Z forward.
"""
from pathlib import Path
import bpy, math, json
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]/'neon-district-app/assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type='NONE'

def rgba(h):
    c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c)+(1,)
mat=bpy.data.materials.new('Kage hand-painted vertex palette');mat.use_nodes=True
p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=.78
v=mat.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='Color'
mat.node_tree.links.new(v.outputs['Color'],p.inputs['Base Color'])
parts={}; parents={}; roots=[]
def empty(name,loc=(0,0,0),parent=None):
    ob=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(ob);ob.location=loc
    if parent:ob.parent=parent
    return ob

def finish_part(ob,color,joint):
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    attr=ob.data.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
    c=rgba(color)
    for item in attr.data:item.color=c
    if joint=='RenArmL' and color=='af785b':
        # Tattoo pigment is painted on the skin surface, never raised jewelry.
        for poly in ob.data.polygons:
            for li in poly.loop_indices:
                co=ob.matrix_world @ ob.data.vertices[ob.data.loops[li].vertex_index].co
                if co.z < .85: continue
                cx=.322 if co.z<1.13 else .295
                angle=math.atan2(co.y+.018,co.x-cx)
                wave=abs(math.sin(angle*2.4+co.z*30+.8*math.sin(angle*2)))
                shade='394651' if wave<.38 else '68736b' if wave<.61 else 'a17b63'
                if co.y<-.045:
                    for n in range(4):
                        px=.29+.043*math.sin(n*1.8);pz=.93+n*.10
                        r=((co.x-px)/.04)**2+((co.z-pz)/.055)**2
                        if r<1.1: shade='28343f' if r>.72 else 'ad6450'
                attr.data[li].color=rgba(shade)
    for poly in ob.data.polygons:poly.use_smooth=True
    parts.setdefault(joint,[]).append(ob)
    return ob

def oval(j,loc,scale,c,seg=16,rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,location=loc)
    ob=bpy.context.object;ob.scale=scale;return finish_part(ob,c,j)

def cube(j,loc,scale,c,bevel=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=ob.modifiers.new('Soft crafted edges','BEVEL');mod.width=bevel;mod.segments=2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish_part(ob,c,j)

def tube(j,points,r,c):
    curve=bpy.data.curves.new('stroke','CURVE');curve.dimensions='3D';curve.resolution_u=1;curve.bevel_resolution=1;curve.bevel_depth=r
    spline=curve.splines.new('POLY');spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):p.co=(*co,1)
    ob=bpy.data.objects.new('stroke',curve);bpy.context.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
    bpy.ops.object.convert(target='MESH');return finish_part(bpy.context.object,c,j)

def ear(j,x):
    verts=[(x-.065,-.015,0),(x+.065,-.015,0),(x+.025,-.015,.17),(x-.065,.065,0),(x+.065,.065,0),(x+.025,.05,.17)]
    mesh=bpy.data.meshes.new('ear');mesh.from_pydata(verts,[],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)]);mesh.update()
    ob=bpy.data.objects.new('ear',mesh);bpy.context.collection.objects.link(ob);bpy.context.view_layer.objects.active=ob
    ob.location=(0,-.45,.71);finish_part(ob,'171d24',j)
    oval(j,(x,-.471,.777),(.028,.01,.062),'8e6673',10,8)

black='171c23';white='e7e5d9'
cat=empty('George');roots.append(cat)
for name in ['GeorgeBody','GeorgeHead','GeorgeTail','GeorgeLegFL','GeorgeLegFR','GeorgeLegHL','GeorgeLegHR']:
    parents[name]=empty(name,parent=cat)
oval('GeorgeBody',(0,.03,.42),(.18,.38,.21),black,24,14)
oval('GeorgeBody',(0,.26,.4),(.19,.19,.23),black)
oval('GeorgeBody',(0,-.25,.43),(.163,.16,.22),black)
oval('GeorgeBody',(0,-.337,.39),(.116,.052,.18),white)
oval('GeorgeBody',(0,.07,.267),(.118,.31,.067),white)
# Head proportions, white chin and dark face match George's tuxedo markings.
oval('GeorgeHead',(0,-.435,.63),(.153,.137,.137),black,24,14)
oval('GeorgeHead',(0,-.545,.575),(.095,.062,.045),white)
for x in [-.057,.057]:
    oval('GeorgeHead',(x,-.548,.613),(.056,.046,.04),black)
    oval('GeorgeHead',(x*1.28,-.551,.672),(.039,.015,.027),'a5be74')
    oval('GeorgeHead',(x*1.28,-.566,.673),(.009,.006,.024),'0a1019',10,8)
    oval('GeorgeHead',(x*1.28-.008,-.571,.683),(.006,.004,.006),'ffffff',8,6)
    ear('GeorgeHead',x*1.6)
    for n in range(3):tube('GeorgeHead',[(x,-.579,.607-n*.01),(x*2.3,-.6,.62-n*.015),(x*3.1,-.58,.625-n*.019)],.0018,'bcbec1')
oval('GeorgeHead',(0,-.59,.621),(.024,.012,.015),'4a343d',12,8)
tube('GeorgeHead',[(0,-.59,.61),(0,-.587,.59),(-.023,-.578,.585)],.003,'403037')
for i,(x,y) in enumerate([(-.115,-.24),(.115,-.24),(-.135,.28),(.135,.28)]):
    j=['GeorgeLegFL','GeorgeLegFR','GeorgeLegHL','GeorgeLegHR'][i]
    oval(j,(x,y,.235),(.064,.067,.19),black)
    oval(j,(x,y-.005,.071),(.061,.071,.065),white)
    oval(j,(x,y-.041,.046),(.066,.097,.043),white)
    for dx in [-.022,.022]:tube(j,[(x+dx,y-.132,.045),(x+dx,y-.107,.065)],.0016,'93989c')
    parents[j].location=(x,y,.38)
# Collar band and small brass ID tag.
tube('GeorgeBody',[(.146*math.cos(a),-.312,.485+.133*math.sin(a)) for a in [i*math.tau/32 for i in range(33)]],.017,'567b8d')
oval('GeorgeBody',(0,-.365,.397),(.028,.011,.035),'d8b36e',12,8)
# Gently hooked tail: one pivot, tapered tips; no per-frame geometry.
for i in range(8):
    a=(0,.34+i*.073,.43+math.sin(i/7*1.6)*.30)
    b=(0,.34+(i+1)*.073,.43+math.sin((i+1)/7*1.6)*.30)
    tube('GeorgeTail',[a,b],.039-i*.0037,black)
parents['GeorgeTail'].location=(0,.34,.43)
parents['GeorgeHead'].location=(0,-.30,.54)
# Ren: white head wrap, cropped beard and exposed left irezumi sleeve.
ren=empty('Ren');roots.append(ren)
for name in ['RenBody','RenHead','RenArmL','RenArmR']:
    parents[name]=empty(name,parent=ren)
skin='af785b';shadow='80533f';ink='27313d'
for side in [-1,1]:
    oval('RenBody',(side*.115,.02,.48),(.105,.105,.39),'292e36')
    cube('RenBody',(side*.115,-.055,.065),(.19,.35,.13),'1b222b',.045)
oval('RenBody',(0,.015,1.13),(.245,.14,.34),'263b43',24,14)
oval('RenBody',(0,0,1.42),(.10,.095,.12),skin)
# Apron panels and straps.
cube('RenBody',(0,-.143,1.08),(.36,.028,.52),'344953',.025)
cube('RenBody',(0,-.12,.73),(.38,.045,.32),'344953',.015)
for x in [-.145,.145]:tube('RenBody',[(x,-.15,1.13),(x,-.11,1.41),(x,.08,1.35)],.024,'ad8e63')
cube('RenBody',(0,-.164,1.02),(.22,.014,.11),'20333b',.01)
for i in range(3):cube('RenBody',(-.065+i*.055,-.177,1.09),(.015,.012,.11),['c78361','b8bcae','29323e'][i],.003)
for side,j in [(-1,'RenArmR'),(1,'RenArmL')]:
    oval(j,(side*.283,0,1.28),(.105,.105,.14),skin,24,16)
    oval(j,(side*.31,-.005,1.13),(.085,.087,.16),skin,24,16)
    oval(j,(side*.325,-.045,.935),(.069,.069,.15),skin,24,16)
    oval(j,(side*.33,-.065,.78),(.059,.045,.078),skin)
    for i in range(4):oval(j,(side*.30+i*side*.017,-.068,.724),(.014,.022,.043),skin,10,8)
    oval(j,(side*.277,-.082,.789),(.023,.025,.052),skin,10,8)
    parents[j].location=(side*.245,0,1.36)
# Face, jaw, lips, nose, individual brows and inset eyes.
oval('RenHead',(0,-.01,1.625),(.146,.122,.177),skin,24,16)
oval('RenHead',(0,-.034,1.54),(.126,.113,.083),'30292b',24,14)
oval('RenHead',(0,-.119,1.585),(.089,.026,.048),skin)
oval('RenHead',(0,-.15,1.566),(.049,.009,.011),'805249')
oval('RenHead',(0,-.147,1.591),(.065,.013,.014),'30292b')
oval('RenHead',(0,-.143,1.638),(.025,.037,.055),skin)
oval('RenHead',(0,-.165,1.615),(.038,.026,.023),skin)
for side in [-1,1]:
    oval('RenHead',(side*.147,-.003,1.626),(.025,.041,.057),skin)
    oval('RenHead',(side*.057,-.118,1.67),(.034,.009,.017),'d9ccbc')
    oval('RenHead',(side*.057,-.126,1.669),(.014,.006,.014),'332e31')
    oval('RenHead',(side*.053,-.133,1.674),(.004,.003,.004),'e5e2d4',8,6)
    tube('RenHead',[(side*.025,-.124,1.706),(side*.055,-.128,1.714),(side*.092,-.111,1.699)],.012,'28252c')
# Folded cloth and side knot, a distinctive silhouette from the portrait.
oval('RenHead',(0,.001,1.763),(.156,.135,.104),'ddd9c9',24,14)
for n in range(4):tube('RenHead',[(.153*math.cos(a),.129*math.sin(a),1.718+n*.022+.008*math.sin(a*2)) for a in [i*math.tau/40 for i in range(41)]],.004,'d0cdbc')
oval('RenHead',(-.151,.023,1.73),(.033,.035,.035),'e3dfcf')
cube('RenHead',(-.153,.041,1.64),(.044,.03,.16),'d4d2c3',.012)
parents['RenHead'].location=(0,0,1.44)
# Join each animated part to one draw call with a shared vertex-color material.
for name,objects in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();ob=bpy.context.object
    ob.name=name+'Mesh';ob.data.materials.clear();ob.data.materials.append(mat)
    for poly in ob.data.polygons:poly.material_index=0
    world=ob.matrix_world.copy();ob.parent=parents[name];ob.matrix_world=world
for root,filename in [(cat,'george'),(ren,'ren-irezumi')]:
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for ob in root.children_recursive:ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'models'/f'{filename}.glb'),export_format='GLB',use_selection=True,export_animations=False,export_yup=True,export_materials='EXPORT')
    print(filename, 'triangles', sum(len(poly.vertices)-2 for ob in root.children_recursive if ob.type=='MESH' for poly in ob.data.polygons))
# Lay out the editable source side by side after exporting origin-centered GLBs.
cat.location=(-1.3,0,0);ren.location=(1.3,0,0)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source'/'kage-irezumi-and-george.blend'))
