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
        ('sand',[209,195,166],10),('track',[156,54,36],14),('grass',[98,119,66],16),
        ('turf',[32,73,44],17),('turf2',[45,81,45],18),('concrete',[165,159,145],9),
        ('rearbrick',[91,78,78],9)]:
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
        rgb[joint]=([139,126,119] if name=='rearbrick' else [187,167,145])+v[joint,None]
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

# Standalone transparent lettering embedded in the site GLB. No photographs.
def lettering(key, size, runs):
    im=Image.new('RGBA',size)
    draw=ImageDraw.Draw(im)
    for text,x,y,height,colour in runs:
        font=ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc',height,index=7)
        draw.text((x,y),text,font=font,fill=colour,anchor='mm')
    im.save(out/(key+'.png'))

cream='#fffbed'
gold='#e5c287'
brown='#49392b'
lettering('sign-library',(1024,256),[('학술정보관',512,120,150,gold)])
lettering('eco',(600,282),[('생 태 연 못',300,88,89,'#c1e4b5'),('Eco  Pond',300,206,55,cream)])
lettering('center',(1536,196),[('경기도교육청   미래과학교육원',768,94,107,cream)])
lettering('road-sign',(1280,300),[('장안구청',195,126,83,cream),('수일중학교',615,126,79,cream),('경기과학고교',1050,126,68,cream),
    ('←',195,216,88,cream),('↑',615,216,88,cream),('→',1050,216,88,cream)])
lettering('pond-care',(420,192),[('주의',206,48,72,cream),('들어가지 마시오',209,134,45,cream)])
lettering('drive',(768,192),[('일 방 통 행',384,88,143,cream)])
lettering('field',(1664,224),[('경 기 과 학 고 등 학 교',832,100,151,cream)])
lettering('lanes',(1024,384),[(str(i+1),128+i*256,178,294,cream) for i in range(4)])
lettering('fence',(1536,176),[('운동장 내에서 자전거와 킥보드를 타지 마세요',768,81,73,'#9b3622')])
for key,text,sub in [('eastpost','경기과학고등학교','과학영재학교'),('westpost','미래과학교육원','경기도교육청')]:
    lettering(key,(252,1104),[(ch,166,65+128*i,112,brown) for i,ch in enumerate(text)]+
              [(ch,48,51+72*i,62,brown) for i,ch in enumerate(sub)])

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

# Generate two evergreen sprigs for the hedge. Multiple inclined planes carry
# these silhouettes on each shoot, with a darker solid core underneath.
def juniper(name, base):
    rng = np.random.default_rng(210)
    sprig = Image.new('RGBA',(256,320),(*base,0))
    pen = ImageDraw.Draw(sprig)
    def twig(x,y,length,angle,level):
        tilt = angle+rng.uniform(-.09,.09)
        dx,dy = np.sin(tilt)*length,-np.cos(tilt)*length
        v = rng.uniform(.75,1.24)*(1.23-.10*level-y/815)
        shade = tuple(int(min(255,k*v)) for k in base)
        pen.line((x,y,x+dx,y+dy),fill=shade,width=level+2)
        if level:
            for t in np.linspace(.2,.95,4+level):
                for sign in (-1,1):
                    twig(x+dx*t,y+dy*t,length*(.53-.37*t)*rng.uniform(.75,1.24),
                         .76*tilt+sign*rng.uniform(.29,.85),level-1)
    for a in (-.39,.4,-.13,.19,0):
        twig(128,316,268-abs(a)*180,a,3)
    sprig.save(out/(name+'.png'))
juniper('juniper',(47,84,33))
juniper('juniper-lime',(132,133,34))
