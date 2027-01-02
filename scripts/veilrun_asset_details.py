"""Original facade and botanical meshes used by the Blender export script.
All coordinates here are Blender Z-up. No external models or textures.
"""
import math
from mathutils import Vector

REWORKED = ('lower','neon','glass','central','signal','residential')
TREE_KINDS = ('locust','fan-palm','cloud-pine','bonsai','cypress','birch','ginkgo','poplar','cherry')


def facade_details(s,e,district,lod,variant,tiers,palette):
    body,trim,glow,shadow=palette
    if district not in REWORKED:return
    # Local U is along a facade, V is outward from the tower; Z is vertical.
    def box(face,u,v,z,w,d,h,color):
        if face==0:s.box(u,-v,z,w,d,h,color)
        elif face==1:s.box(-u,v,z,w,d,h,color)
        elif face==2:s.box(v,u,z,d,w,h,color)
        else:s.box(-v,-u,z,d,w,h,color)
    def panel(face,u,v,z,w,h,color,builder=s):
        def p(uu,zz):
            if face==0:return (uu,-v,zz)
            if face==1:return (-uu,v,zz)
            if face==2:return (v,uu,zz)
            return (-v,-uu,zz)
        builder.mesh([p(u-w/2,z-h/2),p(u+w/2,z-h/2),p(u+w/2,z+h/2),p(u-w/2,z+h/2)],[(0,1,2,3)],color)
    def light(face,u,v,z,w,d,h,color):
        panel(face,u,v,z,w,h,color,e)
    dark='#12232c' if district!='lower' else '#292b2a'
    frame='#96a3a3' if district=='glass' else trim
    # A bay reads as a recess: opaque dark glass, substantial jambs, deep sill,
    # mullions and a selectively lit interior. Mid LOD retains this depth.
    for tier,(bottom,top,w,d,ox,oy) in enumerate(tiers):
        rows=max(1,round((top-bottom)*(10 if lod==0 else 5 if lod==1 else 2)))
        cols=3 if lod==0 else 2 if lod==1 else 1
        for face in range(4):
            for row in range(rows):
                z=bottom+(row+.6)*(top-bottom)/rows
                if z<.13:continue
                if district=='neon' and face<2 and .26<z<.78:continue
                taper=1-.16*(z-bottom)/(top-bottom) if district=='glass' else 1
                span=(w if face<2 else d)*taper
                depth=(d if face<2 else w)*taper/2
                shift=(ox if face==0 else -ox if face==1 else oy if face==2 else -oy)
                depth+=(-oy if face==0 else oy if face==1 else ox if face==2 else -ox)
                for col in range(cols):
                    bay_span=span*(.82 if district=='glass' else 1)
                    u=((col+.5)/cols-.5)*bay_span*.78+shift
                    bw=bay_span/cols*(.51 if district=='lower' else .64)
                    bh=min(.045 if district=='lower' else .058,(top-bottom)/rows*.65)
                    # Fit frames inside the collision hull; the wall skin is inset.
                    box(face,u,depth-.008,z,bw+.018,.016,bh+.012,frame)
                    panel(face,u,depth+.004,z,bw,bh,dark)
                    if lod<2:
                        box(face,u,depth+.005,z-bh/2,bw+.028,.018,.006,trim)
                        panel(face,u,depth+.016,z,.006,bh,trim)
                        if (row+col+variant)%3!=0:
                            light(face,u-bw*.23,depth+.012,z,bw*.38,.002,bh*.69,'#ffe0a7' if district in ('lower','residential') else '#9fbfc7')
                        if lod==0 and (row+col+variant)%4==0:
                            panel(face,u,depth+.02,z+bh*.12,bw,.006,trim)
        if lod==2:continue
        if district=='lower':
            # Fire escape landings and switchback steel steps on the side walls.
            for face in [2,3]:
                for level in range(2 if lod==1 else 4):
                    z=bottom+(level+1)*(top-bottom)/5
                    if z<.14:continue
                    v=w/2+abs(ox)-.01;u=.13*(1 if variant%2 else -1)
                    box(face,u,v,z,.23,.027,.007,'#70675a')
                    for rail in [-.105,.105]:box(face,u+rail,v,z+.022,.008,.015,.044,trim)
                    box(face,u,v+.006,z+.041,.23,.008,.005,trim)
                    if lod==0:
                        for step in range(6):box(face,u-.08+step*.028,v,z-.04+step*.007,.035,.024,.003,'#8a8273')
            if tier==0:
                for face in [0,1]:
                    for col in range(3):
                        u=(col-1)*.28
                        box(face,u,.496,.07,.24,.012,.10,'#353b3e')
                        box(face,u,.502,.126,.27,.025,.012,['#aa6951','#818a65','#647d83'][(col+variant)%3])
                        if lod==0:
                            for slat in range(5):box(face,u,.505,.03+slat*.016,.22,.004,.003,trim)
        elif district=='neon':
            # Media cassettes remain unobstructed; structural frames and access
            # gantries define the side elevations and the advertising crown.
            for face in [2,3]:
                for u in [-d*.38,d*.38]:
                    box(face,u,w/2-.006,(bottom+top)/2,.032,.026,top-bottom,trim)
                    light(face,u+.009,w/2+.008,(bottom+top)/2,.006,.003,(top-bottom)*.88,glow)
                for z in [bottom+.025,top-.025]:box(face,0,w/2+.006,z,d*.8,.026,.014,trim)
            if tier==0:
                for face in [0,1]:
                    box(face,0,.49,.134,.92,.025,.032,'#8994a2')
                    for u in [-.36,-.12,.12,.36]:box(face,u,.493,.066,.028,.026,.12,trim)
        elif district=='glass':
            for face in range(4):
                span=w if face<2 else d;depth=(d if face<2 else w)*.43
                shift=ox if face<2 else oy
                for floor in range(2 if lod==1 else 4):
                    z=bottom+(floor+.8)*(top-bottom)/(2 if lod==1 else 4)
                    taper=1-.16*(z-bottom)/(top-bottom)
                    v=(d if face<2 else w)*taper/2
                    for fin in range(2 if lod==0 else 1):box(face,shift,v+.006,z+fin*.009,span*taper*.72,.028,.003,'#a9c3c7')
            if tier==0:
                for face in [0,1]:
                    for u in [-.34,-.17,0,.17,.34]:box(face,u,.49,.07,.013,.026,.13,trim)
        elif district=='central':
            if tier==0:
                # Pilastered arcade with actual faceted archivolts and keystones.
                for face in range(4):
                    for bay in [-.30,0,.30]:
                        panel(face,bay,.493,.065,.19,.115,dark)
                        for side in [-1,1]:box(face,bay+side*.112,.49,.055,.036,.025,.11,trim)
                        segments=8 if lod==0 else 4
                        for i in range(segments):
                            a=(i+.5)*math.pi/segments
                            box(face,bay+math.cos(a)*.112,.49,.105+math.sin(a)*.05,.04,.026,.022,trim)
                        box(face,bay,.495,.163,.042,.032,.034,'#ecddbc')
            else:
                for face in range(4):
                    span=w if face<2 else d;depth=(d if face<2 else w)/2
                    for col in [-.33,0,.33]:box(face,col*span,depth-.006,(top+bottom)/2,.025,.025,top-bottom,trim)
                    box(face,0,depth,top-.02,span,.025,.018,trim)
        elif district=='signal':
            # Seamed metal bays, vertical service conduits and louvered machinery.
            for face in [2,3]:
                for u in [-.24,.24]:
                    box(face,u,w/2-.005,(bottom+top)/2,.028,.032,top-bottom,'#aa7959')
                    for band in range(2 if lod else 4):box(face,u,w/2+.012,bottom+(band+.5)*(top-bottom)/(2 if lod else 4),.045,.012,.008,trim)
            if tier==0:
                for face in [0,1]:
                    box(face,0,.49,.08,.72,.018,.105,'#434c54')
                    for slat in range(4 if lod==1 else 8):box(face,0,.504,.038+slat*.01,.68,.009,.003,trim)
        else:
            # Bay frames, inset loggia rails and planted balcony troughs.
            for face in [0,1]:
                span=w;depth=d/2
                levels=1 if tier==0 else 2 if lod==1 else 3
                for level in range(levels):
                    z=bottom+(level+.75)*(top-bottom)/levels
                    for col in [-.25,.25]:
                        u=col*span
                        box(face,u,depth-.006,z,span*.32,.03,.009,trim)
                        box(face,u,depth+.006,z+.019,span*.3,.008,.025,'#556e67')
                        box(face,u,depth+.008,z+.035,span*.33,.011,.005,trim)
                        if lod==0:
                            for plant in [-.06,.06]:box(face,u+plant,depth+.001,z+.044,.045,.017,.015,['#536e4d','#74925a','#b3ac65'][(level+variant)%3])
    # Utility detailing stays below the crown cap and inside its collision hull.
    if lod<2 and district in ('lower','signal','glass'):
        bottom,top,w,d,ox,oy=tiers[-1]
        for face in [0,1]:
            v=d/2-.006+(oy if face else -oy)
            box(face,ox,v,.95,w*.78,.02,.065,'#34444b')
            for slat in range(3 if lod==1 else 6):box(face,ox,v+.013,.925+slat*.009,w*.7,.008,.003,trim)


