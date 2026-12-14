"""Rebuild Viridia with Blender in background mode from the repository root."""
import bpy, bmesh, os
from pathlib import Path
from math import pi, sin, cos, radians
from mathutils import Vector as V
from functools import lru_cache

root = Path(__file__).resolve().parents[1]
studio = root / 'build/boss-studio'
public = root / 'public/art/bosses'
public.mkdir(parents=True, exist_ok=True)
(studio/'temp').mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 0, 60
bpy.context.preferences.filepaths.save_version = 0

# Design coordinates, in meters: X right, Y up, Z nose.
X,Y,Z = V((1,0,0)),V((0,1,0)),V((0,0,1))
def world(p):
    return p[0], -p[2], p[1]
verts, faces, colors, slots, groups, bones = [], [], [], [], {}, {}
dark, pine, jade, leaf, sun = 0x15291a, 0x284d22, 0x437723, 0x76ac28, 0xafdf38
belly, brass, gold, cream, bone = 0xc8b84f, 0x98632b, 0xf8ba44, 0xffe998, 0xfff6cc
mouth, poison, black, horn = 0x291526, 0xbaff09, 0x0b120c, 0x574f38
@lru_cache(None)
def linear(c):
    return tuple(((c>>i & 255)/255)**2.2 for i in (16,8,0)) + (1,)
def joint(name,point,parent='Spine'):
    bones[name]=(world(point),parent)
    return name
def vertex(p,c,b):
    i=len(verts)
    verts.append(world(p))
    colors.append(linear(c))
    for name,w in ([(b,1)] if isinstance(b,str) else b):
        if w>0: groups.setdefault((name,round(w,4)),[]).append(i)
    return i
def poly(indices,slot=0):
    faces.append(indices)
    slots.append(slot)
def basis(t,ref):
    if abs(t.dot(ref))>.97: ref=Z if abs(t.z)<.9 else Y
    a=(ref-t*t.dot(ref)).normalized()
    return a,t.cross(a)
def sweep(path, radii, c, b, count=10, ref=X, mat=0):
    points=list(map(V,path))
    rows=[]
    for j,p in enumerate(points):
        direction=(points[min(len(points)-1,j+1)]-points[max(0,j-1)]).normalized()
        u,v=basis(direction,ref)
        ref=u
        r=radii[j]
        w,h=r if isinstance(r,tuple) else (r,r)
        row=[]
        for k in range(count):
            a=k*2*pi/count
            pigment=c[j] if isinstance(c,list) else c
            row.append(vertex(p+u*(w*cos(a))+v*(h*sin(a)),pigment,b[j] if isinstance(b,list) else b))
        if rows:
            prev=rows[-1]
            for i in range(count):poly([prev[i-1],prev[i],row[i],row[i-1]],mat)
        rows.append(row)
    poly(rows[0][::-1],mat)
    poly(rows[-1],mat)
def oval(p,size,c,b,axis=Z,n=10,m=6,mat=0):
    p=V(p)
    d=V(axis).normalized()
    w,h,l=size
    angles=[pi*(i+.16)/(m+.32) for i in range(m+1)]
    sweep([p-d*(l*cos(a)) for a in angles],[(w*sin(a),h*sin(a)) for a in angles],c,b,n,mat=mat)
def thorn(a,mid,tip,r,c,b,mat=0):
    a,mid,tip=map(V,(a,mid,tip))
    sweep([a,a.lerp(mid,.4),mid,mid.lerp(tip,.48),tip],[r*.84,r,r*.65,r*.36,.001],c,b,8,mat=mat)
