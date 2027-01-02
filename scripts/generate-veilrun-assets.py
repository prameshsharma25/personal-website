"""Generate original VEILRUN architecture with Blender's bpy.
Run: blender --background --python scripts/generate-veilrun-assets.py
or: .local/blender-python/bin/python scripts/generate-veilrun-assets.py
No downloaded models, textures, or proprietary assets are used.
"""
from pathlib import Path
import bpy, json, math, hashlib, sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from veilrun_asset_details import REWORKED, TREE_KINDS, facade_details, make_tree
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
materials['plant']=materials['surface'].copy();materials['plant'].name='VEILRUN botanical foliage and bark'
materials['plant'].use_backface_culling=False
materials['plant'].node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value=0
materials['plant'].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.92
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

def variant_profile(district,variant):
    result=[]
    for index,tier in enumerate(PROFILES[district]):
        bottom,top,w,d=tier[:4]; x,y=tier[4:] if len(tier)>4 else (0,0)
        if index and variant:
            w*=.84 if variant==1 else .94
            d*=.96 if variant==1 else .80
            x+=(.035 if variant==1 else -.025)*(1 if index%2 else -1)
        result.append([bottom,top,w,d,x,y])
    return result

def make(district,lod,variant=0):
    body,trim,glow,shadow=PALETTES[district]; s=MeshBuilder(); e=MeshBuilder()
    tiers=variant_profile(district,variant)
    for j,tier in enumerate(tiers):
        bottom,top,w,d=tier[:4]; ox,oy=tier[4:] if len(tier)>4 else (0,0)
        if district=='glass':
            s.chamfered(ox,oy,bottom,top-.006,w,d,.84,body if j%2==0 else shadow)
            s.chamfered(ox,oy,top-.006,top,w*.84,d*.84,1,trim)
        elif district=='federal' and j>0:
            s.chamfered(ox,oy,bottom,top-.006,w,d,.88,body)
            s.chamfered(ox,oy,top-.006,top,w*.88,d*.88,1,trim)
        else:
            # End the structural shell at the cap underside: its upper face must
            # not share a depth plane with the visible landing surface.
            s.box(ox,oy,(bottom+top-.008)/2,w-(.025 if district in REWORKED else 0),d-(.025 if district in REWORKED else 0),top-bottom-.008,body if j%2==0 else shadow)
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
    if variant and lod<2:
        if variant==1:
            # Service-wing variant: inhabited corner galleries and vertical bracing.
            for side in [-1,1]:
                s.box(side*.455,.32,.25,.06,.19,.44,trim)
                for floor in range(3 if lod==0 else 1):
                    e.box(side*.455,.219,.12+floor*.12,.04,.008,.03,glow)
            s.prism(.30,.30,.17,.42,.075,.075,6,shadow)
        else:
            # Arcade variant: broad low podium and two stepped roof service fins.
            for x in [-.32,.32]:
                s.box(x,-.45,.115,.06,.06,.20,trim)
            s.box(0,-.45,.218,.74,.075,.028,shadow)
            for x in [-.12,.12]:
                s.box(x,.10,.94,.045,.23,.09,trim)
                e.box(x,-.018,.955,.018,.006,.025,glow)
    facade_details(s,e,district,lod,variant,tiers,PALETTES[district])
    # Retain the established Federal/Kabuki window language; the other six
    # families now use deep framed bays at every LOD.
    if lod<2 and district not in REWORKED:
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
    return [o for o in [s.object(f'{district}_v{variant}_lod{lod}_surface','surface'),e.object(f'{district}_v{variant}_lod{lod}_light','light')] if o]


def beam3(s,a,b,r,color,sides=6):
    from mathutils import Vector
    start,end=Vector(a),Vector(b); direction=(end-start).normalized()
    side=direction.cross(Vector((0,0,1)))
    if side.length<.01: side=direction.cross(Vector((0,1,0)))
    side.normalize(); up=direction.cross(side).normalized()
    vertices=[tuple(center+(side*math.cos(i*math.tau/sides)+up*math.sin(i*math.tau/sides))*r) for center in (start,end) for i in range(sides)]
    faces=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
    s.mesh(vertices,faces,color)

