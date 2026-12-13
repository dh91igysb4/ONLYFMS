"""농장 에셋 복셀 모델. 설비 자리 3×2칸(48×32), 창고 3×3(48×48), 우리 6×4(96×64). 1복셀 ≈ 7 cm."""
import math
import zlib
import numpy as np
from voxlib import Model, hexc
from isle_models import House, gable_roof, chimney, BASE

PAD = 8  # 자리 둘레 여유(그림자·소품)


def site(w, h, Z, pal):
    m = Model(w + PAD * 2, h + PAD * 2, Z, {**BASE, **pal})
    return m, PAD, PAD


def posts(m, xs, ys, z1, c='e'):
    for x in xs:
        for y in ys:
            m.box(x, x + 2, y, y + 2, 0, z1, c)


def barrel(m, cx, cy, h=9, r=3.2, c='n', C='N'):
    for x in range(int(cx - r) - 1, int(cx + r) + 2):
        for y in range(int(cy - r) - 1, int(cy + r) + 2):
            if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r:
                m.box(x, x + 1, y, y + 1, 0, h, c)
                m.paint(x, x + 1, y, y + 1, 2, 3, 'k'); m.paint(x, x + 1, y, y + 1, h - 3, h - 2, 'k')
                m.paint(x, x + 1, y, y + 1, h - 1, h, C)
                n = np.array([x + 0.5 - cx, y + 0.5 - cy, 0.2]); n /= np.linalg.norm(n) + 1e-9
                m.rnorm[x, y, 0:h - 1] = n


def crate(m, x, y, s=6, c='n', C='N'):
    m.box(x, x + s, y, y + s, 0, s, c)
    m.paint(x, x + s, y, y + s, 0, 1, C); m.paint(x, x + s, y, y + s, s - 1, s, C)
    m.paint(x, x + 1, y, y + s, 0, s, C); m.paint(x + s - 1, x + s, y, y + s, 0, s, C)
    m.paint(x, x + s, y, y + 1, 0, s, C); m.paint(x, x + s, y + s - 1, y + s, 0, s, C)


def hay(m, x, y, z=0, w=8, d=5, h=5):
    m.box(x, x + w, y, y + d, z, z + h, 'h')
    m.paint(x, x + w, y, y + d, z, z + 1, 'H'); m.paint(x + 2, x + 3, y, y + d, z, z + h, 'H'); m.paint(x + w - 3, x + w - 2, y, y + d, z, z + h, 'H')


def sack(m, x, y, c='n', C='N'):
    for dx in range(5):
        for dy in range(4):
            hh = 6 if 1 <= dx <= 3 else 5
            m.box(x + dx, x + dx + 1, y + dy, y + dy + 1, 0, hh, c)
    m.paint(x, x + 5, y, y + 4, 0, 1, C); m.box(x + 2, x + 3, y + 1, y + 3, 6, 7, C)


