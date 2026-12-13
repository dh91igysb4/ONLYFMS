"""무인도·난파선 8방향 모델(1복셀 = 그림 1픽셀 ≈ 7 cm, 캐릭터 키 24). 팔레트는 옛 그림(tile-palm·tile-mast·갑판)을 따른다."""
import math
import numpy as np
from voxlib import Model

PAL = {
    'k': '#3b2a1e',
    # 야자 줄기(마디 두 색)·잎(세 단)·열매
    't': '#b48a58', 'T': '#8a6640', 'g': '#5fae4e', 'G': '#3f8a3a', 'q': '#8fd06a', 'c': '#6b4a2a',
    # 돛대·난간 나무
    'w': '#8a6038', 'W': '#6a4628', 'l': '#b48a58', 'L': '#d1ab74', 'r': '#c9b48a',
}


def palm():
    """키 약 60(4.2 m). 줄기는 오른쪽(+x)으로 휘고 꼭대기에 늘어진 잎 일곱 장과 열매"""
    m = Model(50, 50, 66, PAL)
    bx, by = 25, 25
    H = 48
    lean = 7.0
    for z in range(H):
        u = z / H
        cx = bx + lean * u * u
        r = 2.4 - 0.7 * u
        c = 't' if (z // 3) % 2 == 0 else 'T'
        for x in range(int(cx - 4), int(cx + 5)):
            for y in range(by - 4, by + 5):
                if (x + 0.5 - cx) ** 2 + (y + 0.5 - by) ** 2 <= r * r:
                    m.box(x, x + 1, y, y + 1, z, z + 1, c)
                    n = np.array([x + 0.5 - cx, y + 0.5 - by, 0.0]); n /= np.linalg.norm(n) + 1e-9
                    m.rnorm[x, y, z] = n
    tx, tz = bx + lean, H
    # 열매 셋
    for (dx, dy) in ((-1.5, 1.5), (1.5, 1.0), (0, -1.8)):
        m.box(int(tx + dx) - 1, int(tx + dx) + 1, int(by + dy) - 1, int(by + dy) + 1, tz - 3, tz - 1, 'c')
    # 잎: 꼭대기에서 일곱 방향으로 위로 솟았다가 늘어지는 활
    for i in range(7):
        a = 2 * math.pi * i / 7 + 0.3
        L = 18 if i % 2 == 0 else 16
        for s in np.linspace(0, 1, 60):
            d = L * s
            x = tx + math.cos(a) * d
            y = by + math.sin(a) * d
            z = tz + 1 + 6 * s - 17 * s * s
            w = 2.2 * math.sin(math.pi * min(1, s * 1.15)) + 0.4
            c = 'q' if s < 0.35 else ('g' if s < 0.75 else 'G')
            px, py = -math.sin(a), math.cos(a)
            for k in np.linspace(-w, w, max(2, int(w * 2) + 1)):
                xx, yy = int(x + px * k), int(y + py * k)
                zz = int(z - abs(k) * 0.35)
                if 0 <= xx < m.X and 0 <= yy < m.Y and 0 <= zz < m.Z:
                    m.box(xx, xx + 1, yy, yy + 1, zz, zz + 1, c)
    m.box(int(tx) - 1, int(tx) + 2, by - 1, by + 2, tz, tz + 2, 'g')
    return m


def mast():
    """부러진 돛대: 굵은 기둥(키 약 40)이 들쭉날쭉 끊겼고 활대 조각이 걸려 있다"""
    m = Model(28, 28, 46, PAL)
    cx, cy = 14, 14
    rng = np.random.default_rng(5)
    for x in range(cx - 4, cx + 4):
        for y in range(cy - 4, cy + 4):
            d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if d <= 2.8 ** 2:
                top = 34 + int(rng.integers(0, 8)) if d > 1.2 else 40
                for z in range(top):
                    c = 'w' if (x + y) % 3 else 'W'
                    if z in (10, 11, 26, 27):
                        c = 'k'
                    m.box(x, x + 1, y, y + 1, z, z + 1, c)
                m.box(x, x + 1, y, y + 1, top, top + 1, 'L')
                n = np.array([x + 0.5 - cx, y + 0.5 - cy, 0.0]); n /= np.linalg.norm(n) + 1e-9
                m.rnorm[x, y, :] = n
    # 받침 띠
    m.box(cx - 4, cx + 4, cy - 4, cy + 4, 0, 2, 'W')
    # 기둥에 기대 놓인 부러진 활대 조각(땅에 닿지 않아 걷기 막음은 기둥만)
    for t in np.linspace(0, 1, 50):
        x = cx + 2 + 8 * t
        y = cy + 1 + 5 * t
        z = 24 - 16 * t
        m.box(int(x), int(x) + 2, int(y), int(y) + 2, int(z), int(z) + 2, 'l')
    return m


# 난파선 옆판(난간): 칸 가운데에서 이웃 옆판 칸 쪽으로 뻗는 벽. 방향 0 북, 1 북동, … 7 북서(+y = 남)
DIRS = [(0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)]
RAIL_H = 10


def hull_arm(d):
    m = Model(16, 16, RAIL_H + 1, PAL)
    ex, ey = 8 + DIRS[d][0] * 8, 8 + DIRS[d][1] * 8
    for x in range(16):
        for y in range(16):
            px, py = x + 0.5, y + 0.5
            vx, vy = ex - 8, ey - 8
            t = max(0, min(1, ((px - 8) * vx + (py - 8) * vy) / (vx * vx + vy * vy)))
            dist = math.hypot(px - 8 - vx * t, py - 8 - vy * t)
            if dist <= 1.6:
                for z in range(RAIL_H):
                    c = 'w' if (z // 2) % 2 == 0 else 'W'
                    m.box(x, x + 1, y, y + 1, z, z + 1, c)
                m.box(x, x + 1, y, y + 1, RAIL_H - 1, RAIL_H, 'L')
    return m


def hull_post():
    """이웃 옆판이 없는 칸(외톨이)과 꺾인 자리를 메우는 기둥"""
    m = Model(16, 16, RAIL_H + 2, PAL)
    m.box(6, 10, 6, 10, 0, RAIL_H + 1, 'W')
    m.box(6, 10, 6, 10, RAIL_H, RAIL_H + 1, 'L')
    return m


ALL = {
    'palm': (palm, None, None, (3, 2)),
    'mast': (mast, None, None, (3, 2)),
    'hull-post': (hull_post, None, None, (1, 1)),
    **{f'hull-{d}': ((lambda k=d: hull_arm(k)), None, None, (1, 1)) for d in range(8)},
}
