"""Winter deciduous trees and ground planting. Dimensions in survey voxels."""
from math import cos, sin, tau
from random import Random


def bare(g,x,y,h,r):
    rng=Random(int(311*x+7*y))
    bark='55433a'
    z=g.height(x,y)-.42
    def shoot(p,angle,length,rise,width,depth):
        X,Y,Z=p
        q=X+length*cos(angle),Y+length*sin(angle),Z+rise
        g.rod(bark,p,q,width,5)
        if not depth:return
        for side in (-1,1):
            shoot(q,angle+side*rng.uniform(.13,1.05),length*rng.uniform(.49,.87),
                  rise*rng.uniform(.47,.96),width*.54,depth-1)
    def origin(i):return x+r*.057*sin(i*.81),y+r*.06*cos(i),z+h*i*.113
    for j in range(7):
        g.rod(bark,origin(j),origin(j+1),h*(.022-.0022*j),7)
        if j>=2:
            for k in (0,1):
                shoot(origin(j),j*2.4+k*3,r*(.48-j*.039),h*(.23-.018*j),h*(.014-.0014*j),3)
    g.obstacles.append([x-.5,x+.5,y-.5,y+.5,z,z+h*.65])


def verge(g,x,y,width,depth,amount):
    rng=Random(round(17*x+y))
    for _ in range(amount):
        u,v=x+rng.random()*width,y+rng.random()*depth
        z=g.height(u,v)+.06
        r=rng.uniform(.64,1.7)
        c=rng.choice(('764e35','9a7841','745638','6e583b','976a4a','897741'))
        for i in range(9):
            a=tau*i/9
            b=a+1.26
            g.face(c,(u+.25*cos(b),v+.25*sin(b),z-.25),
                   (u-.25*cos(b),v-.25*sin(b),z-.25),(u+r*.54*cos(a),v+r*.54*sin(a),z+r*rng.uniform(.6,1.38)))
