"""Run with Blender -b -P scripts/rig-hybrid.py after building both dragon sources."""
import bpy, numpy as np
from pathlib import Path
from mathutils import Vector
studio=Path('build/boss-studio').resolve()
bpy.ops.wm.open_mainfile(filepath=str(studio/'Cinderwing.blend'))
scene=bpy.context.scene
rig=next(o for o in scene.objects if o.type=='ARMATURE')
rig.hide_set(False)
# Keep the custom head for crisp horns, emissive eyes and a hinged jaw.
import bmesh
head=next(o for o in scene.objects if o.type=='MESH')
bm=bmesh.new()
bm.from_mesh(head.data)
bm.verts.ensure_lookup_table()
remove=[bm.verts[v.index] for v in head.data.vertices if not any(head.vertex_groups[g.group].name in ('Skull','Jaw') for g in v.groups)]
bmesh.ops.delete(bm,geom=remove,context='VERTS')
for vert in bm.verts:
    vert.co.z+=.196
    vert.co.y+=.088
bm.to_mesh(head.data)
bm.free()
head.parent=None
head.select_set(False)
data=np.load(studio/'reconstruction.npz')
a,b,c=data['vertices'].T
x=.55*(a-.18)+.835*(b+.095)
z=.835*(a-.18)-.55*(b+.095)
y=c-c.min()
# Match the custom rig's forward axis and height.
v=np.column_stack((x,-z,y))*2.24
# Taper the reconstructed neck inside the replacement skull.
blend=np.clip((y-.535)/.065,0,1)*np.clip((z+.015)/.075,0,1)
v=v*(1-blend[:,None])+np.array([0,-.39,1.4])*blend[:,None]*.96+v*blend[:,None]*.04
mesh=bpy.data.meshes.new('Ember scales')
mesh.from_pydata(v.tolist(),[],data["quads"][blend[data["quads"]].min(axis=1)<.999].tolist())
mesh.update()
body=bpy.data.objects.new('Cinderwing Hybrid',mesh)
scene.collection.objects.link(body)
bpy.context.view_layer.objects.active=body
body.select_set(True)
bpy.ops.object.shade_smooth()
col=mesh.color_attributes.new(name='Col',type='FLOAT_COLOR',domain='POINT')
rgb=data['color'].reshape(-1,3)
rgb=np.clip((rgb*1.23-.035)*[1.05,.78,.8],0,1)
col.data.foreach_set('color',np.column_stack((rgb**2.2,np.ones(len(rgb)))).astype('f').ravel())
mat=bpy.data.materials.new('Volcanic crimson')
mat.use_nodes=True
nodes=mat.node_tree.nodes
shader=nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value=.52
node=nodes.new('ShaderNodeVertexColor')
node.layer_name='Col'
mat.node_tree.links.new(node.outputs[0],shader.inputs['Base Color'])
mesh.materials.append(mat)
groups={bone.name:body.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
def ramp(val,lo,hi):
    u=max(0,min(1,(val-lo)/(hi-lo)))
    return u*u*(3-2*u)
for i,(l,h,f) in enumerate(zip(x.tolist(),y.tolist(),z.tolist())):
    side='L' if l>0 else 'R'
    weights={}
    free=1
    def take(key,amount):
        global free
        weights[key]=free*amount
        free*=1-amount
    take('Wing.'+side,ramp(h,.27,.36)*ramp(abs(l),.071,.16)*ramp(f,.17,.075))
    tail=ramp(-f,.2,.32)*ramp(h,.36,.26)
    t=max(0,min(4.999,(-f-.24)*13))
    take('Tail.'+str(int(t)+1),tail*(t%1))
    take('Tail.'+str(int(t)),tail)
    limb=('Fore.' if f>0 else 'Hind.')+side
    leg=max(ramp(h,.28,.15),ramp(abs(l),.05,.14)*ramp(h,.36,.22))
    take('Foot.'+limb,ramp(h,.105,.046))
    take('Shin.'+limb,ramp(h,.19,.11)*leg)
    take(limb,leg)
    take('Jaw',ramp(f,.18,.235)*ramp(h,.595,.55)*ramp(h,.49,.54))
    take('Skull',ramp(h,.51,.599))
    take('Neck',ramp(h,.35,.49)*ramp(f,-.02,.11))
    take('Chest',1)
    top=sorted(weights.items(),key=lambda p:-p[1])[:4]
    total=sum(w for _,w in top)
    for key,w in top:
        if w>0:groups[key].add([i],w/total,'REPLACE')
dec=body.modifiers.new('Reduce density','DECIMATE')
dec.ratio=.64
bpy.ops.object.modifier_apply(modifier=dec.name)
body.modifiers.new('Walk','ARMATURE').object=rig
scene.frame_set(1)
bpy.ops.export_scene.gltf(filepath=str(Path('public/art/bosses/CinderwingHybrid.glb').resolve()),export_format='GLB',export_vertex_color='ACTIVE',export_animations=True,export_force_sampling=True,export_cameras=False,export_lights=False)
scene.render.resolution_percentage=58
scene.render.filepath=str(studio/'Hybrid.png')
bpy.ops.wm.save_as_mainfile(filepath=str(studio/'CinderwingHybrid.blend'))
bpy.ops.render.render(write_still=True)

