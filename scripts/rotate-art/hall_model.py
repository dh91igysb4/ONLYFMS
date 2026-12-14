"""마을회관 외관 복셀 모델. 모티브(사용자 사진, 2026-12-14): 주황 벽돌 4층, 층마다 회색 금속판 발코니 띠와 흰 난간,
왼쪽 끝 유리 상자, 오른쪽에 유리 계단실과 지붕보다 높은 검은 돌 원통 탑, 초록 방수 평지붕.
1복셀 = 그림 1픽셀. 바닥 224×80(마을 건물 칸 14×5), 앞면 = y 큰 쪽. 문은 앞면 x 145~159(마을 문 칸 tx 13).
층 높이는 실제보다 낮다(1층 36·위층 30, 문 29 = 캐릭터 24의 1.2배): 실제 비례(층 47)면 화면에 다 안 들어온다.
"""
import math
import numpy as np
from voxlib import Model, hexc

PAL = {
    'k': '#3b2a1e',
    'R': '#d48a52', 'r': '#b9703f', 'Q': '#e3a06a',                   # 벽돌·줄눈·밝은 벽돌
    'm': '#c9ced2', 'M': '#aab0b5', 'l': '#e3e6e8', 'N': '#80868b',   # 회색 금속판
    'H': '#f6f2ea', 'h': '#cfc8bb',                                   # 흰 난간
    'G': '#8fa5b2', 'g': '#6d8796', 'i': '#e8f1f5', 'c': '#eef0ec', 'F': '#4a5258',   # 유리·반짝임·커튼·창틀
    'J': '#c9d4da', 'j': '#9fb0ba', 'n': '#2c3e5a',                   # 계단실 유리·남색 틀
    'S': '#3b3542', 'Z': '#3c4543', 'z': '#4c5654', 'q': '#414d54', 's': '#4f4858', 't': '#625a6b',                   # 검은 돌
    'T': '#2e5e4a', 'u': '#46775f',                                   # 1층 초록 창틀
    'w': '#cfcac0', 'W': '#aaa498',                                   # 기단 돌
    'B': '#3d6fb0', 'b': '#e9eef5',                                   # 파란 안내판
    'a': '#f5f6f6', 'A': '#c9ced2',                                   # 실외기
    'P': '#d9473f', 'p': '#f2a6c0', 'v': '#4f8a3c', 'V': '#79b55a', 'e': '#2f5a2a',   # 꽃·잎
    'O': '#7a5634', 'o': '#a8754c',                                   # 화단 나무틀
    'K': '#ffd36a', 'C': '#f7f0d8',                                   # 등불·시계판
    'x': '#5c9a78', 'X': '#4f8a6a', 'y': '#74ad8c', 'Y': '#447a5d',   # 초록 방수 지붕
}
X, Y, Z = 224, 80, 150
D = 58                 # 벽돌 몸통 깊이(앞 벽 = y 57)
BAL = 64               # 발코니 바깥 끝
G = 36                 # 1층 높이
F = 30                 # 위층 높이
TOP = G + 3 * F        # 벽 위 끝 = 126
BX0, BX1 = 34, 160     # 발코니 가로 범위(왼쪽 유리 상자 ~ 오른쪽 금속 기둥)
GX0, GX1 = 170, 184    # 유리 계단실
TCX, TCY, TR = 202.0, 60.0, 19.0   # 원통 탑 중심·반지름
TTOP = TOP + 16
DOOR0, DOOR1 = 145, 159
LD0, LD1 = 10, 24      # 정면 왼쪽 출입구(x 범위)
BAYS = [(BX0 + i * 21, BX0 + (i + 1) * 21) for i in range(6)]
SUNROOMS = {(1, 3), (2, 0)}   # (위층 번호 0~2, 칸 번호): 발코니를 유리로 막은 방


