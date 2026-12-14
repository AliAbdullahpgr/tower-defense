"""Run blender -b -t 4 -P scripts/sculpt-nyxara.py from the project root."""
import bpy, math
from math import sin,cos,pi,tau
from mathutils import Vector as V
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
studio=Path.cwd()/'build/boss-studio'
public=Path.cwd()/'public/art/bosses'
studio.mkdir(parents=True,exist_ok=True)
public.mkdir(parents=True,exist_ok=True)
verts=[]; faces=[]; colors=[]; weights=[]
materials=[]
def mat(name,rgb,metal=.24,emit=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Roughness'].default_value=.35
    shader.inputs['Metallic'].default_value=metal
    if emit:
        shader.inputs['Emission Color'].default_value=(*rgb,1)
        shader.inputs['Emission Strength'].default_value=emit
    materials.append(m)
    return len(materials)-1
black=mat('Obsidian',(.014,.004,.032))
purple=mat('Amethyst',(.165,.034,.36))
scale=mat('Indigo scales',(.058,.012,.15))
belly=mat('Pearlescent throat',(.44,.19,.53))
aqua=mat('Malachite',(.013,.4,.42),.53)
gold=mat('Antique gold',(.79,.36,.082),.68)
ivory=mat('Opal',(.94,.84,.66))
rune=mat('Abyssal light',(.65,.012,1),.12,2.8)
eye=mat('Starfire',(.012,.93,.85),.14,3)
pink=mat('Venom',(.65,.018,.24),.12,.45)
bind='Head'
def point(p,w=None):
    verts.append(tuple(p)); weights.append(w or bind)
    return len(verts)-1
def poly(f,m):
    faces.append(f); colors.append(m)
def loft(rings,m,n=12):
    # rings are center and two radius vectors
    last=None
    for p,a,b,*w in rings:
        ids=[point(V(p)+V(a)*cos(tau*j/n)+V(b)*sin(tau*j/n),*w) for j in range(n)]
        if last is None:poly(ids[::-1],m)
        else:
            for j in range(n):poly([last[j-1],last[j],ids[j],ids[j-1]],m)
        last=ids
    poly(last,m)
def tube(path,radii,m,n=7):
    path=list(map(V,path)); rings=[]
    for i,p in enumerate(path):
        d=(path[min(len(path)-1,i+1)]-path[max(i-1,0)]).normalized()
        if not i: a=V((1,0,0)) if abs(d.x)<.92 else V((0,1,0))
        b=d.cross(a).normalized()
        a=b.cross(d)
        rings.append((p,a*radii[i],b*radii[i]))
    loft(rings,m,n)
def oval(p,r,m,slant=0,n=10):
    x,y,z=p; a,b,c=r
    loft([((x,y,z+c*sin(t)),(a*cos(t),0,slant*cos(t)),(0,b*cos(t),0)) for t in [-1.53,-.97,-.48,0,.48,.97,1.53]],m,n)
def plate(p,a,b,h,m):
    # Kite with a raised ridge.
    p=V(p); a=V(a); b=V(b); h=V(h)
    vs=[point(p+v) for v in [b,a+.27*b,.72*a-.36*b,-b,-.72*a-.36*b,-a+.27*b,h]]
    for j in range(6):poly([vs[j],vs[(j+1)%6],vs[-1]],m)
    poly(vs[:-1][::-1],m)
# Full-body TripoSR surface faces +X. Rotate to Blender -Y, ground it
# and use its measured height for the traced coil and hood proportions.
import numpy as np
source=np.load(studio/'fullbody/Nyxara.npz')
xyz=source['vertices']
unit=1.8/float(np.ptp(xyz[:,2]))
reference=bpy.data.meshes.new('TripoSR full-body reconstruction')
reference.from_pydata([(float(y)*unit,-float(x)*unit+.35,float(z-xyz[:,2].min())*unit) for x,y,z in xyz],[],source['quads'].tolist())
ref=bpy.data.objects.new('Nyxara | TripoSR study',reference)
scene.collection.objects.link(ref)
ref.hide_render=True
ref.hide_set(True)
ref.display_type='WIRE'
# Straight bind pose. The runtime lays the body on the road, or coils it
# around the gallery plinth. Keep the reference as a hidden silhouette guide.
segments=32
def tail(t):
    r=.232*(1-t**1.47)+.031
    return V((0,-.2+4.45*t,r+.105*max(0,(t-.88)/.12)**2)),r
def tailweight(t):
    a=t*segments
    i=int(a)
    return {f'Coil{i}':1-a+i,f'Coil{i+1}':a-i} if i<segments else f'Coil{segments}'
rings=[]
for i in range(145):
    t=i/144; p,r=tail(t)
    d=(tail(min(1,t+.001))[0]-tail(max(0,t-.001))[0]).normalized()
    side=d.cross(V((0,0,1))).normalized()
    up=side.cross(d)
    rings.append((p,side*r,-up*r,tailweight(t)))
    if i%2==0:
        bind=tailweight(t)
        for j in range(-3,4):
            a=j*.46+.08*sin(i*.34)
            normal=up*cos(a)+side*sin(a)
            cross=side*cos(a)-up*sin(a)
            ink=aqua if (i+2*j)%22 in (0,2,4) else purple if (i-2*j)%14<9 else scale
            plate(p+normal*r*.965,cross*r*.291,d*-.085,normal*.148*r,ink)
    if i in [24,26,72,74,126,128]:
        bind=tailweight(t)
        band=[p+1.115*r*(up*cos(j*tau/24)+side*sin(j*tau/24)) for j in range(25)]
        tube(band,[.016]*25,gold,6)
        if i in [24,72,126]:
            plate(p+up*r*1.14+d*.046,side*.078,d*.098,up*.058,gold)
            plate(p+up*(r*1.14+.023)+d*.046,side*.052,d*.067,up*.059,rune)
loft(rings,scale,20)
bind=f'Coil{segments}'
tip=tail(1)[0]
tube([tip,tip+V((0,.08,.062)),tip+V((0,.17,.154))],[.055,.041,.001],gold)
plate(tip+V((0,.084,.077)),(.042,0,0),(0,.08,.067),(0,-.042,.038),rune)
# Raised neck and scalloped, layered belly armor.
def neck(z):
    t=(z-.2)/1.25
    return V((0,-.20+.135*sin(pi*t)-.17*t,z)),.254-.092*sin(pi*t)+.026*t
def throat(z):
    k=max(0,min(4,4*(z-.26)/1.02))
    i=min(3,int(k))
    names=['Coil0','Throat1','Throat2','Throat3','Head']
    return {names[i]:1-(k-i),names[i+1]:k-i}
rings=[]
for i in range(32):
    z=.2+1.25*i/31
    p,r=neck(z)
    rings.append((p,(r,0,0),(0,.91*r,0),throat(z)))
loft(rings,scale,20)
for i in range(13):
    z=.23+i*.087
    p,r=neck(z); bind=throat(z)
    plate(p+V((0,-r*.8,0)),(r*.83,0,0),(0,0,.125),(0,-.065,0),belly if i%3 else purple)
    for s in [-1,1]:
        plate(p+V((s*r*.81,-.3*r,0)),(.06,s*.09,0),(0,0,.12),(s*.045,-.035,0),purple)
bind='Head'
for s in [-1,1]:
    # Flared cobra hood with broad outer lobes and gilded ribs.
    hood=[(.51,.11,.025),(.72,.26,.058),(.94,.5,.087),(1.19,.7,.115),(1.4,.73,.136),(1.56,.65,.116),(1.66,.47,.086),(1.69,.23,.018)]
    loft([((s*(.06+w/2),-.23,z),(w/2,0,0),(0,r,0)) for z,w,r in hood],scale,20)
    rim=[(s*(.06+w),-.23,z) for z,w,r in hood]
    tube(rim,[.008,.02,.027,.038,.036,.031,.03,.01],gold)
    tube([(s*.79,-.23,1.4),(s*.812,-.23,1.21)],[.012,.008],gold)
    plate((s*.812,-.23,1.176),(.043,0,0),(0,0,.09),(0,-.038,0),rune)
    for side in [-1,1]:
        for j in range(1,7):
            z,w,r=hood[j]
            for k in range(1,6):
                x=w*k/6
                y=-.23+side*r*(1-(2*k/6-1)**2)**.5
                plate((s*(.06+x),y,z),(w*.115,0,0),(s*.043,0,.127),(0,side*.034,0),aqua if (j+k//2)%3==0 else purple if (j+k)%3 else scale)
        x=s*.495; y=-.23+side*.16; z=1.205
        for radius,m,width in [(.164,gold,.012),(.132,rune,.009)]:
            path=[(x+radius*cos(i*tau/32),y,z+radius*sin(i*tau/32)) for i in range(33)]
            tube(path,[width]*33,m,5)
        for j in range(4):
            ang=j*pi/2
            tube([(x+d*cos(ang),y,z+d*sin(ang)) for d in [.105,.17,.218]],[.006,.014,.001],rune,5)
        plate((x,y,z),(.046,0,0),(0,0,.084),(0,side*.038,0),rune)
    for i in range(5):
        x=.22+i*.112; z=1.69-.014*i*i
        tube([(s*x,-.23,z-.063),(s*(x+.081),-.21,z+.025),(s*(x+.151),-.15,z+.05)],[.076,.041,.002],gold if i==0 else aqua)
# Jeweled gorget above the first coil, tied to throat motion.
bind=throat(.641)
p,r=neck(.641)
for s in [-1,1]:
    tube([p+V((0,-r-.055,-.073)),p+V((s*.158,-.153,.024)),p+V((s*.192,-.046,.132))],[.038,.036,.002],gold)
plate(p+V((0,-r-.047,0)),(.118,0,0),(0,0,.139),(0,-.072,0),gold)
plate(p+V((0,-r-.087,0)),(.077,0,0),(0,0,.093),(0,-.066,0),rune)
bind='Head'
# Wedge-shaped skull, open mouth and separate articulated mandible.
oval((0,-.484,1.47),(.314,.318,.227),scale,n=18)
oval((0,-.677,1.442),(.25,.204,.115),purple,n=14)
oval((0,-.66,1.358),(.231,.194,.039),black)
oval((0,-.582,1.245),(.18,.065,.167),black)
for s in [-1,1]:
    oval((s*.208,-.696,1.535),(.114,.079,.075),black,s*.046)
    oval((s*.216,-.733,1.544),(.086,.06,.039),rune,s*.042)
    oval((s*.22,-.795,1.548),(.009,.008,.036),black)
    oval((s*.094,-.859,1.466),(.036,.021,.024),black,s*.019)
    tube([(s*.09,-.765,1.563),(s*.236,-.708,1.633),(s*.389,-.493,1.715)],[.039,.077,.002],purple)
    tube([(s*.148,-.45,1.602),(s*.239,-.34,1.725),(s*.27,-.18,1.796)],[.086,.048,.002],gold)
    for j in range(4):
        tube([(s*.219,-.63+j*.058,1.449),(s*.31,-.55+j*.065,1.46+j*.019),(s*(.37+.018*j),-.386+j*.06,1.408+j*.048)],[.069,.056,.002],purple if j%2 else aqua)
    tube([(s*.17,-.783,1.381),(s*.169,-.82,1.277),(s*.149,-.799,1.173)],[.044,.024,.001],ivory,10)
    for j in range(3):
        tube([(s*(.04+j*.04),-.826,1.367),(s*(.04+j*.04),-.832,1.318)],[.017,.001],ivory)
    for j in range(4):
        plate((s*.086,-.68+j*.089,1.611+.057*sin(j*.84)),(.081,0,0),(0,.101,.034),(0,0,.051),purple)
plate((0,-.672,1.655),(.118,0,0),(0,.105,.132),(0,-.074,.062),gold)
plate((0,-.715,1.693),(.074,0,0),(0,.065,.106),(0,-.069,.052),rune)
bind='Jaw'
tube([(0,-.49,1.35),(0,-.594,1.157),(0,-.714,1.12)],[.138,.122,.073],scale,14)
oval((0,-.675,1.12),(.185,.174,.072),purple)
oval((0,-.704,1.169),(.156,.138,.036),black)
for s in [-1,1]:
    tube([(s*.188,-.507,1.358),(s*.173,-.617,1.188),(s*.099,-.794,1.116)],[.047,.041,.03],belly)
    for j in range(4):
        tube([(s*(.063+.023*j),-.814+.029*j,1.148),(s*(.063+.023*j),-.814+.029*j,1.2)],[.016,.001],ivory)
tube([(0,-.606,1.218),(0,-.748,1.217),(.026,-.874,1.152),(.034,-.921,1.038)],[.043,.046,.032,.017],pink)
for s in [-1,1]:
    tube([(.034,-.921,1.038),(.033+s*.057,-.954,.946),(s*.074,-.916,.874)],[.019,.012,.001],pink)
# Skin one indexed mesh. Each coil translates along the transverse axis,
# avoiding the cumulative drift of a long forward-kinematics chain.
mesh=bpy.data.meshes.new('Nyxara Scales')
mesh.from_pydata([(x,y,max(0,z)) for x,y,z in verts],[],faces)
mesh.update()
obj=bpy.data.objects.new('Nyxara',mesh)
scene.collection.objects.link(obj)
for m in materials:mesh.materials.append(m)
for f,m in zip(mesh.polygons,colors): f.material_index=m
import bmesh
bm=bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
arm=bpy.data.armatures.new('Nyxara Rig')
rig=bpy.data.objects.new('Abyss',arm)
scene.collection.objects.link(rig)
rig.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,p,parent=None):
    b=arm.edit_bones.new(name)
    b.head=p
    b.tail=V(p)+V((0,0,.12))
    if parent:b.parent=arm.edit_bones[parent]
bone('Root',(0,0,0))
for i in range(segments+1):bone('Coil'+str(i),tail(i/segments)[0],'Root')
for i in range(1,4):
    bone('Throat'+str(i),neck(.26+i*.255)[0],'Root')
bone('Head',(0,-.19,1.28),'Root')
bone('Jaw',(0,-.51,1.32),'Head')
bpy.ops.object.mode_set(mode='OBJECT')
# Armature modifier drives skinning. Keep the skinned object at scene root.
obj.modifiers.new('Serpentine','ARMATURE').object=rig
for b in arm.bones:obj.vertex_groups.new(name=b.name)
for i,w in enumerate(weights):
    for name,value in ({w:1} if isinstance(w,str) else w).items():
        if value>0:obj.vertex_groups[name].add([i],value,'REPLACE')
scene.render.fps=24
scene.frame_start=0
scene.frame_end=48
for frame in range(0,49,2):
    a=tau*frame/48
    for p in rig.pose.bones:
        p.rotation_mode='XYZ'
        if p.name.startswith('Coil'):
            i=int(p.name[4:])
            p.location.x=(.09+.006*i)*sin(a-.32*i)
            p.keyframe_insert('location',frame=frame)
        if p.name.startswith('Throat'):
            p.location.x=.10*sin(a+int(p.name[-1])*.17)
            p.keyframe_insert('location',frame=frame)
        if p.name=='Head':
            p.location=(.115*sin(a+.7),.022*sin(2*a),.03*sin(2*a))
            p.rotation_euler=(.036*cos(2*a),.1*sin(a+1),.045*cos(a))
            p.keyframe_insert('location',frame=frame)
            p.keyframe_insert('rotation_euler',frame=frame)
        if p.name=='Jaw':
            p.rotation_euler.x=.115*sin(2*a)+.044*cos(3*a)
            p.keyframe_insert('rotation_euler',frame=frame)
rig.animation_data.action.name='Nyxara Slither'
scene.frame_set(0)
obj.select_set(True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(studio/'Nyxara.blend'))
bpy.ops.export_scene.gltf(filepath=str(public/'Nyxara.glb'),export_format='GLB',export_nla_strips_merged_animation_name='Nyxara Slither',use_selection=True,export_yup=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_force_sampling=True)
print('REST',obj.dimensions[:],len(mesh.vertices))
scene.render.engine='CYCLES'
scene.cycles.samples=3
scene.render.resolution_x=600
scene.render.resolution_y=600
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Night')
scene.world.color=(.045,.035,.084)
def aim(o):
    o.rotation_euler=(V((0,.02,.86))-o.location).to_track_quat('-Z','Y').to_euler()
for pt,power,c in [((-3,-4,4),390,(1,.84,1)),((3,-3,2.4),220,(.5,.8,1)),((0,2,2.4),400,(.6,.28,1))]:
    bpy.ops.object.light_add(type='AREA',location=pt)
    light=bpy.context.object
    light.data.energy=power
    light.data.size=3
    light.data.color=c
    aim(light)
bpy.ops.object.camera_add(location=(3,-6,3.6))
camera=scene.camera=bpy.context.object
camera.data.type='ORTHO'
camera.data.ortho_scale=3.55
aim(camera)
scene.render.filepath=str(studio/'temp/Nyxara-straight.png')
bpy.ops.render.render(write_still=True)







