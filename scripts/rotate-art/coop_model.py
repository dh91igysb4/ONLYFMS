"""닭장 복셀 모델(우리 마당 포함). 닭은 가축 그림으로 따로 그리므로 모델에는 넣지 않는다."""
import numpy as np
from voxlib import Model, hexc


def coop():
    pal = {
        'k': '#3b2a1e', 'p': '#a8743f', 'P': '#d39a5a', 'a': '#7a5230', 'r': '#c4473a', 'R': '#9a3329', 'q': '#6e231c',
        'w': '#efe3c8', 'W': '#cdbb94', 'e': '#b5a37e', 'D': '#5a3b24', 'd': '#7a5233', 'm': '#9aa0a6', 'M': '#6c7278',
        'n': '#e8c55a', 'N': '#b8932f', 'l': '#5a8fc7', 'L': '#8fbbe5', 'f': '#d9c27a', 'F': '#b89c52',
        'hen': '#f4f1e8', 'Hen': '#d9d2c0', 'comb': '#d8443a', 'beak': '#f2a93b', 'eye': '#2a1d14', 'bro': '#b5763a', 'Bro': '#8f5528',
    }
    X, Y, Z = 96, 64, 52
    m = Model(X, Y, Z, pal)
    # 땅: 울타리 안 짚
    def ground(wx, wy):
        g = np.full((wx.size, 3), np.nan, np.float32)
        inside = (wx >= 2) & (wx < X - 2) & (wy >= 2) & (wy < Y - 2)
        straw = np.array(hexc('#d9c27a'), np.float32)
        g[inside] = straw
        speck = inside & (((np.floor(wx) * 7 + np.floor(wy) * 13) % 23) < 2)
        g[speck] = np.array(hexc('#b89c52'), np.float32)
        return g
    m.ground = ground
    # 울타리: 기둥 3×3 높이 15, 12칸마다, 가로대 판자 높이 2 둘
    def post(x, y):
        m.box(x, x + 3, y, y + 3, 0, 15, 'p')
        m.box(x, x + 3, y, y + 3, 15, 16, 'P')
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
    # 앞 울타리 문(가운데, 세로 판자)
    m.carve(42, 54, Y - 2, Y - 1, 5, 14)
    for x in range(42, 54, 3):
        m.box(x, x + 2, Y - 2, Y - 1, 2, 14, 'P')
    m.box(42, 54, Y - 2, Y - 1, 7, 8, 'a')
    # 닭집: 다리 6(40 cm), 판자 벽, 박공 지붕
    HX0, HX1, HY0, HY1 = 12, 42, 8, 28
    for x in (HX0, HX1 - 2):
        for y in (HY0, HY1 - 2):
            m.box(x, x + 2, y, y + 2, 0, 7, 'a')
    m.box(HX0 - 1, HX1 + 1, HY0 - 1, HY1 + 1, 6, 8, 'D')
    for z in range(8, 22):
        m.box(HX0, HX1, HY0, HY1, z, z + 1, 'W' if z % 3 == 0 else 'w')
    for x in (HX0, HX1 - 1):  # 모서리 기둥
        for y in (HY0, HY1 - 1):
            m.paint(x, x + 1, y, y + 1, 8, 22, 'e')
    # 망 창(앞 왼쪽)
    m.paint(17, 25, HY1 - 1, HY1, 13, 19, 'k')
    m.paint(18, 24, HY1 - 1, HY1, 14, 18, 'D')
    for x in range(19, 24, 2):
        m.paint(x, x + 1, HY1 - 1, HY1, 14, 18, 'm')
    m.paint(18, 24, HY1 - 1, HY1, 16, 17, 'm')
    # 작은 출입구(앞 오른쪽)와 경사로
    m.carve(31, 36, HY1 - 1, HY1, 8, 15)
    m.box(31, 36, HY1 - 2, HY1 - 1, 8, 15, 'D')
    for i in range(10):
        z = 7 - int(i * 0.75)
        m.box(31, 36, HY1 + i, HY1 + i + 1, max(z - 1, 0), z, 'p' if i % 3 else 'a')
    # 둥지 상자(오른쪽 벽에 붙음)
    m.box(HX1, HX1 + 6, 12, 24, 11, 19, 'w')
    m.paint(HX1, HX1 + 6, 12, 24, 11, 12, 'W')
    for y in range(12, 24):
        z = 19 + (HX1 + 6 - HX1) // 2
        for x in range(HX1, HX1 + 7):
            zz = 21 - (x - HX1) // 2
            m.box(x, x + 1, y - (1 if y == 12 else 0), y + 1 + (1 if y == 23 else 0), 19, zz, 'R')
    # 지붕: 용마루 x축, 처마 3, 높이 9
    RY0, RY1 = HY0 - 3, HY1 + 3
    ymid = (HY0 + HY1) / 2
    half = (RY1 - RY0) / 2
    rise = 10
    slope = rise / half
    for y in range(RY0, RY1):
        d = abs(y + 0.5 - ymid)
        zt = 20 + rise - d * slope
        z1 = int(round(zt)) + 1
        ny = 1 if y + 0.5 > ymid else -1
        nvec = np.array([0, ny * slope, 1.0]); nvec /= np.linalg.norm(nvec)
        band = int((half - d) / 3)
        for x in range(HX0 - 3, HX1 + 3):
            c = 'q' if x in (HX0 - 3, HX1 + 2) or (half - d) % 3 < 1 else ('R' if band % 2 else 'r')
            m.box(x, x + 1, y, y + 1, z1 - 2, z1, c, n=nvec)
        for x in (HX0, HX1 - 1):
            if HY0 <= y < HY1:
                top = int(round(zt)) - 1
                if top > 22:
                    m.box(x, x + 1, y, y + 1, 22, top, 'w')
    # 모이통(원통)과 접시, 물그릇
    cx, cy = 64.5, 18.5
    for x in range(58, 72):
        for y in range(12, 26):
            r2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if r2 <= 3.2 ** 2:
                m.box(x, x + 1, y, y + 1, 3, 11, 'm' if x < cx else 'M')
            if r2 <= 5.5 ** 2:
                m.box(x, x + 1, y, y + 1, 0, 3 if r2 > 4.2 ** 2 else 2, 'n' if r2 > 4.2 ** 2 else 'N')
    m.box(63, 66, 17, 20, 11, 12, 'M')
    cx, cy = 79.5, 18.5
    for x in range(74, 86):
        for y in range(13, 25):
            r2 = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if r2 <= 4.5 ** 2:
                m.box(x, x + 1, y, y + 1, 0, 2, 'm')
            if r2 <= 3 ** 2:
                m.box(x, x + 1, y, y + 1, 2, 7, 'l' if x < cx else 'L')
    # 닭 셋(길이 7, 폭 4, 키 7 ≈ 50 cm) — 크기 비교용
    def hen(x, y, face, body='hen', shade='Hen'):
        # face: +1 = 오른쪽(+x)을 봄
        m.box(x, x + 6, y, y + 4, 1, 5, body)
        m.paint(x, x + 6, y, y + 4, 1, 2, shade)
        tail = x if face > 0 else x + 5
        m.box(tail, tail + 1, y + 1, y + 3, 4, 7, body)
        hx = x + 5 if face > 0 else x - 1
        m.box(hx, hx + 2, y + 1, y + 3, 4, 8, body)
        m.box(hx, hx + 2, y + 1, y + 3, 8, 9, 'comb')
        bx = hx + 2 if face > 0 else hx - 1
        m.box(bx, bx + 1, y + 1, y + 3, 6, 7, 'beak')
        m.paint(hx, hx + 2, y + 1, y + 2, 6, 7, 'eye'); m.paint(hx, hx + 2, y + 2, y + 3, 6, 7, 'eye')
        m.paint(hx, hx + 2, y + 1, y + 3, 6, 7, body)
        m.put(hx + (1 if face > 0 else 0), y, 6, 'eye'); m.put(hx + (1 if face > 0 else 0), y + 3, 6, 'eye')
        m.box(x + 2, x + 3, y + 1, y + 2, 0, 1, 'beak'); m.box(x + 3, x + 4, y + 2, y + 3, 0, 1, 'beak')
    return m


