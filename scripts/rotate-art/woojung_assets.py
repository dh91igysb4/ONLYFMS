"""Generate repeatable facade and paving maps for the dormitory. Run with system Python."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(214)
n = 1024
y, x = np.mgrid[:n, :n]

def noise(scale):
    a = rng.normal(0, 1, (scale, scale)).astype(np.float32)
    return np.array(Image.fromarray(a).resize((n,n),Image.Resampling.BICUBIC))

def tiles(name, pitch, count, gap, offset, base, mortar, variation, grain):
    dx, dy = x * pitch / n, y * count / n
    dx += np.floor(dy)%2*offset
    tone = rng.normal(size=(count,pitch))[dy.astype(int),dx.astype(int)%pitch]
    distance = np.minimum(np.minimum(dx%1,1-dx%1)/pitch,np.minimum(dy%1,1-dy%1)/count)*n
    coverage = np.clip(distance - gap/2 + .5 + noise(340)*.18,0,1)
    value = variation*tone+noise(80)*2+noise(15)*3+noise(n)*grain
    value += 7*np.exp(-((distance-gap/2-1.2)**2))
    c = np.array(mortar)+(np.array(base)-np.array(mortar))*coverage[:,:,None]+value[:,:,None]
    img=Image.fromarray(c.clip(0,255).astype('uint8'))
    if name!='rose':img=img.resize((640,640),Image.Resampling.LANCZOS)
    img.save(out/(name+'.jpg'),quality=91 if name=='rose' else 84)
tiles('rose',16,44,4.2,.5,[141,84,73],[208,185,161],9,9)
tiles('court',16,32,2.3,.5,[156,94,79],[89,78,72],10,8)
tiles('walk',9,12,1.5,0,[198,187,169],[115,108,105],6,7)
tiles('stone',5,9,1,0,[171,169,166],[125,121,115],4,12)
for key,c in [('roof',[75,151,122]),('lawn',[96,116,59]),('turf',[40,87,67])]:
    intensity=noise(10)*5+noise(65)*3+noise(900)*(19 if key!='roof' else 4)
    if key=='roof':
        intensity-=np.clip(noise(6)-.6,0,2)*12
    Image.fromarray((np.array(c)+intensity[:,:,None]).clip(0,255).astype('uint8')).save(out/(key+'.jpg'),quality=80)
