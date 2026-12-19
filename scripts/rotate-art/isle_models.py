"""섬 에셋 복셀 모델(1복셀 = 그림 1픽셀 ≈ 7 cm, 캐릭터 키 24). 색은 지금 houseArt·sprites 팔레트를 따른다."""
import math
import numpy as np
from voxlib import Model

BASE = {
    'k': '#3b2a1e', 'b': '#7fb8d8', 'B': '#cdeaf7', 'f': '#f4efe4', 'F': '#c9bfae', 'd': '#7a5233', 'D': '#5a3b24',
    'y': '#e8c55a', 's': '#b3b7ba', 'S': '#80868b', 'c': '#a8503c', 'C': '#7d3a2c', 'p': '#5f8f4a', 'o': '#e2735a', 'O': '#f2c94c',
}


class House:
    """벽 상자 [x0,x1)×[y0,y1)×[0,h). 앞면 = y1-1(카메라 0°에서 보이는 면)."""

    def __init__(self, m, x0, x1, y0, y1, h):
        self.m, self.x0, self.x1, self.y0, self.y1, self.h = m, x0, x1, y0, y1, h

    def walls(self, colf):
        """colf(z) → 그 높이의 벽 색 이름"""
        for z in range(self.h):
            self.m.box(self.x0, self.x1, self.y0, self.y1, z, z + 1, colf(z))

    def skin(self, z0, z1, c, inset=0):
        """겉면 한 겹만 칠한다(모서리 inset칸은 남긴다)"""
        m, a, b, e, g = self.m, self.x0 + inset, self.x1 - inset, self.y0 + inset, self.y1 - inset
        m.paint(a, b, self.y0, self.y0 + 1, z0, z1, c); m.paint(a, b, self.y1 - 1, self.y1, z0, z1, c)
        m.paint(self.x0, self.x0 + 1, e, g, z0, z1, c); m.paint(self.x1 - 1, self.x1, e, g, z0, z1, c)

    def face(self, side):
        """side: F(앞) B(뒤) L R → (고정축 이름, 고정값, 바깥 방향)"""
        return {'F': ('y', self.y1 - 1, 1), 'B': ('y', self.y0, -1), 'L': ('x', self.x0, -1), 'R': ('x', self.x1 - 1, 1)}[side]

    def fpaint(self, side, a0, a1, z0, z1, c, out=0, solid=False):
        """면 위 가로 a0~a1(그 면의 가로 축 좌표), 높이 z0~z1. out>0이면 바깥으로 out칸 돌출 상자"""
        ax, v, o = self.face(side)
        if out:
            v0, v1 = (v + 1, v + 1 + out) if o > 0 else (v - out, v)
            if ax == 'y':
                self.m.box(a0, a1, v0, v1, z0, z1, c)
            else:
                self.m.box(v0, v1, a0, a1, z0, z1, c)
        elif ax == 'y':
            (self.m.box if solid else self.m.paint)(a0, a1, v, v + 1, z0, z1, c)
        else:
            (self.m.box if solid else self.m.paint)(v, v + 1, a0, a1, z0, z1, c)

    def window(self, side, a, z, w=10, h=11, shutters=None, flower=False, cross=True):
        self.fpaint(side, a - 1, a + w + 1, z - 1, z + h + 1, 'k')
        self.fpaint(side, a, a + w, z, z + h, 'f')
        self.fpaint(side, a + 1, a + w - 1, z + 1, z + h - 1, 'b')
        self.fpaint(side, a + 1, a + 3, z + h - 3, z + h - 1, 'B')
        if cross:
            self.fpaint(side, a + w // 2, a + w // 2 + 1, z + 1, z + h - 1, 'f')
            self.fpaint(side, a + 1, a + w - 1, z + h // 2, z + h // 2 + 1, 'f')
        if shutters:
            self.fpaint(side, a - 4, a - 1, z, z + h, shutters, out=1)
            self.fpaint(side, a + w + 1, a + w + 4, z, z + h, shutters, out=1)
        self.fpaint(side, a - 1, a + w + 1, z - 2, z - 1, 'f', out=1)
        if flower:
            self.fpaint(side, a - 1, a + w + 1, z - 5, z - 2, 'D', out=2)
            for i in range(a, a + w, 2):
                self.fpaint(side, i, i + 1, z - 2, z - 1, 'p', out=2)
                self.fpaint(side, i, i + 1, z - 1, z, 'o' if (i // 2) % 2 else 'O', out=1)

    def door(self, side, a, w, h, arch=False, planks=True, glass=False, color='d'):
        """벽을 한 칸 파고 문을 넣는다"""
        ax, v, o = self.face(side)
        cx = a + (w - 1) / 2
        for z in range(h):
            for x in range(a, a + w):
                if arch and z >= h - 6 and (x - cx) ** 2 / (w / 2) ** 2 + (z - (h - 6)) ** 2 / 36 > 1:
                    continue
                edge = x in (a, a + w - 1) or z == 0
                c = 'k' if edge else ('D' if planks and (x - a) % 4 == 1 else color)
                if glass and h - 12 <= z < h - 4 and a + 3 <= x < a + w - 3:
                    c = 'b' if z < h - 6 else 'B'
                if ax == 'y':
                    self.m.carve(x, x + 1, v, v + 1, z, z + 1); self.m.box(x, x + 1, v - o, v - o + 1, z, z + 1, c)
                else:
                    self.m.carve(v, v + 1, x, x + 1, z, z + 1); self.m.box(v - o, v - o + 1, x, x + 1, z, z + 1, c)
        self.fpaint(side, a + w - 4, a + w - 3, h // 2, h // 2 + 2, 'y')


def gable_roof(m, x0, x1, y0, y1, eave_z, rise, cols, axis='x', thick=2, band=4, ridge='q', gable_wall=None, wall_box=None):
    """용마루가 axis 방향인 박공 지붕. [x0,x1)×[y0,y1)는 처마 포함 범위. cols=(밝은, 어두운, 테)"""
    r, R, q = cols
    if axis == 'x':
        mid, half = (y0 + y1) / 2, (y1 - y0) / 2
    else:
        mid, half = (x0 + x1) / 2, (x1 - x0) / 2
    slope = rise / half
    for i in range(int(y0 if axis == 'x' else x0), int(y1 if axis == 'x' else x1)):
        d = abs(i + 0.5 - mid)
        zt = eave_z + rise - d * slope
        z1 = int(round(zt)) + 1
        sgn = 1 if i + 0.5 > mid else -1
        n = (0, sgn * slope, 1.0) if axis == 'x' else (sgn * slope, 0, 1.0)
        n = np.array(n) / np.linalg.norm(n)
        bnd = int((half - d) / band)
        c = q if (half - d) % band < 1 else (R if bnd % 2 else r)
        if axis == 'x':
            m.box(x0, x1, i, i + 1, z1 - thick, z1, c, n=n)
            m.paint(x0, x0 + 1, i, i + 1, z1 - thick, z1, q); m.paint(x1 - 1, x1, i, i + 1, z1 - thick, z1, q)
        else:
            m.box(i, i + 1, y0, y1, z1 - thick, z1, c, n=n)
            m.paint(i, i + 1, y0, y0 + 1, z1 - thick, z1, q); m.paint(i, i + 1, y1 - 1, y1, z1 - thick, z1, q)
        if wall_box and gable_wall:
            wx0, wx1, wy0, wy1, wh = wall_box
            top = int(round(zt)) - thick + 1
            if axis == 'x' and wy0 <= i < wy1 and top > wh:
                for x in (wx0, wx1 - 1):
                    m.box(x, x + 1, i, i + 1, wh, top, gable_wall(i, top))
            if axis == 'y' and wx0 <= i < wx1 and top > wh:
                for y in (wy0, wy1 - 1):
                    m.box(i, i + 1, y, y + 1, wh, top, gable_wall(i, top))
    top = eave_z + rise
    if axis == 'x':
        m.box(x0, x1, int(mid) - 1, int(mid) + 1, top, top + 2, ridge, n=(0, 0, 1))
    else:
        m.box(int(mid) - 1, int(mid) + 1, y0, y1, top, top + 2, ridge, n=(0, 0, 1))


def hip_roof(m, x0, x1, y0, y1, eave_z, rise, cols, thick=2, band=4):
    r, R, q = cols
    hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
    slope = rise / hy
    for x in range(x0, x1):
        for y in range(y0, y1):
            dx = hx - abs(x + 0.5 - (x0 + hx))
            dy = hy - abs(y + 0.5 - (y0 + hy))
            dist = min(dx, dy)
            zt = eave_z + min(dist * slope, rise)
            z1 = int(round(zt)) + 1
            if dist * slope >= rise:
                n = (0, 0, 1)
            elif dy <= dx:
                n = (0, slope * (1 if y + 0.5 > y0 + hy else -1), 1)
            else:
                n = (slope * (1 if x + 0.5 > x0 + hx else -1), 0, 1)
            n = np.array(n, float); n /= np.linalg.norm(n)
            bnd = int(dist / band)
            c = q if dist % band < 1 else (R if bnd % 2 else r)
            if dist < 1:
                c = q
            m.box(x, x + 1, y, y + 1, z1 - thick, z1, c, n=n)


def chimney(m, x0, x1, y0, y1, z0, z1, c='c', C='C'):
    m.box(x0, x1, y0, y1, z0, z1, c)
    for z in range(z0, z1, 3):
        m.paint(x0, x1, y0, y1, z, z + 1, C)
    m.box(x0 - 1, x1 + 1, y0 - 1, y1 + 1, z1, z1 + 2, 'S')
    m.carve(x0 + 1, x1 - 1, y0 + 1, y1 - 1, z1 + 1, z1 + 2)


def dormer(m, x0, x1, yface, depth, zb, zt, cols, wall='w'):
    """지붕 앞면에 붙은 지붕창. 앞 벽은 yface, depth만큼 뒤로"""
    r, R, q = cols
    m.box(x0, x1, yface - depth, yface + 1, zb, zt, wall)
    m.paint(x0, x1, yface, yface + 1, zb, zt, 'k')
    m.paint(x0 + 1, x1 - 1, yface, yface + 1, zb + 1, zt - 1, 'f')
    m.paint(x0 + 2, x1 - 2, yface, yface + 1, zb + 2, zt - 2, 'b')
    m.paint((x0 + x1) // 2, (x0 + x1) // 2 + 1, yface, yface + 1, zb + 2, zt - 2, 'f')
    w = x1 - x0 + 2
    for i in range(w // 2 + 1):
        z = zt + i // 1 // 2 + 0
        m.box(x0 - 1 + i, x1 + 1 - i, yface - depth - 1, yface + 2, zt + i // 2, zt + i // 2 + 1, R if i % 2 else r, n=(0, 0.4, 1))


# ─────────── 집 4단계 (자리 80×48: 5×3칸) ───────────
def ground_frame():
    return 96, 72, 110


def hut():
    pal = {**BASE, 'r': '#d2ad63', 'R': '#b08a43', 'q': '#8f6d33', 't': '#7a5a2e', 'w': '#a8743f', 'W': '#7f5428', 'l': '#c48c52', 'n': '#d9b27a'}
    X, Y, Z = ground_frame()
    m = Model(X, Y, Z, pal)
    x0, x1, y0, y1, h = 21, 75, 20, 54, 30
    hs = House(m, x0, x1, y0, y1, h)
    hs.walls(lambda z: 'l' if z % 4 == 3 else ('W' if z % 4 == 0 else 'w'))
    m.paint(x0, x1, y0, y1, 0, 1, 'k')
    # 모서리 통나무 끝(바깥으로 튀어나온 나이테)
    for (cx, cy) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        for z in range(1, h, 4):
            for dx, dy in ((-2, 0), (0, -2)):
                pass
    for z in range(1, h - 1, 4):
        for x in (x0 - 3, x1):
            for y in (y0, y1 - 3):
                m.box(x, x + 3, y, y + 3, z, z + 3, 'n'); m.paint(x, x + 3, y, y + 3, z, z + 1, 'W')
    hs.window('F', 25, 10, w=11, h=11)
    hs.window('B', 44, 10, w=11, h=11)
    hs.window('L', 31, 10, w=10, h=10)
    hs.door('F', 39, 18, 26)
    for z in (6, 19):
        hs.fpaint('F', 40, 56, z, z + 1, 'k')
    # 등불과 장작더미(오른쪽 앞)
    m.box(59, 61, y1, y1 + 3, 22, 23, 'k'); m.box(59, 62, y1 + 2, y1 + 4, 17, 22, 'y'); m.paint(59, 62, y1 + 2, y1 + 4, 17, 18, 'k')
    for row in range(3):
        for i in range(3):
            cx = 64 + i * 4 + (row % 2) * 2
            if cx < 73:
                for x in range(cx - 2, cx + 2):
                    for z in range(row * 4, row * 4 + 4):
                        if (x + 0.5 - cx) ** 2 + (z + 0.5 - row * 4 - 2) ** 2 <= 3.2:
                            m.box(x, x + 1, y1 + 1, y1 + 10, z, z + 1, 'n')
                            m.paint(x, x + 1, y1 + 1, y1 + 9, z, z + 1, 'W')
    # 볏짚 박공 지붕: 용마루 y축(앞을 본 박공), 두께 4
    gable_roof(m, x0 - 7, x1 + 7, y0 - 4, y1 + 4, h - 3, 24, ('r', 'R', 'q'), axis='y', thick=5, band=3, ridge='t',
               gable_wall=lambda i, top: 'l' if (top % 4 == 3) else 'w', wall_box=(x0, x1, y0, y1, h))
    # 박공 벽에 통나무 줄 다시, 다락 환기창
    for z in range(h, h + 26):
        for y in (y1 - 1,):
            m.paint(x0, x1, y, y + 1, z, z + 1, 'l' if z % 4 == 3 else ('W' if z % 4 == 0 else 'w'))
    m.paint(44, 52, y1 - 1, y1, h + 6, h + 13, 'k'); m.paint(45, 51, y1 - 1, y1, h + 7, h + 12, 'D')
    m.paint(45, 51, y1 - 1, y1, h + 9, h + 10, 'k')
    return m


def cottage():
    pal = {**BASE, 'r': '#c85a44', 'R': '#a84434', 'q': '#7e2f25', 'w': '#efe3c8', 'W': '#d8c8a6', 'm': '#6b4a2b', 'h': '#4f7a5a'}
    X, Y, Z = ground_frame()
    m = Model(X, Y, Z, pal)
    x0, x1, y0, y1, h = 17, 79, 18, 54, 34
    hs = House(m, x0, x1, y0, y1, h)
    hs.walls(lambda z: 's' if z < 7 else 'w')
    for x in range(x0, x1, 7):
        m.paint(x, x + 1, y0, y1, 4, 7, 'S'); m.paint(x + 3, x + 4, y0, y1, 0, 3, 'S')
    for y in range(y0, y1, 7):
        m.paint(x0, x1, y, y + 1, 4, 7, 'S'); m.paint(x0, x1, y + 3, y + 4, 0, 3, 'S')
    m.paint(x0, x1, y0, y1, 3, 4, 'S'); m.paint(x0, x1, y0, y1, 7, 8, 'k')
    hs.skin(20, 22, 'm')
    for side, posts in (('F', (x0, 37, 57, x1 - 2)), ('B', (x0, 37, 57, x1 - 2)), ('L', (y0, 35, y1 - 2)), ('R', (y0, 35, y1 - 2))):
        for p in posts:
            hs.fpaint(side, p, p + 2, 8, h, 'm')
    hs.skin(h - 3, h, 'W', inset=1)
    hs.window('F', 22, 10, flower=True, shutters='h')
    hs.window('F', 64, 10, flower=True, shutters='h')
    hs.window('B', 43, 10, shutters='h')
    hs.window('L', 31, 10, shutters='h')
    hs.window('R', 31, 10, shutters='h')
    hs.door('F', 39, 18, 28, arch=True)
    m.box(46, 50, y1, y1 + 2, 30, 31, 'k'); m.box(47, 49, y1, y1 + 2, 27, 30, 'y'); m.box(46, 50, y1, y1 + 2, 26, 27, 'k')
    m.box(36, 60, y1, y1 + 4, 0, 2, 's'); m.paint(36, 60, y1, y1 + 4, 0, 1, 'S')
    chimney(m, 64, 70, 24, 30, h, h + 25)
    gable_roof(m, x0 - 4, x1 + 4, y0 - 3, y1 + 3, h - 2, 17, ('r', 'R', 'q'), axis='x',
               gable_wall=lambda i, top: 'm' if abs(i + 0.5 - (y0 + y1) / 2) < 1.5 else 'w', wall_box=(x0, x1, y0, y1, h))
    dormer(m, 42, 54, 45, 9, h + 6, h + 15, ('r', 'R', 'q'))
    return m


def house():
    pal = {**BASE, 'r': '#5585b6', 'R': '#3f6a98', 'q': '#2c4c70', 't': '#f4efe4', 'w': '#f2ead8', 'W': '#d9cdb2', 'h': '#3c6592', 'P': '#e9e2d2'}
    X, Y, Z = ground_frame()
    m = Model(X, Y, Z, pal)
    x0, x1, y0, y1, h = 16, 80, 16, 50, 36
    hs = House(m, x0, x1, y0, y1, h)
    hs.walls(lambda z: 's' if z < 4 else ('W' if z % 3 == 2 else 'w'))
    m.paint(x0, x1, y0, y1, 1, 2, 'S'); m.paint(x0, x1, y0, y1, 4, 5, 'k')
    hs.skin(h - 3, h, 'W', inset=1)
    hs.window('F', 21, 12, w=10, h=14, shutters='h')
    hs.window('F', 65, 12, w=10, h=14, shutters='h')
    hs.window('B', 43, 12, w=10, h=14, shutters='h')
    hs.window('L', 28, 12, w=10, h=14, shutters='h')
    hs.window('R', 28, 12, w=10, h=14, shutters='h')
    hs.door('F', 39, 18, 28, glass=True)
    # 현관: 기둥 둘, 작은 지붕, 돌계단
    for x in (33, 61):
        m.box(x, x + 3, y1 + 5, y1 + 8, 3, 31, 'P'); m.paint(x, x + 3, y1 + 5, y1 + 8, 3, 4, 'k')
    for i in range(6):
        m.box(31, 65, y1, y1 + 9 - i, 31 + i, 32 + i, 'R' if i % 2 else 'r', n=(0, 0.8, 1))
    m.box(31, 65, y1, y1 + 9, 3, 4, 's')
    m.box(33, 63, y1, y1 + 9, 0, 3, 's'); m.box(31, 65, y1 + 9, y1 + 12, 0, 2, 's'); m.paint(31, 65, y1 + 9, y1 + 12, 0, 1, 'S')
    chimney(m, 22, 28, 22, 28, h, h + 26)
    cy = (y0 + y1) / 2
    gable_roof(m, x0 - 4, x1 + 4, y0 - 3, y1 + 3, h - 2, 18, ('r', 'R', 'q'), axis='x',
               gable_wall=lambda i, top: 'W' if top % 3 == 2 else 'w', wall_box=(x0, x1, y0, y1, h))
    # 앞 박공(가운데, 앞으로 4칸 튀어나옴): 판자 삼각 벽과 둥근 다락창
    gx0, gx1 = 34, 62
    hs2 = House(m, gx0, gx1, int(cy), y1 + 2, h)
    hs2.walls(lambda z: 'W' if z % 3 == 2 else 'w')
    hs.door('F', 39, 18, 28, glass=True)
    m.carve(39, 57, y1 - 1, y1 + 2, 0, 28)
    hs3 = House(m, gx0, gx1, int(cy), y1 + 2, h)
    hs3.door('F', 39, 18, 28, glass=True)
    m.paint(gx0, gx1, y1 + 1, y1 + 2, h - 3, h, 'W')
    gable_roof(m, gx0 - 3, gx1 + 3, int(cy) - 2, y1 + 5, h - 2, 16, ('r', 'R', 'q'), axis='y', band=4,
               gable_wall=lambda i, top: 'W' if top % 3 == 2 else 'w', wall_box=(gx0, gx1, int(cy), y1 + 2, h))
    for x in range(44, 53):
        for z in range(h + 3, h + 12):
            r2 = (x + 0.5 - 48) ** 2 + (z + 0.5 - (h + 7.5)) ** 2
            if r2 <= 16:
                m.paint(x, x + 1, y1 + 1, y1 + 2, z, z + 1, 'k' if r2 > 9 else ('f' if abs(x + 0.5 - 48) < 0.6 or abs(z + 0.5 - (h + 7.5)) < 0.6 else 'b'))
    return m


def manor():
    pal = {**BASE, 'r': '#666879', 'R': '#4f5162', 'q': '#3a3b48', 't': '#e9e2d2', 'w': '#f1ebe0', 'W': '#d8cfbf', 'P': '#e3dccd', 'h': '#2f4f43'}
    X, Y, Z = ground_frame()
    m = Model(X, Y, Z, pal)
    x0, x1, y0, y1, h = 15, 81, 14, 52, 66
    hs = House(m, x0, x1, y0, y1, h)
    hs.walls(lambda z: 's' if z < 4 else 'w')
    m.paint(x0, x1, y0, y1, 1, 2, 'S'); m.paint(x0, x1, y0, y1, 4, 5, 'k')
    hs.skin(32, 35, 't'); hs.skin(31, 32, 'k'); hs.skin(35, 36, 'W')
    hs.skin(h - 3, h, 'W', inset=1)
    # 모서리 돌(엇갈림)
    for n, z in enumerate(range(6, h - 4, 5)):
        w = 3 if n % 2 == 0 else 2
        for x in (x0, x1 - w):
            for y in (y0, y1 - 1):
                m.paint(x, x + w, y, y + 1, z, z + 3, 'P')
        for y in (y0, y1 - w):
            for x in (x0, x1 - 1):
                m.paint(x, x + 1, y, y + w, z, z + 3, 'P')
    for a in (20, 43, 66):
        hs.window('F', a, 41, w=10, h=16, shutters='h')
        hs.window('B', a, 41, w=10, h=16, shutters='h')
        hs.window('B', a, 9, w=10, h=16, shutters='h')
    for a in (20, 66):
        hs.window('F', a, 9, w=10, h=16, shutters='h', flower=True)
    for a in (21, 39):
        hs.window('L', a, 41, w=10, h=16, shutters='h'); hs.window('R', a, 41, w=10, h=16, shutters='h')
        hs.window('L', a, 9, w=10, h=16, shutters='h'); hs.window('R', a, 9, w=10, h=16, shutters='h')
    # 쌍문 + 채광창
    hs.door('F', 38, 20, 30, color='d')
    hs.fpaint('F', 47, 49, 4, 30, 'k')
    hs.fpaint('F', 38, 58, 31, 36, 'k'); hs.fpaint('F', 39, 57, 32, 35, 'b'); hs.fpaint('F', 47, 49, 32, 35, 'k')
    # 기둥 현관과 삼각 박공
    for x in (32, 61):
        m.box(x, x + 3, y1 + 6, y1 + 9, 4, 38, 'P'); m.box(x - 1, x + 4, y1 + 5, y1 + 10, 37, 38, 'k')
    m.box(30, 66, y1, y1 + 11, 38, 41, 't'); m.paint(30, 66, y1, y1 + 11, 38, 39, 'k')
    for i in range(10):
        m.box(30 + i * 2, 66 - i * 2, y1, y1 + 11, 41 + i, 42 + i, 't')
        m.paint(30 + i * 2, 66 - i * 2, y1 + 10, y1 + 11, 41 + i, 42 + i, 'k' if i == 9 else 't')
    m.box(30, 66, y1, y1 + 11, 0, 4, 's'); m.box(28, 68, y1 + 11, y1 + 14, 0, 3, 's'); m.box(26, 70, y1 + 14, y1 + 17, 0, 2, 's')
    m.paint(26, 70, y1 + 14, y1 + 17, 0, 1, 'S')
    # 굴뚝 둘, 모임지붕, 지붕창 둘
    chimney(m, 20, 26, 28, 34, h, h + 24)
    chimney(m, 70, 76, 28, 34, h, h + 24)
    hip_roof(m, x0 - 4, x1 + 4, y0 - 3, y1 + 3, h - 2, 18, ('r', 'R', 'q'))
    dormer(m, 28, 39, 49, 9, h + 3, h + 12, ('r', 'R', 'q'))
    dormer(m, 57, 68, 49, 9, h + 3, h + 12, ('r', 'R', 'q'))
    return m


# ─────────── 작업대·자연물·선착장 ───────────
def workbench():
    pal = {'w': '#b07a45', 'T': '#d2a067', 'W': '#8b5a2b', 'D': '#62401f', 'm': '#9aa0a6', 'M': '#6c7278', 'k': '#3b2a1e', 'r': '#c4473a', 'y': '#e8c55a'}
    m = Model(16, 16, 20, pal)
    m.box(1, 15, 4, 12, 9, 11, 'T'); m.paint(1, 15, 4, 12, 9, 10, 'W')
    for x in (2, 13):
        for y in (5, 10):
            m.box(x, x + 1, y, y + 1, 0, 9, 'w')
    m.box(2, 14, 5, 11, 3, 4, 'W')  # 아래 선반
    m.box(4, 8, 6, 9, 4, 6, 'D')     # 선반 위 상자
    m.box(10, 13, 10, 12, 11, 14, 'M'); m.box(11, 12, 12, 13, 12, 13, 'm')  # 바이스
    m.box(3, 9, 7, 8, 11, 12, 'm'); m.box(3, 5, 6, 9, 11, 12, 'r')  # 망치
    m.box(7, 9, 9, 11, 11, 12, 'y')  # 못 상자
    return m


# 나무 잎 색 세 가지(같은 숲에서 섞어 쓴다): 기본 · 짙은 · 연두
TREE_PALS = [
    {'t': '#7a5233', 'T': '#5a3b24', 'g': '#5aa04a', 'G': '#3d7a35', 'q': '#86c46a', 'k': '#2f5a2a'},
    {'t': '#6e4a2e', 'T': '#4f3420', 'g': '#4a8f45', 'G': '#336b33', 'q': '#72b25e', 'k': '#264f28'},
    {'t': '#80583a', 'T': '#5e4028', 'g': '#69ab4c', 'G': '#4a8538', 'q': '#99cf6e', 'k': '#3a682c'},
]
TREE_VARIANTS = 6


def tree(seed=0):
    """키 약 50(3.5 m). 줄기 + 둥근 잎 덩어리. seed 0은 처음 그림 그대로, 1~는 키·줄기 기울기·잎 덩어리 자리·잎 색이 조금씩 다르다"""
    pal = TREE_PALS[0 if seed == 0 else seed % 3]
    m = Model(36, 36, 62, pal)
    o = 2  # 처음 그림(32칸)을 가운데로
    if seed == 0:
        h, lean, blobs = 26, (0, 0), [(16, 16, 36, 11), (11, 19, 30, 7.5), (21, 13, 31, 7.5), (16, 15, 45, 8)]
    else:
        r = np.random.default_rng(100 + seed)
        h = int(r.integers(22, 31))
        lean = (int(r.integers(-2, 3)), int(r.integers(-2, 3)))
        top = h + 10
        cx, cy = 16 + lean[0], 16 + lean[1]
        blobs = [(cx, cy, top, float(r.uniform(9.5, 12)))]
        for _ in range(int(r.integers(2, 4))):
            a_ = r.uniform(0, 2 * np.pi)
            d = r.uniform(4, 6.5)
            blobs.append((cx + np.cos(a_) * d, cy + np.sin(a_) * d, top - r.uniform(2, 7), float(r.uniform(6, 8.5))))
        blobs.append((cx + r.uniform(-1.5, 1.5), cy + r.uniform(-1.5, 1.5), top + r.uniform(7, 11), float(r.uniform(6, 8.5))))
    for x in range(13, 19):
        for y in range(13, 19):
            if (x + 0.5 - 16) ** 2 + (y + 0.5 - 16) ** 2 <= 7.5:
                for z in range(h):
                    dx = round(lean[0] * z / max(1, h))
                    dy = round(lean[1] * z / max(1, h))
                    m.box(x + o + dx, x + o + dx + 1, y + o + dy, y + o + dy + 1, z, z + 1, 't')
    m.box(14 + o, 16 + o, 15 + o, 17 + o, 0, 1, 'T')
    rng = np.random.default_rng(3 + seed * 17)
    for x in range(36):
        for y in range(36):
            for z in range(62):
                for (cx, cy, cz, r_) in blobs:
                    d = (x + 0.5 - cx - o) ** 2 + (y + 0.5 - cy - o) ** 2 + ((z + 0.5 - cz) * 1.1) ** 2
                    if d <= r_ * r_:
                        nz = (z + 0.5 - cz) / r_
                        c = 'q' if nz > 0.55 else ('g' if nz > -0.2 else 'G')
                        if rng.random() < 0.12:
                            c = 'G' if c != 'G' else 'k'
                        m.box(x, x + 1, y, y + 1, z, z + 1, c)
                        n = np.array([x + 0.5 - cx - o, y + 0.5 - cy - o, (z + 0.5 - cz) * 1.1]); n /= np.linalg.norm(n) + 1e-9
                        m.rnorm[x, y, z] = n
                        break
    return m


def bush(seed=0):
    """덤불(숲 안쪽 나무 사이): 키 약 15(1 m), 잎 덩어리 셋, 나무와 같은 잎 색"""
    pal = {'g': '#5aa04a', 'G': '#3d7a35', 'q': '#86c46a', 'k': '#2f5a2a', 'T': '#5a3b24'}
    m = Model(22, 22, 18, pal)
    rng = np.random.default_rng(11 + seed)
    blobs = [(11, 11, 6, 7.5), (7 + seed, 13, 5, 5.5), (15, 8 + seed, 6, 5.5)]
    for x in range(22):
        for y in range(22):
            for z in range(18):
                for (cx, cy, cz, r) in blobs:
                    d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + ((z + 0.5 - cz) * 1.15) ** 2
                    if d <= r * r:
                        nz = (z + 0.5 - cz) / r
                        c = 'q' if nz > 0.5 else ('g' if nz > -0.3 else 'G')
                        if rng.random() < 0.14:
                            c = 'G' if c != 'G' else 'k'
                        m.box(x, x + 1, y, y + 1, z, z + 1, c)
                        n = np.array([x + 0.5 - cx, y + 0.5 - cy, (z + 0.5 - cz) * 1.15]); n /= np.linalg.norm(n) + 1e-9
                        m.rnorm[x, y, z] = n
                        break
    return m


ROCK_VARIANTS = 4


def rock(seed=0):
    """땅 위 바위. seed 0은 처음 그림, 1~는 크기·납작함·깎인 면이 다르다(같은 회색 계열)"""
    pal = {'s': '#b3b7ba', 'S': '#80868b', 'x': '#d6d9dc', 'k': '#5a6066'}
    m = Model(18, 18, 13, pal)
    if seed == 0:
        rx, ry, rz, cx, cy, cut = 6.5, 5, 7, 9, 9.5, lambda x, z: x > 11 and z > 4
    else:
        r = np.random.default_rng(200 + seed)
        rx, ry, rz = r.uniform(4.8, 7.2), r.uniform(4, 6), r.uniform(4.5, 8)
        cx, cy = 9 + r.uniform(-0.8, 0.8), 9 + r.uniform(-0.8, 0.8)
        side = r.integers(0, 3)
        cut = (lambda x, z: x < 6 and z > 3) if side == 0 else (lambda x, z: x > 12 and z > 3) if side == 1 else (lambda x, z: False)
    for x in range(18):
        for y in range(18):
            for z in range(13):
                d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + ((z + 0.5) / rz) ** 2
                if d <= 1 and not cut(x, z):
                    c = 'x' if z >= rz * 0.7 else ('s' if z > 1 else 'S')
                    m.box(x, x + 1, y, y + 1, z, z + 1, c)
                    n = np.array([(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry, (z + 0.5) / rz]); n /= np.linalg.norm(n)
                    m.rnorm[x, y, z] = n
    return m


def flowers():
    pal = {'g': '#5aa04a', 'G': '#3d7a35', 'w': '#f6f1e4', 'o': '#e2735a', 'y': '#f2c94c', 'v': '#9a78e0'}
    m = Model(16, 16, 8, pal)
    rng = np.random.default_rng(7)
    for i, (x, y) in enumerate([(3, 3), (10, 2), (6, 7), (12, 9), (3, 11), (9, 13), (14, 4)]):
        hgt = 3 + int(rng.integers(0, 3))
        m.box(x, x + 1, y, y + 1, 0, hgt, 'g')
        m.box(x - 1, x + 1, y, y + 1, 1, 2, 'G')
        c = 'wovy'[i % 4]
        m.box(x - 1, x + 2, y, y + 1, hgt, hgt + 1, c); m.box(x, x + 1, y - 1, y + 2, hgt, hgt + 1, c)
        m.box(x, x + 1, y, y + 1, hgt, hgt + 1, 'y' if c != 'y' else 'o')
    return m


def dock():
    """선착장 한 칸(16×16): 판자 4장(세로), 기둥 둘(물속으로)"""
    pal = {'w': '#b07a45', 'T': '#c48c52', 'W': '#8b5a2b', 'D': '#62401f', 'k': '#3b2a1e'}
    m = Model(16, 16, 10, pal)
    for i in range(4):
        m.box(i * 4, i * 4 + 4, 0, 16, 4, 6, 'T' if i % 2 else 'w')
        m.paint(i * 4 + 3, i * 4 + 4, 0, 16, 4, 6, 'W')
    m.paint(0, 16, 7, 8, 5, 6, 'D')
    for x in (0, 13):
        m.box(x, x + 3, 13, 16, 0, 8, 'D')
    m.box(0, 16, 13, 15, 2, 4, 'W')
    return m


def rowboat():
    """선착장 나룻배: 길이 38(+x가 뱃머리)·폭 16·뱃전 높이 8. 속이 빈 판자 선체 + 가로 앉을판 둘 + 노 한 쌍, 바닥 z 0은 물에 잠긴 줄"""
    pal = {'w': '#9a6236', 'W': '#7a4a26', 'T': '#c08a55', 'D': '#5a3a20', 'i': '#6a4428', 'r': '#e8e0cc', 'o': '#b88a52'}
    L, B, Hh = 40, 18, 9
    m = Model(L, B, Hh + 2, pal)
    cy = B / 2
    for x in range(L):
        t = (x + 0.5) / L
        # 뒤는 뭉툭(고물판), 앞은 뾰족
        half = 7.6 * (min(1.0, (1 - t) / 0.42) ** 0.6 if t > 0.58 else 1.0) * (0.86 if t < 0.06 else 1.0)
        if half < 0.8:
            continue
        for y in range(B):
            d = abs(y + 0.5 - cy)
            if d > half:
                continue
            rise = 0 if t > 0.12 else 0
            top = Hh + (1 if t > 0.86 else 0)
            m.box(x, x + 1, y, y + 1, 0, 2, 'D')                 # 바닥
            if d > half - 1.2 or x == 0:
                m.box(x, x + 1, y, y + 1, 2, top, 'w')            # 뱃전 판자
                m.paint(x, x + 1, y, y + 1, top - 1, top, 'T')    # 뱃전 윗테
                m.paint(x, x + 1, y, y + 1, 4, 5, 'W')            # 판자 이음
            else:
                m.box(x, x + 1, y, y + 1, 2, 3, 'i')              # 안쪽 바닥판
    for x0 in (12, 24):                                            # 앉을판
        m.box(x0, x0 + 3, 2, B - 2, 5, 6, 'T')
        m.paint(x0, x0 + 3, 2, B - 2, 5, 6, 'T')
    m.box(30, 34, 6, 12, 3, 4, 'r')                               # 접은 그물
    for y in (4, 13):                                              # 노(뱃전에 걸친 채 안쪽으로)
        m.box(8, 30, y, y + 1, 6, 7, 'o')
        m.box(6, 10, y, y + 1, 5, 6, 'D')
    return m


# ─────────── 꾸미기 10종 ───────────
DPAL = {'k': '#3b2a1e', 'T': '#d2a067', 'w': '#b07a45', 'W': '#8b5a2b', 'D': '#62401f', 'y': '#e8c55a', 'Y': '#b08a32', 'r': '#c94a4a', 'R': '#9c3434',
        'l': '#f6f1e4', 'L': '#d6cdb9', 'g': '#5aa04a', 'G': '#3d7a35', 'q': '#86c46a', 't': '#c8693f', 'u': '#97492a', 'i': '#4a4c56', 'I': '#30313a',
        'j': '#7d808c', 'C': '#fff6d0', 'o': '#ffd970', 'O': '#f2a93b', 's': '#c9ccd0', 'S': '#959ba3', 'Z': '#6b717a', 'x': '#e6e8ea',
        'n': '#6cc4ec', 'N': '#3d8fc4', 'v': '#9a78e0', 'p': '#6fd9ec', 'P': '#e2fcff', 'e': '#4f8a5a'}


def fence():
    m = Model(16, 16, 18, DPAL)
    for x in (1, 13):
        m.box(x, x + 2, 7, 9, 0, 13, 'w'); m.box(x, x + 2, 7, 9, 13, 14, 'T')
    for z in (4, 9):
        m.box(0, 16, 8, 9, z, z + 2, 'T'); m.paint(0, 16, 8, 9, z, z + 1, 'W')
    return m


def bench():
    m = Model(32, 16, 16, DPAL)
    x0, x1, yb, yf = 4, 28, 5, 11
    for xa in (x0, x1 - 2):
        m.box(xa, xa + 2, yf - 1, yf, 0, 6, 'i'); m.box(xa, xa + 2, yb, yb + 1, 0, 13, 'i')
        m.box(xa, xa + 2, yb, yf, 9, 10, 'I'); m.box(xa, xa + 2, yf - 1, yf, 6, 9, 'i')
        m.box(xa, xa + 2, yb + 1, yf - 1, 1, 2, 'I'); m.box(xa, xa + 2, yf - 1, yf, 9, 10, 'j')
    for i, y in enumerate((yb + 1, yb + 3, yf - 2)):
        m.box(x0 + 2, x1 - 2, y, y + 2, 5, 6, 'T' if i % 2 == 0 else 'w')
    m.box(x0 + 2, x1 - 2, yb + 1, yf, 4, 5, 'W')
    for z, c in ((7, 'T'), (10, 'w')):
        m.box(x0 + 2, x1 - 2, yb, yb + 1, z, z + 2, c)
    m.box(x0 + 2, x1 - 2, yb, yb + 1, 12, 13, 'D')
    m.box(15, 17, yb + 2, yf - 2, 0, 4, 'I')
    return m


def street_lamp(glass, glass2, cap):
    m = Model(16, 16, 34, DPAL)
    m.box(6, 10, 6, 10, 0, 2, 'I'); m.box(7, 9, 7, 9, 2, 24, 'i'); m.paint(7, 8, 7, 9, 2, 24, 'j')
    m.box(6, 10, 6, 10, 10, 11, 'I')
    m.box(5, 11, 5, 11, 24, 25, 'I')
    m.box(6, 10, 6, 10, 25, 30, glass); m.paint(7, 9, 6, 10, 26, 29, glass2); m.paint(6, 10, 7, 9, 26, 29, glass2)
    for (x, y) in ((6, 6), (9, 6), (6, 9), (9, 9)):
        m.box(x, x + 1, y, y + 1, 25, 30, 'I')
    m.box(5, 11, 5, 11, 30, 31, cap); m.box(6, 10, 6, 10, 31, 32, cap); m.box(7, 9, 7, 9, 32, 33, 'I')
    return m


def lamp():
    return street_lamp('o', 'C', 'I')


def crystal_lamp():
    return street_lamp('v', 'p', 'v')


def memorial_lamp():
    return street_lamp('O', 'o', 'R')


def mailbox():
    m = Model(16, 16, 22, DPAL)
    m.box(7, 9, 7, 9, 0, 12, 'w')
    m.box(5, 11, 4, 12, 12, 17, 'r'); m.paint(5, 11, 4, 12, 12, 13, 'R')
    for x in range(5, 11):
        top = 17 + (1 if 6 <= x <= 9 else 0) + (1 if 7 <= x <= 8 else 0)
        m.box(x, x + 1, 4, 12, 17, top, 'r', n=(0, 0, 1))
    m.paint(5, 11, 11, 12, 13, 17, 'R'); m.paint(6, 10, 11, 12, 14, 16, 'k')
    m.box(11, 12, 6, 7, 14, 21, 'I'); m.box(11, 12, 6, 9, 19, 21, 'y')
    return m


def pot():
    m = Model(16, 16, 14, DPAL)
    for x in range(16):
        for y in range(16):
            r2 = (x + 0.5 - 8) ** 2 + (y + 0.5 - 8) ** 2
            for z in range(8):
                rr = 3.4 + z * 0.22
                if r2 <= rr * rr:
                    m.box(x, x + 1, y, y + 1, z, z + 1, 'u' if z in (0, 6, 7) else 't')
                    n = np.array([x + 0.5 - 8, y + 0.5 - 8, 0.3]); n /= np.linalg.norm(n) + 1e-9
                    m.rnorm[x, y, z] = n
            if r2 <= 4.6 ** 2:
                m.box(x, x + 1, y, y + 1, 7, 8, 'D')
            for z in range(8, 14):
                d = r2 + ((z - 9.5) * 1.3) ** 2
                if d <= 4.2 ** 2:
                    c = 'q' if z >= 11 else ('g' if z >= 9 else 'G')
                    if (x * 3 + y * 5 + z * 7) % 11 == 0:
                        c = 'O' if z > 9 else 'r'
                    m.box(x, x + 1, y, y + 1, z, z + 1, c)
                    n = np.array([x + 0.5 - 8, y + 0.5 - 8, z - 9.5]); n /= np.linalg.norm(n) + 1e-9
                    m.rnorm[x, y, z] = n
    return m


def flag():
    m = Model(16, 16, 34, DPAL)
    m.box(4, 6, 7, 9, 0, 32, 'w'); m.paint(4, 5, 7, 9, 0, 32, 'T'); m.box(4, 6, 7, 9, 32, 33, 'y')
    for x in range(6, 15):
        wave = int(round(math.sin((x - 6) / 2.2) * 1.0))
        for z in range(23, 31):
            m.box(x, x + 1, 8 + wave, 9 + wave, z, z + 1, 'r' if z >= 27 else ('y' if z >= 25 else 'R'))
    return m


def statue():
    m = Model(16, 16, 26, DPAL)
    m.box(3, 13, 3, 13, 0, 2, 'S'); m.box(4, 12, 4, 12, 2, 8, 's'); m.box(3, 13, 3, 13, 8, 9, 'S')
    m.paint(4, 12, 11, 12, 4, 6, 'Z')
    # 서 있는 사람(낚싯대를 든) 돌 조각
    m.box(6, 8, 7, 9, 9, 15, 'x'); m.box(8, 10, 7, 9, 9, 15, 's')
    m.box(5, 11, 6, 10, 15, 21, 's'); m.paint(5, 7, 6, 10, 15, 21, 'x')
    m.box(6, 10, 7, 10, 21, 25, 'x')
    m.box(11, 12, 7, 9, 16, 21, 's')
    for i in range(6):
        m.box(12, 13, 8 - (i // 2), 9 - (i // 2), 20 + i, 21 + i, 'S')
    return m


def fountain():
    m = Model(32, 32, 30, DPAL)
    for x in range(32):
        for y in range(32):
            r = math.hypot(x + 0.5 - 16, y + 0.5 - 16)
            if r <= 14.5:
                if r > 12.5:
                    m.box(x, x + 1, y, y + 1, 0, 6, 's'); m.paint(x, x + 1, y, y + 1, 5, 6, 'x'); m.paint(x, x + 1, y, y + 1, 0, 1, 'S')
                else:
                    m.box(x, x + 1, y, y + 1, 0, 4, 'n' if r > 3 else 's')
                    m.paint(x, x + 1, y, y + 1, 3, 4, 'p' if (x + y) % 5 == 0 and r > 3 else ('n' if r > 3 else 's'))
            if r <= 2.5:
                m.box(x, x + 1, y, y + 1, 4, 14, 's'); m.paint(x, x + 1, y, y + 1, 4, 14, 'x' if x < 16 else 's')
            if r <= 7.5 and r > 5.5:
                m.box(x, x + 1, y, y + 1, 14, 17, 's'); m.paint(x, x + 1, y, y + 1, 16, 17, 'x')
            if r <= 5.5:
                m.box(x, x + 1, y, y + 1, 14, 16, 'n'); m.paint(x, x + 1, y, y + 1, 15, 16, 'p' if (x * y) % 7 == 0 else 'n')
            if r <= 1.5:
                m.box(x, x + 1, y, y + 1, 16, 22, 's')
            if r <= 3.5 and r > 2:
                m.box(x, x + 1, y, y + 1, 22, 23, 's')
            if r <= 2:
                m.box(x, x + 1, y, y + 1, 22, 24, 'p'); m.box(15, 17, 15, 17, 24, 27, 'P')
    return m


# ─────────── 계절 꾸미기(v54, 계절 도감 보상) ───────────
SPAL = {**DPAL, 'A': '#ffe6ee', 'B': '#f6b6ca', 'E': '#d988a5', 'd': '#5e3b38', 'H': '#f9be55', 'J': '#e46a38', 'K': '#b3402b',
        'M': '#f8fbfd', 'Q': '#dce5ee', 'U': '#a9b8c8', 'X': '#26262c', 'z': '#f0882c'}


def _blobs(m, blobs, cols, speck, seed, zs=1.15, cut=(0.5, -0.25)):
    """잎·꽃 덩어리(납작한 공 여럿). cols = (위, 가운데, 아래) 색, speck = [(확률, 색)]"""
    top, mid, low = cols
    rng = np.random.default_rng(seed)
    for x in range(m.X):
        for y in range(m.Y):
            for z in range(m.Z):
                for (cx, cy, cz, r_) in blobs:
                    d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + ((z + 0.5 - cz) * zs) ** 2
                    if d <= r_ * r_:
                        nz = (z + 0.5 - cz) * zs / r_
                        c = top if nz > cut[0] else (mid if nz > cut[1] else low)
                        u = rng.random()
                        for (pr, sc) in speck:
                            if u < pr:
                                c = sc
                                break
                            u -= pr
                        m.box(x, x + 1, y, y + 1, z, z + 1, c)
                        n = np.array([x + 0.5 - cx, y + 0.5 - cy, (z + 0.5 - cz) * zs]); n /= np.linalg.norm(n) + 1e-9
                        m.rnorm[x, y, z] = n
                        break


def _limb(m, a, b, r, c):
    """a → b 굵기 r 가지(복셀 줄)"""
    a, b = np.array(a, float), np.array(b, float)
    steps = int(np.ceil(np.linalg.norm(b - a) * 2)) + 1
    for i in range(steps + 1):
        p = a + (b - a) * i / steps
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                if dx * dx + dy * dy <= r * r + 0.5:
                    m.put(int(p[0]) + dx, int(p[1]) + dy, int(p[2]), c)


def cherry_tree():
    """벚나무(봄): 키 약 40(2.8 m). 검붉은 줄기가 세 갈래로 퍼지고, 넓고 납작한 분홍 꽃 덩어리, 흰 꽃잎 점"""
    m = Model(30, 30, 44, SPAL)
    cx, cy = 15, 15
    for x in range(30):
        for y in range(30):
            r2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if r2 <= 2.6:
                m.box(x, x + 1, y, y + 1, 0, 17, 'd')
            if r2 <= 5.5:
                m.box(x, x + 1, y, y + 1, 0, 2, 'D')
    for (bx, by, bz) in ((8, 13, 26), (22, 12, 26), (15, 22, 25), (14, 9, 28)):
        _limb(m, (cx, cy, 15), (bx, by, bz), 1, 'd')
    _blobs(m, [(15, 15, 30, 9.5), (8, 14, 27, 6.5), (22, 13, 27, 6.5), (15, 22, 26, 6.5), (14, 8, 28, 6.5), (15, 14, 36, 6.5)],
           ('A', 'B', 'E'), [(0.06, 'l'), (0.12, 'E')], 7, zs=1.35, cut=(0.72, -0.3))
    return m


def maple_tree():
    """단풍나무(가을): 키 약 42. 곧은 회갈색 줄기, 둥글게 솟은 붉은·주황 갓에 노란 잎 점"""
    m = Model(28, 28, 46, SPAL)
    cx, cy = 14, 14
    for x in range(28):
        for y in range(28):
            r2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if r2 <= 2.6:
                m.box(x, x + 1, y, y + 1, 0, 20, 'W')
            if r2 <= 5.5:
                m.box(x, x + 1, y, y + 1, 0, 2, 'D')
    for (bx, by, bz) in ((9, 14, 26), (19, 13, 26), (14, 19, 27)):
        _limb(m, (cx, cy, 18), (bx, by, bz), 1, 'W')
    _blobs(m, [(14, 14, 32, 10.5), (9, 15, 29, 6.5), (19, 13, 29, 6.5), (14, 19, 29, 6.5), (13, 13, 38, 6)],
           ('H', 'J', 'K'), [(0.06, 'y'), (0.06, 'H'), (0.12, 'K')], 11, zs=1.0, cut=(0.78, -0.3))
    return m


def parasol():
    """파라솔(여름): 빨강·흰 여덟 조각 갓(가장자리 술), 흰 쇠 기둥, 둥근 돌 받침. 갓 끝 높이 약 26(1.8 m)"""
    m = Model(24, 24, 34, SPAL)
    cx, cy = 12, 12
    for x in range(24):
        for y in range(24):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            if r <= 3.6:
                m.box(x, x + 1, y, y + 1, 0, 2, 's'); m.paint(x, x + 1, y, y + 1, 1, 2, 'x')
            if r <= 10.5:
                zt = int(round(31 - r * 0.45))
                sector = int(((math.atan2(dy, dx) + math.pi) / (2 * math.pi)) * 8 + 0.5) % 8
                red = sector % 2 == 0
                rim = r > 9.6
                c = ('R' if red else 'L') if rim else ('r' if red else 'l')
                nr = np.array([dx / (r + 1e-9) * 0.45, dy / (r + 1e-9) * 0.45, 1.0]); nr /= np.linalg.norm(nr)
                m.box(x, x + 1, y, y + 1, zt - (2 if rim else 1), zt + 1, c, n=nr)
    m.box(11, 13, 11, 13, 2, 30, 'x'); m.paint(12, 13, 11, 13, 2, 30, 's')
    m.box(10, 14, 10, 14, 18, 19, 'S')
    m.box(11, 13, 11, 13, 31, 33, 'I')
    return m


def snowman():
    """눈사람(겨울): 눈덩이 셋(아래가 크다), 숯 눈·단추, 당근 코(앞 +y), 붉은 목도리, 나뭇가지 팔, 검은 모자. 키 약 29"""
    m = Model(24, 18, 32, SPAL)
    cx, cy = 12, 9
    balls = [(5.5, 6.2), (14.2, 4.6), (21.0, 3.6)]
    for x in range(24):
        for y in range(18):
            for z in range(26):
                for (cz, r_) in balls:
                    d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - cz) ** 2
                    if d <= r_ * r_:
                        nz = (z + 0.5 - cz) / r_
                        m.box(x, x + 1, y, y + 1, z, z + 1, 'M' if nz > 0.2 else ('Q' if nz > -0.55 else 'U'))
                        n = np.array([x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz]); n /= np.linalg.norm(n) + 1e-9
                        m.rnorm[x, y, z] = n
                        break
    # 목도리(머리와 몸 사이 고리) + 앞으로 늘어진 끝
    for x in range(24):
        for y in range(18):
            r = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if r <= 3.9:
                m.box(x, x + 1, y, y + 1, 17, 19, 'r'); m.paint(x, x + 1, y, y + 1, 17, 18, 'R')
    m.box(13, 15, 12, 13, 13, 18, 'r'); m.paint(13, 15, 12, 13, 13, 14, 'R')
    # 숯 눈·단추, 당근 코
    for (x, z) in ((10, 22), (13, 22)):
        m.box(x, x + 1, 12, 13, z, z + 1, 'X')
    for z in (11, 14):
        m.box(11, 13, 13, 14, z, z + 1, 'X')
    for i, y in enumerate((12, 13, 14, 15)):
        m.box(11, 13 if i < 2 else 12, y, y + 1, 20, 21 if i else 22, 'z')
    # 나뭇가지 팔
    _limb(m, (7, 9, 15), (2, 9, 19), 0, 'W'); _limb(m, (3, 9, 18), (2, 9, 21), 0, 'D')
    _limb(m, (17, 9, 15), (22, 9, 19), 0, 'W'); _limb(m, (21, 9, 18), (22, 9, 21), 0, 'D')
    # 모자: 챙 → 붉은 띠 → 높은 통
    for x in range(24):
        for y in range(18):
            r = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if r <= 3.8:
                m.box(x, x + 1, y, y + 1, 24, 25, 'X')
            if r <= 2.7:
                m.box(x, x + 1, y, y + 1, 25, 30, 'X'); m.paint(x, x + 1, y, y + 1, 25, 26, 'r')
    return m


ALL = {
    'hut': (hut, (156, 160), -120, (5, 4)),
    'cottage': (cottage, (156, 160), -120, (5, 4)),
    'house': (house, (156, 160), -120, (5, 4)),
    'manor': (manor, (156, 176), -136, (5, 4)),
    'workbench': (workbench, (32, 36), -24, (2, 1)),
    'tree': (tree, (40, 72), -62, (3, 2)),
    'rock': (rock, (28, 26), -16, (2, 1)),
    **{f'tree-{i}': ((lambda i=i: tree(i)), None, None, (3, 2)) for i in range(1, TREE_VARIANTS)},
    **{f'rock-{i}': ((lambda i=i: rock(i)), None, None, (2, 1)) for i in range(1, ROCK_VARIANTS)},
    'bush': (bush, None, None, (2, 1)),
    'rowboat': (rowboat, None, None, (0, 0)),
    'bush2': ((lambda: bush(1)), None, None, (2, 1)),
    'flowers': (flowers, (28, 24), -14, (0, 0)),
    'dock': (dock, (32, 30), -18, (0, 0)),
    'fence': (fence, (28, 32), -22, (2, 1)),
    'bench': (bench, (48, 40), -26, (2, 1)),
    'lamp': (lamp, (28, 48), -40, (2, 1)),
    'crystalLamp': (crystal_lamp, (28, 48), -40, (2, 1)),
    'memorialLamp': (memorial_lamp, (28, 48), -40, (2, 1)),
    'mailbox': (mailbox, (28, 36), -28, (2, 1)),
    'pot': (pot, (28, 30), -20, (2, 1)),
    'flag': (flag, (32, 48), -40, (2, 1)),
    'statue': (statue, (28, 40), -32, (2, 1)),
    'fountain': (fountain, (48, 56), -38, (2, 1)),
    'cherryTree': (cherry_tree, None, None, (3, 2)),
    'mapleTree': (maple_tree, None, None, (3, 2)),
    'parasol': (parasol, None, None, (2, 1)),
    'snowman': (snowman, None, None, (2, 1)),
}
