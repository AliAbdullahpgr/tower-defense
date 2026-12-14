"""Local TripoSR image reconstruction. Uses CPU ONNX Runtime, Pillow and NumPy.
Run from a working directory containing the Modelado TripoSR ONNX pair.
Input should be a centered cutout on transparent or black. Writes a colored mesh for Blender.
"""
import argparse, time, os
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image

def nets(field, level):
    # Place a vertex at the centroid of edge crossings in each active cell.
    n = len(field)
    mask = field > level
    active = np.zeros((n-1,)*3,dtype=bool)
    for i in np.ndindex(2,2,2):
        active |= mask[:-1,:-1,:-1] != mask[tuple(slice(j,j+n-1) for j in i)]
    xyz = np.argwhere(active)
    ids = np.full(mask.shape,-1,dtype=np.int32)
    ids[tuple(xyz.T)] = np.arange(len(xyz))
    pos = np.zeros(xyz.shape,dtype=np.float32)
    count=np.zeros(len(pos),np.float32)
    quads=[]
    for d in range(3):
        a,b,c = np.roll(np.eye(3,dtype=np.int32),-d,axis=0)
        for offset in (b*0,b,c,b+c):
            u=xyz+offset
            v=u+a
            f=field[tuple(u.T)]-level
            g=field[tuple(v.T)]-level
            hit=(f>0)!=(g>0)
            pos[hit]+=u[hit]+a*(f[hit]/(f[hit]-g[hit]))[:,None]
            count[hit]+=1
        hit=np.argwhere(np.diff(mask,axis=d))
        hit=hit[(hit.min(1)>0)&(hit.max(1)<n-1)]
        q=np.column_stack([ids[tuple((hit-off).T)] for off in (b+c,c,0,b)])
        flip=~mask[tuple(hit.T)]
        q[flip]=q[flip,::-1]
        quads.append(q)
    return pos/count[:,None], np.concatenate(quads)

def reconstruct(args,encoder,decoder):
    t=time.time()
    im=Image.open(args.image).convert('RGBA')
    if im.getextrema()[3]==(255,255):
        data=np.array(im)
        data[data[:,:,:3].max(2)<=3,3]=0
        im=Image.fromarray(data)
    im=im.crop(im.getbbox())
    im.thumbnail((435,435),Image.Resampling.LANCZOS)
    base=Image.new('RGB',(512,512),(128,128,128))
    base.paste(im,((512-im.width)//2,(512-im.height)//2),im)
    base.save('input-preview.png')
    data=np.asarray(base,dtype=np.float32).transpose(2,0,1)[None]/255
    plane=encoder.run(None,{encoder.get_inputs()[0].name:data})[0].reshape(1,3,40,64,64)
    print('encoded', plane.shape, time.time()-t,flush=True)
    n=args.resolution
    field=np.zeros((n,n,n),dtype=np.float32)
    scale=1.74/(n-1)
    for i in range(0,n,4):
        pts=np.indices((min(n-i,4),n,n),dtype=np.float32).reshape(3,-1).T
        pts[:,0]+=i
        field[i:i+4]=decoder.run(['density'],{'triplane':plane,'points':pts*scale-.87})[0].reshape(-1,n,n)
    print('sampled',field.min(),field.max(),time.time()-t,flush=True)
    verts,quads=nets(field,args.threshold)
    verts=verts*scale-.87
    colors=np.concatenate([decoder.run(['color'],{'triplane':plane,'points':p})[0] for p in np.array_split(verts,1+len(verts)//120000)])
    np.savez(args.output,vertices=verts,quads=quads,color=colors.clip(0,1))
    print('reconstructed',verts.shape,quads.shape,time.time()-t)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('image')
    parser.add_argument('--resolution',type=int,default=192)
    parser.add_argument('--output',default='reconstruction.npz')
    parser.add_argument('--threshold',type=float,default=25)
    args=parser.parse_args()
    options=ort.SessionOptions()
    options.intra_op_num_threads=5
    def model(name):
        return ort.InferenceSession('triposr-'+name+'.onnx',sess_options=options,providers=['CPUExecutionProvider'])
    encoder=model('encoder-int8')
    reconstruct(args,encoder,model('decoder-fp32'))
if __name__=='__main__':main()