def hall():
    m = Model(X, Y, Z, PAL)

    def ground(wx, wy):
        g = np.full((wx.size, 3), np.nan, np.float32)
        ins = (wx >= 0) & (wx < X) & (wy >= D) & (wy < Y)
        bx, by = np.floor(wx / 6), np.floor(wy / 4)
        tone = ((bx * 7 + by * 13 + bx * by) % 5).astype(int)
        cols = np.array([hexc(c) for c in ('#d9cfbd', '#cbbfae', '#d6bba8', '#c4bdb2', '#dccab6')], np.float32)
        g[ins] = cols[tone[ins]]
        line = ins & (((np.floor(wy) % 4) == 0) | ((np.floor(wx) % 6) == 0))
        g[line] *= 0.92
        return g
    m.ground = ground

    # ---- 벽돌 몸통: 줄눈 무늬를 겉면 좌표로 칠한다
    m.box(0, X, 0, D, 0, TOP, 'R')
    for z in range(TOP):
        if z % 3 == 0:
            m.paint(0, X, 0, D, z, z + 1, 'Q')
        else:
            off = 0 if (z // 3) % 2 else 4
            for a in range(off, X, 8):
                m.paint(a, a + 1, 0, D, z, z + 1, 'r')
            for a in range(off + 2, D, 8):
                m.paint(0, 1, a, a + 1, z, z + 1, 'r'); m.paint(X - 1, X, a, a + 1, z, z + 1, 'r')

    def face(side, a0, a1, z0, z1, c):
        """몸통 겉면 칠하기. F 앞(y=D-1) B 뒤 L 왼 R 오른. a = 그 면의 가로 좌표"""
        if side == 'F': m.paint(a0, a1, D - 1, D, z0, z1, c)
        elif side == 'B': m.paint(a0, a1, 0, 1, z0, z1, c)
        elif side == 'L': m.paint(0, 1, a0, a1, z0, z1, c)
        else: m.paint(X - 1, X, a0, a1, z0, z1, c)

    def window(side, a, z, w=14, h=18):
        """어두운 틀 미닫이창: 두 짝 유리, 한쪽에 흰 커튼"""
        face(side, a, a + w, z, z + h, 'F')
        face(side, a + 1, a + w - 1, z + 1, z + h - 1, 'G')
        face(side, a + 1, a + w - 1, z + 1, z + 6, 'g')
        face(side, a + w // 2, a + w // 2 + 1, z + 1, z + h - 1, 'F')
        face(side, a + w // 2 + 1, a + w - 1, z + 2, z + h - 1, 'c')
        face(side, a + 2, a + 4, z + h - 5, z + h - 2, 'i')

    # 기단, 층 띠(금속판), 뒤 창(오른쪽 끝 면은 창 없는 벽돌 벽: 2026-12-14 사용자)
    for side, length in (('F', X), ('B', X), ('L', D), ('R', D)):
        face(side, 0, length, 0, 5, 'w'); face(side, 0, length, 0, 1, 'W')
        for k in range(3):
            z = G + k * F
            face(side, 0, length, z - 4, z, 'm'); face(side, 0, length, z - 4, z - 3, 'M')
        face(side, 0, length, TOP - 5, TOP, 'm'); face(side, 0, length, TOP - 5, TOP - 4, 'M')
    for k in range(3):
        z = G + k * F + 5
        for a in range(10, X - 14, 23):
            window('B', a, z, h=15)
    for a in range(10, X - 20, 23):
        window('B', a, 10, h=17)

    # ---- 앞 발코니: 층마다 금속판 바닥 띠 + 흰 난간, 벽에는 발코니 문창
    for k in range(3):
        z = G + k * F
        m.box(BX0, BX1, D, BAL, z - 4, z, 'm')
        m.paint(BX0, BX1, D, BAL, z - 4, z - 3, 'M'); m.paint(BX0, BX1, D, BAL, z - 1, z, 'l')
        for i, (b0, b1) in enumerate(BAYS):
            if (k, i) in SUNROOMS:   # 유리로 막은 방: 남색 틀 유리 상자
                m.box(b0 + 2, b1 - 2, D, BAL, z, z + F - 4, 'G')
                m.paint(b0 + 2, b1 - 2, D, BAL, z, z + 9, 'g')
                m.paint(b0 + 2, b1 - 2, D, BAL, z + 14, z + 22, 'J')
                for zz in (z, z + 12, z + F - 5):
                    m.paint(b0 + 2, b1 - 2, D, BAL, zz, zz + 1, 'n')
                for xx in (b0 + 2, (b0 + b1) // 2, b1 - 3):
                    m.paint(xx, xx + 1, D, BAL, z, z + F - 4, 'n')
                m.paint(b0 + 2, b1 - 2, BAL - 1, BAL, z, z + 1, 'n')
                continue
            window('F', b0 + 3, z + 1, w=15, h=21)
            m.paint(b0 + 1, b0 + 2, D - 1, D, z, z + F - 4, 'M')     # 홈통
            if k == 0 and i in (1, 2, 4):                             # 2층 발코니 실외기
                m.box(b0 + 1, b0 + 4, D, D + 4, z, z + 5, 'a'); m.paint(b0 + 1, b0 + 4, D + 3, D + 4, z + 1, z + 4, 'A')
        # 난간(유리 방 앞은 뺀다): 얇은 살은 대각선에서 깨지므로 살·틈을 번갈아 칠한 판으로 만든다
        for x in range(BX0, BX1):
            bay = next((i for i, (b0, b1) in enumerate(BAYS) if b0 + 2 <= x < b1 - 2), None)
            if bay is not None and (k, bay) in SUNROOMS:
                continue
            for zz in range(z, z + 7):
                m.put(x, BAL - 1, zz, 'H' if x % 2 == 0 else 'N')
            m.put(x, BAL - 1, z + 7, 'H')
    # 지붕 처마(두꺼운 금속판 띠)와 오른쪽 금속 기둥(안쪽 모서리 둥글게)
    m.box(0, GX1, D, BAL + 1, TOP - 5, TOP, 'm')
    m.paint(0, GX1, D, BAL + 1, TOP - 5, TOP - 4, 'M')
    m.box(BX1, GX0, D, BAL, G - 4, TOP, 'm')
    for zz in range(G, TOP, 10):
        m.paint(BX1, GX0, D, BAL, zz, zz + 1, 'M')
    for k in range(3):
        z = G + k * F
        for d in range(3):   # 둥근 모서리(기둥 왼쪽 위·아래)
            m.box(BX1 - 3 + d, BX1, BAL - 1, BAL, z + d, z + d + 1, 'm')
            m.box(BX1 - 3 + d, BX1, BAL - 1, BAL, z + F - 5 - d, z + F - 4 - d, 'm')

    # ---- 왼쪽 끝 유리 상자(사진: 둥근 모서리 회색 금속 틀 안에 2~4층 통유리, 모퉁이를 돌아 옆면까지).
    # 1층은 벽돌 벽이 안으로 들어가 있고 상자가 그 위로 6칸 튀어나와 출입구 차양이 된다
    m.box(0, BX0, D, BAL, G - 4, TOP, 'm')
    for dx, dz in ((0, 0), (1, 0), (0, 1)):          # 틀 아래 왼쪽 모서리 둥글게
        m.carve(dx, dx + 1, D, BAL, G - 4 + dz, G - 3 + dz)

    def curtain(P, a0, a1, mulls):
        """틀 안 통유리. P(a0, a1, z0, z1, 색) = 그 면에 칠하기. 위는 밝고 아래는 어두운 하늘 비침 + 비스듬한 반짝임"""
        z0, z1 = G, TOP - 5
        for z in range(z0, z1):
            t = (z - z0) / (z1 - z0)
            P(a0, a1, z, z + 1, 'g' if t < 0.18 else ('G' if t < 0.55 else ('j' if t < 0.88 else 'J')))
        for z in range(z0 + 5, z1 - 4):
            a = a0 + 3 + (z - z0) // 3
            if a + 2 <= a1 - 1:
                P(a, a + 2, z, z + 1, 'i')
        for k in range(3):
            zf = G + k * F
            P(a0, a1, zf + 14, zf + 15, 'N')                       # 층 가운데 가로 창살
            if k:
                P(a0, a1, zf - 3, zf, 'M'); P(a0, a1, zf - 3, zf - 2, 'N')   # 층 바닥 띠
        for a in mulls:
            P(a, a + 1, z0, z1, 'N')
        P(a0 - 1, a0, z0, z1, 'N'); P(a1, a1 + 1, z0, z1, 'N')     # 틀 안쪽 그늘
        P(a0 - 1, a1 + 1, z0 - 1, z0, 'l'); P(a0, a1, z1 - 1, z1, 'N')
        P(a0, a0 + 1, z0, z0 + 1, 'm'); P(a1 - 1, a1, z0, z0 + 1, 'm')   # 유리 모서리 둥글게
        P(a0, a0 + 1, z1 - 1, z1, 'm'); P(a1 - 1, a1, z1 - 1, z1, 'm')

    curtain(lambda a0, a1, z0, z1, c: m.paint(a0, a1, BAL - 1, BAL, z0, z1, c), 4, BX0 - 4, (13, 21))
    m.paint(0, 1, 36, D, G - 4, TOP, 'm')                         # 옆면 틀(몸통 쪽)
    curtain(lambda a0, a1, z0, z1, c: m.paint(0, 1, a0, a1, z0, z1, c), 40, BAL - 4, (50,))

    def glass(x0, x1, y0, y1, z0, z1, hstep=10, vstep=6):
        m.paint(x0, x1, y0, y1, z0, z1, 'j')
        m.paint(x0, x1, y0, y1, z0, z0 + (z1 - z0) // 3, 'G')
        for zz in range(z0, z1, hstep):
            m.paint(x0, x1, y0, y1, zz, zz + 1, 'n')
            m.paint(x0, x1, y0, y1, zz + 6, zz + 9, 'J')
        m.paint(x0, x1, y0, y1, z1 - 1, z1, 'n')
        for a in range(x0, x1, vstep):
            m.paint(a, a + 1, y0, y1, z0, z1, 'n')
        m.paint(x1 - 1, x1, y0, y1, z0, z1, 'n')
    for k in range(3):
        window('L', 12, G + k * F + 5, h=15)

    # ---- 정면 왼쪽 출입구(2026-12-14 사용자): 유리 상자 아래 들어간 벽돌 벽에 유리 두 짝 문, 계단, 등
    face('F', LD0 - 2, LD1 + 2, 0, 31, 'F')
    face('F', LD0, LD1, 0, 29, 'g')
    mid = (LD0 + LD1) // 2
    face('F', LD0 + 1, mid - 1, 2, 28, 'G'); face('F', mid + 1, LD1 - 1, 2, 28, 'G')
    face('F', LD0 + 1, mid - 1, 2, 9, 'g'); face('F', mid + 1, LD1 - 1, 2, 9, 'g')
    face('F', mid - 1, mid + 1, 0, 29, 'F')
    face('F', mid - 2, mid - 1, 12, 17, 'l'); face('F', mid + 1, mid + 2, 12, 17, 'l')
    face('F', LD0 + 2, LD0 + 4, 21, 26, 'i')
    m.box(LD0 - 4, LD1 + 4, D, D + 4, 0, 2, 'w'); m.box(LD0 - 4, LD1 + 4, D + 4, D + 7, 0, 1, 'W')   # 계단
    face('F', LD0 - 6, LD0 - 4, 20, 24, 'K'); face('F', LD0 - 6, LD0 - 4, 24, 25, 'F')   # 등

    # ---- 유리 계단실(몸통과 원통 탑 사이, 남색 틀)
    m.box(GX0, GX1, D, BAL, G - 4, TOP, 'j')
    glass(GX0, GX1, BAL - 1, BAL, G - 4, TOP - 5, vstep=7)
    m.paint(GX0, GX1, D, BAL, G - 4, G - 3, 'n')

    # ---- 검은 돌 원통 탑(지붕보다 높다): 돌 줄눈, 앞에 시계
    for x in range(int(TCX - TR) - 1, int(TCX + TR) + 2):
        for y in range(int(TCY - TR) - 1, Y):
            dx, dy = x + 0.5 - TCX, y + 0.5 - TCY
            r = math.hypot(dx, dy)
            if r > TR:
                continue
            nv = np.array([dx / r, dy / r, 0.0]) if r > 0 else None
            if r < TR - 1.5:
                m.box(x, x + 1, y, y + 1, 0, TTOP - 3, 'S')
                m.box(x, x + 1, y, y + 1, TTOP - 3, TTOP - 2, 's')
                continue
            arc = int((math.atan2(dy, dx) + math.pi) * TR)
            for z in range(TTOP):
                row = z // 8
                c = 'S'
                if z % 8 == 0 or (arc + (row % 2) * 5) % 10 == 0: c = 's'
                elif (arc * 7 + z * 13 + row * 3) % 23 == 0: c = 't'
                if z >= TTOP - 2: c = 't'
                m.box(x, x + 1, y, y + 1, z, z + 1, c, n=nv)
            # 시계(앞을 보는 자리)
            ca = int((math.pi / 2 + math.pi) * TR)
            for z in range(TOP - 24, TOP - 5):
                du, dz = arc - ca, z - (TOP - 14)
                d2 = du * du + dz * dz
                if d2 <= 52:
                    c = 'C' if d2 <= 32 else 'h'
                    if (du == 0 and 0 <= dz <= 4) or (dz == 0 and 0 <= du <= 3): c = 'k'
                    m.paint(x, x + 1, y, y + 1, z, z + 1, c)

    # ---- 1층 앞: 초록 틀 유리 띠(왼쪽), 벽돌 입구, 넓은 금속 차양
    face('F', BX0, 124, 5, 12, 'w')
    for a0 in range(38, 118, 17):
        face('F', a0, a0 + 15, 12, 31, 'T')
        face('F', a0 + 1, a0 + 14, 13, 30, 'G')
        face('F', a0 + 1, a0 + 14, 13, 19, 'g')
        face('F', a0 + 7, a0 + 8, 13, 30, 'u')
        face('F', a0 + 1, a0 + 14, 24, 25, 'u')
        face('F', a0 + 3, a0 + 5, 26, 29, 'i')
    m.box(120, GX1 + 6, D, D + 13, 32, 36, 'm')                   # 차양
    m.paint(120, GX1 + 6, D, D + 13, 32, 33, 'M'); m.paint(120, GX1 + 6, D, D + 13, 35, 36, 'l')
    face('F', DOOR0 - 2, DOOR1 + 2, 0, 32, 'F')                   # 유리문
    face('F', DOOR0, DOOR1, 0, 29, 'g')
    face('F', DOOR0 + 1, DOOR0 + 6, 2, 28, 'G'); face('F', DOOR0 + 8, DOOR1 - 1, 2, 28, 'G')
    face('F', DOOR0 + 6, DOOR0 + 8, 0, 29, 'F')
    face('F', DOOR0 + 5, DOOR0 + 6, 12, 17, 'l'); face('F', DOOR0 + 8, DOOR0 + 9, 12, 17, 'l')
    face('F', DOOR0 + 2, DOOR0 + 4, 21, 26, 'i')
    m.box(DOOR0 - 5, DOOR1 + 5, D, D + 5, 0, 2, 'w'); m.box(DOOR0 - 5, DOOR1 + 5, D + 5, D + 8, 0, 1, 'W')   # 계단
    face('F', DOOR1 + 5, DOOR1 + 10, 13, 21, 'B'); face('F', DOOR1 + 6, DOOR1 + 9, 15, 16, 'b'); face('F', DOOR1 + 6, DOOR1 + 9, 18, 19, 'b')   # 안내판
    face('F', DOOR0 - 6, DOOR0 - 4, 20, 24, 'K'); face('F', DOOR0 - 6, DOOR0 - 4, 24, 25, 'F')   # 등
    # 꽃 상자·관목(유리 띠 아래)
    def planter(x0, x1):
        m.box(x0, x1, BAL + 1, BAL + 7, 0, 4, 'o')
        m.paint(x0, x1, BAL + 1, BAL + 7, 0, 1, 'O')
        for x in range(x0 + 1, x1 - 1):
            for y in range(BAL + 2, BAL + 6):
                h = 4 + ((x * 7 + y * 3) % 5 > 1) + ((x // 5) % 2) * 2 + (1 if y in (BAL + 3, BAL + 4) else 0)
                for z in range(4, 4 + h):
                    m.put(x, y, z, 'V' if z == 3 + h and (x + y) % 3 else ('e' if z < 6 else 'v'))
                if (x * 13 + y * 5) % 17 == 0:
                    m.put(x, y, 4 + h, 'P' if x % 2 else 'p')
    planter(38, 76); planter(82, 120)

    # ---- 지붕: 초록 방수 바닥 + 낮은 금속 턱 + 흰 난간
    roof = np.zeros((X, Y), bool)
    roof[:, :D] = True
    roof[:GX1, D:BAL + 1] = True
    xs, ys = np.meshgrid(np.arange(X) + 0.5, np.arange(Y) + 0.5, indexing='ij')
    roof &= np.hypot(xs - TCX, ys - TCY) > TR
    inner = roof.copy()
    for _ in range(2):
        p = np.pad(inner, 1)
        inner = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    p = np.pad(roof, 1)
    edge = roof & ~(p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])
    for x in range(X):
        for y in range(Y):
            if not roof[x, y]:
                continue
            if inner[x, y]:
                c = 'x'
                if (x // 40 + y // 32) % 2 == 0 and (x * 31 + y * 17) % 97 < 9: c = 'X'
                if x % 56 == 28 or y == 32: c = 'Y'
                if (x - 100) ** 2 / 90 + (y - 14) ** 2 / 14 < 1 or (x - 150) ** 2 / 50 + (y - 48) ** 2 / 10 < 1: c = 'y'
                m.box(x, x + 1, y, y + 1, TOP, TOP + 1, c)
            else:
                m.box(x, x + 1, y, y + 1, TOP, TOP + 3, 'm')
                m.paint(x, x + 1, y, y + 1, TOP + 2, TOP + 3, 'l')
            if edge[x, y]:
                for zz in range(TOP + 3, TOP + 8):
                    m.put(x, y, zz, 'H' if (x + y) % 2 == 0 else 'N')
                m.put(x, y, TOP + 8, 'H')
    # 옥탑(계단·기계실), 실외기, 환기구
    m.box(26, 56, 14, 38, TOP + 1, TOP + 19, 'm')
    m.box(25, 57, 13, 39, TOP + 19, TOP + 21, 'M'); m.paint(25, 57, 13, 39, TOP + 20, TOP + 21, 'N')
    m.paint(36, 45, 37, 38, TOP + 1, TOP + 15, 'N'); m.paint(37, 44, 37, 38, TOP + 1, TOP + 14, 'M')
    m.paint(55, 56, 20, 32, TOP + 8, TOP + 14, 'F'); m.paint(55, 56, 21, 31, TOP + 9, TOP + 13, 'G')
    for x0 in (70, 84):
        m.box(x0, x0 + 10, 8, 15, TOP + 1, TOP + 8, 'a')
        m.paint(x0, x0 + 10, 14, 15, TOP + 2, TOP + 7, 'A'); m.paint(x0, x0 + 10, 8, 15, TOP + 7, TOP + 8, 'A')
    for x0 in (124, 150):
        m.box(x0, x0 + 5, 22, 27, TOP + 1, TOP + 5, 'M'); m.box(x0 - 1, x0 + 6, 21, 28, TOP + 5, TOP + 6, 'N')
    return m


ALL = {'hall': (hall, None, None, (7, 5))}