# ── 설비(자리 48×32) ──
def stove():
    pal = {'r': '#c46a46', 'R': '#9a4c32', 'q': '#7a3a26', 't': '#e7d7b8', 'w': '#b07a44', 'W': '#8b5a2b', 'e': '#5e3d22', 'l': '#d9cdb2', 'L': '#bfae8c',
           'm': '#9aa0a6', 'M': '#6c7278', 'P': '#2b2b33', 'E': '#eef2f5', 'v': '#f0811e', 'G': '#5aa842', 'h': '#c9a24a', 'n': '#b07a44', 'N': '#8b5a2b', 'j': '#5585b6', 'J': '#d8483a'}
    m, x0, y0 = site(48, 32, 64, pal)
    x1, y1 = x0 + 48, y0 + 32
    # 뒤 벽(회벽, 아래 벽돌)과 옆 반벽
    m.box(x0 + 2, x1 - 2, y0 + 3, y0 + 5, 0, 34, 'l'); m.paint(x0 + 2, x1 - 2, y0 + 3, y0 + 5, 0, 12, 'c')
    for z in range(0, 12, 3):
        m.paint(x0 + 2, x1 - 2, y0 + 4, y0 + 5, z, z + 1, 'C')
    # 선반 둘과 병·그릇
    for z in (20, 27):
        m.box(x0 + 5, x1 - 5, y0 + 5, y0 + 8, z, z + 1, 'w')
        for i, x in enumerate(range(x0 + 6, x1 - 6, 4)):
            c = 'jGJh'[i % 4]
            m.box(x, x + 2, y0 + 5, y0 + 7, z + 1, z + 4 - (i % 2), c)
    # 조리대: 벽돌 화덕(왼쪽) + 나무 수납장(오른쪽), 높이 12(85 cm)
    m.box(x0 + 4, x0 + 22, y0 + 5, y0 + 13, 0, 12, 'c'); m.paint(x0 + 4, x0 + 22, y0 + 5, y0 + 13, 11, 12, 'M')
    m.carve(x0 + 8, x0 + 16, y0 + 12, y0 + 13, 2, 7); m.box(x0 + 8, x0 + 16, y0 + 11, y0 + 12, 2, 7, 'P'); m.box(x0 + 10, x0 + 14, y0 + 11, y0 + 12, 2, 4, 'v')
    m.box(x0 + 7, x0 + 12, y0 + 7, y0 + 11, 12, 15, 'M')  # 냄비
    m.box(x0 + 22, x1 - 4, y0 + 5, y0 + 13, 0, 12, 'w'); m.paint(x0 + 22, x1 - 4, y0 + 5, y0 + 13, 11, 12, 't')
    for x in (x0 + 30, x0 + 37):
        m.paint(x, x + 1, y0 + 12, y0 + 13, 1, 11, 'W')
    m.box(x0 + 33, x0 + 40, y0 + 7, y0 + 11, 11, 12, 'E')  # 개수대
    # 기둥 넷, 지붕(용마루 x, 테라코타), 철 연통
    posts(m, (x0, x1 - 2), (y0 + 3, y1 - 2), 30)
    gable_roof(m, x0 - 3, x1 + 3, y0, y1 + 2, 29, 13, ('r', 'R', 'q'), axis='x', thick=2, band=3)
    m.box(x0 + 10, x0 + 13, y0 + 8, y0 + 11, 15, 52, 'M'); m.paint(x0 + 10, x0 + 11, y0 + 8, y0 + 11, 15, 52, 'm')
    m.box(x0 + 9, x0 + 14, y0 + 7, y0 + 12, 52, 54, 'P')
    barrel(m, x1 + 3, y1 - 6, 10); crate(m, x0 - 6, y1 - 8)
    return m


def oven():
    pal = {'r': '#8b6a48', 'R': '#6e5236', 'q': '#4f3a26', 't': '#c8ccd0', 'T': '#e0e3e6', 'i': '#c98a5a', 'I': '#a86c44', 'u': '#e3a878', 'd': '#2a1a14', 'v': '#f08a24',
           'm': '#a3a7ab', 'M': '#767c82', 'n': '#d9b27a', 'N': '#8b5a2b', 'w': '#b07a44', 'W': '#8b5a2b', 'e': '#5e3d22', 'h': '#c48a4c'}
    m, x0, y0 = site(48, 32, 64, pal)
    x1, y1 = x0 + 48, y0 + 32
    # 돌 받침(높이 10)과 진흙 돔 화덕
    m.box(x0 + 6, x0 + 34, y0 + 6, y0 + 26, 0, 10, 't')
    for z in range(0, 10, 3):
        m.paint(x0 + 6, x0 + 34, y0 + 6, y0 + 26, z, z + 1, 'M')
    cx, cy, cz = x0 + 20, y0 + 16, 10
    for x in range(x0 + 6, x0 + 35):
        for y in range(y0 + 6, y0 + 27):
            for z in range(10, 26):
                d = ((x + 0.5 - cx) / 13) ** 2 + ((y + 0.5 - cy) / 9.5) ** 2 + ((z + 0.5 - cz) / 14) ** 2
                if d <= 1:
                    m.box(x, x + 1, y, y + 1, z, z + 1, 'i' if (x + z) % 5 else 'I')
                    n = np.array([(x + 0.5 - cx) / 13, (y + 0.5 - cy) / 9.5, (z + 0.5 - cz) / 14]); n /= np.linalg.norm(n)
                    m.rnorm[x, y, z] = n
    # 화구(앞), 불빛
    for x in range(cx - 4, cx + 4):
        for z in range(10, 18):
            if (x + 0.5 - cx) ** 2 / 16 + (z - 10) ** 2 / 64 <= 1:
                m.carve(x, x + 1, y0 + 20, y0 + 27, z, z + 1)
                m.box(x, x + 1, y0 + 19, y0 + 20, z, z + 1, 'v' if z < 13 else 'd')
    m.box(cx - 1, cx + 2, cy - 1, cy + 2, 24, 34, 'M'); m.box(cx - 2, cx + 3, cy - 2, cy + 3, 34, 35, 'm')
    # 장작 받침 선반과 빵 바구니(오른쪽)
    m.box(x0 + 36, x1 - 2, y0 + 8, y0 + 22, 0, 10, 'w'); m.paint(x0 + 36, x1 - 2, y0 + 8, y0 + 22, 9, 10, 'W')
    for i in range(3):
        m.box(x0 + 38 + i * 3, x0 + 40 + i * 3, y0 + 10, y0 + 20, 10, 12, 'u'); m.paint(x0 + 38 + i * 3, x0 + 40 + i * 3, y0 + 10, y0 + 20, 10, 11, 'h')
    # 기둥·지붕
    posts(m, (x0, x1 - 2), (y0 + 2, y1 - 2), 36)
    gable_roof(m, x0 - 3, x1 + 3, y0 - 1, y1 + 2, 35, 13, ('r', 'R', 'q'), axis='x', thick=2, band=3)
    m.carve(cx - 1, cx + 2, cy - 1, cy + 2, 35, 52); m.box(cx - 1, cx + 2, cy - 1, cy + 2, 34, 54, 'M')
    for i in range(4):
        m.box(x0 - 6, x0 - 1, y1 - 10 + i, y1 - 9 + i, i * 2, i * 2 + 2, 'N')
    return m


