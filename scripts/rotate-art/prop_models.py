"""옛 그림을 세우던 것들의 8방향 모델(갈대·고사목·눈 소나무·폐광 바위·순간이동기·마을 등대 단계·표지판·동상 받침·집 가구).
크기 규칙은 isle_models.py와 같다(1복셀 = 1픽셀 ≈ 7 cm, 캐릭터 키 24). 앞은 +y(카메라 0° 쪽)."""
import numpy as np
from voxlib import Model


def ell(m, cx, cy, rx, ry, z0, z1, c, n=True):
    """타원 기둥(바닥 cx, cy 가운데)"""
    for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                m.box(x, x + 1, y, y + 1, z0, z1, c, np.array([x + 0.5 - cx, y + 0.5 - cy, 0.0]) / max(rx, ry) if n else None)


def blob(m, cx, cy, cz, rx, ry, rz, pick, rng=None, cut=None):
    """둥근 덩어리. pick(x, y, z, nz) → 색 이름"""
    for x in range(max(0, int(cx - rx) - 1), min(m.X, int(cx + rx) + 2)):
        for y in range(max(0, int(cy - ry) - 1), min(m.Y, int(cy + ry) + 2)):
            for z in range(max(0, int(cz - rz) - 1), min(m.Z, int(cz + rz) + 2)):
                d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + ((z + 0.5 - cz) / rz) ** 2
                if d <= 1 and not (cut and cut(x, y, z)):
                    n = np.array([(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry, (z + 0.5 - cz) / rz])
                    n /= np.linalg.norm(n) + 1e-9
                    m.box(x, x + 1, y, y + 1, z, z + 1, pick(x, y, z, n[2]), n)


# ─────────── 풀·나무 ───────────
def reed(snow=False):
    """갈대 한 무리: 줄기 7~9개(키 14~22) + 부들 이삭, 눈 맵은 마른 갈대"""
    pal = {'g': '#6f9a49', 'G': '#4f7a35', 'q': '#9cc46a', 'b': '#7a4f2e', 'B': '#5a3a20', 'w': '#f2f4f6'} if not snow else \
          {'g': '#c4ad82', 'G': '#9c8660', 'q': '#e8dfc6', 'b': '#6e5038', 'B': '#54402c', 'w': '#f2f4f6'}
    m = Model(16, 16, 26, pal)
    r = np.random.default_rng(5 if not snow else 6)
    for i in range(9):
        x, y = int(r.integers(3, 13)), int(r.integers(4, 13))
        h = int(r.integers(13, 22))
        m.box(x, x + 1, y, y + 1, 0, h, 'g' if i % 3 else 'G')
        m.paint(x, x + 1, y, y + 1, h - 3, h, 'q')
        if i % 3 == 0:  # 부들 이삭
            m.box(x, x + 1, y, y + 1, h, h + 4, 'b'); m.paint(x, x + 1, y, y + 1, h, h + 1, 'B')
            if snow:
                m.box(x, x + 1, y, y + 1, h + 4, h + 5, 'w')
    for (x, y) in ((5, 10), (10, 6), (8, 12)):  # 잎(비스듬히 처진 것)
        for k in range(5):
            m.box(x + k // 2, x + k // 2 + 1, y, y + 1, 4 + k, 5 + k, 'G' if not snow else 'g')
    return m


def deadtree():
    """고사목: 잿빛 줄기(키 34) + 갈라진 가지 넷"""
    pal = {'t': '#8a7a66', 'T': '#6a5c4c', 'k': '#4e4438'}
    m = Model(28, 28, 40, pal)
    ell(m, 14, 14, 2.2, 2.2, 0, 26, 't')
    m.box(12, 16, 12, 16, 0, 2, 'T')
    for (dx, dy, z0, ln) in ((1, 0, 14, 9), (-1, 0, 19, 8), (0, 1, 22, 7), (1, -1, 26, 7), (0, -1, 16, 6)):
        x, y = 14.0, 14.0
        for k in range(ln):
            x += dx * 0.9; y += dy * 0.9
            z = z0 + k * 0.8
            xi, yi, zi = int(x), int(y), int(z)
            m.box(xi, xi + 1, yi, yi + 1, zi, zi + 2 if k < ln - 2 else zi + 1, 'T' if k % 3 else 't')
    for (x, y, z) in ((14, 14, 26), (13, 14, 30), (15, 13, 33)):
        m.box(x, x + 1, y, y + 1, z - 4, z, 't')
    return m


def snowpine(seed=0):
    """눈 소나무: 줄기 + 원뿔 잎 네 단, 단마다 윗면에 눈"""
    pal = {'t': '#6e4a2e', 'g': '#2f6a4a', 'G': '#224f38', 'w': '#f4f7fa', 'W': '#dfe8ef'}
    m = Model(26, 26, 44, pal)
    r = np.random.default_rng(40 + seed)
    ell(m, 13, 13, 1.6, 1.6, 0, 10, 't')
    tiers = [(6, 10.5), (15, 8.5), (23, 6.5), (30, 4.5)]
    for i, (z0, rad) in enumerate(tiers):
        rad *= float(r.uniform(0.9, 1.08))
        hgt = 11
        for z in range(z0, z0 + hgt):
            rr = rad * (1 - (z - z0) / hgt)
            for x in range(26):
                for y in range(26):
                    d = np.hypot(x + 0.5 - 13, y + 0.5 - 13)
                    if d <= rr:
                        top = d > rr - 1.5
                        c = ('w' if r.random() < 0.7 else 'W') if top and (z - z0) > 1 else ('g' if (x + y + z) % 5 else 'G')
                        n = np.array([x + 0.5 - 13, y + 0.5 - 13, rad * 0.9]); n /= np.linalg.norm(n)
                        m.box(x, x + 1, y, y + 1, z, z + 1, c, n)
    m.box(13, 14, 13, 14, 41, 43, 'w')
    return m


# ─────────── 폐광 바위·광석 ───────────
NODE = {
    'stone': ({'s': '#b8b2a6', 'S': '#8f897e', 'x': '#d8d2c6', 'o': '#b8b2a6'}, 0),
    'hard': ({'s': '#5e6678', 'S': '#454c5c', 'x': '#7a8396', 'o': '#5e6678'}, 0),
    'iron': ({'s': '#7a7470', 'S': '#5a5450', 'x': '#958e88', 'o': '#d07a3a'}, 10),
    'crystal': ({'s': '#4e4a62', 'S': '#3a3750', 'x': '#66617e', 'o': '#a58cf0', 'p': '#7fe0f0', 'P': '#d8f6ff'}, 0),
    'gold': ({'s': '#7f7a72', 'S': '#5e5952', 'x': '#9a948b', 'o': '#f2c94e'}, 12),
    'gem': ({'s': '#4a4658', 'S': '#36334a', 'x': '#625d74', 'o': '#ff6a8a', 'p': '#6af0c8', 'P': '#7fb4ff'}, 9),
}


def node(kind):
    pal, flecks = NODE[kind]
    m = Model(18, 18, 18, pal)
    r = np.random.default_rng(hash(kind) % 1000)
    pick = lambda x, y, z, nz: 'x' if nz > 0.55 else ('s' if z > 1 else 'S')
    blob(m, 9, 9.5, 0, 7, 5.8, 9.5, pick, cut=lambda x, y, z: x > 12 and z > 6)
    # 반짝이는 알갱이(겉면에만)
    sx, sy, sz = np.nonzero(m.solid)
    idx = r.permutation(len(sx))
    k = 0
    for i in idx:
        x, y, z = sx[i], sy[i], sz[i]
        if z + 1 < m.Z and m.solid[x, y, z + 1] and y + 1 < m.Y and m.solid[x, y + 1, z]:
            continue
        if k >= flecks:
            break
        cols = ['o', 'p', 'P'] if kind == 'gem' else ['o']
        m.col[x, y, z] = m.C[cols[k % len(cols)]]
        k += 1
    if kind == 'crystal':  # 바위에서 솟은 수정 기둥
        for (x, y, h, c) in ((6, 9, 13, 'o'), (9, 8, 16, 'p'), (11, 11, 11, 'o'), (8, 12, 9, 'p')):
            m.box(x, x + 2, y, y + 2, 4, h, c); m.paint(x, x + 1, y, y + 2, 4, h, 'P'); m.box(x, x + 1, y, y + 1, h, h + 2, 'P')
    return m


def weed():
    pal = {'g': '#5aa04a', 'G': '#3d7a35', 'q': '#86c46a'}
    m = Model(16, 16, 12, pal)
    r = np.random.default_rng(9)
    for i in range(16):
        x, y = int(r.integers(3, 13)), int(r.integers(4, 13))
        h = int(r.integers(5, 11))
        m.box(x, x + 1, y, y + 1, 0, h, 'G' if i % 2 else 'g'); m.paint(x, x + 1, y, y + 1, h - 2, h, 'q')
    return m


# ─────────── 순간이동기(바위 받침 위 작은 등탑) ───────────
def teleporter(on=False):
    pal = {'r': '#8a8792', 'R': '#64616c', 'x': '#b8b5bf', 'w': '#f4f1ea', 'd': '#c8443c', 'D': '#93302b', 'i': '#3b3f4a', 'g': '#fff2a8' if on else '#9fb7c4', 'G': '#ffd36a' if on else '#6f8a99'}
    m = Model(32, 32, 44, pal)
    pick = lambda x, y, z, nz: 'x' if nz > 0.6 else ('r' if z > 1 else 'R')
    blob(m, 16, 16, 0, 13.5, 12, 6, pick)
    for z in range(4, 30):
        ell(m, 16, 16, 5, 5, z, z + 1, 'w' if (z // 5) % 2 == 0 else 'd')
    m.box(14, 18, 20, 21, 5, 11, 'i')               # 문
    ell(m, 16, 16, 7, 7, 30, 31, 'i')               # 난간 바닥
    ell(m, 16, 16, 4, 4, 31, 36, 'g')               # 등롱 유리
    for (x, y) in ((12, 16), (20, 16), (16, 12), (16, 20)):
        m.box(x, x + 1, y, y + 1, 31, 36, 'i')
    for z in range(36, 41):
        ell(m, 16, 16, max(0.8, 5 - (z - 36) * 1.1), max(0.8, 5 - (z - 36) * 1.1), z, z + 1, 'd' if z < 39 else 'D')
    if on:
        ell(m, 16, 16, 2, 2, 32, 35, 'G')
    return m


# ─────────── 마을 등대(금고 단계 0~5, 터 3×3칸 = 48) ───────────
def lighthouse(stage):
    pal = {'r': '#9a9a9e', 'R': '#76767c', 'x': '#c4c4c8', 'l': '#ebe6da', 'L': '#cfc8b8', 'w': '#f4f1ea', 'd': '#c8443c', 'D': '#93302b',
           'i': '#3b3f4a', 'g': '#fff2a8' if stage >= 5 else '#2c3e5a', 'G': '#ffd36a', 'p': '#c08a55', 'P': '#8a5a35', 'y': '#e8c55a', 'k': '#2a2135', 'n': '#efe4c4'}
    H = {0: 24, 1: 20, 2: 26, 3: 80, 4: 110, 5: 110}[stage]
    m = Model(48, 48, H + 8, pal)
    if stage == 0:
        # 줄 친 터(말뚝 넷 + 줄) + 가운데 안내판
        for (x, y) in ((2, 2), (45, 2), (2, 45), (45, 45)):
            m.box(x, x + 2, y, y + 2, 0, 8, 'P')
        for z in (6,):
            for x in range(2, 47, 2):
                m.box(x, x + 1, 2, 3, z, z + 1, 'p'); m.box(x, x + 1, 45, 46, z, z + 1, 'p')
            for y in range(2, 47, 2):
                m.box(2, 3, y, y + 1, z, z + 1, 'p'); m.box(45, 46, y, y + 1, z, z + 1, 'p')
        m.box(23, 25, 26, 28, 0, 14, 'P')
        m.box(14, 34, 26, 28, 12, 22, 'p'); m.paint(16, 32, 27, 28, 14, 20, 'n')
        m.box(23, 25, 27, 28, 15, 19, 'd'); m.box(23, 25, 27, 28, 16, 17, 'w')
        return m
    # 받침(돌 기단): 1단계는 낮은 판 + 자재, 2단계부터 높은 돌 기단
    base_h = 6 if stage == 1 else 18
    for z in range(base_h):
        ell(m, 24, 24, 20, 20, z, z + 1, 'l' if stage == 1 else ('x' if z == base_h - 1 else ('r' if (z // 3 + (z % 3 == 0)) % 2 else 'R')), )
    if stage >= 2:
        ell(m, 24, 24, 21.5, 21.5, 0, 3, 'L')
        for z in range(2, base_h, 4):  # 돌 줄눈
            for a in np.linspace(0, 2 * np.pi, 24, endpoint=False):
                x, y = int(24 + np.cos(a + z) * 19.6), int(24 + np.sin(a + z) * 19.6)
                m.paint(x, x + 1, y, y + 1, z, z + 1, 'R')
    if stage == 1:
        m.box(6, 16, 30, 38, base_h, base_h + 6, 'x'); m.box(6, 16, 30, 38, base_h + 6, base_h + 7, 'r')
        m.box(32, 42, 10, 16, base_h, base_h + 4, 'p'); m.paint(32, 42, 12, 13, base_h, base_h + 4, 'P')
        return m
    if stage == 2:
        m.box(22, 26, 22, 26, base_h, base_h + 3, 'i')
        return m
    top = {3: 74, 4: 86, 5: 86}[stage]
    for z in range(base_h, top):
        rad = 10 - (z - base_h) * 3 / (top - base_h)
        ell(m, 24, 24, rad, rad, z, z + 1, 'w' if ((z - base_h) // 10) % 2 == 0 else 'd')
    for z in (base_h + 22, base_h + 42):  # 창
        m.box(23, 25, 32, 34, z, z + 4, 'i')
    m.box(22, 26, 33, 35, base_h, base_h + 9, 'P')  # 문
    if stage == 3:
        for (x, y) in ((11, 11), (36, 11), (11, 36), (36, 36)):  # 비계
            m.box(x, x + 1, y, y + 1, base_h, top + 4, 'p')
        for z in range(base_h + 10, top + 4, 12):
            m.box(11, 37, 11, 12, z, z + 1, 'p'); m.box(11, 37, 36, 37, z, z + 1, 'p')
            m.box(11, 12, 11, 37, z, z + 1, 'p'); m.box(36, 37, 11, 37, z, z + 1, 'p')
        return m
    ell(m, 24, 24, 10, 10, top, top + 2, 'i')            # 난간 바닥
    for a in np.linspace(0, 2 * np.pi, 16, endpoint=False):
        x, y = int(24 + np.cos(a) * 9.3), int(24 + np.sin(a) * 9.3)
        m.box(x, x + 1, y, y + 1, top + 2, top + 6, 'i')
    ell(m, 24, 24, 6, 6, top + 2, top + 12, 'g')         # 등롱
    if stage == 5:
        ell(m, 24, 24, 3, 3, top + 4, top + 10, 'G')
    for z in range(top + 12, top + 20):
        rr = max(0.8, 8 - (z - top - 12) * 1.0)
        ell(m, 24, 24, rr, rr, z, z + 1, 'd' if z < top + 18 else 'D')
    m.box(24, 25, 24, 25, top + 20, top + 23, 'y')
    return m


# ─────────── 표지판·동상 받침 ───────────
def sign():
    pal = {'p': '#b07a45', 'P': '#8b5a2b', 'n': '#e8c98a', 'd': '#c8443c', 'w': '#f4f1ea', 'k': '#3b2a1e'}
    m = Model(16, 16, 22, pal)
    m.box(7, 9, 7, 9, 0, 13, 'P')
    m.box(1, 15, 8, 10, 10, 19, 'p'); m.paint(2, 14, 9, 10, 11, 18, 'n')
    m.box(4, 12, 9, 10, 14, 15, 'k'); m.box(5, 10, 9, 10, 16, 17, 'k')
    return m


def plinth():
    pal = {'s': '#c8c6c0', 'S': '#9a988f', 'x': '#e2e0da', 'y': '#e8c55a', 'Y': '#b08a32'}
    m = Model(16, 16, 14, pal)
    m.box(1, 15, 1, 15, 0, 3, 'S'); m.box(2, 14, 2, 14, 3, 11, 's'); m.box(1, 15, 1, 15, 11, 13, 'x')
    m.box(5, 11, 14, 15, 5, 8, 'y'); m.paint(5, 11, 14, 15, 5, 6, 'Y')
    return m


# ─────────── 집 가구(앞 = +y, 가구 칸 16×16, 침대 1×2·탁자 2×1) ───────────
FP = {'w': '#b07a45', 'W': '#8b5a2b', 'D': '#62401f', 'T': '#d2a067', 'l': '#f6f1e4', 'L': '#d6cdb9', 'r': '#c94a4a', 'R': '#9c3434',
      'i': '#4a4c56', 'I': '#30313a', 'y': '#e8c55a', 'Y': '#b08a32', 'g': '#5aa04a', 'G': '#3d7a35', 't': '#c8693f', 'u': '#97492a',
      'b': '#5b8def', 'o': '#ffd970', 'O': '#f2a93b', 'k': '#2a2135', 's': '#c9ccd0'}


def bed():
    m = Model(16, 32, 16, FP)
    m.box(1, 15, 1, 3, 0, 15, 'W'); m.paint(1, 15, 1, 3, 13, 15, 'T')            # 머리판(뒤)
    m.box(1, 15, 30, 31, 0, 8, 'W')                                                # 발판
    m.box(1, 15, 3, 30, 2, 5, 'w')                                                 # 틀
    m.box(2, 14, 3, 30, 5, 8, 'l')                                                 # 매트리스
    m.box(3, 13, 4, 9, 8, 10, 'l'); m.paint(3, 13, 4, 9, 9, 10, 'L')               # 베개
    m.box(2, 14, 12, 30, 8, 9, 'r'); m.box(1, 2, 12, 30, 4, 9, 'r'); m.box(14, 15, 12, 30, 4, 9, 'r')   # 이불
    m.paint(2, 14, 12, 13, 8, 9, 'R')
    for (x, y) in ((1, 3), (13, 3), (1, 29), (13, 29)):
        m.box(x, x + 2, y, y + 1, 0, 2, 'D')
    return m


def chair():
    m = Model(16, 16, 18, FP)
    for (x, y) in ((4, 4), (11, 4), (4, 11), (11, 11)):
        m.box(x, x + 1, y, y + 1, 0, 7, 'D')
    m.box(3, 13, 3, 13, 7, 9, 'w'); m.paint(3, 13, 3, 13, 8, 9, 'T')
    m.box(5, 11, 4, 12, 9, 10, 'r')
    m.box(3, 13, 3, 4, 9, 17, 'W'); m.box(5, 11, 3, 4, 12, 15, 'w')              # 등받이(뒤)
    return m


def table():
    m = Model(32, 16, 14, FP)
    for (x, y) in ((3, 3), (27, 3), (3, 11), (27, 11)):
        m.box(x, x + 2, y, y + 2, 0, 11, 'W')
    m.box(1, 31, 1, 15, 11, 13, 'w'); m.paint(1, 31, 1, 15, 12, 13, 'T')
    m.box(6, 12, 5, 10, 13, 14, 'l'); m.box(20, 26, 6, 11, 13, 14, 'l')             # 접시
    m.box(15, 17, 6, 8, 13, 18, 'b'); m.box(15, 17, 6, 8, 18, 19, 'r')            # 꽃병
    return m


def shelf():
    m = Model(16, 16, 30, FP)
    m.box(1, 15, 3, 8, 0, 29, 'W'); m.carve(2, 14, 4, 8, 2, 27)
    for z in (2, 9, 16, 23):
        m.box(2, 14, 4, 8, z, z + 1, 'w')
        for k, c in enumerate(('r', 'b', 'g', 'y', 'R', 'b')):
            if (k + z) % 4 == 3:
                continue
            m.box(3 + k * 2, 4 + k * 2, 4, 7, z + 1, z + 5 + (k % 2), c)
    return m


def plant():
    m = Model(16, 16, 20, FP)
    for z in range(0, 8):
        ell(m, 8, 8, 4.5 - z * 0.1, 4.5 - z * 0.1, z, z + 1, 't' if z < 7 else 'u')
    blob(m, 8, 8, 12, 6, 6, 6, lambda x, y, z, nz: 'g' if nz > 0 else 'G')
    return m


def lamp():
    m = Model(16, 16, 30, FP)
    ell(m, 8, 8, 4, 4, 0, 2, 'Y'); m.box(7, 9, 7, 9, 2, 22, 'Y')
    for z in range(20, 28):
        rr = 3 + (28 - z) * 0.5
        ell(m, 8, 8, rr, rr, z, z + 1, 'l' if z > 21 else 'o')
    return m


def stove():
    m = Model(16, 16, 30, FP)
    m.box(2, 14, 4, 13, 0, 13, 'i'); m.box(2, 14, 4, 13, 13, 14, 'I')
    m.box(5, 11, 12, 13, 3, 9, 'O'); m.box(6, 10, 12, 13, 4, 8, 'o')               # 불 창
    m.box(9, 12, 5, 8, 14, 30, 'I')                                                # 연통
    for (x, y) in ((3, 5), (12, 5), (3, 11), (12, 11)):
        m.box(x, x + 1, y, y + 1, 0, 1, 'I')
    return m


def wardrobe():
    m = Model(16, 16, 34, FP)
    m.box(1, 15, 3, 13, 0, 33, 'w'); m.box(1, 15, 3, 13, 31, 33, 'T')
    m.paint(1, 15, 12, 13, 1, 31, 'W'); m.box(7, 9, 12, 13, 1, 31, 'D')
    m.box(5, 6, 13, 14, 14, 18, 'y'); m.box(10, 11, 13, 14, 14, 18, 'y')
    return m


def clock():
    m = Model(16, 16, 34, FP)
    m.box(4, 12, 5, 11, 0, 32, 'w'); m.box(3, 13, 4, 12, 26, 33, 'T')
    m.box(5, 11, 10, 11, 4, 20, 'D'); m.box(7, 9, 11, 12, 8, 14, 'y')              # 진자 창
    m.box(5, 11, 11, 12, 26, 32, 'l'); m.box(7, 9, 12, 13, 28, 31, 'k')
    return m


def chest():
    m = Model(16, 16, 14, FP)
    m.box(2, 14, 4, 13, 0, 9, 'w'); m.box(2, 14, 4, 13, 9, 12, 'T')
    m.paint(2, 14, 4, 13, 4, 5, 'W'); m.box(7, 9, 13, 14, 6, 10, 'y')
    for x in (2, 13):
        m.box(x, x + 1, 4, 13, 0, 12, 'D')
    return m


# ─────────── 섬 시설(바다 위, 자리 3×3·4×3칸) ───────────
def _islet(m, cx, cy, rx, ry, h, top, side):
    """바다 위 바위·모래 섬: 아래는 넓고 위는 둥글게"""
    blob(m, cx, cy, 0, rx, ry, h, lambda x, y, z, nz: top if nz > 0.5 else side)


def fac_lighthouse(on=False):
    pal = {'r': '#7d7a83', 'R': '#55525c', 'x': '#a3a0a8', 'w': '#f4f1ea', 'd': '#c8443c', 'D': '#93302b', 'i': '#3b3f4a', 'g': '#fff2a8' if on else '#9fb7c4'}
    m = Model(48, 48, 64, pal)
    _islet(m, 24, 26, 20, 17, 7, 'x', 'r')
    for z in range(5, 44):
        rr = 6.5 - (z - 5) * 1.5 / 39
        ell(m, 24, 26, rr, rr, z, z + 1, 'w' if ((z - 5) // 7) % 2 == 0 else 'd')
    m.box(23, 26, 31, 33, 6, 14, 'i')
    ell(m, 24, 26, 8, 8, 44, 46, 'i')
    ell(m, 24, 26, 4.5, 4.5, 46, 53, 'g')
    for z in range(53, 58):
        rr = max(0.8, 6 - (z - 53) * 1.3)
        ell(m, 24, 26, rr, rr, z, z + 1, 'D')
    return m


def fac_spring():
    pal = {'s': '#e9d6a3', 'S': '#cdb47c', 'g': '#79b55a', 'G': '#4f8a3c', 'o': '#9a948a', 'O': '#c4beb2', 'p': '#5cc6c8', 'P': '#9be3e0',
           't': '#7a5634', 'l': '#3f7f46', 'b': '#f2a6c0', 'B': '#e98aaa'}
    m = Model(64, 48, 40, pal)
    _islet(m, 32, 24, 30, 21, 5, 'g', 'S')
    for x in range(64):
        for y in range(48):
            if ((x + 0.5 - 34) / 13) ** 2 + ((y + 0.5 - 26) / 9) ** 2 <= 1:
                inner = ((x + 0.5 - 34) / 10.5) ** 2 + ((y + 0.5 - 26) / 6.8) ** 2 <= 1
                top = int(np.nonzero(m.solid[x, y])[0].max()) + 1 if m.solid[x, y].any() else 0
                if inner:
                    m.carve(x, x + 1, y, y + 1, top - 2, top)
                    m.box(x, x + 1, y, y + 1, top - 3, top - 2, 'P' if (x * 3 + y) % 11 == 0 else 'p')
                else:
                    m.box(x, x + 1, y, y + 1, top, top + 2, 'O' if (x + y) % 3 else 'o')
    ell(m, 12, 16, 1.6, 1.6, 4, 20, 't')
    blob(m, 12, 16, 24, 9, 8, 6, lambda x, y, z, nz: ('b' if (x * 7 + y * 3 + z) % 6 == 0 else ('B' if (x + y * 5 + z) % 9 == 0 else ('l' if nz < 0.3 else 'G'))))
    m.box(50, 54, 36, 40, 4, 7, 'o'); m.box(49, 55, 37, 39, 7, 8, 'O')
    return m


def fac_observatory(on=False):
    pal = {'n': '#4a5262', 'N': '#6d778a', 'd': '#9fd6ee', 'D': '#5a9fc0', 'L': '#d9f2fb', 'y': '#ffd36a' if on else '#5a9fc0'}
    m = Model(64, 48, 36, pal)
    ell(m, 32, 24, 27, 20, 0, 3, 'n')
    ell(m, 32, 24, 25, 18.5, 3, 4, 'N')
    r = 22
    for x in range(64):
        for y in range(48):
            for z in range(4, 4 + r):
                d = ((x + 0.5 - 32) / r) ** 2 + ((y + 0.5 - 24) / (r * 0.78)) ** 2 + ((z - 4 + 0.5) / (r * 1.0)) ** 2
                if 0.86 <= d <= 1:
                    n = np.array([x + 0.5 - 32, (y + 0.5 - 24) / 0.78, z - 4]); n /= np.linalg.norm(n) + 1e-9
                    rib = abs(x + 0.5 - 32) < 1 or abs(y + 0.5 - 24) < 1 or z in (10, 16)
                    m.box(x, x + 1, y, y + 1, z, z + 1, 'n' if rib else ('L' if n[2] > 0.8 else 'd'), n)
    for a in (-0.6, 0, 0.6):  # 둥근 창(앞쪽 둘레)
        x, y = int(32 + np.sin(a) * 25), int(24 + np.cos(a) * 18)
        m.box(x - 2, x + 2, y - 1, y + 1, 1, 4, 'n'); m.box(x - 1, x + 1, y, y + 1, 2, 3, 'y')
    return m


ALL = {
    'reed': (reed, None, None, (1, 1)),
    'reed-snow': ((lambda: reed(True)), None, None, (1, 1)),
    'deadtree': (deadtree, None, None, (3, 2)),
    'snowpine': (snowpine, None, None, (3, 2)),
    'snowpine-1': ((lambda: snowpine(1)), None, None, (3, 2)),
    **{f'node-{k}': ((lambda k=k: node(k)), None, None, (2, 1)) for k in NODE},
    'node-weed': (weed, None, None, (1, 1)),
    'teleporter': (teleporter, None, None, (3, 2)),
    'teleporter-on': ((lambda: teleporter(True)), None, None, (3, 2)),
    **{f'lighthouse-{s}': ((lambda s=s: lighthouse(s)), None, None, (5, 4)) for s in range(6)},
    'sign': (sign, None, None, (2, 1)),
    'fac-lighthouse': (fac_lighthouse, None, None, (4, 3)),
    'fac-lighthouse-on': ((lambda: fac_lighthouse(True)), None, None, (4, 3)),
    'fac-spring': (fac_spring, None, None, (4, 3)),
    'fac-observatory': (fac_observatory, None, None, (0, 0)),
    'fac-observatory-on': ((lambda: fac_observatory(True)), None, None, (0, 0)),
    'plinth': (plinth, None, None, (2, 1)),
    **{f'furn-{k}': (f, None, None, (2, 1)) for k, f in (('bed', bed), ('chair', chair), ('table', table), ('shelf', shelf), ('plant', plant),
                                                        ('lamp', lamp), ('stove', stove), ('wardrobe', wardrobe), ('clock', clock), ('chest', chest))},
}
