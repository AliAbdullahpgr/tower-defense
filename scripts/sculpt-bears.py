"""Blender background build. Pass -- TorGranite or -- Ravok as the final arguments."""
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


import sys, random
model = sys.argv[-1]
assert model in ('Ravok','TorGranite')
stone = model == 'TorGranite'
random.seed(126)
rng=random.uniform
spine=joint('Spine',(0,.68,0),None)
head=joint('Head',(0,.946,.595))
jaw=joint('Jaw',(0,.861,.884),head)
coat, shadow, ridge, edge, glint = ((0x787965,0x333c38,0xb3af91,0x879825,0x62ffaf) if stone else
                              (0x761a19,0x27121e,0xc73619,0xf1571b,0xff3508))
obsidian=0x303334 if stone else 0x251827
fur=[coat,ridge,coat,0x8f927b,0x565d52] if stone else [0x841916,0x651218,0x9b2317,0x4a111c,ridge]
def crystal(p,d,h,r,b):
    d=V(d).normalized()
    sweep([p-d*.034,p+d*h*.226,p+d*h*.754,p+d*h],[r*.63,r,r*.745,.001],
        [0x075641,0x009759,0x18ed92,0xc0ffce],b,5,mat=1)
    sweep([p+d*h*.71,p+d*h*.758,p+d*h*.808],[.764*r,.78*r,.604*r],glint,b,5,mat=2)
def tuft(p,n,d,w,h,c,b):
    n=V(n).normalized()
    d=V(d).normalized()
    if stone:
        shield(p,n,d,w,h,.074,c,b)
    else:
        u=n.cross(d).normalized()
        sweep([p-n*.046-d*.053,p+n*.017,p+n*.05+d*h*.57,p+n*.051+d*h*1.27],
              [(w*.59,.049),(w,.074),(w*.61,.055),(.002,.002)],[shadow,c,c,ridge],b,6,ref=u)
def band(p,d,r,b):
    sweep([p+d*m for m in (-.085,-.068,-.049,.04,.058,.076)],[r*.93,r,r*.96,r*.94,r*.989,r*.913],
      [brass,gold,obsidian,obsidian,gold,brass] if not stone else [shadow,ridge,coat,coat,ridge,shadow],b,12,mat=1)
    sweep([p-d*.013,p+d*.012],[r*.958,r*.956],glint,b,12,mat=2)

# Taper from the rump to an elevated, heavily muscled shoulder girdle.
sections=[(-.976,.65,.117,.16),(-.866,.672,.352,.365),(-.68,.707,.477,.487),(-.472,.711,.496,.468),
(-.251,.709,.489,.432),(-.031,.729,.507,.461),(.17,.777,.566,.521),(.36,.803,.59,.566),(.512,.789,.557,.523),(.66,.771,.482,.43),(.774,.769,.347,.343),(.832,.765,.167,.22)]
sweep([(0,y,z) for z,y,w,h in sections],[(w,h) for z,y,w,h in sections],shadow,spine,22)
# Both TripoSR profiles have a lifted hook behind the rump and a low neck.
if stone:
    for i in range(5):
        t=i/4
        oval((.16*t,.65+.28*t*t,-.916-.559*t),(.14-.061*t,.13-.043*t,.16-.048*t),ridge,spine,Z,8,4)
    crystal(V((.16,.91,-1.46)),V((0,1,-.33)),.19,.065,spine)
    for side in (-1,1):
        for i in range(3):
            crystal(V((side*(.45+.06*i),1.03,.46-.14*i)),V((side*.78,.91,-.22)),.427-.06*i,.129-.018*i,spine)
else:
    sweep([(0,.694,-.86),(.04,.62,-1.08),(.14,.591,-1.28),(.24,.67,-1.46),(.25,.833,-1.499),(.205,.924,-1.475)],
          [.166,.154,.129,.103,.069,.008],[shadow,coat,coat,ridge,obsidian,glint],spine,12)
    for side in (-1,1):
        for i in range(4):
            p=V((side*(.31+.041*i),1.132,.42-.099*i))
            thorn(p,p+V((side*.042,.207,-.088)),p+V((side*.13,.278,-.265)),.112,[obsidian,shadow,coat,ridge,glint],spine)