def branch(s,a,b,r0,r1,color,sides=6):
    a,b=Vector(a),Vector(b);axis=(b-a).normalized();side=axis.cross(Vector((0,0,1)))
    if side.length<.01:side=axis.cross(Vector((0,1,0)))
    side.normalize();up=axis.cross(side).normalized()
    verts=[tuple(p+(side*math.cos(i*math.tau/sides)+up*math.sin(i*math.tau/sides))*r) for p,r in [(a,r0),(b,r1)] for i in range(sides)]
    s.mesh(verts,[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)],color)


def pad(s,x,y,z,rx,ry,rz,color,lod,seed=0):
    # Lobed overlapping leaf pads, not spheres. Uneven margins and folded leaf
    # fans provide a botanical silhouette without transparency or alpha sorting.
    n=10 if lod==0 else 7 if lod==1 else 5
    rim=[(x+math.cos(i*math.tau/n)*rx*(1+.13*math.sin(i*3.7+seed)),y+math.sin(i*math.tau/n)*ry,z+.08*math.cos(i*2.1+seed)) for i in range(n)]
    s.mesh(rim+[(x-.15*rx,y,z+rz),(x,y,z-rz*.35)],[(i,(i+1)%n,n) for i in range(n)]+[((i+1)%n,i,n+1) for i in range(n)],color)
    if lod==0:
        for j in range(5):
            a=j*2.4+seed;px=x+math.cos(a)*rx*.62;py=y+math.sin(a)*ry*.62
            leaf=[(px,py,z+rz*.5),(px+.28,py-.12,z+rz*.65),(px+.5,py,z+rz*.43),(px+.28,py+.15,z+rz*.6)]
            s.mesh(leaf,[(0,1,2),(0,2,3)],color)


