"""Generate reproducible tile maps in addition to woojung_assets.py."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageFont, ImageDraw

out=Path(sys.argv[1])
rng=np.random.default_rng(712)
n=768
y,x=np.mgrid[:n,:n]
def noise(n0):
    return np.asarray(Image.fromarray(rng.normal(size=(n0,n0)).astype('f')).resize((n,n),Image.Resampling.BICUBIC))
for name,c,grain in [
        ('brick',[112,70,60],8),('sandbrick',[174,125,92],9),('asphalt',[87,86,82],9),
        ('sand',[209,195,166],10),('track',[162,70,55],8),('grass',[98,119,66],16),
        ('turf',[37,86,65],14),('turf2',[44,99,76],13),('concrete',[165,159,145],9)]:
    v=noise(768)*grain+noise(6)*3+noise(35)*2
    if name=='concrete':
        v+=noise(17)[:,x[0]//4]*2
        v[(y%384<2)|(x%384<2)]-=28
        v[(x%192-96)**2+(y%192-96)**2<14]-=57
    rgb=np.array(c)+v[:,:,None]
    if 'brick' in name:
        row=y*40/n; col=x*14/n+(row.astype(int)%2)*.5
        rgb+=rng.normal(0,9,(40,14))[row.astype(int),col.astype(int)%14,None]
        joint=(col%1<.052)|(row%1<.12)
        rgb[joint]=[187,167,145]+v[joint,None]
    Image.fromarray(rgb.clip(0,255).astype('uint8')).save(out/(name+'.jpg'),quality=86)
net=Image.new('RGBA',(128,128),(38,79,55,0))
draw=ImageDraw.Draw(net)
draw.line((0,0,128,0),fill='#255039',width=6)
draw.line((0,0,0,128),fill='#2e5f41',width=6)
net.save(out/'net.png')
for key,w,lines in [('changjo',1024,[('창   조   관',132,85),('Changjo Hall',61,206)]),('greenclub',948,[('Green Club',148,125)])]:
    im=Image.new('RGBA',(w,256))
    draw=ImageDraw.Draw(im)
    for string,size,v in lines:
        f=ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc',size,index=6)
        draw.text((w/2+4,v+6),string,font=f,fill='#312a22',anchor='mm',stroke_width=3)
        draw.text((w/2,v),string,font=f,fill='#dbc08a',anchor='mm')
    im.save('public/campus3d/sign-'+key+'.png')

# Modulate the generated ground atlas without changing alignment or walk heights.
ground=np.array(Image.open('public/campus3d/ground.jpg').convert('RGB'))
h,w=ground.shape[:2]
v=np.zeros((h,w),dtype='f')
for freq,amt in [(45,4),(260,2.6),(1100,3.9),(3650,7.2)]:
    a=Image.fromarray(rng.normal(size=(freq,freq)).astype('f')).resize((w,h),Image.Resampling.BILINEAR)
    v+=np.array(a)*amt
green=(ground[:,:,1].astype(int)>ground[:,:,0]+18.)&(ground[:,:,1].astype(int)>ground[:,:,2]+25.)
green&=(np.arange(w)[None,:]<2394)|(np.arange(w)[None,:]>3000)|(np.arange(h)[:,None]>1510)
ground[green]=np.array([102,126,66],dtype='uint8')
Image.fromarray(np.clip(ground+v[:,:,None],0,255).astype('uint8')).save(out/'campus-ground.jpg',quality=83)
