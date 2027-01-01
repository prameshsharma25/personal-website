"""Generate original VEILRUN architecture with Blender's bpy.
Run: blender --background --python scripts/generate-veilrun-assets.py
or: .local/blender-python/bin/python scripts/generate-veilrun-assets.py
No downloaded models, textures, or proprietary assets are used.
"""
from pathlib import Path
import bpy, json, math, hashlib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'neon-district-app/assets'
(OUT / 'models').mkdir(parents=True, exist_ok=True)
(OUT / 'source').mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'

PALETTES = {
 'lower': ('#60584c','#a08764','#ffb75d','#303d40'),
 'neon': ('#23364b','#6d8297','#ff4eae','#54ede0'),
 'kabuki': ('#803e37','#cfb58a','#ff765a','#292c38'),
 'federal': ('#718c9e','#d7d8c6','#f7d899','#304758'),
 'glass': ('#234b61','#7eafbb','#8affdc','#c4e3df'),
 'central': ('#77828b','#d3bd9b','#79d4f1','#354650'),
 'signal': ('#494e5a','#a56a51','#d68aff','#d7b99b'),
 'residential': ('#728278','#b7c3ab','#b0e6bb','#354d42'),
}
NAMES = {'lower':'Lower Grid','neon':'Neon Mile','kabuki':'Kabuki Ward','federal':'Federal District','glass':'Glass Quarter','central':'Central Grid','signal':'Old Signal','residential':'Eastern Stacks'}

def rgba(h):
    h=h.lstrip('#'); srgb=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in srgb)+(1,)

