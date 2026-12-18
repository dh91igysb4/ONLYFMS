"""North facade, based on the paired night and spring lane views and the upper landing."""
import math


def add_rear(box):
    # Angle is measured east to south in the main building frame.
    def radial(name, color, a, r0, r1, width, z0, z1, offset=0):
        box(name,color,r0,r1,offset-width/2,offset+width/2,z0,z1,math.radians(a),(175,32.5))

    for a in range(0,360,5):
        radial('Coping','c7bdb1',a,15.39,16.25,1.43,81.94,82.4)
        # The planting bed stops at the passage, leaving the rest of the lane open.
        if 155 <= a <= 260:
            radial('Basalt','60534a',a,15.85,21.65,1.90,-2.5,1.25)
            radial('Basalt','473c35',a,16.0,21.3,1.86,1.25,1.44)
            radial('Coping','dfdbca',a,20.88,21.87,1.92,1.36,1.78)
            for z in (-1.1,-.4,.3,1.0):
                radial('Basalt','302d2c',a,21.62,21.72,1.9,z,z+.061)
    for a in (235,220,205,190):
        for row,z in enumerate((10,27,44,61)):
            radial('Drum jambs','342827',a,15.8,16.07,2.52,z-4.45,z+4.45)
            radial('Drum panes',('34403f','577274','64797c','708392')[row],
                   a,16.071,16.102,1.68,z-3.93,z+3.94)
            for d in (-.97,.97):
                radial('Drum jambs','5b4036',a,16.03,16.37,.28,z-4.51,z+4.52,d)
                radial('Drum jambs','211d1d',a,16.06,16.22,.125,z-4.09,z+4.1,d*.84)
            radial('Drum jambs','281f20',a,16.09,16.23,1.82,z+1.6,z+1.88)
            radial('Drum jambs','857765',a,16.06,16.49,2.48,z-4.64,z-4.24)
            radial('Drum jambs','261d1d',a,16,16.45,2.45,z+4.13,z+4.50)
    # Upper landing in August. Dark returns, two ranks of curtain wall and bronze spandrel.
    box('Rear brick','956957',108,140,23.79,24.013,30.8,62)
    box('Rear brick','966c5d',140,143,23.79,32.1,0,62)
    for x in (113,122,131,140):
        box('Rear frames','29221e',x-1.35,x+1.35,23.51,23.8,39,48.4)
        box('Rear glass','3c4a4b',x-.98,x+.98,23.44,23.53,39.4,48)
        box('Rear frames','282425',x-1,x+1,23.32,23.46,45.7,46)
    box('Rear frames','1c2323',108,142,22.9,24.05,-1,31.6)
    for z,top,div,x0,x1,n in ((0,14,10.5,110,142,8),(19,31,26.6,108,142,10)):
        pitch=(x1-x0)/n
        for i in range(n):
            x=x0+i*pitch
            for lo,hi in ((z+.4,div),(div+.22,top-.22)):
                col=('366462','3b5a56','56817a','426963')[(i+int(lo))%4]
                box('Rear glass',col,x+.15,x+pitch-.14,22.65,22.92,lo,hi)
            box('Rear frames','192b2c',x-.12,x+.16,22.36,23.03,z,top)
        for h in (z+.16,div,top-.3):
            box('Rear frames','283738',x0,x1,22.38,22.96,h,h+.24)
    for x in (117.65,118.3,133.65,134.3):
        box('Rear frames','c1bfb1',x-.075,x+.075,21.94,22.45,3.45,6.16)
    for i in range(10):
        x=108+3.4*i
        box('Spandrel','906354',x,x+3.37,21.78,23.3,14.26,18.92)
    for z in (14,19,21.4,22.6):
        box('Rear frames','5d544c',107.85,142.2,21.61,21.99,z,z+.19)
    for x in range(108,143,3):
        box('Rear frames','403930',x-.065,x+.065,21.7,21.97,19,22.65)
    box('Coping','a59a89',107.85,142.2,21.7,23.85,18.88,19.18)
    box('Coping','9b9288',108,143,23.48,24.26,61.4,62.03)
    for a,b,h in ((10,108,68),(108,143,62)):
        for x in range(a,b,2):
            box('Rear frames','9b9c96',x,x+.108,24.16,24.35,h,h+4.66)
        box('Rear frames','b2b4ac',a,b,24.1,24.45,h+4.52,h+4.76)
    for x in (110,116,122):
        box('Roof vents','a19e95',x,x+5,28,31,62,66.3)
        for j in range(7):
            box('Roof vents','4a4946',x+.3,x+4.7,27.9,28.1,62.4+.49*j,62.7+.49*j)
    # Classroom ribbon overlooking the sports field.
    box('Coping','c3c3bb',148,385,51.59,52.1,55,72.1)
    for i in range(27):
        x=152+8.52*i
        box('Rear frames','2c2a29',x,x+5.7,51.36,51.66,59,68.72)
        box('Rear glass',('47575a','324044','40565f')[i%3],x+.24,x+5.5,51.25,51.4,59.26,68.4)
        box('Rear frames','202526',x+2.74,x+2.96,51,51.43,59.2,68.5)
        box('Rear frames','232826',x,x+5.7,51,51.46,65.86,66.08)
        box('Coping','b0a99a',x-.32,x+6,50.57,51.7,58.57,59.1)
    box('Rear frames','4a453e',148,385,51.1,52,71.5,72.14)
    # The small gable at the end of the service lane (photos 06 and 33).
    box('Rear frames','777a74',235.66,236.1,2,20,-1,19.86)
    for y in (2.36,11):
        box('Service doors','d4d2c6',235.46,235.72,y,y+8.42,.06,19.35)
        box('Rear frames','4f5250',235.23,235.46,y+7.85,y+8.01,7.79,9.14)
    for j in range(23):
        h=21+min(j,22-j)*.385
        box('Coping','a9c4d2',233.67,236.1,j,j+1,h-.18,h+.85)

    # Rounded curtain wall at the end of the east wing.
    for cy,first in ((58,180),(70,0)):
        for angle in range(first,first+180,12):
            a=math.radians(angle+6)
            def panel(name,col,r0,r1,w,b,t):
                box(name,col,r0,r1,-w/2,w/2,b,t,a,(400,cy))
            for i in range(4):
                z=3+i*17
                panel('East glass',('729f99','80aead','76a5a8','84b5b8')[(i+angle//12)%4],
                      14.4,14.62,3.11,z,z+17)
                for h in (z,z+6,z+11):
                    panel('East frame','b7c7c5',14.62,14.78,3.15,h,h+(.72 if h==z else .14))
            panel('East frame','d5dfde',14.61,14.97,.23,2,74)
            panel('East frame','e3ebea',14.39,14.92,3.15,70,73.7)
    for x in (385.35,414.65):
        box('East glass','7cacaa',x-.08,x+.08,58,70,3,70)
        for y in (58,61,64,67,70):
            box('East frame','dae5e4',x-.2,x+.2,y-.14,y+.14,3,72)
        for z in range(3,73,5):
            box('East frame','bdcfcd',x-.14,x+.14,58,70,z,z+.26)
