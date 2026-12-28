"""Builds dye_mask.png (R = dyed hair, G = cloth) for the bust rig.

Run from apps/companion:  python3 ../../tools/asset-pipeline/build_dye_mask.py
The component numbers below belong to the current torso.png; new art needs new picks.
"""
from collections import deque

import numpy as np
from PIL import Image,ImageDraw,ImageFilter
A='art/nami-bust-v1/'
t=np.array(Image.open(A+'torso.png').convert('RGBA')).astype(int); p=np.array(Image.open('../../assets/characters/nami-bust-v1/preview.png').convert('RGB').resize((1024,1024))).astype(int)


def components(m):
    """4-connected components, numbered in row order from 1."""
    lab=np.zeros(m.shape,int);n=0
    for y,x in zip(*np.nonzero(m)):
        if lab[y,x]: continue
        n+=1;lab[y,x]=n;q=deque([(y,x)])
        while q:
            u,v=q.popleft()
            for a,c in((u+1,v),(u-1,v),(u,v+1),(u,v-1)):
                if 0<=a<m.shape[0] and 0<=c<m.shape[1] and m[a,c] and not lab[a,c]: lab[a,c]=n;q.append((a,c))
    return lab


lab=components((t[...,3]>60)&(t[...,0]>70)&(t[...,0]>t[...,1]*2.2)&(t[...,0]>t[...,2]*2.2))
T=lambda pts:[(60+x/1.5,440+y/1.5) for x,y in pts]
def poly(pts):
    im=Image.new('L',(1024,1024));ImageDraw.Draw(im).polygon([tuple(q) for q in pts],fill=255);return np.array(im)>0
r,g,b=[p[...,i] for i in range(3)]
red=(r>70)&(r>g*2.0)&(r>b*2.0)
hair=np.isin(lab,[1,4,7,53,58,59,64,69,85])
hair|=(lab==8)&poly(T([(470,-60),(520,-60),(505,150),(490,262),(466,262),(455,205),(428,150)]))
hair|=(lab==19)&~poly(T([(926,60),(1060,60),(1060,262),(908,262),(922,196)]))
# head: everything red inside the headband that is not headphones, skin or eyes
yy,xx=np.mgrid[0:1024,0:1024]
inner=(((xx-527)/172.)**2+((yy-262)/190.)**2)<1
side=(yy>300)&(yy<560)&(((xx>372)&(xx<430))|((xx>630)&(xx<672)))
far=(yy>380)&(yy<470)&((xx<318)|(xx>742))
hair|=red&(yy<520)&(inner|side|far)&~((yy>285)&(yy<470)&(xx>430)&(xx<640))
cloth=(yy>505)&(abs(t[...,0]-34)<9)&(abs(t[...,1]-24)<8)&(abs(t[...,2]-25)<8)&(t[...,0]-t[...,1]>4)&(t[...,3]>40)
cloth&=~((xx>868)&(yy>600)&(yy<800))&~((xx<178)&(yy>540)&(yy<860))&~((xx>905)&(yy<900))
hair&=~(((xx>396)&(xx<440)&(yy>282)&(yy<400))|((xx>630)&(xx<662)&(yy>300)&(yy<392)))
cloth=np.array(Image.fromarray((cloth*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(7)))>127
def soft(m,rad): return Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5 if rad else 3)).filter(ImageFilter.GaussianBlur(.8))
out=Image.merge('RGB',(soft(hair,1),soft(cloth,0),Image.new('L',(1024,1024))))
out.save(A+'dye_mask.png')