for i,(z,y,w,h) in enumerate(sections[1:-1]):
    for j in range(-6,7):
        a=.317*j+.119*(i%2)
        n=V((sin(a),cos(a),0))
        p=V((w*n.x,y+h*n.y,z))
        tuft(p,n,-Z-Y*.35,.131,.175,random.choice(fur),spine)
        if stone and j%2 and abs(j)<4:
            for k in range(4):
                q=p+n*.06+V((rng(-.055,.055),rng(-.021,.021),rng(-.068,.068)))
                oval(q,(.063,.054,.064),random.choice([edge,0x547320,0x9fbb39]),spine,n,6,3)
        if abs(j)<3 and (i+j)%3==0:
            if stone:
                crystal(p+n*.056,n-Z*.37,rng(.146,.283),.074,spine)
            else:
                thorn(p,p+n*.149-Z*.069,p+n*.237-Z*.247,.098,[obsidian,obsidian,shadow,ridge,edge],spine)
                thorn(p+n*.036,p+n*.165-Z*.016,p+n*.21-Z*.106,.037,glint,spine,2)
# Limbs have separate shoulder, elbow and plant controls.
for s in (-1,1):
    for f in (-1,1):
        label=('R' if s>0 else 'L')+('Fore' if f>0 else 'Hind')
        hip=V((.398*s,.789 if f>0 else .685,.471*f))
        knee=V((.466*s,.416,.34*f))
        ankle=V((.462*s,.146,.568*f))
        upper=joint(label+'.Upper',hip)
        shin=joint(label+'.Lower',knee,upper)
        foot=joint(label+'.Foot',ankle,shin)
        oval(hip,(.279,.336,.405),coat,upper,knee-hip,16,10)
        sweep([hip,hip.lerp(knee,.55),knee,knee.lerp(ankle,.42),ankle],[.302,.267,.204,.179,.136],shadow,
               [upper,upper,((upper,.5),(shin,.5)),shin,shin],16)
        for i in range(4):
            for j in range(-3,4):
                a=j*.56+.18*(i%2)
                n=V((s*cos(a),.59-i*.29,sin(a))).normalized()
                p=hip.lerp(knee,i*.278)+n*(.299-.017*i)
                tuft(p,n,-Y-Z*.23,.111,.143,random.choice(fur),upper)
                if i==0 and f>0 and abs(j)<2:
                    if stone: crystal(p+n*.034,n+Y*.51,.31-abs(j)*.086,.094,upper)
                    else:thorn(p,p+n*.187+Y*.05,p+n*.291+Y*.15-Z*.133,.105,[ridge,obsidian,obsidian,brass,gold],upper)
        oval(knee,(.201,.206,.228),coat,shin,ankle-knee,12,6)
        band(knee.lerp(ankle,.581),(ankle-knee).normalized(),.211,shin)
        oval(ankle+Z*.074-Y*.034,(.224,.113,.205),coat,foot,Z,14,7)
        for k in (-1.5,-.5,.5,1.5):
            toe=ankle+V((.092*k,-.071,.197-.031*abs(k)))
            oval(toe,(.061,.072,.104),ridge if stone else 0x561b1a,foot,(k*.145,0,1))
            thorn(toe+Z*.04,toe+Z*.119+X*(k*.012)+Y*.011,toe+Z*.179+X*(k*.022)-Y*.071,.041,
                 [shadow,obsidian,brass,cream,bone] if not stone else [shadow,coat,ridge,cream,bone],foot)
# Mane, cheek ruffs and tufted chest.
for i in range(3):
    for j in range(20):
        a=2*pi*j/20+.11*i
        n=V((sin(a),cos(a),0))
        p=V((.479*n.x,.871+.438*n.y,.501+.116*i))
        tuft(p,n,-Z-Y*.771+X*(n.x*.707),.157,.231,random.choice(fur),spine)
        if stone and i==1:
            shield(p+n*.056,n,-Z,.102,.126,.057,edge,spine)
