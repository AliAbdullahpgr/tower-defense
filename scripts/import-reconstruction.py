"""Run in Blender from the project root after reconstruct-boss.py."""
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

studio = Path('build/boss-studio').resolve()
import sys
batch = '--busts' in sys.argv or '--fullbody' in sys.argv
if batch:
    studio /= 'fullbody' if '--fullbody' in sys.argv else 'references'
def convert(path):
    data = np.load(path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    name = path.stem+'-TripoSR' if batch else 'Cinderwing-TripoSR'
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(data['vertices'].tolist(), [], data['quads'].tolist())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    color = mesh.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    rgb = data['color'].reshape(-1,3)
    color.data.foreach_set('color', np.column_stack((rgb**2.2, np.ones(len(rgb)))).astype('f').ravel())
    material = bpy.data.materials.new('Neural surface')
    material.use_nodes = True
    tree = material.node_tree
    node = tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Col'
    tree.links.new(node.outputs[0], tree.nodes['Principled BSDF'].inputs['Base Color'])
    mesh.materials.append(material)
    bpy.ops.export_scene.gltf(filepath=str(studio/(name+'.glb')), export_format='GLB')
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.045,.055,.075)
    for pos,energy in [((3,-2,4),340),((-2,2,3),260)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        lamp=bpy.context.object
        lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy=energy
        lamp.data.size=3
    bpy.ops.object.camera_add(location=(3,.45,.4))
    cam=scene.camera=bpy.context.object
    cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=2
    scene.render.engine='CYCLES'
    scene.cycles.samples=3
    scene.render.resolution_x=scene.render.resolution_y=420
    scene.render.filepath=str(studio/(name+'.png'))
    if not batch: bpy.ops.wm.save_as_mainfile(filepath=str(studio/(name+'.blend')))
    bpy.ops.render.render(write_still=True)
for path in (studio.glob('*.npz') if batch else [studio/'reconstruction.npz']):
    if not batch or not (studio/(path.stem+'-TripoSR.png')).exists():
        convert(path)