def japanese_roof(s,x,y,z,w,d,rise,lod):
    # Hipped tiled roof with deep overhang, lifted corners and a raised ridge.
    rings=[(.26,.10,z+rise),(0.87,.87,z),(1,1,z+.22)]
    verts=[(x+sx*w*wx/2,y+sy*d*wy/2,zz) for wx,wy,zz in rings for sx,sy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    faces=[(0,1,2,3)]
    for r in range(2):faces.extend([(r*4+i,(r+1)*4+i,(r+1)*4+(i+1)%4,r*4+(i+1)%4) for i in range(4)])
    faces.append((11,10,9,8));s.mesh(verts,faces,'#202e3c')
    # Ridge caps and rafters are geometry, not a copied image texture.
    s.box(x,y,z+rise+.08,w*.29,.22,.18,'#465566')
    for sy in [-1,1]:
        s.box(x,y+sy*d*.5,z+.17,w,.14,.16,'#513b35')
        if lod<2:
            for i in range(12 if lod==0 else 5):
                xx=x+(i/(11 if lod==0 else 4)-.5)*w*.85
                crest=x+(xx-x)*.28
                beam3(s,(xx,y+sy*d*.5,z+.25),(crest,y+sy*d*.05,z+rise+.025),.042,'#35485a',4)
    if lod==0:
        for sx in [-1,1]:
            for sy in [-1,1]:beam3(s,(x+sx*w*.13,y+sy*d*.05,z+rise+.03),(x+sx*w*.5,y+sy*d*.5,z+.26),.07,'#4c5965')

def lantern(s,e,x,y,z,lod,scale=1):
    # A ribbed paper lantern rather than a glowing cube.
    r=.32*scale;h=.76*scale
    e.prism(x,y,z-h*.35,z+h*.35,r*.92,r*.92,10,'#ff764d')
    e.prism(x,y,z-h*.48,z-h*.35,r*.65,r*.92,10,'#d94d35')
    e.prism(x,y,z+h*.35,z+h*.48,r*.92,r*.65,10,'#ed6d43')
    for dz in [-.5,.5]:s.prism(x,y,z+dz*h-.025,z+dz*h+.025,r*.72,r*.72,10,'#291b24')
    if lod==0:
        for i in range(8):
            a=math.tau*i/8;beam3(s,(x+math.cos(a)*r*.94,y+math.sin(a)*r*.94,z-h*.34),(x+math.cos(a)*r*.94,y+math.sin(a)*r*.94,z+h*.34),.014,'#8a3e32',4)
    beam3(s,(x,y,z+h*.5),(x,y,z+h*.5+.26*scale),.018,'#211f28',4)

def pagoda_roof(s,lod):
    rings=[(.10,17.6),(.32,15.4),(.63,12.7),(.88,11.6),(1,12.05)]
    segments=6 if lod==0 else 3 if lod==1 else 1
    def point(f,h,side,u):
        # Curved corners lift independently from the centre of each eave.
        curl=(abs(u)**5)*.72*(f**2)
        if side==0:return (u*16*f,-15*f,h+curl)
        if side==1:return (16*f,u*15*f,h+curl)
        if side==2:return (-u*16*f,15*f,h+curl)
        return (-16*f,-u*15*f,h+curl)
    for side in range(4):
        vertices=[point(f,h,side,-1+2*i/segments) for f,h in rings for i in range(segments+1)]
        faces=[]
        for r in range(len(rings)-1):
            for i in range(segments):
                a=r*(segments+1)+i;b=a+segments+1;faces.append((a,b,b+1,a+1))
        s.mesh(vertices,faces,'#253944')
        # Fascia follows the lifted lip, with a visible timber underside.
        for i in range(segments):
            a=point(1,12.05,side,-1+2*i/segments);b=point(1,12.05,side,-1+2*(i+1)/segments)
            s.mesh([a,b,(b[0],b[1],b[2]-.32),(a[0],a[1],a[2]-.32)],[(0,1,2,3)],'#795746')
        if lod<2:
            for i in range(7 if lod==0 else 3):
                u=-.9+1.8*i/(6 if lod==0 else 2)
                for j in range(1,len(rings)):
                    a=point(*rings[j-1],side,u);b=point(*rings[j],side,u)
                    beam3(s,(a[0],a[1],a[2]+.04),(b[0],b[1],b[2]+.04),.055,'#53676a',4)
    s.box(0,0,17.62,3.2,3,.22,'#6f7975')

def make_sky_landmark(kind,lod):
    s=MeshBuilder();e=MeshBuilder()
    if kind=='pagoda-tier':
        # Reusable complete timber storey; successive tiers are instanced at 88%.
        s.box(0,0,-.15,26,24,.3,'#766b59')
        s.box(0,0,5.4,19,17,10.8,'#352d30')
        for side in [-1,1]:
            e.box(0,side*8.53,5.1,14,.05,5.8,'#e9bb7b')
            e.box(side*9.53,0,5.1,.05,12,5.8,'#d9ba8e')
            s.box(0,side*8.58,2.2,19,.16,.3,'#9e4f38')
            s.box(0,side*8.58,8.1,19,.16,.36,'#9e4f38')
            if lod<2:
                for i in range(9 if lod==0 else 5):
                    x=-7+14*i/(8 if lod==0 else 4)
                    s.box(x,side*8.6,5.1,.12,.14,6,'#382d28')
                for z in [3.2,5.1,7]:s.box(0,side*8.63,z,14,.13,.10,'#493c31')
            for x in [-11.5,11.5]:
                s.prism(x,side*10.5,0,11.5,.24,.20,6,'#8f3d2e')
                s.box(x,side*10.5,.2,.72,.72,.4,'#696e66')
                if lod<2:
                    s.box(x,side*10.5,10.4,2.2,.65,.42,'#ba8b59')
                    s.box(x,side*10.5,10.9,3.3,.8,.38,'#684231')
            s.prism(side*11.5,0,0,11.5,.24,.20,6,'#8f3d2e')
            s.box(0,side*10.5,11.25,25,.65,.5,'#ae5039')
            s.box(side*11.5,0,11.25,.65,23,.5,'#ae5039')
            # Front centre remains open on every tier, useful as a real gallery.
            for edge in [-1,1]:s.box(edge*8,side*11.85,1.05,9.7,.13,.16,'#ad7251')
            s.box(side*12.85,0,1.05,.13,23.8,.16,'#ad7251')
            if lod<2:
                for x in [-12,-9,-6,6,9,12]:s.box(x,side*11.85,.55,.12,.12,1.1,'#834431')
                for y in [-9,-4,0,4,9]:s.box(side*12.85,y,.55,.12,.12,1.1,'#834431')
            # Thin ceramic conduits sit below the timber beams, not across roof faces.
            e.box(0,side*10.54,10.7,21,.06,.085,'#83d8da')
        pagoda_roof(s,lod)
    else:
        # Ringed finial: a mast, nine tapering discs and a warm beacon tip.
        s.prism(0,0,0,16,.32,.08,8,'#887044')
        s.prism(0,0,0,1.3,1.9,.65,8,'#b49357')
        for i in range(9):
            z=2+i*1.0;r=1.35-i*.075
            s.prism(0,0,z,z+.18,r,r,12 if lod<2 else 6,'#b8975d')
            if lod<2:s.prism(0,0,z+.18,z+.31,r*.96,r*.46,12 if lod==0 else 6,'#665c48')
        e.prism(0,0,14.2,15.4,.19,.08,8,'#ffe0a0')
    return [o for o in [s.object(f'kabuki_{kind}_lod{lod}_surface','surface'),e.object(f'kabuki_{kind}_lod{lod}_light','light')] if o]


def make_landmark(kind,lod):
    if kind in ['pagoda-tier','pagoda-spire']:return make_sky_landmark(kind,lod)
    s=MeshBuilder();e=MeshBuilder()
    if kind=='pavilion':
        # Real dimensions: 12×11m roof over an 8×7m open timber hall.
        # World-facing steps are Blender negative Y => glTF positive Z.
        s.box(0,0,.85,8.8,7.8,1.7,'#4b5259')
        s.box(0,0,1.74,9.1,8.1,.08,'#8c8171')
        for i in range(10):
            top=(i+1)*.17
            s.box(0,-6.95+i*.31,top/2,4.2,.32,top,'#68717a')
        for x in [-3.6,3.6]:
            for y in [-3.2,0,3.2]:
                s.box(x,y,3.55,.30,.30,3.6,'#752d2b')
                s.box(x,y,1.9,.48,.48,.24,'#a59b83')
        for y in [-3.2,3.2]:
            s.box(0,y,5.2,7.8,.38,.32,'#a64537')
            s.box(0,y,4.78,7.8,.22,.12,'#dbb77e')
        # Back wall and shoji screens leave the front porch genuinely open.
        s.box(0,3.35,3.3,7.2,.18,3.0,'#382c30')
        e.box(0,3.22,3.2,3.7,.055,2.4,'#e9b986')
        for x in [-1.8,-.9,0,.9,1.8]:s.box(x,3.175,3.2,.055,.055,2.45,'#4b2b26')
        for z in [2.4,3.2,4]:s.box(0,3.175,z,3.7,.055,.05,'#4b2b26')
        japanese_roof(s,0,0,5.3,12,11,2.6,lod)
        if lod<2:
            japanese_roof(s,0,0,7.25,4.5,3.6,.7,lod)
            for x in [-3,3]:lantern(s,e,x,-3.5,4.55,lod,1.2)
            # Carved brackets, railings and prayer-rope-like decorative cord.
            for x in [-3.6,3.6]:
                s.box(x,-1.5,2.45,.11,3.0,.11,'#a54837')
                for y in [-2.8,-1.5,-.2]:s.box(x,y,2.1,.1,.1,.8,'#9e4938')
            beam3(s,(-2.8,-3.36,4.5),(2.8,-3.36,4.5),.035,'#c7aa7c')
            if lod==0:
                for x in [-1.8,-.6,.6,1.8]:s.box(x,-3.36,4.23,.10,.025,.30,'#eee2bd')
    elif kind=='machiya':
        # A timber shop-house, tall enough for a walkable door, with a lit recessed counter.
        s.box(0,0,2.6,7.7,6.8,5.2,'#383444')
        for x in [-3.65,0,3.65]:s.box(x,-3.5,2.5,.22,.22,5.0,'#723e32')
        for z in [.25,2.9,5.1]:s.box(0,-3.5,z,7.7,.24,.20,'#9b674c')
        e.box(0,-3.43,1.8,5.9,.08,1.65,'#f4bd7c')
        for x in [-2.7,-1.8,-.9,0,.9,1.8,2.7]:s.box(x,-3.5,1.8,.065,.1,1.8,'#3a2e2e')
        s.box(0,-3.65,1.0,6.0,.65,.18,'#76614e')
        for x in [-2.2,2.2]:
            e.box(x,-3.46,4.0,1.8,.07,1.3,'#799cc7')
            if lod<2:
                for xx in [-.6,0,.6]:s.box(x+xx,-3.55,4,.04,.06,1.4,'#2b2e35')
        japanese_roof(s,0,0,5.25,9.5,8.0,1.8,lod)
        japanese_roof(s,0,-3.0,3.0,9.0,2.6,.55,lod)
        if lod<2:
            for x in [-3.7,3.7]:lantern(s,e,x,-4.0,2.4,lod,.8)
            s.box(3.5,-3.8,4.35,.45,.15,1.3,'#2d2634')
            e.box(3.5,-3.9,4.35,.30,.04,1.1,'#6fd9ff')
            if lod==0:
                for x in [-2,0,2]:s.box(x,-4.0,.35,.7,.65,.7,'#8a6c4a')
    else:
        # Lantern gate: two beams and free passage under a deep Japanese roof.
        for x in [-4.1,4.1]:
            s.box(x,0,2.4,.40,.44,4.8,'#9b3e32')
            s.box(x,0,.25,.72,.72,.5,'#545b62')
        s.box(0,0,4.5,9,.44,.32,'#b94e3a')
        s.box(0,0,3.8,8.8,.24,.20,'#a44236')
        japanese_roof(s,0,0,4.7,10.4,3.2,1.0,lod)
        for x in [-3,0,3]:lantern(s,e,x,-.35,3.7,lod,.9)
    return [o for o in [s.object(f'kabuki_{kind}_lod{lod}_surface','surface'),e.object(f'kabuki_{kind}_lod{lod}_light','light')] if o]

allprofiles={district:[variant_profile(district,v) for v in range(3)] for district in PALETTES}
manifest={'schemaVersion':3,'generator':'Blender '+bpy.app.version_string,'license':'Original project assets; no third-party models','coordinates':'Buildings: glTF Y-up, normalized footprint and Y0..1. Landmarks and trees: glTF Y-up in metres.','assets':[],'collisionProfiles':allprofiles}
for old in (OUT/'models').glob('*.glb'):old.unlink()

def export(objects,filename,metadata,gallery_position=None):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/filename),export_format='GLB',use_selection=True,export_apply=True,export_yup=True,export_texcoords=False,export_normals=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
    triangles=0
    for obj in objects:obj.data.calc_loop_triangles();triangles+=len(obj.data.loop_triangles)
    points=[v.co for o in objects for v in o.data.vertices]
    bounds={'min':[round(min(p.x for p in points),6),round(min(p.z for p in points),6),round(-max(p.y for p in points),6)],'max':[round(max(p.x for p in points),6),round(max(p.z for p in points),6),round(-min(p.y for p in points),6)]}
    data=(OUT/filename).read_bytes();manifest['assets'].append({**metadata,'file':filename,'triangles':triangles,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'bounds':bounds})
    if gallery_position:
        for obj in objects:obj.location=gallery_position;obj.scale=(20,20,75) if metadata['kind']=='building' else (1,1,1)
    else:
        for obj in objects:bpy.data.objects.remove(obj,do_unlink=True)

