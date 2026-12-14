"""Build colored head studies from the AI atlas. Run from build/boss-studio."""
import importlib.util, argparse, pathlib
import numpy as np
from PIL import Image, ImageDraw
import onnxruntime as ort
spec=importlib.util.spec_from_file_location('reconstruction',pathlib.Path(__file__).with_name('reconstruct-boss.py'))
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
out=pathlib.Path('references')
out.mkdir(exist_ok=True)
atlas=Image.open('../../public/art/bosses.png')
names=['Cinderwing','Skoll','Viridia','Aurelion','PaleRider','Vesper','Ravok','TorGranite','Nyxara','Calderon']
# Rough segmentation contours around horns, necks, and mane in atlas cell coordinates.
paths=[
[],
[(5,61),(25,32),(24,1),(42,12),(50,4),(60,11),(80,0),(78,27),(97,64),(75,88),(53,98),(28,88)],
[(1,42),(23,29),(32,30),(33,7),(49,0),(67,7),(71,32),(96,41),(99,64),(74,88),(50,98),(20,90),(1,66)],
[(2,53),(12,19),(37,9),(50,0),(69,8),(95,24),(98,64),(80,89),(49,99),(16,87)],
[(24,54),(40,13),(39,1),(55,9),(72,2),(95,27),(89,65),(98,88),(60,98),(50,57),(38,78),(22,69)],
[(9,13),(18,1),(38,6),(43,16),(55,15),(83,0),(94,14),(74,34),(82,52),(71,60),(86,95),(49,99),(12,94),(30,61),(18,40),(28,33)],
[(2,36),(8,10),(31,0),(37,12),(63,12),(77,0),(94,11),(98,38),(86,49),(98,77),(64,96),(49,99),(13,83),(5,57)],
[(2,53),(16,12),(37,10),(57,1),(79,10),(96,39),(94,79),(68,92),(52,99),(17,87)],
[(3,38),(12,14),(42,4),(50,0),(81,8),(96,29),(95,51),(72,78),(65,97),(32,98),(33,79),(9,54)],
[(9,60),(18,24),(28,0),(42,13),(52,1),(64,12),(72,1),(84,35),(98,77),(70,92),(51,99),(19,91)]]
opt=ort.SessionOptions()
opt.intra_op_num_threads=6
encoder,decoder=[ort.InferenceSession('triposr-'+key+'.onnx',sess_options=opt,providers=['CPUExecutionProvider']) for key in ['encoder-int8','decoder-fp32']]
for i in [5,1,6,8,3,4,7,2,9]:
    name=names[i]
    dest=out/(name+'.npz')
    if dest.exists():continue
    print(name,flush=True)
    x,y=i%5,i//5
    im=atlas.crop((round(x*atlas.width/5),round(y*atlas.height/2),round((x+1)*atlas.width/5),round((y+1)*atlas.height/2)))
    mask=Image.new('L',im.size)
    ImageDraw.Draw(mask).polygon([(a*im.width/100,b*im.height/100) for a,b in paths[i]],fill=255)
    im.putalpha(mask)
    path=out/(name+'.png')
    im.save(path)
    r.reconstruct(argparse.Namespace(image=path,output=dest,resolution=96,threshold=25),encoder,decoder)
