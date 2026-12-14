import bpy,math
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.world=bpy.data.worlds.new('Night')
s.world.color=(.009,.019,.04)
for i,name in enumerate('Cinderwing Skoll Viridia Aurelion PaleRider Vesper Ravok TorGranite Nyxara Calderon'.split()):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(Path('public/art/bosses',name+'.glb').resolve()))
    items=list(bpy.context.selected_objects)
    rig=bpy.data.objects.new(name+' mount',None)
    s.collection.objects.link(rig)
    for o in items:
        if not o.parent:o.parent=rig
    rig.rotation_euler.z=-.51
    bpy.context.view_layer.update()
    corners=[o.matrix_world@Vector(v) for o in items if o.type=='MESH' for v in o.bound_box]
    lo,hi=[Vector([fn(v[k] for v in corners) for k in range(3)]) for fn in [min,max]]
    sc=min(2.86/(hi.x-lo.x),2.16/(hi.z-lo.z))
    rig.scale=(sc,)*3
    rig.location=Vector(((i%5-2)*3.26,0,1.48-2.96*(i//5)))-(lo+hi)*(.5*sc)
for pos,power,color in [((-4,-6,6),1770,(1,.82,.67)),((6,-4,4),1150,(.8,.9,1)),((0,2,5),2300,(.49,.67,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    l=bpy.context.object;l.data.energy=power;l.data.size=9;l.data.color=color;l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-22,5))
cam=s.camera=bpy.context.object
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=16.5
s.render.engine='CYCLES';s.cycles.samples=5;s.cycles.use_denoising=True
s.render.resolution_x=1650;s.render.resolution_y=645;s.render.resolution_percentage=100
s.render.filepath=str(Path('build/boss-studio/Roster.png').resolve())
bpy.ops.render.render(write_still=True)
