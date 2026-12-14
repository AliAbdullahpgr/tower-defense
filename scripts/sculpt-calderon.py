"""Generate the Magma Titan. Run in Blender background mode from the project root."""
import bpy,bmesh,math,random,os
from mathutils import Vector,Euler,Matrix
from math import sin,cos,pi
random.seed(145)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=24
scene.frame_start=1
scene.frame_end=39
def paint(name,hexcode,metal=0,rough=.55,emission=0):
    m=bpy.data.materials.new(name)
    rgb=tuple((int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    m.diffuse_color=rgb
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=rgb
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if emission:
        bs.inputs['Emission Color'].default_value=rgb
        bs.inputs['Emission Strength'].default_value=emission
    return m
black=paint('Obsidian','231d31',.18)
rock=paint('Cooled basalt','43384c',.24)
slate=paint('Cut edges','635161',.22)
iron=paint('Hammered copper','8b4132',.48)
gold=paint('Scorched brass','e79544',.52,.32)
lava=paint('Lava','ff4106',0,.42,1.5)
hot=paint('Core','ffad19',0,.4,3.4)
white=paint('Furnace','ffeb84',0,.35,4)
materials=[black,rock,slate,iron,gold,lava,hot,white]
parts={}
def joint(name,origin,parent=None):
    global bm,center
    bm=bmesh.new()
    center=Vector(origin)
    parts[name]=(bm,center,parent)
def shape(p,r,mat=rock,angle=(0,0,0),detail=2,noise=.07):
    verts=bmesh.ops.create_icosphere(bm,subdivisions=detail,radius=1)['verts']
    rot=Euler(angle).to_matrix()
    for v in verts:
        q=v.co
        v.co=rot@Vector([q[i]*r[i]*(1+random.uniform(-noise,noise)) for i in range(3)])+Vector(p)-center
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index=materials.index(mat)
        if mat==rock and random.random()<.12:f.material_index=2
def tube(points,radii,mats,sides=9):
    rings=[]
    for i,p in enumerate(points):
        t=(Vector(points[min(len(points)-1,i+1)])-Vector(points[max(0,i-1)])).normalized()
        axis=Vector((0,1,0)) if abs(t.y)<.9 else Vector((1,0,0))
        a=t.cross(axis).normalized();b=t.cross(a)
        rings.append([bm.verts.new(Vector(p)-center+(a*cos(k*2*pi/sides)+b*sin(k*2*pi/sides))*radii[i]) for k in range(sides)])
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for k in range(sides):
            f=bm.faces.new([a[k-1],a[k],b[k],b[k-1]])
            f.material_index=materials.index(mats[min(i,len(mats)-1)])
    for ring,m in [(rings[0][::-1],mats[0]),(rings[-1],mats[-1])]:
        bm.faces.new(ring).material_index=materials.index(m)
def ring(p,r,w,mat):
    x,y,z=p
    points=[(x+cos(k*pi/16)*r,y,z+sin(k*pi/16)*r) for k in range(33)]
    tube(points,[w]*33,[mat],6)
def spike(p,tip,r):
    a,b=Vector(p),Vector(tip)
    tube([a,a.lerp(b,.16),a.lerp(b,.23),a.lerp(b,.8),b],[r,r*1.03,r*.85,r*.25,.002],[iron,gold,black,lava],7)
joint('Heart',(0,0,1))
shape((0,.04,1.1),(.52,.32,.53),black)
shape((0,.08,1.48),(.79,.46,.49),lava)
for side in (-1,1):
    s=side
    for i in range(4):
        shape((s*(.22+.042*i),-.225,1.03+.146*i),(.29+.032*i,.167,.134),rock,(.1,s*-.34,0))
        shape((s*(.24+.04*i),.28,1.04+.145*i),(.27+.035*i,.145,.146),rock,(0,s*-.4,0))
    for i in range(3):
        shape((s*(.35+i*.11),-.288,1.59+.071*i),(.31,.18,.142),[iron,black,rock][i],(0,s*-.4,0))
    for i in range(5):
        x=s*(.16+i*.105)
        spike((x,.22,1.74),(x*1.32,.47,2.14+.11*sin(i)),.12)
    shape((s*.29,0,.85),(.316,.293,.215),rock)
    for i in range(3):
        shape((s*(.22+i*.103),-.22,.814),(.117,.11,.202),[iron,black,rock][i],(0,s*-.2,0))
shape((0,-.28,.86),(.227,.099,.163),gold)
shape((0,-.36,.86),(.152,.066,.113),black)
shape((0,-.42,.86),(.072,.04,.084),lava,detail=1)
for r,w,y,m in [(.307,.057,-.435,black),(.278,.023,-.492,gold),(.213,.04,-.52,iron),(.18,.022,-.55,hot)]:
    ring((0,y,1.442),r,w,m)
shape((0,-.508,1.442),(.188,.113,.188),lava)
shape((0,-.574,1.442),(.143,.081,.143),hot)
shape((0,-.63,1.442),(.054,.04,.12),white,detail=1)
for i in range(12):
    a=i*pi/6
    shape((.275*cos(a),-.548,1.442+.275*sin(a)),(.045,.045,.044),gold if i%3 else hot,detail=1)
for side in (-1,1):
    s=side
    joint('Gauntlet'+str(s),(s*.773,0,1.62),'Heart')
    shape((s*.828,.01,1.57),(.445,.435,.394),black)
    shape((s*.86,0,1.66),(.481,.43,.31),iron)
    shape((s*.88,0,1.73),(.477,.427,.298),lava)
    for i in range(9):
        a=2*pi*i/9
        x,z=s*(.866+.33*cos(a)),1.786+.034*cos(a)
        y=.303*sin(a)
        shape((x,y,z),(.162,.147,.17),rock,(0,s*.35,a),noise=.17)
        if i%2==0:spike((x,y,z+.065),(x+s*.19*cos(a),y*1.6,z+.32+.12*cos(a)),.089)
    shape((s*.851,0,1.93),(.288,.277,.144),rock)
    spike((s*.895,0,1.952),(s*1.13,.1,2.405),.147)
    shape((s*.941,-.042,1.286),(.256,.275,.344),black)
    shape((s*1.06,-.142,1.016),(.297,.316,.394),lava)
    for i in range(3):
        shape((s*(1.045+i*.021),-.154,.858+i*.163),(.36,.38,.205),[iron,rock,black][i],(.18,s*-.28,0))
        spike((s*1.29,-.09,.862+i*.166),(s*1.51,-.014,1.01+i*.18),.089)
    shape((s*1.09,-.26,.64),(.34,.326,.30),black)
    for j in range(4):
        x=s*(.875+.139*j)
        shape((x,-.436,.633),(.109,.191,.194),rock,(.22,0,0))
        shape((x,-.545,.63),(.066,.063,.087),iron,detail=1)
    shape((s*.835,-.331,.743),(.123,.15,.161),iron)
    joint('Leg'+str(s),(s*.311,0,.837))
    shape((s*.33,.049,.585),(.233,.244,.33),black)
    shape((s*.37,-.014,.36),(.24,.291,.285),lava)
    shape((s*.36,-.226,.466),(.238,.149,.193),iron)
    shape((s*.36,-.319,.477),(.163,.106,.137),rock)
    for i in range(2):shape((s*.37,-.036,.234+.113*i),(.263,.281,.152),rock)
    shape((s*.393,-.123,.124),(.281,.353,.136),black)
    for j in range(3):
        x=s*(.22+j*.174)
        shape((x,-.364,.107),(.115,.18,.106),rock)
        spike((x,-.466,.12),(x,-.614,.04),.07)
# The full-body study has a low, segmented basalt tail and massive forearms.
joint('SlagTail',(0,.21,.841),'Heart')
for i in range(8):
    t=i/7
    x,y,z=.39*t,.212+1.37*t,.824-.43*sin(t*pi)+.076*t
    shape((x,y,z),(.22-.115*t,.244-.113*t,.194-.075*t),rock if i%2 else black,noise=.135)
    if i>0:
        spike((x,y,z+.045),(x+.055,y+.171,z+.241-.069*t),.078)
spike((.39,1.578,.903),(.54,1.81,1.15),.131)
joint('Crown',(0,-.091,1.775),'Heart')
shape((0,-.176,1.976),(.365,.309,.354),black)
shape((0,-.33,1.92),(.312,.195,.245),iron)
shape((0,-.467,1.96),(.232,.116,.176),black)
for s in [-1,1]:
    shape((s*.126,-.562,2.012),(.124,.048,.049),white,(0,s*-.35,0),noise=.018)
    shape((s*.17,-.534,2.085),(.205,.088,.09),rock,(0,s*-.36,0))
    shape((s*.241,-.422,1.921),(.089,.156,.202),rock,(.025,s*.36,0))
    tube([(s*.25,-.206,2.077),(s*.409,-.176,2.157),(s*.483,-.163,2.207),(s*.622,-.122,2.317),(s*.679,-.09,2.518),(s*.627,-.105,2.69)], [.169,.157,.151,.119,.067,.003],[iron,gold,black,iron,gold],12)
    for i in range(3):
        spike((s*(.076+i*.087),-.282,2.191),(s*(.096+i*.14),-.202,2.526-i*.083),.092)
for j in range(-2,3):
    shape((.072*j,-.513,1.844),(.032,.05,.105-.015*abs(j)),lava,noise=.02)
shape((0,-.552,1.932),(.065,.084,.148),rock,detail=1)
shape((0,-.49,2.192),(.058,.06,.114),hot,detail=1)
shape((0,-.484,1.755),(.195,.108,.072),rock)
objects={}
for name,(bm,center,parent) in parts.items():
    me=bpy.data.meshes.new(name)
    for m in materials:me.materials.append(m)
    bm.normal_update();bm.to_mesh(me);bm.free();me.update()
    obj=bpy.data.objects.new(name,me)
    scene.collection.objects.link(obj)
    objects[name]=obj
    if parent:obj.parent=objects[parent]
    offset=center-(parts[parent][1] if parent else Vector((0,0,0)))
    for frame in range(1,40,2):
        a=(frame-1)*2*pi/38
        obj.location=offset
        if name=='Heart':
            obj.location.z+=.041*sin(a*2)
            obj.rotation_euler=(.035*cos(a*2),.042*sin(a),.115*cos(a))
        elif name=='SlagTail':obj.rotation_euler=(.06*sin(a),0,.21*sin(a))
        elif name=='Crown':obj.rotation_euler=(.07*sin(2*a),0,-.083*cos(a))
        else:
            sign=1 if name.endswith('-1') else -1
            if name.startswith('Leg'):
                obj.location.y+=sign*.175*cos(a)
                obj.location.z+=.151*max(0,sign*sin(a))
                obj.rotation_euler.x=sign*.052*sin(a)
            else:obj.rotation_euler.x=sign*.26*cos(a)
        obj.keyframe_insert(data_path='location',frame=frame)
        obj.keyframe_insert(data_path='rotation_euler',frame=frame)
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('build/boss-studio/Calderon.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/art/bosses/Calderon.glb'),export_format='GLB',export_animation_mode='SCENE',export_force_sampling=True,export_frame_range=True)