materials={}
for key,emission in [('surface',False),('light',True)]:
    m=bpy.data.materials.new('VEILRUN '+key); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    c=m.node_tree.nodes.new('ShaderNodeVertexColor'); c.layer_name='Color'
    m.node_tree.links.new(c.outputs['Color'],p.inputs['Base Color'])
    p.inputs['Roughness'].default_value=.68 if not emission else .35
    p.inputs['Metallic'].default_value=.25 if not emission else .05
    if emission:
        m.node_tree.links.new(c.outputs['Color'],p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value=1.8
    materials[key]=m
# glTF has vertex base color but no vertex emission channel. Use one shared
# light material per district so export retains colored neon in any viewer.
for district, palette in PALETTES.items():
    m=materials['light'].copy();m.name='VEILRUN light '+district
    shader=m.node_tree.nodes.get('Principled BSDF')
    for link in list(shader.inputs['Emission Color'].links):m.node_tree.links.remove(link)
    shader.inputs['Emission Color'].default_value=rgba(palette[2])
    shader.inputs['Emission Strength'].default_value=.8
    materials['light_'+district]=m

class MeshBuilder:
    def __init__(self): self.vertices=[]; self.faces=[]; self.colors=[]
    def mesh(self,vertices,faces,color):
        start=len(self.vertices); self.vertices.extend(vertices)
        self.faces.extend([tuple(start+i for i in face) for face in faces])
        self.colors.extend([rgba(color)]*len(faces))
    def box(self,x,y,z,w,d,h,color):
        self.mesh([(x+sx*w/2,y+sy*d/2,z+sz*h/2) for sx,sy,sz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]],[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],color)
    def prism(self,x,y,z0,z1,r0,r1,sides,color,angle=math.pi/4):
        verts=[(x+math.cos(angle+i*2*math.pi/sides)*r,y+math.sin(angle+i*2*math.pi/sides)*r,z) for z,r in [(z0,r0),(z1,r1)] for i in range(sides)]
        faces=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        self.mesh(verts,faces,color)
    def chamfered(self,x,y,z0,z1,w,d,taper,color):
        # Eight-sided tower profile with broad chamfers and a real sloping skin.
        ring=[(-.32,-.5),(.32,-.5),(.5,-.32),(.5,.32),(.32,.5),(-.32,.5),(-.5,.32),(-.5,-.32)]
        verts=[(x+px*w*factor,y+py*d*factor,z) for z,factor in [(z0,1),(z1,taper)] for px,py in ring]
        faces=[tuple(reversed(range(8))),tuple(range(8,16))]+[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
        self.mesh(verts,faces,color)
    def beam(self,x0,y,z0,x1,z1,w,d,color):
        dx=x1-x0; dz=z1-z0; length=math.hypot(dx,dz)
        ux=-dz/length*w/2; uz=dx/length*w/2
        a=[(x0-ux,y-d/2,z0-uz),(x1-ux,y-d/2,z1-uz),(x1+ux,y-d/2,z1+uz),(x0+ux,y-d/2,z0+uz)]
        self.mesh(a+[(x,yy+d,z) for x,yy,z in a],[tuple(reversed(face)) for face in [(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)]],color)
    def swept_roof(self,z,w,color):
        # Low-poly hipped eave: high core, low shoulder, upturned outer lip.
        rings=[(.55,z+.055),(.90,z-.004),(1,z+.013)]
        verts=[(sx*w*factor/2,sy*w*factor/2,height) for factor,height in rings for sx,sy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        faces=[(0,1,2,3)]
        for r in range(2):
            faces.extend([(r*4+i,(r+1)*4+i,(r+1)*4+(i+1)%4,r*4+(i+1)%4) for i in range(4)])
        faces.append((11,10,9,8))
        self.mesh(verts,faces,color)
    def object(self,name,key):
        if not self.faces: return None
        mesh=bpy.data.meshes.new(name); mesh.from_pydata(self.vertices,[],self.faces); mesh.update()
        attr=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
        for polygon,color in zip(mesh.polygons,self.colors):
            for index in polygon.loop_indices: attr.data[index].color=color
        obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
        obj.data.materials.append(materials['light_'+name.split('_')[0]] if key=='light' else materials[key]); return obj

# Main body collision tiers are also exported as intentional collision proxies.
PROFILES={
 'lower': [[0,.48,1,1],[.48,.76,.70,.90,.09,0],[.76,1,.50,.74,-.05,.08]],
 'neon': [[0,.16,1,1],[.16,.88,.88,.88],[.88,1,.64,.72]],
 'kabuki': [[0,.23,.92,.92],[.23,.52,.80,.80],[.52,.78,.65,.65],[.78,1,.43,.43]],
 'federal': [[0,.12,1,1],[.12,.72,.76,.76],[.72,.90,.57,.57],[.90,1,.32,.32]],
 'glass': [[0,.15,1,1],[.15,.77,.72,.72],[.77,1,.48,.48]],
 'central': [[0,.20,1,1],[.20,.84,.82,.82],[.84,1,.66,.66]],
 'signal': [[0,.48,1,1],[.48,.78,.74,.74],[.78,1,.42,.42]],
 'residential': [[0,.15,1,1],[.15,.75,.82,.82],[.75,1,.64,.64]],
}

def make(district,lod):
    body,trim,glow,shadow=PALETTES[district]; s=MeshBuilder(); e=MeshBuilder()
    tiers=PROFILES[district]
    for j,tier in enumerate(tiers):
        bottom,top,w,d=tier[:4]; ox,oy=tier[4:] if len(tier)>4 else (0,0)
        if district=='glass':
            s.chamfered(0,0,bottom,top-.006,w,d,.84,body if j%2==0 else shadow)
            s.chamfered(0,0,top-.006,top,w*.84,d*.84,1,trim)
        elif district=='federal' and j>0:
            s.chamfered(0,0,bottom,top-.006,w,d,.88,body)
            s.chamfered(0,0,top-.006,top,w*.88,d*.88,1,trim)
        else:
            # End the structural shell at the cap underside: its upper face must
            # not share a depth plane with the visible landing surface.
            s.box(ox,oy,(bottom+top-.008)/2,w,d,top-bottom-.008,body if j%2==0 else shadow)
            s.box(ox,oy,top-.004,min(1,w+.025),min(1,d+.025),.008,trim)
    if district=='lower':
        if lod<2:
            for i in range(5):
                z=.11+i*.12; w=1 if i<3 else .88; d=1 if i<3 else .90
                s.box(0,-d/2+.009,z,w,.018,.025,trim)
                s.box(0,d/2-.009,z,w,.018,.025,trim)
            # Occupied service modules and improvised terraces inside the footprint.
            for side in [-1,1]:
                s.box(side*.36,-.29,.535,.19,.32,.11,trim if side<0 else '#8f5c44')
                s.prism(-.385,side*.28,.48,.66,.085,.085,8,shadow)
                s.prism(-.385,side*.28,.65,.675,.094,.07,8,trim)
                e.box(side*.36,-.495,.18,.16,.006,.022,glow)
    elif district=='neon':
        # Media slabs are physically supported and integrated into the facade.
        for side in [-1,1]:
            for z,w,h in [(.38,.60,.19),(.65,.50,.20)]:
                s.box(0,side*.445,z,w+.06,.018,h+.024,trim)
                e.box(0,side*.457,z,w,.007,h,glow if z<.5 else shadow)
                if lod==0:
                    for line in range(4):
                        e.box(0,side*.462,z-h*.3+line*h*.2,w*.72,.004,.008,'#baffff')
            e.box(side*.425,0,.52,.014,.87,.65,shadow)
        if lod<2:
            s.box(0,0,.89,.90,.90,.025,trim)
            e.box(0,-.37,.95,.61,.008,.015,glow)
    elif district=='kabuki':
        # Layered eaves and a monumental roof portal; no copied landmark.
        for z,w in [(.23,1),(.52,.90),(.78,.76)]:
            s.swept_roof(z,w,shadow)
            s.swept_roof(z-.010,w*.98,trim)
            if lod<2:
                for side in [-1,1]:
                    s.beam(-w*.48,side*w*.46,z+.014,0,z-.007,.012,.018,shadow)
                    s.beam(0,side*w*.46,z-.007,w*.48,z+.014,.012,.018,shadow)
                    e.box(0,side*w*.47,z-.015,w*.76,.012,.009,glow)
        if lod<2:
            for x in [-.34,.34]: s.box(x,-.43,.12,.035,.04,.23,trim)
            s.box(0,-.43,.215,.82,.05,.025,glow)
    elif district=='federal':
        # Strong axial ribs and reserved gold seams; unlike the commercial canyon.
        for side in [-1,1]:
            for x in [-.28,0,.28] if lod<2 else [0]:
                s.box(x,side*.383,.42,.025,.015,.59,trim)
                e.box(x+.009,side*.395,.42,.006,.006,.55,glow)
        if lod<2:
            for x in [-.24,.24]:
                for y in [-.24,.24]:
                    s.prism(x,y,.72,.96,.026,.004,4,trim)
                    e.box(x,y,.94,.008,.008,.03,glow)
            s.chamfered(0,0,.938,.948,.33,.33,.95,trim)
    elif district=='glass':
        # Broad faceted faces and diagonal load-bearing braces.
        if lod<2:
            for side in [-1,1]:
                s.beam(-.23,side*.343,.19,.19,.72,.018,.016,trim)
                s.beam(.23,side*.343,.19,-.19,.72,.018,.016,trim)
                e.beam(-.23,side*.354,.19,.19,.72,.005,.005,glow)
            for z in [.32,.56,.76]:
                w=.72*(1-.16*(z-.15)/.62)
                s.chamfered(0,0,z-.004,z+.004,w,w,1,trim)
        e.box(0,-.205,.91,.25,.008,.009,glow)
    elif district=='central':
        # Civic megastructure: structural columns, shaded concourse, civic crown.
        for side in [-1,1]:
            for x in [-.34,-.11,.11,.34] if lod<2 else [-.34,.34]:
                s.box(x,side*.416,.51,.035,.024,.62,trim)
            e.box(0,side*.426,.27,.68,.008,.018,glow)
        if lod<2:
            s.box(0,0,.82,.92,.92,.025,trim)
            s.box(0,0,.925,.72,.72,.018,trim)
    elif district=='signal':
        # Industrial relay estate with water plant, tall service ribs, radio crown.
        for side in [-1,1]:
            s.box(side*.33,0,.55,.075,.78,.44,trim)
            if lod<2:
                s.prism(side*.34,.32,.49,.78,.065,.065,6,body)
                e.box(side*.33,-.398,.56,.016,.008,.32,glow)
        if lod<2:
            for z in [.82,.90,.97]: s.box(0,0,z,.46,.46,.013,trim)
    else:
        # Inhabited terraces: deep planter bands, separated balcony bays.
        if lod<2:
            for z in [.24,.36,.48,.60,.73,.85]:
                w=.90 if z<.75 else .71
                s.box(0,0,z,w,w,.018,trim)
                for side in [-1,1]:
                    s.box(side*(w/2-.015),0,z+.014,.028,w,.025,shadow)
                    s.box(0,side*(w/2-.015),z+.014,w,.028,.025,shadow)
                    if lod==0:
                        for x in [-.22,0,.22]:
                            s.box(x,side*(w/2-.016),z+.032,.095,.04,.02,'#4d996f')
        e.box(0,-.326,.90,.40,.008,.014,glow)
    # Lit ribbon windows are geometric, not hundreds of downloaded textures.
    if lod<2:
        for tier in tiers:
            bottom,top,w,d=tier[:4]; ox,oy=tier[4:] if len(tier)>4 else (0,0)
            floors=max(1,round((top-bottom)*(14 if lod==0 else 5)))
            for f in range(floors):
                z=bottom+(f+.55)*(top-bottom)/floors
                if z<.09: continue
                taper=1-(.16 if district=='glass' else .12 if district=='federal' and bottom>0 else 0)*(z-bottom)/(top-bottom)
                facadeW=w*taper; facadeD=d*taper
                cols=4 if lod==0 else 1
                for c in range(cols):
                    x=((c+.5)/cols-.5)*facadeW*(.55 if district in ['glass','federal'] else .82)
                    ww=facadeW*.10 if lod==0 else facadeW*.50
                    for side in [-1,1]:
                        # Central screen panels remain unobstructed.
                        if district=='neon' and .28<z<.77: continue
                        e.box(x+ox,side*(facadeD/2+.001)+oy,z,ww,.004,.009,glow if (f+c)%3 else '#b8d1d4')
                    if lod==0:
                        for side in [-1,1]: e.box(side*(facadeW/2+.001)+ox,x+oy,z,.004,ww,.009,glow if (f+c)%4 else '#b8d1d4')
    else:
        # At distance retain only the main massing and one identity stripe.
        e.box(0,-tiers[0][3]/2+.002,.13,.65,.004,.017,glow)
    return [o for o in [s.object(f'{district}_lod{lod}_surface','surface'),e.object(f'{district}_lod{lod}_light','light')] if o]

manifest={'schemaVersion':1,'generator':'Blender '+bpy.app.version_string,'license':'Original project assets; no third-party models','coordinates':'glTF Y-up; normalized X/Z footprint ±0.505, Y 0..1; scale to building dimensions','assets':[],'collisionProfiles':PROFILES}
gallery=[]
for index,district in enumerate(PALETTES):
    for lod in range(3):
        objects=make(district,lod)
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects: obj.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        filename=f'models/{district}-lod{lod}.glb'
        bpy.ops.export_scene.gltf(filepath=str(OUT/filename),export_format='GLB',use_selection=True,export_apply=True,export_yup=True,export_texcoords=False,export_normals=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
        triangles=0
        for obj in objects:
            obj.data.calc_loop_triangles(); triangles+=len(obj.data.loop_triangles)
        points=[v.co for o in objects for v in o.data.vertices]
        bounds={'min':[round(min(p.x for p in points),6),round(min(p.z for p in points),6),round(-max(p.y for p in points),6)],'max':[round(max(p.x for p in points),6),round(max(p.z for p in points),6),round(-min(p.y for p in points),6)]}
        data=(OUT/filename).read_bytes()
        manifest['assets'].append({'id':f'{district}-lod{lod}','district':district,'lod':lod,'file':filename,'triangles':triangles,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'bounds':bounds})
        if lod==0:
            for obj in objects:
                obj.location=(index%4*35,index//4*45,0); obj.scale=(24,24,95)
                gallery.append(obj)
        else:
            for obj in objects: bpy.data.objects.remove(obj,do_unlink=True)
# A source gallery makes all eight authored models easy to inspect and edit.
for i,district in enumerate(PALETTES):
    font=bpy.data.curves.new('District label','FONT'); font.body=NAMES[district]; font.size=1.6
    label=bpy.data.objects.new('Label '+district,font); bpy.context.collection.objects.link(label)
    label.location=(i%4*35-10,i//4*45-17,.05)
bpy.context.scene.world=bpy.data.worlds.new('VEILRUN studio')
bpy.context.scene.world.color=(.1,.12,.15)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'source/veilrun-district-kit.blend'),compress=True)
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({'blender':bpy.app.version_string,'assets':len(manifest['assets']),'totalGLBBytes':sum(a['bytes'] for a in manifest['assets']),'maxTriangles':max(a['triangles'] for a in manifest['assets'])}))