def make_tree(kind,lod,MeshBuilder):
    s=MeshBuilder();bark='#65523f';colors=['#42634d','#61774e','#8c995e'];sides=7 if lod==0 else 5 if lod==1 else 4
    if kind in ('cloud-pine','bonsai'):
        miniature=kind=='bonsai';scale=.29 if miniature else 1
        # Root flare, alternating bends and exposed taper give trained pines a
        # readable age and direction. Bonsai includes its shallow ceramic tray.
        base=.30 if miniature else 0
        if miniature:
            s.box(0,0,.12,1.65,1.05,.24,'#6f6251');s.box(0,0,.25,1.5,.91,.06,'#3c4236')
            for x in [-.55,.55]:s.box(x,0,.025,.18,.65,.05,'#383e43')
        knots=[(0,0,0),(.22,-.04,1.2),(-.24,.08,2.7),(.42,.03,4.0),(.12,0,5.7)]
        def p(v):return (v[0]*scale,v[1]*scale,base+v[2]*scale)
        for i in range(len(knots)-1):branch(s,p(knots[i]),p(knots[i+1]),(.33-i*.065)*scale,(.27-i*.06)*scale,bark,sides)
        for i in range(5 if lod==0 else 3):
            a=i*math.tau/5;branch(s,p((math.cos(a)*.68,math.sin(a)*.53,.06)),p(knots[1]),.14*scale,.08*scale,bark,sides)
        limbs=[(-1.45,-.1,2.65),(1.6,.15,3.9),(-.95,.7,4.75),(.35,-.65,5.65)]
        for i,(x,y,z) in enumerate(limbs):
            branch(s,p(knots[min(i+1,3)]),p((x,y,z)),.13*scale,.04*scale,bark,sides)
            for j in range(3 if lod==0 else 2 if lod==1 else 1):
                xx=x+(j-1)*.48;yy=y+math.sin(j*2+i)*.48
                pad(s,*p((xx,yy,z+.18)),(1.05 if i<2 else .8)*scale,.78*scale,.30*scale,['#284d40','#3d6850','#577c58'][(i+j)%3],lod,i+j)
    elif kind=='fan-palm':
        for i in range(4):branch(s,(.05*i,0,i*1.45),(.05*(i+1),0,(i+1)*1.45),.27-i*.035,.24-i*.035,'#8a8170',sides)
        if lod<2:
            for i in range(12):s.prism(i*.017,0,i*.46,i*.46+.07,.27-i*.01,.28-i*.01,sides,'#b3a58a')
        for i in range(9 if lod==0 else 7 if lod==1 else 5):
            a=i*math.tau/(9 if lod==0 else 7 if lod==1 else 5)
            tip=(math.cos(a)*2.3,math.sin(a)*2.3,5.7+(i%3)*.35);hub=(.2,0,5.8)
            branch(s,hub,tip,.055,.015,'#638269',sides)
            n=5 if lod==0 else 3
            verts=[hub]+[(math.cos(a+(j/n-.5)*.85)*2.8,math.sin(a+(j/n-.5)*.85)*2.8,5.45+.65*math.sin(j*math.pi/n)) for j in range(n+1)]
            s.mesh(verts,[(0,j+1,j+2) for j in range(n)],['#365e4b','#69816b','#4d7562'][i%3])
    elif kind=='cypress':
        branch(s,(0,0,0),(.08,0,7.2),.32,.04,bark,sides)
        for i in range(7 if lod==0 else 5 if lod==1 else 3):
            z=1.4+i*(.8 if lod==0 else 1.05 if lod==1 else 1.8);r=max(.3,1.25-(z-2)*.18)
            pad(s,.08*math.sin(i),0,z,r,r*.8,.9,['#25483e','#426251','#587461'][i%3],lod,i)
    else:
        if kind=='birch':bark='#c7c7b3';colors=['#769a70','#a6af75','#d0c38b']
        if kind=='ginkgo':colors=['#a5ad5b','#c4bb6f','#7c975d']
        if kind=='poplar':colors=['#566a54','#819279','#647c68']
        if kind=='cherry':colors=['#b98a91','#dec2b4','#89a17a']
        crowns=7 if lod==0 else 5 if lod==1 else 3
        branch(s,(0,0,0),(.12,.04,3.2),.32,.19,bark,sides)
        for i in range(crowns):
            a=i*2.4;radius=(1.2 if kind=='poplar' else 2.0 if kind=='cherry' else 1.6)*(1-.04*i)
            z=(3.6+i*3.3/(crowns-1)) if kind=='poplar' else (3.5+(i%3)*.65 if kind=='cherry' else 3.9+(i%3)*.7)
            tip=(math.cos(a)*radius,math.sin(a)*radius,z)
            mid=(tip[0]*.4,tip[1]*.4,2.7+i*.14)
            branch(s,(.12,.04,2.2),mid,.17,.095,bark,sides);branch(s,mid,tip,.095,.035,bark,sides)
            if kind=='birch' and lod<2 and i==0:
                for mark in range(3):s.box(.12,.025,1+mark*.58,.42,.13,.045,'#525c57')
            pad(s,*tip,1.05 if kind=='poplar' else 1.4,.85 if kind=='locust' else 1.12,.42 if kind=='locust' else .68,colors[i%3],lod,i)
            if lod==0:
                twig=(tip[0]+.7*math.cos(a+.6),tip[1]+.7*math.sin(a+.6),z+.38)
                branch(s,tip,twig,.045,.015,bark,5)
                pad(s,*twig,.68,.53,.22,colors[(i+1)%3],lod,i+3)
    return [s.object('tree_'+kind+'_lod'+str(lod),'plant')]