for i in range(3):
    for j in range(-2,3):
        n=V((j*.28,.17,1)).normalized()
        tuft(V((j*.105,.417+.109*i,.783-j*j*.016)),n,-Y,.099,.151,random.choice(fur),spine)
# Broad skull and shortened ursine muzzle, with a separate mandibular arch.
oval((0,.978,.795),(.411,.361,.356),coat,head,Z,19,12)
oval((0,.78,1.068),(.204,.159 if stone else .229,.136),0x26111e,head)
oval((0,.687,1.053),(.212,.097,.217),shadow,jaw,(0,-.3,1),14,8)
oval((0,.723,1.127),(.154,.051,.145),0x8f2130,jaw)
oval((0,.733,1.171),(.115,.048,.093),0xd44851,jaw)
for s in (-1,1):
    oval((s*.094,.948,1.129),(.146,.127,.177),0xccc3a1 if stone else 0x9e482b,head,Z,14,8)
    oval((s*.314,1.208,.721),(.137,.151,.073),ridge if stone else coat,head,(s*.34,.253,1),12,7)
    oval((s*.326,1.213,.771),(.083,.096,.042),shadow,head)
    for i in range(4):
        for j in range(3):
            n=V((s*.715,.241-i*.16,.651)).normalized()
            p=V((s*(.242+.055*j),1.062-.088*i,1.016-.079*j))
            tuft(p,n,(s*.47,-.72,-.632),.095,.167,random.choice(fur),head)
    oval((s*.187,1.087,1.073),(.13,.079,.065),black,head,(s*.39,.238,1),14,8)
    oval((s*.178,1.083,1.118),(.079,.04,.039),glint,head,(s*.44,.249,1),14,7,2)
    oval((s*.171,1.083,1.151),(.011,.032,.009),black,head)
    sweep([(s*x,y,z) for x,y,z in ((.043,1.091,1.164),(.13,1.147,1.112),(.226,1.189,1.055),(.337,1.193,.933),(.449,1.208,.794))],
          [.039,.081,.089,.077,.005],[ridge,coat,ridge,coat,shadow],head,9)
    for j in range(5):
        x=s*(.048+j*.033)
        z=1.256-.009*j*j
        thorn((x,.89,z),(x,.838,z+.012),(x,.792-((.096 if stone else .138) if j==3 else .009),z-.019),.034 if j==3 else .021,bone,head)
        thorn((x,.701,z-.027),(x,.742,z-.016),(x,.767+(.047 if j==3 else 0),z-.022),.023,cream,jaw)
    if stone:
        for i in range(3):
            crystal(V((s*(.104+i*.07),1.301-.026*i,.797-i*.032)),(s*(.377+.231*i),1,-.18),.287-i*.055,.084,head)
        for i in range(8):
            oval((s*rng(.12,.322),rng(1.242,1.333),rng(.763,.946)),(.077,.037,.065),edge,head,Y,7,4)
    else:
        # Ridged ram horns curl up and forward.
        curve=smooth([(s*.251,1.169,.791),(s*.455,1.263,.739),(s*.639,1.305,.714),(s*.715,1.408,.729),(s*.671,1.521,.772),(s*.514,1.601,.801)],4)
        sweep(curve,[(.174*(1-i/20)**.714+.002)*(1 if i%2 else .91) for i in range(21)],
              [0x1a0f22 if i%2 else 0x4a2c3e for i in range(18)]+[brass,gold,bone],head,12)
        for i in (3,8,13):
            r=.174*(1-i/20)**.714+.004
            t=(curve[i+1]-curve[i-1]).normalized()
            sweep([curve[i]+t*v for v in (-.017,0,.017)],[r,r+.006,r],gold if i==3 else glint,head,12,mat=1 if i==3 else 2)
