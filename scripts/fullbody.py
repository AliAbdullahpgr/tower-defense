"""Build colored full-body studies from individual concept images. Run from build/boss-studio."""
import importlib.util, argparse, pathlib
import subprocess, sys
import onnxruntime as ort
spec=importlib.util.spec_from_file_location('reconstruction',pathlib.Path(__file__).with_name('reconstruct-boss.py'))
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
out=pathlib.Path('fullbody')
out.mkdir(exist_ok=True)
names=['Skoll','Viridia','Aurelion','PaleRider','Vesper','Ravok','TorGranite','Nyxara','Calderon']
opt=ort.SessionOptions()
opt.intra_op_num_threads=6
encoder,decoder=[ort.InferenceSession('triposr-'+key+'.onnx',sess_options=opt,providers=['CPUExecutionProvider']) for key in ['encoder-int8','decoder-fp32']]


for name in names:
    dest=out/(name+'.npz')
    if dest.exists():
        continue
    print(name,flush=True)
    r.reconstruct(argparse.Namespace(image=out/(name+'.png'),output=dest,resolution=112,threshold=25),encoder,decoder)
subprocess.run([sys.argv[1],'-b','--factory-startup','--python-exit-code','1','-P','scripts/import-reconstruction.py','--','--fullbody'],cwd='../..',check=True)