def plank_shed(m, x0, x1, y0, y1, h, wall='w', line='W', corner='e'):
    hs = House(m, x0, x1, y0, y1, h)
    hs.walls(lambda z: wall)
    for x in range(x0, x1, 3):
        m.paint(x, x + 1, y0, y1, 0, h, line)
    for y in range(y0, y1, 3):
        m.paint(x0, x1, y, y + 1, 0, h, line)
    m.paint(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 0, h, wall)
    for x in (x0, x1 - 1):
        for y in (y0, y1 - 1):
            m.paint(x, x + 1, y, y + 1, 0, h, corner)
    m.paint(x0, x1, y0, y1, 0, 1, 'k')
    return hs


def mill():
    pal = {'r': '#7f9a45', 'R': '#5f7834', 'q': '#455926', 't': '#c8b27a', 'w': '#b07a44', 'W': '#8b5a2b', 'e': '#7a5230', 'm': '#a8adb2', 'M': '#767c82',
           'n': '#e2cf9a', 'N': '#b89c5e', 'l': '#d8dbde', 'h': '#e8c55a'}
    m, x0, y0 = site(48, 32, 64, pal)
    x1, y1 = x0 + 48, y0 + 32
    hs = plank_shed(m, x0 + 8, x1 - 4, y0 + 2, y1 - 6, 30)
    hs.door('F', x0 + 24, 14, 26)
    hs.window('F', x0 + 12, 13, w=8, h=8)
    hs.window('R', y0 + 10, 13, w=8, h=8)
    gable_roof(m, x0 + 5, x1 - 1, y0 - 1, y1 - 3, 28, 14, ('r', 'R', 'q'), axis='x', thick=2, band=3,
               gable_wall=lambda i, t: 'w', wall_box=(x0 + 8, x1 - 4, y0 + 2, y1 - 6, 30))
    m.box(x0 + 30, x0 + 33, y1 - 6, y1 - 4, 26, 27, 'k'); m.box(x0 + 30, x0 + 33, y1 - 5, y1 - 3, 22, 26, 'h')
    # 맷돌(세운 원판 지름 12, 두께 3)과 받침
    cx, cz = x0 + 6, 9
    for y in range(y1 - 8, y1 - 5):
        for x in range(cx - 7, cx + 7):
            for z in range(0, 17):
                if (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2 <= 6.2 ** 2:
                    m.box(x, x + 1, y, y + 1, z, z + 1, 'm' if (x + z) % 4 else 'M')
    m.box(cx - 1, cx + 1, y1 - 9, y1 - 4, cz - 1, cz + 1, 'k')
    sack(m, x0 - 6, y0 + 6); sack(m, x0 - 4, y0 + 11); sack(m, x1 - 3, y1 - 6)
    return m


def dairy():
    pal = {'r': '#5585b6', 'R': '#3f6a98', 'q': '#2c4c70', 't': '#f4efe4', 'w': '#f2ead8', 'W': '#d9cdb2', 'e': '#c2b69b', 'm': '#c3c8cc', 'M': '#868c92', 'l': '#eef2f5', 'n': '#b07a44', 'N': '#8b5a2b'}
    m, x0, y0 = site(48, 32, 64, pal)
    x1, y1 = x0 + 48, y0 + 32
    hs = House(m, x0 + 8, x1 - 6, y0 + 2, y1 - 6, 30)
    hs.walls(lambda z: 'W' if z % 4 == 3 else 'w')
    m.paint(x0 + 8, x1 - 6, y0 + 2, y1 - 6, 0, 2, 's')
    hs.door('F', x0 + 13, 14, 26, glass=True)
    hs.window('F', x0 + 31, 12, w=9, h=10)
    hs.window('L', y0 + 9, 12, w=9, h=10)
    gable_roof(m, x0 + 5, x1 - 3, y0 - 1, y1 - 3, 28, 16, ('r', 'R', 'q'), axis='y', thick=2, band=3,
               gable_wall=lambda i, t: 'W' if t % 4 == 3 else 'w', wall_box=(x0 + 8, x1 - 6, y0 + 2, y1 - 6, 30))
    # 우유 통 셋(높이 9)과 나무 걸상
    for i in range(3):
        cx, cy = x0 + 31 + i * 5, y1 - 2
        for x in range(cx - 2, cx + 3):
            for y in range(cy - 2, cy + 3):
                if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= 4.5:
                    m.box(x, x + 1, y, y + 1, 0, 8, 'm'); m.paint(x, x + 1, y, y + 1, 6, 7, 'M')
                    if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= 1.6:
                        m.box(x, x + 1, y, y + 1, 8, 10, 'l')
    m.box(x0, x0 + 6, y1 - 4, y1, 6, 7, 'n'); m.box(x0, x0 + 1, y1 - 4, y1, 0, 6, 'N'); m.box(x0 + 5, x0 + 6, y1 - 4, y1, 0, 6, 'N')
    return m


def smoker():
    pal = {'r': '#4a4440', 'R': '#34302d', 'q': '#24211f', 't': '#6a625b', 'w': '#55453a', 'W': '#3a2f27', 'e': '#2e251f', 'c': '#8f949a', 'C': '#6c7278', 'v': '#f08a24',
           'n': '#d9b27a', 'N': '#8b5a2b', 'l': '#c9ccd0', 'L': '#9ea3a8', 'h': '#b5523b', 'H': '#7d3a2c'}
    m, x0, y0 = site(48, 32, 64, pal)
    x1, y1 = x0 + 48, y0 + 32
    hs = plank_shed(m, x0 + 12, x1 - 6, y0 + 2, y1 - 6, 28)
    hs.door('F', x0 + 23, 13, 24, color='w')
    for a in (x0 + 15, x0 + 37):
        hs.fpaint('F', a, a + 4, 20, 23, 'k')
    hs.fpaint('F', a, a + 4, 21, 22, 'v')
    gable_roof(m, x0 + 9, x1 - 3, y0 - 1, y1 - 3, 26, 12, ('r', 'R', 'q'), axis='x', thick=2, band=3,
               gable_wall=lambda i, t: 'w', wall_box=(x0 + 12, x1 - 6, y0 + 2, y1 - 6, 28))
    chimney(m, x0 + 34, x0 + 39, y0 + 8, y0 + 13, 28, 46, 'c', 'C')
    # 장작 상자 더미(왼쪽), 고기 걸이
    for i in range(2):
        for j in range(2):
            m.box(x0 + i * 6, x0 + i * 6 + 6, y1 - 12, y1 - 4, j * 5, j * 5 + 5, 'n')
            for k in range(3):
                for xx in range(x0 + i * 6, x0 + i * 6 + 6, 2):
                    m.put(xx, y1 - 4, j * 5 + 1 + k, 'N')
    return m


def storage():
    pal = {'r': '#8f4a3a', 'R': '#6e3528', 'q': '#4f241b', 't': '#efe6cc', 'w': '#b8433a', 'W': '#93342c', 'e': '#7d2a23', 'x': '#efe6cc', 'X': '#cfc3a2', 'h': '#e8c55a', 'H': '#b8932f', 'd': '#6b4a2b', 'n': '#a8743f', 'N': '#7a5230'}
    m, x0, y0 = site(48, 48, 84, pal)
    x1, y1 = x0 + 48, y0 + 48
    hs = House(m, x0 + 6, x1 - 6, y0 + 6, y1 - 6, 40)
    hs.walls(lambda z: 'w')
    for x in range(x0 + 6, x1 - 6, 3):
        m.paint(x, x + 1, y0 + 6, y1 - 6, 0, 40, 'W')
    for y in range(y0 + 6, y1 - 6, 3):
        m.paint(x0 + 6, x1 - 6, y, y + 1, 0, 40, 'W')
    hs.skin(0, 40, 'x', inset=0) if False else None
    for x in (x0 + 6, x1 - 7):
        for y in (y0 + 6, y1 - 7):
            m.paint(x, x + 1, y, y + 1, 0, 40, 'x')
    # 큰 X 문(20×30)
    dx0 = x0 + 14
    hs.fpaint('F', dx0, dx0 + 20, 0, 30, 'w', solid=True)
    hs.fpaint('F', dx0 - 1, dx0 + 21, 0, 31, 'x')
    hs.fpaint('F', dx0 + 1, dx0 + 19, 1, 29, 'w')
    hs.fpaint('F', dx0 + 9, dx0 + 11, 1, 29, 'x')
    for i in range(28):
        for (a, b) in ((dx0 + 1 + int(i * 8 / 28), dx0 + 8 - int(i * 8 / 28)), (dx0 + 11 + int(i * 8 / 28), dx0 + 18 - int(i * 8 / 28))):
            hs.fpaint('F', a, a + 1, 1 + i, 2 + i, 'x'); hs.fpaint('F', b, b + 1, 1 + i, 2 + i, 'x')
    # 박공 지붕(앞을 본), 다락문
    gable_roof(m, x0 + 3, x1 - 3, y0 + 3, y1 - 3, 38, 22, ('r', 'R', 'q'), axis='y', thick=2, band=4,
               gable_wall=lambda i, t: 'W' if i % 3 == 0 else 'w', wall_box=(x0 + 6, x1 - 6, y0 + 6, y1 - 6, 40))
    hs.fpaint('F', x0 + 19, x0 + 29, 43, 53, 'x'); hs.fpaint('F', x0 + 20, x0 + 28, 44, 52, 'd'); hs.fpaint('F', x0 + 20, x0 + 28, 44, 48, 'h')
    for z in (0, 5, 10):
        hay(m, x0 - 4, y1 - 12, z=z, w=9, d=6) if z < 10 else hay(m, x0 - 2, y1 - 12, z=z, w=9, d=6)
    barrel(m, x1 - 2, y1 - 6, 10, 3, 'n', 'N')
    return m


# ── 우리(96×64) ──
def pen_fence(m, X, Y, gate=True):
    def post(x, y):
        m.box(x, x + 3, y, y + 3, 0, 15, 'p'); m.box(x, x + 3, y, y + 3, 15, 16, 'P')
    xs = list(range(0, X - 2, 12)) + [X - 3]
    ys = list(range(0, Y - 2, 12)) + [Y - 3]
    for x in xs:
        post(x, 0); post(x, Y - 3)
    for y in ys:
        post(0, y); post(X - 3, y)
    for z in (5, 11):
        m.box(0, X, 1, 2, z, z + 3, 'P'); m.box(0, X, Y - 2, Y - 1, z, z + 3, 'P')
        m.box(1, 2, 0, Y, z, z + 3, 'P'); m.box(X - 2, X - 1, 0, Y, z, z + 3, 'P')
        m.paint(0, X, 0, Y, z + 2, z + 3, 'a')
    if gate:
        m.carve(42, 54, Y - 2, Y - 1, 5, 14)
        for x in range(42, 54, 3):
            m.box(x, x + 2, Y - 2, Y - 1, 2, 14, 'P')
        m.box(42, 54, Y - 2, Y - 1, 7, 8, 'a')


FENCE = {'p': '#a8743f', 'P': '#d39a5a', 'a': '#7a5230'}


def yard_ground(X, Y, base, speck, puddle=None):
    def g(wx, wy):
        out = np.full((wx.size, 3), np.nan, np.float32)
        inside = (wx >= 2) & (wx < X - 2) & (wy >= 2) & (wy < Y - 2)
        out[inside] = np.array(hexc(base), np.float32)
        sp = inside & (((np.floor(wx) * 7 + np.floor(wy) * 13) % 23) < 2)
        out[sp] = np.array(hexc(speck), np.float32)
        if puddle:
            cx, cy, rx, ry, c1, c2 = puddle
            d = ((wx - cx) / rx) ** 2 + ((wy - cy) / ry) ** 2
            out[inside & (d <= 1)] = np.array(hexc(c1), np.float32)
            out[inside & (d <= 0.55)] = np.array(hexc(c2), np.float32)
        return out
    return g


def barn():
    pal = {**FENCE, 'r': '#8f4a3a', 'R': '#6e3528', 'q': '#4f241b', 'w': '#b8433a', 'W': '#93342c', 'x': '#efe6cc', 'h': '#e8c55a', 'H': '#b8932f', 'm': '#9aa0a6', 'M': '#6c7278', 'l': '#5a8fc7', 'L': '#8fbbe5', 'n': '#a8743f', 'N': '#7a5230'}
    X, Y = 96, 64
    m = Model(X, Y, 64, {**BASE, **pal})
    m.ground = yard_ground(X, Y, '#a98458', '#8a6a42')
    pen_fence(m, X, Y)
    hs = House(m, 8, 52, 6, 30, 30)
    hs.walls(lambda z: 'w')
    for x in range(8, 52, 3):
        m.paint(x, x + 1, 6, 30, 0, 30, 'W')
    for y in range(6, 30, 3):
        m.paint(8, 52, y, y + 1, 0, 30, 'W')
    for x in (8, 51):
        for y in (6, 29):
            m.paint(x, x + 1, y, y + 1, 0, 30, 'x')
    # 위아래로 나뉜 문(16×28): 위 칸 열림
    hs.fpaint('F', 22, 38, 0, 28, 'x')
    hs.fpaint('F', 23, 37, 1, 13, 'w')
    for i in range(12):
        hs.fpaint('F', 23 + int(i * 14 / 12), 24 + int(i * 14 / 12), 1 + i, 2 + i, 'x'); hs.fpaint('F', 36 - int(i * 14 / 12), 37 - int(i * 14 / 12), 1 + i, 2 + i, 'x')
    m.carve(23, 37, 29, 30, 14, 27); m.box(23, 37, 28, 29, 14, 27, 'D'); m.box(24, 36, 28, 29, 14, 17, 'h')
    hs.window('F', 12, 15, w=7, h=7, cross=False); hs.window('F', 43, 15, w=7, h=7, cross=False)
    gable_roof(m, 5, 55, 3, 33, 28, 14, ('r', 'R', 'q'), axis='x', thick=2, band=3,
               gable_wall=lambda i, t: 'w', wall_box=(8, 52, 6, 30, 30))
    # 건초 더미 단(오른쪽 뒤), 물통(급수조)
    for (x, z) in ((60, 0), (69, 0), (78, 0), (64, 5), (73, 5)):
        hay(m, x, 8, z=z, w=9, d=6)
    m.box(62, 84, 22, 28, 0, 6, 'M'); m.box(63, 83, 23, 27, 3, 6, 'l'); m.paint(63, 70, 23, 27, 5, 6, 'L')
    return m


def pigpen():
    pal = {**FENCE, 'r': '#9a6a3a', 'R': '#7a5230', 'q': '#5a3b24', 't': '#c08a4c', 'w': '#a8743f', 'W': '#7a5230', 'e': '#5a3b24', 'h': '#d9c27a', 'H': '#b89c52', 'd': '#2a1d14', 'o': '#c9a56a', 'l': '#5a8fc7', 'L': '#8fbbe5', 'm': '#9aa0a6', 'M': '#6c7278'}
    X, Y = 96, 64
    m = Model(X, Y, 60, {**BASE, **pal})
    m.ground = yard_ground(X, Y, '#8a6a4a', '#76583c', puddle=(64, 44, 13, 6, '#5a4232', '#4a3628'))
    pen_fence(m, X, Y)
    # 판자 뒤벽 셋(ㄷ자) + 외지붕(앞으로 낮아짐) 위에 기둥 둘
    m.box(8, 48, 6, 8, 0, 26, 'w'); m.box(8, 10, 6, 28, 0, 24, 'w'); m.box(46, 48, 6, 28, 0, 24, 'w')
    for x in range(8, 48, 3):
        m.paint(x, x + 1, 6, 28, 0, 26, 'W')
    posts(m, (8, 46), (27,), 22, 'e')
    for y in range(4, 31):
        z = 28 - int((y - 4) * 0.25)
        m.box(6, 50, y, y + 1, z, z + 2, 'r' if (y // 3) % 2 else 'R', n=(0, 0.25, 1))
        for x in range(6, 50, 4):
            m.paint(x, x + 1, y, y + 1, z, z + 2, 'q')
    m.box(10, 46, 8, 26, 0, 1, 'h'); m.paint(10, 46, 8, 26, 0, 1, 'h')
    # 먹이 통(나무, 길이 18) 과 물그릇
    m.box(58, 78, 10, 16, 0, 5, 'w'); m.box(59, 77, 11, 15, 2, 5, 'o'); m.paint(58, 78, 10, 16, 0, 1, 'W')
    for x in range(82, 90):
        for y in range(10, 18):
            r2 = (x + 0.5 - 86) ** 2 + (y + 0.5 - 14) ** 2
            if r2 <= 12:
                m.box(x, x + 1, y, y + 1, 0, 3, 'm' if r2 > 6 else 'l')
    return m


ALL = {
    'stove': (stove, (84, 92), -66, (4, 3)),
    'oven': (oven, (84, 92), -66, (4, 3)),
    'mill': (mill, (84, 92), -66, (4, 3)),
    'dairy': (dairy, (84, 92), -66, (4, 3)),
    'smoker': (smoker, (84, 92), -66, (4, 3)),
    'storage': (storage, (96, 128), -100, (4, 3)),
    'barn': (barn, (136, 112), -72, (4, 3)),
    'pigpen': (pigpen, (136, 112), -72, (4, 3)),
}


# ── 이랑 한 칸 + 작물 8종 × 4단계 ──
CROP_PAL = {'b': '#8b5a2b', 'B': '#62401f', 's': '#6b4a30', 'S': '#56391f', 'g': '#5aa04a', 'G': '#3d7a35', 'q': '#86c46a',
            'W': '#f4f1e8', 'y': '#e2c25a', 'Y': '#c49a35', 'o': '#e8892c', 'O': '#c46a1c', 'r': '#d8443a', 'R': '#a8302a',
            'v': '#9a5aa8', 'V': '#7a3f88', 'f': '#f6f1e4', 'k': '#3b2a1e', 't': '#b07a44'}


def bed(m, ox=0, oy=0):
    m.box(ox, ox + 16, oy + 1, oy + 15, 0, 3, 'b'); m.paint(ox, ox + 16, oy + 1, oy + 15, 2, 3, 'B')
    m.box(ox + 1, ox + 15, oy + 2, oy + 14, 0, 3, 's')
    for x in range(ox + 1, ox + 15):
        for y in range(oy + 2, oy + 14):
            if (x * 5 + y * 3) % 7 == 0:
                m.paint(x, x + 1, y, y + 1, 2, 3, 'S')


def leaf_tuft(m, cx, cy, z0, h, spread, rng, cols=('g', 'G', 'q'), n=14):
    for i in range(n):
        a = rng.random() * math.tau
        r = rng.random() * spread
        x, y = int(round(cx + math.cos(a) * r)), int(round(cy + math.sin(a) * r))
        top = z0 + max(1, int(h * (1 - r / (spread + 1)) + rng.integers(0, 2)))
        for z in range(z0, top):
            m.put(x, y, z, cols[0] if z < top - 1 else cols[2])
        m.put(x, y, z0, cols[1])


def blob(m, cx, cy, cz, r, c, C, rz=None):
    rz = rz or r
    for x in range(int(cx - r) - 1, int(cx + r) + 2):
        for y in range(int(cy - r) - 1, int(cy + r) + 2):
            for z in range(max(0, int(cz - rz) - 1), int(cz + rz) + 2):
                d = ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / r) ** 2 + ((z + 0.5 - cz) / rz) ** 2
                if d <= 1:
                    m.put(x, y, z, c if z + 0.5 >= cz - rz * 0.3 else C)
                    n = np.array([(x + 0.5 - cx) / r, (y + 0.5 - cy) / r, (z + 0.5 - cz) / rz]); n /= np.linalg.norm(n) + 1e-9
                    m.rnorm[x, y, z] = n


def crop(kind, stage):
    m = Model(16, 16, 24, {**BASE, **CROP_PAL})
    bed(m)
    rng = np.random.default_rng(zlib.crc32(f"{kind}:{stage}".encode()))
    Z0 = 3
    spots = [(5, 6), (10.5, 9.5)]
    for (cx, cy) in spots:
        if stage == 0:
            m.box(int(cx) - 1, int(cx) + 2, int(cy) - 1, int(cy) + 1, Z0, Z0 + 1, 'S')
            continue
        if stage == 1:
            m.put(int(cx), int(cy), Z0, 'g'); m.put(int(cx), int(cy), Z0 + 1, 'g')
            m.put(int(cx) - 1, int(cy), Z0 + 2, 'q'); m.put(int(cx) + 1, int(cy), Z0 + 2, 'q')
            continue
        big = stage == 3
        if kind == 'wheat':
            for i in range(9):
                x, y = int(cx + rng.integers(-2, 3)), int(cy + rng.integers(-2, 3))
                h = (9 if big else 6) + int(rng.integers(0, 3))
                for z in range(Z0, Z0 + h):
                    m.put(x, y, z, ('y' if big else 'g') if z > Z0 + 1 else 'G')
                if big:
                    for z in range(Z0 + h, Z0 + h + 3):
                        m.put(x, y, z, 'Y')
            continue
        if kind == 'onion':
            for i in range(6):
                x, y = int(cx + rng.integers(-1, 2)), int(cy + rng.integers(-1, 2))
                for z in range(Z0, Z0 + 6 + int(rng.integers(0, 3))):
                    m.put(x, y, z, 'g')
            if big:
                blob(m, cx, cy, Z0 + 0.5, 2.2, 'v', 'V', 1.8)
            continue
        if kind == 'tomato':
            m.box(int(cx), int(cx) + 1, int(cy) - 2, int(cy) - 1, Z0, Z0 + (13 if big else 9), 't')
            leaf_tuft(m, cx, cy, Z0, 11 if big else 7, 2.5, rng, n=22)
            if big:
                for (dx, dy, dz) in ((-2, 1, 5), (2, 0, 8), (0, 2, 3), (1, -1, 10)):
                    blob(m, cx + dx, cy + dy, Z0 + dz, 1.3, 'r', 'R')
            continue
        if kind == 'pumpkin':
            leaf_tuft(m, cx, cy, Z0, 4, 3.5, rng, n=18)
            if big:
                blob(m, cx, cy + 0.5, Z0 + 2.5, 3.2, 'o', 'O', 2.6)
                m.put(int(cx), int(cy), Z0 + 5, 'G')
            continue
        if kind == 'berry':
            blob(m, cx, cy, Z0 + 3, 3, 'g', 'G', 3)
            if big:
                for (dx, dy, dz) in ((-2, 2, 3), (2, 1, 4), (0, 3, 2), (1, -2, 5), (-3, 0, 4)):
                    m.put(int(cx + dx), int(cy + dy), Z0 + dz, 'r')
                m.put(int(cx), int(cy), Z0 + 6, 'f')
            continue
        # 무·감자·당근: 잎 + (다 자라면) 땅 위로 보이는 뿌리 머리/꽃
        leaf_tuft(m, cx, cy, Z0, 7 if big else 5, 2.2 if kind != 'potato' else 3, rng, n=16 if kind != 'potato' else 24,
                  cols=('g', 'G', 'q'))
        if big and kind == 'radish':
            blob(m, cx, cy, Z0 + 0.5, 1.8, 'W', 'W', 1.6)
        if big and kind == 'carrot':
            blob(m, cx, cy, Z0 + 0.3, 1.5, 'o', 'O', 1.2)
        if big and kind == 'potato':
            for (dx, dy) in ((-1, -1), (2, 1), (0, 2)):
                m.put(int(cx + dx), int(cy + dy), Z0 + 7, 'f'); m.put(int(cx + dx), int(cy + dy), Z0 + 8, 'y')
    return m


CROPS = ['radish', 'wheat', 'potato', 'pumpkin', 'carrot', 'onion', 'tomato', 'berry']