if not stone:
    for j in range(-2,3):
        n=V((j*.31,1,-.3)).normalized()
        p=V((j*.119,1.282-abs(j)*.033,.744))
        thorn(p,p+n*.136,p+n*(.293-abs(j)*.046)-Z*.072,.091,[shadow,obsidian,0x4c2530,0x573643,brass],head)
    for s in (-1,1):
        for j in range(4):
            tuft(V((s*.298,.986-.074*j,1.007)),(s*.67,0,.76),(s*.56,-1,-.21),.093,.223,ridge if not j else coat,head)
        thorn((s*.571,1.272,.704),(s*.777,1.33,.708),(s*.796,1.521,.725),.078,[shadow,obsidian,obsidian,0x492736,brass],head)
oval((0,1.013,1.274),(.143,.083,.085),black,head,Z,14,8)
for s in (-1,1):
    oval((s*.067,1.037,1.34),(.035,.029,.015),0x483540,head)
for i in range(4):
    shield((0,1.142+i*.06,1.111-i*.089),Y+Z,-Z,.113,.104,.066,ridge if i%2 else coat,head)
shield((0,1.213,1.087),Y+Z,-Z,.057,.103,.054,glint,head,2)
mesh=bpy.data.meshes.new(model+' scales and skin')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new(model,mesh)
scene.collection.objects.link(obj)
for label,rough,metal,glow in [('Hide',.42,.085,0),('Sun gold',.292,.71,0),('Luminous',.27,0,1.75)]:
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
        shader.inputs['Emission Color'].default_value=((.036,1,.37,1) if stone else (1,.036,.004,1))
        shader.inputs['Emission Strength'].default_value=glow
    mesh.materials.append(material)
mesh.polygons.foreach_set('material_index',slots)
attr=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
attr.data.foreach_set('color',[v for color in colors for v in color])
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
for face in bm.faces:
    face.smooth=not stone and len(face.verts)==4
bm.to_mesh(mesh)
bm.free()
mesh.update()
mesh.calc_loop_triangles()
print(model,len(verts),'vertices',len(mesh.loop_triangles),'triangles',len(bones),'bones')
arm=bpy.data.armatures.new(model+' skeleton')
rig=bpy.data.objects.new(model+' Rig',arm)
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
        elif name=='Head':
            pitch=-.092+.069*sin(a*2)
            yaw=.083*cos(2*a)
            roll=.039*sin(a*2)
        elif name=='Jaw':
            pitch=(0 if stone else .269)+.091*sin(a)+.045*sin(3*a)
        p.rotation_mode='XYZ'
        p.rotation_euler=(pitch,yaw,roll)
        p.keyframe_insert('rotation_euler',frame=frame)
    # Resolve the ankle height after forward kinematics. The planted diagonal
    # stays level while the other pair arcs over the ground.
    scene.frame_set(frame)
    bpy.context.view_layer.update()
    for foot in [p for p in rig.pose.bones if p.name.endswith('.Foot')]:
        cycle=2*a+(pi if foot.name[0]=='R' else 0)+(pi if 'Hind' in foot.name else 0)
        desired=.149+.082*max(0,-cos(cycle))**2
        m=foot.matrix.copy()
        v=m.translation
        v.z=desired
        m.translation=v
        foot.matrix=m
        foot.keyframe_insert('location',frame=frame)
rig.animation_data.action.name=model+' Walk'
scene.frame_set(0)
obj.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(studio/(model+'.blend')))
bpy.ops.export_scene.gltf(filepath=str(public/(model+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_frame_range=True,export_force_sampling=True)

# Studio proof, excluded from exported assets.
scene.render.engine='CYCLES'
scene.cycles.samples=3
scene.cycles.use_denoising=True
scene.render.resolution_x=595
scene.render.resolution_y=460
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Night')
scene.world.color=(.123,.145,.161)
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
camera.data.ortho_scale=3.2
aim(camera,(0,.79,.125))
scene.render.filepath=str(studio/'temp'/(model+'.png'))
bpy.ops.render.render(write_still=True)