def shield(p,n,d,w,l,h,c,b,mat=0):
    # Keeled imbricate scale with a beveled lip and pointed distal edge.
    p,n,d=map(V,(p,n,d))
    n.normalize()
    u=d.cross(n).normalized()
    v=n.cross(u)
    rim=[(-.66,-.66),(0,-.87),(.66,-.66),(1,-.06),(.79,.48),(0,1.19),(-.79,.48),(-1,-.06)]
    ring=[vertex(p+u*(x*w)+v*(y*l)+n*(h*(.16+.23*y)),c,b) for x,y in rim]
    crest=vertex(p+n*h+v*(l*.09),c,b)
    base=vertex(p-n*(h*.82),c,b)
    for i in range(8):
        poly([ring[i-1],ring[i],crest],mat)
        poly([ring[i],ring[i-1],base],mat)
def smooth(points,sub):
    pts=list(map(V,points))
    out=[]
    for i in range(len(pts)-1):
        a,b,c,d=pts[max(0,i-1)],pts[i],pts[i+1],pts[min(i+2,len(pts)-1)]
        for k in range(sub):
            t=k/sub
            out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return out+[pts[-1]]
def bind(names,t):
    f=min(len(names)-1,max(0,t*(len(names)-1)))
    i=int(f)
    if i==len(names)-1:return names[i]
    return ((names[i],1-f+i),(names[i+1],f-i))

spine=joint('Spine',(0,.55,0),None)
# Tapered barrel, pelvic hump, thoracic arch, and paired shoulder mantles.
body=[(-.91,.46,.09,.12),(-.78,.49,.34,.282),(-.59,.523,.438,.369),(-.35,.53,.461,.375),(-.09,.56,.446,.357),(.166,.58,.504,.408),(.394,.60,.513,.426),(.56,.612,.437,.376),(.69,.629,.281,.273),(.738,.633,.036,.037)]
sweep([(0,y,z) for z,y,w,h in body],[(w,h) for z,y,w,h in body],pine,spine,20)
for i,(z,y,w,h) in enumerate(body[1:-1]):
    for j in range(-4,5):
        a=j*.416+(.064 if i%2 else 0)
        n=V((sin(a),cos(a),0))
        p=V((w*n.x,y+h*n.y,z))
        shield(p,n,-Z,.113,.148,.065,[jade,leaf,jade,pine][(j+i)%4],spine)
    if z<.3:
        thorn((0,y+h-.05,z),(0,y+h+.125,z-.066),(0,y+h+.18,z-.192),.085,[pine,jade,leaf,belly,gold],spine)

# Breastplate of overlapping ventral scutes and jeweled keystone.
for j in range(6):
    y=.304+.084*j
    for k in (-1,0,1):
        x=k*.156
        p=V((x,y,.749-.957*(y-.612)**2-.506*x*x))
        n=V((x,1.74*(y-.612),1)).normalized()
        shield(p,n,-Y,.14 if not k else .121,.103,.049,belly if not k else jade,spine)
        if j==4 and k==0:
            shield(p+Z*.067,Z,-Y,.124,.143,.048,gold,spine,1)
            shield(p+Z*.103,Z,-Y,.076,.105,.032,poison,spine,2)
# Tail carried in a low lateral S. Weights travel continuously along its centerline.
tail=smooth([(0,.496,-.62),(-.09,.353,-.93),(-.17,.282,-1.232),(-.115,.218,-1.491),(.184,.262,-1.75),(.458,.568,-1.943),(.528,.867,-2.175),(.377,.939,-2.41)],4)
tb=[spine]
for j in range(1,7):
    tb.append(joint('Caudal.%02d'%j,tail[4*j],tb[-1]))
weights=[bind(tb,(i-1)/24) for i in range(len(tail))]
tr=[.286*(1-i/(len(tail)-1))**1.34+.026 for i in range(len(tail))]
sweep(tail,tr,jade,weights,14)
for i in range(2,len(tail)-1):
    p=tail[i]; t=(tail[i+1]-tail[i-1]).normalized()
    r=tr[i]; b=weights[i]
    normal=(Y-t*t.y).normalized()
    for s in (-1,0,1):
        n=normal*cos(s*.96)+t.cross(normal)*sin(s*.96)
        shield(p+n*(r*.92),n,t,r*.66,.083,.023+r*.19,leaf if s else pine,b)
    if i%2==0:
        thorn(p+normal*r*.84,p+normal*(r+.58*r)+t*.046,p+normal*(1.86*r+.032)+t*.134,.02+r*.23,[pine,jade,leaf,gold,cream],b)