for index,district in enumerate(PALETTES):
    for variant in range(3):
        for lod in range(3):
            identifier=f'{district}-v{variant}-lod{lod}'
            export(make(district,lod,variant),f'models/{identifier}.glb',{'id':identifier,'district':district,'variant':variant,'lod':lod,'kind':'building'},(index%4*80+variant*24,index//4*50,0) if lod==0 else None)
for index,kind in enumerate(['pavilion','machiya','gate','pagoda-tier','pagoda-spire']):
    for lod in range(3):
        identifier=f'kabuki-{kind}-lod{lod}'
        export(make_landmark(kind,lod),f'models/{identifier}.glb',{'id':identifier,'district':'kabuki','variant':kind,'lod':lod,'kind':'landmark'},(index*25,-40,0) if lod==0 else None)
for index,kind in enumerate(TREE_KINDS):
    for lod in range(3):
        identifier=f'tree-{kind}-lod{lod}'
        export(make_tree(kind,lod,MeshBuilder),f'models/{identifier}.glb',{'id':identifier,'species':kind,'variant':kind,'lod':lod,'kind':'tree'},(index*9,-65,0) if lod==0 else None)
# Editable assembled skyline examples share the exact exported module meshes.
for index,(levels,scale) in enumerate([(7,2.7),(5,2),(5,2.15)]):
    y=0
    for level in range(levels):
        size=scale*.88**level
        for part in ['surface','light']:
            source=bpy.data.objects.get('kabuki_pagoda-tier_lod0_'+part)
            copy=source.copy();copy.data=source.data;bpy.context.collection.objects.link(copy)
            copy.name=f'Sky temple {index+1} / tier {level+1} / {part}'
            copy.location=(360+index*120,0,y);copy.scale=(size,size,size)
        last_y=y;last_scale=size;y+=14.8*size
    for part in ['surface','light']:
        source=bpy.data.objects.get('kabuki_pagoda-spire_lod0_'+part)
        copy=source.copy();copy.data=source.data;bpy.context.collection.objects.link(copy)
        copy.location=(360+index*120,0,last_y+17.6*last_scale);copy.scale=(last_scale,)*3
for i,district in enumerate(PALETTES):
    font=bpy.data.curves.new('District label','FONT');font.body=NAMES[district]+' / three families';font.size=1.5
    label=bpy.data.objects.new('Label '+district,font);bpy.context.collection.objects.link(label);label.location=(i%4*80-10,i//4*50-17,.05)
bpy.context.scene.world=bpy.data.worlds.new('VEILRUN studio');bpy.context.scene.world.color=(.1,.12,.15)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'source/veilrun-district-kit.blend'),compress=True)
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
(ROOT/'neon-district-app/src/architecture-profiles.mjs').write_text('// Generated with the Blender architecture source; do not hand-edit.\nexport const COLLISION_PROFILES = '+json.dumps(allprofiles,indent=2)+';\n')
print(json.dumps({'blender':bpy.app.version_string,'assets':len(manifest['assets']),'totalGLBBytes':sum(a['bytes'] for a in manifest['assets']),'maxTriangles':max(a['triangles'] for a in manifest['assets'])}))
