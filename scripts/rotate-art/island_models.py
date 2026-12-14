"""무인도·난파선 8방향 모델(야자수·부러진 돛대, 난파선 선체·난간은 scene.ts가 윤곽으로 그린다. 1복셀 = 그림 1픽셀 ≈ 7 cm, 캐릭터 키 24). 팔레트는 옛 그림(tile-palm·tile-mast·갑판)을 따른다."""
import math
import numpy as np
from voxlib import Model

PAL = {
    'k': '#3b2a1e',
    # 야자 줄기(마디 두 색)·잎(세 단)·열매
    't': '#b48a58', 'T': '#8a6640', 'g': '#5fae4e', 'G': '#3f8a3a', 'q': '#8fd06a', 'c': '#6b4a2a',
    # 돛대·난간 나무
    'w': '#8a6038', 'W': '#6a4628', 'l': '#b48a58', 'L': '#d1ab74', 'r': '#c9b48a',
    # 난파선: 바래고 젖은 나무·물때·따개비·찢어진 돛천·밧줄·녹슨 쇠
    'a': '#7b6a58', 'A': '#5e5040', 'b': '#4a3d31', 'm': '#5d6b3a', 'M': '#46542c', 'z': '#d8d3c4',
    's': '#d9cfb4', 'S': '#b8ad92', 'o': '#a88d5e', 'O': '#7d6640', 'i': '#5a4a3a', 'u': '#8a5236', 'U': '#5b3424',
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
    """부러진 큰 돛대(사람 키의 약 4배, 복셀 키 약 100 ≈ 7 m): 바래고 물때 낀 굵은 기둥 위쪽이 쪼개져 끊겼고,
    위 활대에는 크게 찢어진 돛천이 늘어지고, 아래 활대는 한쪽이 부러져 비스듬히 걸렸다. 삭구 밧줄이 뱃전 높이까지 처진다.
    땅(갑판)에 닿는 건 기둥과 받침뿐이라 걷기 막음은 기둥만"""
    m = Model(72, 72, 108, PAL)
    cx, cy = 36, 36
    R = 3.6
    rng = np.random.default_rng(5)
    for x in range(cx - 5, cx + 5):
        for y in range(cy - 5, cy + 5):
            d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2
            if d > R ** 2:
                continue
            # 쪼개진 끝: 한쪽이 길게 남은 들쭉날쭉한 끝
            top = 88 + int(rng.integers(0, 6)) + (12 if x >= cx else 0) + (5 if y < cy and x >= cx else 0)
            for z in range(top):
                c = 'a' if (x + y + z // 9) % 3 else 'A'
                if z in (20, 21, 50, 51, 78, 79):
                    c = 'i'                                     # 쇠테
                if z < 9:
                    c = 'm' if (x * 3 + y + z) % 4 else ('z' if z % 2 else 'M')   # 이끼·따개비
                m.box(x, x + 1, y, y + 1, z, z + 1, c)
            m.box(x, x + 1, y, y + 1, top, top + 1, 'o')       # 쪼개진 속살
            n = np.array([x + 0.5 - cx, y + 0.5 - cy, 0.0]); n /= np.linalg.norm(n) + 1e-9
            m.rnorm[x, y, :] = n
    m.box(cx - 6, cx + 6, cy - 6, cy + 6, 0, 3, 'b')
    for (dx, dy) in ((-6, -2), (5, 3), (-2, 5), (3, -6)):
        m.box(cx + dx, cx + dx + 1, cy + dy, cy + dy + 1, 3, 4, 'z')
    # 위 활대(가로, 길이 60) + 크게 찢어진 돛천(아래로 늘어지며 끝이 들쭉날쭉, 군데군데 구멍)
    YZ = 80
    for x in range(cx - 30, cx + 28):
        m.box(x, x + 1, cy + 4, cy + 6, YZ, YZ + 2, 'W')
    for x in range(cx - 28, cx + 26):
        u = (x - (cx - 28)) / 54
        drop = 38 + int(abs(math.sin(x * 0.9)) * 14) + int(10 * math.sin(math.pi * u)) - (x % 4) * 2
        if cx + 14 < x:
            drop -= 18                                          # 오른쪽은 많이 찢겨 나갔다
        for z in range(max(14, YZ - drop), YZ):
            if (x * 7 + z * 3) % 23 == 0 or ((x // 5 + z // 6) % 9 == 0 and z < YZ - 10):
                continue                                         # 찢어진 구멍
            bulge = int(2.2 * math.sin(math.pi * (YZ - z) / max(drop, 1)) + 1.2 * math.sin(z * 0.35 + x * 0.25))
            m.box(x, x + 1, cy + 6 + bulge, cy + 7 + bulge, z, z + 1, 's' if (z // 2 + x // 4) % 5 else 'S')
    # 아래 활대: 한쪽이 부러져 비스듬히 매달렸다 + 작은 돛천 자락
    for t in np.linspace(0, 1, 120):
        x = cx - 2 - 26 * t
        y = cy - 4
        z = 50 - 34 * t
        m.box(int(x), int(x) + 2, int(y), int(y) + 2, int(z), int(z) + 2, 'W')
        if 0.3 < t < 0.85 and int(t * 120) % 2 == 0:
            for dz in range(1, 10 + int(6 * math.sin(t * 9))):
                if int(z) - dz > 12:
                    m.box(int(x), int(x) + 1, int(y) - 2, int(y) - 1, int(z) - dz, int(z) - dz + 1, 'S' if dz % 3 else 's')
    # 삭구 밧줄 넷: 기둥 위에서 뱃전(갑판 위 약 12) 쪽으로 처진다
    for (ex, ey) in ((cx - 34, cy - 20), (cx + 33, cy - 22), (cx - 32, cy + 24), (cx + 34, cy + 18)):
        for t in np.linspace(0, 1, 160):
            x = cx + (ex - cx) * t
            y = cy + (ey - cy) * t
            z = 84 * (1 - t) + 12 * t - 8 * math.sin(math.pi * t)
            m.box(int(x), int(x) + 1, int(y), int(y) + 1, int(z), int(z) + 1, 'O')
    return m


def barrel(lying=False):
    """나무통(키 11 ≈ 60 cm): 바랜 널 + 녹슨 쇠테 둘, 누운 것은 한쪽 테가 빠졌다"""
    m = Model(16, 16, 14, PAL)
    for x in range(16):
        for y in range(16):
            for z in range(14):
                if lying:
                    r = math.hypot(y + 0.5 - 8, z + 0.5 - 6.5)
                    ok = 2 <= x < 14 and r <= 5.2 + 0.6 * math.sin(math.pi * (x - 2) / 12)
                    along, ring = x, x in (4, 11)
                else:
                    r = math.hypot(x + 0.5 - 8, y + 0.5 - 8)
                    ok = z < 12 and r <= 4.6 + 0.6 * math.sin(math.pi * z / 12)
                    along, ring = z, z in (2, 9)
                if not ok:
                    continue
                c = ('u' if (x + y) % 3 else 'U') if ring and not (lying and x == 11) else ('a' if (x + y + z) % 4 else 'A')
                if not lying and z == 11:
                    c = 'o'
                m.box(x, x + 1, y, y + 1, z, z + 1, c)
    return m


def crate():
    """부서진 나무 상자: 한쪽 위 모서리가 깨져 널이 빠졌고 밧줄이 감겼다"""
    m = Model(16, 16, 13, PAL)
    m.box(2, 14, 2, 14, 0, 11, 'a')
    for z in (0, 5, 10):
        m.paint(2, 14, 2, 14, z, z + 1, 'A')
    for x in (2, 13):
        m.paint(x, x + 1, 2, 14, 0, 11, 'b')
    m.carve(9, 14, 2, 8, 6, 11)
    m.box(9, 13, 3, 7, 5, 6, 'b')
    m.box(7, 8, 2, 14, 0, 11, 'O')
    m.box(4, 7, 13, 15, 0, 2, 'a')                       # 떨어진 널 조각
    return m


def rope():
    m = Model(14, 14, 5, PAL)
    for r, z in ((5.5, 0), (4.5, 1), (3.5, 2), (2.6, 3)):
        for x in range(14):
            for y in range(14):
                d = math.hypot(x + 0.5 - 7, y + 0.5 - 7)
                if r - 1.1 <= d <= r:
                    m.box(x, x + 1, y, y + 1, z, z + 1, 'o' if (x + y) % 3 else 'O')
    return m


def planks():
    """갑판에 흩어진 부러진 널 조각과 돛천 자락"""
    m = Model(22, 18, 4, PAL)
    for (x0, y0, ln, dx, dy) in ((1, 3, 14, 1, 0.25), (6, 11, 12, 1, -0.3), (3, 7, 9, 1, 0.1)):
        for t in range(ln):
            x = int(x0 + t * dx)
            y = int(y0 + t * dy)
            m.box(x, x + 1, y, y + 3, 0 if t % 7 else 1, 1 if t % 7 else 2, 'a' if t % 4 else 'A')
    for x in range(12, 21):
        for y in range(2, 9):
            if (x * 3 + y) % 7:
                m.box(x, x + 1, y, y + 1, 0, 1 + ((x + y) % 2), 's' if (x + y) % 3 else 'S')
    return m


# 원양 어선(마을 ↔ 무인도 ↔ 난파선 선착장): 길이 160(약 11 m)·폭 44(약 3 m). +x가 뱃머리. 흰 선체에 파란 띠·붉은 배밑(물에 잠긴 줄 z 0~2),
# 뒤쪽 조타실(창·지붕 위 레이더·안테나), 가운데 돛대(가로대·등·깃발)와 양옆 붐, 앞 갑판 양망기·어창 뚜껑·상자, 뒤 갑판 그물 더미,
# 뱃전 따라 주황 부표와 검은 타이어 방현재
SHIP = {
    'k': '#2b2a33', 'w': '#eef0ec', 'W': '#c9cdd0', 'v': '#2f5f9e', 'V': '#244a7c', 'r': '#a8473c', 'R': '#7d332c',
    'd': '#7d8a7a', 'D': '#5f6b5d', 'e': '#9aa697', 'c': '#3a4250', 'C': '#596273',
    'g': '#3f4a54', 'b': '#7ec3e6', 'B': '#cdeefa', 'y': '#e9c94a', 'o': '#f08a3c', 'O': '#c4632a',
    'n': '#3f7a5a', 'N': '#2c5a42', 'u': '#6a6f76', 'U': '#4a4e55', 'x': '#d84a3c', 'l': '#c9a46a', 't': '#232327',
}


def trawler():
    L, Bm = 160, 44
    deck0 = 18                       # 갑판 높이(배 가운데)
    m = Model(L, Bm, 96, SHIP)
    cy = Bm // 2
    tops = {}
    for x in range(L):
        t = (x + 0.5) / L
        half = (Bm / 2 - 0.5) * (min(1.0, (1 - t) / 0.42) ** 0.55 if t > 0.58 else 1.0)
        if t < 0.03:
            half *= 0.93
        if half < 1:
            continue
        sheer = deck0 + int(round(9 * max(0.0, (t - 0.55) / 0.45) ** 1.6)) + (1 if t < 0.05 else 0)
        tops[x] = (half, sheer)
        for y in range(Bm):
            d = abs(y + 0.5 - cy)
            if d > half:
                continue
            shell = d > half - 2 or x == 0
            m.box(x, x + 1, y, y + 1, 0, sheer, 'w' if shell else 'D')
            if shell:
                m.paint(x, x + 1, y, y + 1, 0, 3, 'r')
                m.paint(x, x + 1, y, y + 1, 3, 4, 'R')
                m.paint(x, x + 1, y, y + 1, sheer - 7, sheer - 4, 'v')
                m.paint(x, x + 1, y, y + 1, sheer - 4, sheer - 3, 'V')
                m.box(x, x + 1, y, y + 1, sheer, sheer + 4, 'w')        # 뱃전 벽
                m.paint(x, x + 1, y, y + 1, sheer + 3, sheer + 4, 'c')   # 뱃전 윗테
            else:
                m.paint(x, x + 1, y, y + 1, sheer - 1, sheer, 'd' if (x // 6) % 2 else 'e')  # 갑판 널
    # 조타실(뒤쪽): 벽·창·지붕
    x0, x1, y0, y1, z0 = 18, 60, 9, Bm - 9, deck0
    m.box(x0, x1, y0, y1, z0, z0 + 26, 'w')
    m.paint(x0, x1, y0, y1, z0, z0 + 3, 'W')
    for (a0, a1) in ((x1 - 1, x1),):
        m.paint(a0, a1, y0 + 2, y1 - 2, z0 + 13, z0 + 22, 'g')       # 앞 창 띠(뱃머리 쪽)
        for yy in range(y0 + 3, y1 - 3, 7):
            m.paint(a0, a1, yy, yy + 5, z0 + 14, z0 + 21, 'b')
            m.paint(a0, a1, yy, yy + 2, z0 + 18, z0 + 21, 'B')
    for yy in (y0, y1 - 1):                                          # 옆 창
        for xx in range(x0 + 6, x1 - 6, 11):
            m.paint(xx - 1, xx + 8, yy, yy + 1, z0 + 13, z0 + 22, 'g')
            m.paint(xx, xx + 7, yy, yy + 1, z0 + 14, z0 + 21, 'b')
            m.paint(xx, xx + 2, yy, yy + 1, z0 + 18, z0 + 21, 'B')
    m.paint(x0, x0 + 1, y0 + 14, y0 + 22, z0 + 1, z0 + 18, 'C')        # 뒷문
    m.box(x0 - 3, x1 + 4, y0 - 2, y1 + 2, z0 + 26, z0 + 28, 'W')      # 지붕(처마)
    m.paint(x0 - 3, x1 + 4, y0 - 2, y1 + 2, z0 + 27, z0 + 28, 'w')
    m.box(x0 + 8, x0 + 30, y0 + 6, y1 - 6, z0 + 28, z0 + 31, 'W')     # 지붕 위 난간 받침
    m.box(x0 + 16, x0 + 19, cy - 1, cy + 2, z0 + 31, z0 + 46, 'u')    # 레이더 기둥
    m.box(x0 + 9, x0 + 27, cy - 1, cy + 1, z0 + 46, z0 + 48, 'k')     # 레이더 막대
    m.box(x0 + 26, x0 + 27, y0 + 3, y0 + 4, z0 + 28, z0 + 58, 'U')    # 안테나
    m.box(x0 + 26, x0 + 27, y1 - 4, y1 - 3, z0 + 28, z0 + 52, 'U')
    m.put(x0 + 26, y0 + 3, z0 + 58, 'x')
    m.box(x0 - 1, x0 + 2, cy - 2, cy + 2, z0 + 28, z0 + 36, 'k')      # 굴뚝
    m.paint(x0 - 1, x0 + 2, cy - 2, cy + 2, z0 + 33, z0 + 35, 'x')
    # 돛대(가운데): 기둥·가로대·등·깃발, 양옆 붐(비스듬히)
    mx = 88
    m.box(mx, mx + 3, cy - 1, cy + 2, deck0, deck0 + 70, 'u')
    m.paint(mx, mx + 1, cy - 1, cy + 2, deck0, deck0 + 70, 'U')
    m.box(mx, mx + 3, 6, Bm - 6, deck0 + 54, deck0 + 56, 'u')
    for yy in (6, Bm - 7):
        m.box(mx, mx + 3, yy, yy + 1, deck0 + 50, deck0 + 56, 'U')
        m.put(mx + 1, yy, deck0 + 49, 'y')
    m.box(mx, mx + 3, cy - 1, cy + 2, deck0 + 70, deck0 + 72, 'y')
    m.box(mx + 3, mx + 13, cy, cy + 1, deck0 + 62, deck0 + 68, 'x')   # 깃발
    m.box(mx + 3, mx + 13, cy, cy + 1, deck0 + 64, deck0 + 66, 'w')
    for side in (-1, 1):                                              # 붐: 돛대 밑에서 바깥 위로
        for i in range(34):
            yy = int(round(cy + side * (2 + i * 0.55)))
            zz = deck0 + 6 + int(round(i * 0.9))
            m.box(mx - 1 + i // 3, mx + 2 + i // 3, yy, yy + 1, zz, zz + 2, 'U')
        ye = int(round(cy + side * (2 + 33 * 0.55)))
        for zz in range(deck0 + 4, deck0 + 36, 4):                    # 붐 끝에서 늘어진 줄
            m.put(mx + 11, ye, zz, 'l')
    # 앞 갑판: 양망기 드럼·어창 뚜껑·상자·밧줄 똬리
    m.box(104, 116, cy - 8, cy + 8, deck0, deck0 + 4, 'U')
    m.box(106, 114, cy - 9, cy + 9, deck0 + 4, deck0 + 11, 'x')
    m.paint(106, 114, cy - 9, cy + 9, deck0 + 7, deck0 + 8, 'R')
    m.box(66, 84, cy - 10, cy + 10, deck0, deck0 + 3, 'C')            # 어창 뚜껑
    m.paint(67, 83, cy - 9, cy + 9, deck0 + 2, deck0 + 3, 'c')
    for (bx, by, c) in ((122, 8, 'b'), (122, 16, 'y'), (130, 10, 'b'), (122, 8, 'b')):
        m.box(bx, bx + 7, by, by + 7, deck0 + 2, deck0 + 8, c)
        m.paint(bx, bx + 7, by, by + 7, deck0 + 7, deck0 + 8, 'B' if c == 'b' else 'O')
    for i in range(24):                                               # 밧줄 똬리
        a = i / 24 * 2 * math.pi
        m.put(int(134 + 4 * math.cos(a)), int(cy + 8 + 4 * math.sin(a)), deck0 + 2, 'l')
    # 뒤 갑판: 그물 더미(초록)와 부표
    for x in range(2, 17):
        for y in range(6, Bm - 6):
            hgt = 3 + int(3 * math.sin(x * 0.7) * math.cos(y * 0.5) + 3)
            m.box(x, x + 1, y, y + 1, deck0, deck0 + hgt, 'n' if (x + y) % 3 else 'N')
    for (bx, by) in ((6, 10), (12, 30), (4, 24)):
        m.box(bx, bx + 3, by, by + 3, deck0 + 6, deck0 + 9, 'o')
    # 뱃전 따라 부표·방현 타이어
    for x in range(30, 140, 14):
        if x not in tops:
            continue
        half, sheer = tops[x]
        for side in (-1, 1):
            y = int(round(cy + side * (half + 0.5))) - (1 if side > 0 else 0)
            y = min(max(y, 0), Bm - 1)
            if (x // 14) % 2:
                m.box(x, x + 4, y, y + 1, sheer - 9, sheer - 3, 't')
                m.paint(x + 1, x + 3, y, y + 1, sheer - 8, sheer - 4, 'k')
            else:
                m.box(x, x + 3, y, y + 1, sheer - 1, sheer + 2, 'o')
    # 이물 닻
    m.box(150, 153, int(cy + 12), int(cy + 13), deck0 + 2, deck0 + 9, 'k')
    return m


ALL = {
    'palm': (palm, None, None, (3, 2)),
    'mast': (mast, None, None, (3, 2)),
    'wreck-barrel': ((lambda: barrel(False)), None, None, (3, 2)),
    'wreck-barrel2': ((lambda: barrel(True)), None, None, (3, 2)),
    'wreck-crate': (crate, None, None, (3, 2)),
    'wreck-rope': (rope, None, None, (3, 2)),
    'wreck-planks': (planks, None, None, (3, 2)),
    'trawler': (trawler, None, None, (0, 0)),
}