thorn(tail[-2],tail[-1]+Y*.05,tail[-1]-X*.092-Y*.063-Z*.137,.044,[brass,gold,cream,cream,bone],tb[-1],1)

# Four crouching legs, raised elbows, clawed spreading toes and chased gold cuffs.
for s in (-1,1):
    for front in (-1,1):
        label=('R' if s>0 else 'L')+('Fore' if front>0 else 'Hind')
        hip=V((s*.34,.578,front*.441))
        knee=V((s*.554,.362,front*.287))
        ankle=V((s*.556,.124,front*.541))
        upper=joint(label+'.Upper',hip)
        shin=joint(label+'.Lower',knee,upper)
        foot=joint(label+'.Foot',ankle,shin)
        oval(hip+V((s*.042,.015,0)),(.232,.244,.33),jade,upper,knee-hip,14,9)
        sweep([hip,(hip+knee)/2,knee,(knee+ankle)/2,ankle],[.212,.195,.152,.116,.096],pine,[upper,upper,((upper,.5),(shin,.5)),shin,shin],14)
        oval(knee,(.157,.142,.186),jade,shin,ankle-knee,12)
        for i in range(4):
            p=hip.lerp(knee,i*.231)
            for j in (-1,0,1):
                n=V((s*.77,.52-i*.102,j*.61)).normalized()
                shield(p+n*(.207-i*.012),n,knee-hip,.082,.115,.057,[leaf,jade,belly,jade][(i+j)%4],upper)
        for i in range(3):
            for j in range(-2,3):
                angle=.453*j+.125*i
                n=V((s*.76*cos(angle),.82-i*.31,sin(angle))).normalized()
                shield(hip+V((s*.043,.016,0))+n*.237,n,-Y+X*(s*.29),.077,.104,.039,[jade,leaf,jade,pine][(i+j)%4],upper)
        thorn(knee-X*(s*.04),knee+X*(s*.136)-Z*.134,knee+X*(s*.181)-Z*.255,.074,[jade,pine,horn,gold,bone],shin)
        d=(ankle-knee).normalized()
        c=ankle.lerp(knee,.27)
        sweep([c+d*f for f in (-.045,-.034,-.021,.019,.031,.041)],[.132,.141,.129,.126,.134,.123],[gold,cream,brass,brass,gold,cream],shin,12,mat=1)
        oval(ankle+V((0,-.038,.048)),(.158,.085,.161),jade,foot)
        for j in (-1,0,1):
            toe=ankle+V((j*.103,-.065,.146-abs(j)*.021))
            oval(toe,(.062,.057,.119),leaf,foot,(j*.245,-.125,1),9,5)
            thorn(toe+Z*.061,toe+V((j*.032,.003,.121)),toe+V((j*.05,-.055,.197)),.04,[horn,brass,cream,bone,bone],foot)

# Neck roots share a muscular thorax. Each branch has its own crest and jaw.
for s in (-1,0,1):
    name=['Crown','Dawn','Dusk'][s]
    if s:
        knots=[(.232*s,.621,.365),(.423*s,.869,.413),(.621*s,1.052,.37),(.799*s,1.251,.432),(.93*s,1.362,.62),(.949*s,1.41,.841)]
    else:
        knots=[(0,.697,.343),(0,.978,.499),(0,1.239,.51),(0,1.56,.319),(0,1.871,.388),(0,1.994,.641)]
    path=smooth(knots,4)
    radii=[(.269-.116*(i/20)**.685+.024*max(0,(i-16)/4))*(.928 if s else 1) for i in range(21)]
    neck=[spine]
    for i in range(1,6):
        neck.append(joint(name+'.Neck%d'%i,path[4*i-3],neck[-1]))
    nb=[bind(neck,i/4/5) for i in range(21)]
    sweep(path,[(r,r*.92) for r in radii],pine,nb,16)
    for i in range(2,20):
        t=(path[i+1]-path[i-1]).normalized()
        right=t.cross(Z).normalized()
        if right.length<.1: right=X
        if right.x<0: right=-right
        forward=right.cross(t)
        r=radii[i]; b=nb[i]
        for j in range(-4,5):
            a=j*.695
            n=forward*cos(a)+right*sin(a)
            p=path[i]+n*r*.935
            pigment=[belly,leaf,jade,pine,jade][abs(j)]
            if j and i%4==0: pigment=[belly,leaf,leaf,jade,pine][abs(j)]
            shield(p,n,-t,r*(.537 if not j else .398),.074 if not s else .062,.037 if j else .022,pigment,b)
        if i%2==0:
            p=path[i]-forward*r*.734
            thorn(p,p-forward*.138-t*.025,p-forward*.231-t*.12,.063,[pine,jade,leaf,belly,gold],b)
    # Ancient gold gorget with inlaid scales.
    for index in (6,8):
        a=path[index]; t=(path[index+1]-path[index-1]).normalized()
        r=radii[index]+.026
        sweep([a+t*k for k in (-.029,-.019,.012,.026)],[r,r+.01,r+.009,r],[brass,gold,cream,brass],nb[index],16,mat=1)

    for k in (-1,1):
        for i in (5,8,11,14):
            n=V((k*.72,0,.68))
            p=path[i]+n*(radii[i]+.026)
            shield(p,n,-Y,.027,.052,.02,gold,nb[i],1)
    base=path[-1]
    yaw=.305*s
    forward=V((sin(yaw),.105,cos(yaw))).normalized()
    right=V((cos(yaw),0,-sin(yaw)))
    up=forward.cross(right)
    scale=.902 if s else 1
    def H(x,y,z):
        return base+(x*right+y*up+z*forward)*scale
    head=joint(name+'.Skull',base,neck[-1])
    jaw=joint(name+'.Jaw',H(0,-.076,.017),head)
    oval(H(0,.012,.053),(.249*scale,.186*scale,.285*scale),jade,head,forward,16,9)
    # Tapering snout and arched nasal bridge.
    sweep([H(0,y,z) for y,z in ((.01,.041),(.029,.146),(.019,.258),(.021,.373),(.014,.452),(.009,.492))],
          [(w*scale,h*scale) for w,h in ((.22,.136),(.211,.136),(.177,.087),(.155,.092),(.141,.076),(.049,.015))],
          [pine,jade,leaf,leaf,belly,belly],head,14,ref=right)
    sweep([H(0,y,z) for y,z in ((-.092,.033),(-.18,.157),(-.25,.306),(-.279,.406),(-.257,.437))],
          [(.173,.061),(.158,.057),(.112,.046),(.099,.047),(.068,.032)],[jade,jade,leaf,belly,belly],jaw,12,ref=right)
    oval(H(0,-.077,.225),(.151*scale,.036,.211*scale),mouth,head,forward,12,6)
    sweep([H(0,y,z) for y,z in ((-.077,.05),(-.126,.122),(-.194,.261),(-.221,.384))],
          [(.131,.06),(.113,.045),(.079,.032),(.061,.019)],[mouth,mouth,0x5a2732,0x932f42],jaw,12,ref=right)
    sweep([H(0,y,z) for y,z in ((-.129,.125),(-.16,.231),(-.185,.326),(-.178,.409))],
          [(.04,.026),(.063,.025),(.04,.021),(.006,.003)],[0x536e13,0x89c41c,poison,poison],jaw,9,ref=right,mat=2)
    for k in (-1,1):
        # Curved swept crown horns, ivory tips and plated cheek fins.
        sweep([H(k*x,y,z) for x,y,z in ((.127,.106,.013),(.174,.146,-.043),(.215,.199,-.132),(.222,.271,-.194),(.192,.363,-.241))],
              [.095,.091,.067,.037,.001],[horn,brass,gold,cream,bone],head,10,mat=1)
        thorn(H(k*.163,.045,.017),H(k*.302,.083,-.116),H(k*.395,.033,-.33),.083,[pine,horn,brass,gold,cream],head)
        for j in range(3):
            p=H(k*.165,-.019-j*.047,.081-j*.033)
            thorn(p,p+right*(k*.121)-forward*.084-up*(.033*j),p+right*(k*.17)-forward*.21-up*(.059*(j+1)),.069,[pine,jade,leaf,leaf,belly],head)
        oval(H(k*.166,.078,.21),(.084,.061,.097),black,head,forward,12,6)
        oval(H(k*.194,.081,.237),(.054,.043,.059),poison,head,forward,12,6,2)
        oval(H(k*.224,.09,.269),(.008,.034,.009),black,head,forward,8,4)
        sweep([H(k*x,y,z) for x,y,z in ((.087,.097,.322),(.154,.138,.228),(.221,.158,.119),(.291,.169,.023),(.314,.213,-.079))],
              [.022,.057,.063,.046,.002],[leaf,belly,jade,leaf,gold],head,9)
        oval(H(k*.085,.086,.417),(.028,.019,.044),black,head,forward,8,5)
        for i in range(7):
            z=.164+i*.046
            x=k*(.154-i*.009)
            length=.152 if i==4 else .05+.016*(i%2)
            thorn(H(x,-.042,z),H(x*1.05,-.058-length*.46,z+.012),H(x*.961,-.06-length,z-.015),.026 if i==4 else .015,bone,head)
        for i in range(4):
            z=.229+i*.051
            y=-.169-i*.019
            thorn(H(k*(.121-.009*i),y-.032,z),H(k*(.12-.009*i),y,z),H(k*(.116-.009*i),y+.039,z+.009),.013,cream,jaw)
        thorn(H(k*.053,-.254,.417),H(k*.05,-.291,.437),H(k*.051,-.34,.439),.009,poison,jaw,2)
    for i in range(6):
        shield(H(0,.101+.091*sin(.54*i),.341-i*.075),up,-forward,.081,.073,.046,[belly,leaf,leaf,jade,leaf,gold][i],head)
    thorn(H(0,.171,-.04),H(0,.25,-.126),H(0,.302,-.265),.063,[pine,leaf,belly,gold,cream],head)

mesh=bpy.data.meshes.new('Viridia scales and skin')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new('Viridia',mesh)
scene.collection.objects.link(obj)
for label,rough,metal,glow in [('Verdigris',.42,.085,0),('Sun gold',.292,.71,0),('Venom',.27,0,1.75)]:
    material=bpy.data.materials.new(label)
    material.use_nodes=True
    tree=material.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shade=tree.nodes.new('ShaderNodeVertexColor')
    shade.layer_name='Pigment'
    tree.links.new(shade.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Metallic'].default_value=metal
    if glow:
        shader.inputs['Emission Color'].default_value=(.49,1,.002,1)
        shader.inputs['Emission Strength'].default_value=glow
    mesh.materials.append(material)
mesh.polygons.foreach_set('material_index',slots)
attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
attr.data.foreach_set('color',[v for color in colors for v in color])
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
for face in bm.faces:
    face.smooth=len(face.verts)==4
bm.to_mesh(mesh)
bm.free()
mesh.update()
mesh.calc_loop_triangles()
print('VIRIDIA',len(verts),'vertices',len(mesh.loop_triangles),'triangles',len(bones),'bones')
arm=bpy.data.armatures.new('Viridia skeleton')
rig=bpy.data.objects.new('Viridia Rig',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(p,parent) in bones.items():
    bone=arm.edit_bones.new(name)
    bone.head=p
    bone.tail=V(p)+Z*.085
    if parent:bone.parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
# Armature modifier drives skinning. Keep the skinned object at scene root.
obj.modifiers.new('Skin','ARMATURE').object=rig
for name in bones:obj.vertex_groups.new(name=name)
for (name,w),indices in groups.items():obj.vertex_groups[name].add(indices,w,'REPLACE')
for frame in range(0,61,2):
    a=frame*2*pi/60
    for name,p in rig.pose.bones.items():
        pitch=yaw=roll=0
        if name=='Spine':
            pitch=.013*sin(4*a)
            yaw=.029*sin(2*a)
            roll=.022*cos(2*a)
            p.location=(0,.019*sin(4*a),0)
            p.keyframe_insert('location',frame=frame)
        elif name.startswith('Caudal'):
            i=int(name[-2:])
            yaw=.103*sin(a-i*.71)
            pitch=.016*sin(2*a-i*.61)
        elif 'Fore' in name or 'Hind' in name:
            cycle=2*a+(pi if name[0]=='R' else 0)+(pi if 'Hind' in name else 0)
            upper=.282*sin(cycle)
            lower=.262*max(0,cos(cycle))*(1 if 'Fore' in name else -1)
            pitch=upper if name.endswith('Upper') else lower if name.endswith('Lower') else -upper-lower
        else:
            part=name.split('.')[1]
            offset={'Crown':0,'Dusk':2.094,'Dawn':4.189}[name.split('.')[0]]
            if part.startswith('Neck'):
                i=int(part[-1])
                yaw=.034*sin(a+offset-i*.45)
                roll=.036*cos(a+offset-i*.47)
                pitch=.026*sin(2*a+offset-i*.57)
            elif part=='Skull':
                pitch=-.09+.079*sin(2*a+offset)
                yaw=.132*cos(a+offset)
                roll=.065*sin(2*a+offset)
            else:
                pitch=.031+.196*sin(a+offset)+.047*cos(3*a+offset)
        p.rotation_mode='XYZ'
        p.rotation_euler=(pitch,yaw,roll)
        p.keyframe_insert('rotation_euler',frame=frame)
    # Resolve the ankle height after forward kinematics. The planted diagonal
    # stays level while the other pair arcs over the ground.
    scene.frame_set(frame)
    bpy.context.view_layer.update()
    for foot in [p for p in rig.pose.bones if p.name.endswith('.Foot')]:
        cycle=2*a+(pi if foot.name[0]=='R' else 0)+(pi if 'Hind' in foot.name else 0)
        desired=.127+.082*max(0,-cos(cycle))**2
        m=foot.matrix.copy()
        v=m.translation
        v.z=desired
        m.translation=v
        foot.matrix=m
        foot.keyframe_insert('location',frame=frame)
rig.animation_data.action.name='Viridia Walk'
scene.frame_set(0)
obj.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(studio/'Viridia.blend'))
bpy.ops.export_scene.gltf(filepath=str(public/'Viridia.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_frame_range=True,export_force_sampling=True)

# Studio proof, excluded from exported assets.
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.resolution_x=870
scene.render.resolution_y=720
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Night')
scene.world.color=(.064,.074,.098)
def aim(item,p):
    item.rotation_euler=(V(world(p))-item.location).to_track_quat('-Z','Y').to_euler()
for p,power,c in [((-3,4,4),460,(1,.9,.72)),((2,2,4),200,(.73,.92,1)),((1,4,-3),510,(1,.93,.57))]:
    bpy.ops.object.light_add(type='AREA',location=world(p))
    light=bpy.context.object
    light.data.energy=power
    light.data.size=3
    light.data.color=c
    aim(light,(0,1,0))
bpy.ops.object.camera_add(location=world((3,2.74,6)))
camera=scene.camera=bpy.context.object
camera.data.type='ORTHO'
camera.data.ortho_scale=3.9
aim(camera,(0,1.09,.125))
scene.render.filepath=str(studio/'temp/Viridia.png')
bpy.ops.render.render(write_still=True)


