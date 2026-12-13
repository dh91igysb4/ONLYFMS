"""학교 캠퍼스 건물 복셀 모델(사용자 안내도 모티브, 2026-12-14). 로고·글자는 그리지 않는다.
1복셀 = 그림 1픽셀, 앞면 = y 큰 쪽, 층 높이는 1층 30·위층 24(본관·우정2관 공통).
"""
import math
import numpy as np
from voxlib import Model, hexc

PAL = {
    'k': '#3b2a1e',
    'R': '#7c3a2e', 'r': '#642d24', 'Q': '#8d4637',                   # 짙은 밤색 벽돌·줄눈·밝은 줄
    'w': '#cfcac0', 'W': '#aaa498', 'h': '#e6e2da',                   # 돌 띠·기단
    'm': '#b9bec2', 'M': '#9aa0a5', 'l': '#dfe2e4', 'N': '#6f767b',   # 회색 금속·콘크리트
    'f': '#a7abad', 'F': '#3e464c',                                   # 지붕 바닥·짙은 틀
    'G': '#7fa7c4', 'g': '#5b83a3', 'i': '#e8f3f8', 'J': '#b7d3e3', 'j': '#94bcd4', 'n': '#3d5672',   # 유리
    'T': '#5fa8a8', 't': '#467f80',                                   # 꼭대기 층 청록 띠창
    'H': '#f4f3ef',                                                   # 흰 핀·띠
    'v': '#4f8a3c', 'V': '#79b55a', 'e': '#2f5a2a', 'E': '#94c46a',   # 담쟁이·관목
    'O': '#8a6a52', 'o': '#a7826a',                                   # 화단
    'P': '#d4a3a0', 'p': '#c08d8a', 'q': '#e3bcb6',                   # 분홍 포장 계단
    'K': '#ffd36a',
    'x': '#5c9a78', 'X': '#4f8a6a', 'y': '#74ad8c',                   # 초록 방수 지붕
    'B': '#1f4f86', 'b': '#173a66', 'C': '#4a82c2', 'U': '#6e5346', 'u': '#5d463b',   # 연구센터 파란 유리·갈색 덱
    'c': '#e9dfb0', 'a': '#cfc391', 'z': '#4a4f57', 'Z': '#3b4047', 'A': '#7a3f3a', 'Y': '#693430',   # 누런 벽·짙은 기와·붉은 갈색 지붕
    'I': '#a5523d', 'L': '#8c4433', '1': '#a9d6a0', '2': '#93c48c', '3': '#2f8f62',                 # 붉은 벽돌·연초록 둥근 지붕·그물
    '4': '#6fb8a6', '5': '#a6dccb', '6': '#3f8372', '7': '#e7b3ad', '8': '#c9a27a', '9': '#b08a66',   # 초록빛 유리·분홍 난간벽·황토 벽돌
    's': '#e4e6e3', 'S': '#cfd2cf', 'd': '#2f4f86', 'D': '#4a6fae',   # 흰 골판 지붕·태양광
}

# ---------------------------------------------------------------- 본관
# 바닥 448×128(28×8칸). 왼쪽 동(x 0~140 = 8.8칸, 앞 y 92) · 잇는 동(140~150, 앞 84) · 유리 원통 탑(중심 172, 94, 반지름 26)
# · 오른쪽 긴 동(196~392, 앞 80, 앞면 반쯤 담쟁이) · 오른쪽 끝 유리 동(392~440, 앞 88, 앞 오른쪽 모서리 둥글게)
MX, MY, MZ = 448, 128, 196
G, F = 30, 24             # 우정2관과 같은 층 높이(1층 30·위층 24)
TOP = G + 3 * F           # 102
WB = 140                  # 왼쪽 동 폭(위성사진 8.8칸)
LF, CF, RF, EF = 92, 84, 80, 88
TCX, TCY, TR = 172.0, 94.0, 26.0
TTOP = TOP + 22                # 유리 원통 위 끝
FIN = TOP + 48                 # 흰 핀 위 끝


def main_hall():
    m = Model(MX, MY, MZ, PAL)

    def ground(wx, wy):
        g = np.full((wx.size, 3), np.nan, np.float32)
        ins = (wx >= 96) & (wx < 404) & (wy >= 78) & (wy < MY)
        ins |= (wx >= 0) & (wx < WB) & (wy >= LF) & (wy < MY)
        bx, by = np.floor(wx / 8), np.floor(wy / 4)
        tone = ((bx * 5 + by * 11 + bx * by) % 4).astype(int)
        cols = np.array([hexc(c) for c in ('#d4a3a0', '#cc9a97', '#d9aca6', '#c9a09c')], np.float32)
        g[ins] = cols[tone[ins]]
        line = ins & (((np.floor(wy) % 4) == 0) | ((np.floor(wx) % 8) == 0))
        g[line] *= 0.93
        return g
    m.ground = ground

    def brick(x0, x1, y0, y1, z1):
        m.box(x0, x1, y0, y1, 0, z1, 'R')
        for z in range(z1):
            if z % 3 == 0:
                m.paint(x0, x1, y0, y1, z, z + 1, 'Q')
            else:
                off = 0 if (z // 3) % 2 else 4
                for a in range(x0 + off, x1, 8):
                    m.paint(a, a + 1, y0, y1, z, z + 1, 'r')
                for a in range(y0 + off + 2, y1, 8):
                    m.paint(x0, x0 + 1, a, a + 1, z, z + 1, 'r'); m.paint(x1 - 1, x1, a, a + 1, z, z + 1, 'r')
        m.paint(x0, x1, y0, y1, 0, 5, 'w'); m.paint(x0, x1, y0, y1, 0, 1, 'W')

    def front(y, a0, a1, z0, z1, c):
        m.paint(a0, a1, y - 1, y, z0, z1, c)

    def win(y, a, z, w=7, h=12, c='G'):
        """앞면(y-1) 창: 짙은 틀 + 유리 + 위쪽 비침"""
        front(y, a, a + w, z, z + h, 'F')
        front(y, a + 1, a + w - 1, z + 1, z + h - 1, c)
        front(y, a + 1, a + w - 1, z + h - 4, z + h - 1, 'j')
        front(y, a + 1, a + 2, z + h - 4, z + h - 2, 'i')

    def side_wins(x, y0, y1, z0, z1, step=14):
        for z in range(z0, z1, F):
            for a in range(y0 + 6, y1 - 8, step):
                m.paint(x, x + 1, a, a + 7, z + 7, z + 18, 'F')
                m.paint(x, x + 1, a + 1, a + 6, z + 8, z + 17, 'G')
                m.paint(x, x + 1, a + 1, a + 6, z + 13, z + 17, 'j')

    def back_wins(x0, x1, z0, z1, step=14):
        for z in range(z0, z1, F):
            for a in range(x0 + 6, x1 - 8, step):
                m.paint(a, a + 7, 0, 1, z + 7, z + 18, 'F')
                m.paint(a + 1, a + 6, 0, 1, z + 8, z + 17, 'G')

    def roof(x0, x1, y0, y1, z, lip=2, rim='M'):
        m.box(x0, x1, y0, y1, z, z + 1, 'x')
        for x in range(x0, x1):
            for y in range(y0, y1):
                if (x * 7 + y * 13) % 41 == 0:
                    m.paint(x, x + 1, y, y + 1, z, z + 1, 'X')
                elif (x // 28 + y // 22) % 2 == 0 and (x * 31 + y * 17) % 53 == 0:
                    m.paint(x, x + 1, y, y + 1, z, z + 1, 'y')
        m.box(x0, x1, y0, y0 + lip, z, z + 3, rim); m.box(x0, x1, y1 - lip, y1, z, z + 3, rim)
        m.box(x0, x0 + lip, y0, y1, z, z + 3, rim); m.box(x1 - lip, x1, y0, y1, z, z + 3, rim)

    # ---- 왼쪽(서쪽) 동, 드론 영상 34~54초: 높은 필로티 1층(흰 둥근 기둥 2개) 위에 벽돌 벽(작은 창 한 줄 + 창 없는 벽),
    #      초록 방수 평지붕과 초록 난간, 서쪽 뒤에 둥근 구멍 뚫린 비스듬한 벽돌 벽 둘, 왼쪽 앞 모서리에 앞으로 나온 1층 유리 상자.
    #      나무위키 정면 사진: 지붕 높이는 긴 동(4층)과 같고, 필로티와 유리 상자는 한 층 반 높이다. 벽의 학교 이름·문장은 그리지 않는다.
    WT = TOP
    PG = G + 12                                           # 필로티 높이
    brick(0, WB, 0, LF, WT)
    m.paint(0, WB, 0, LF, 0, 5, 'R')                      # 기단 돌 띠 없음(벽돌 그대로)
    roof(0, WB, 0, LF, WT, lip=1, rim='w')
    for a in range(4, WB - 3):                            # 초록 난간(지붕 끝에서 4 들어감): 위 가로대 + 살
        for (x, y) in ((a, LF - 5), (a, 4)):
            m.put(x, y, WT + 6, 'X')
            if a % 4 == 0:
                m.box(x, x + 1, y, y + 1, WT + 1, WT + 6, 'y')
    for a in range(4, LF - 4):
        for x in (4, WB - 4):
            m.put(x, a, WT + 6, 'X')
            if a % 4 == 0:
                m.box(x, x + 1, a, a + 1, WT + 1, WT + 6, 'y')
    for k in range(7):                                    # 2층 작은 창 7개(벽 가운데), 그 위는 창 없는 벽
        win(LF, 46 + k * 12, PG + 8, w=6, h=13, c='J')
    side_wins(0, 0, LF - 30, PG + 2, PG + 2 + F)
    back_wins(0, WB, G, TOP)
    # 1층 필로티: 앞 12복셀을 파내고 흰 둥근 기둥 2개, 안쪽 벽은 벽돌 기둥 사이 어두운 문·창
    m.carve(34, WB, LF - 12, LF, 0, PG - 2)
    for a in (66, 110):
        for dx in range(5):
            for dy in range(5):
                if (dx in (0, 4)) and (dy in (0, 4)):
                    continue
                m.box(a + dx, a + dx + 1, LF - 6 + dy, LF - 5 + dy, 0, PG - 2, 'H' if dx < 3 else 'h')
    for a0, a1 in ((42, 60), (76, 104), (118, 136)):
        front(LF - 12, a0, a1, 0, PG - 6, 'F')
        front(LF - 12, a0 + 1, a1 - 1, 1, PG - 7, 'g')
        front(LF - 12, a0 + 1, a1 - 1, PG - 13, PG - 7, 'n')
        front(LF - 12, (a0 + a1) // 2, (a0 + a1) // 2 + 1, 0, PG - 7, 'F')
    m.paint(34, WB, LF - 12, LF, PG - 3, PG - 2, 'N')       # 필로티 천장 그늘
    # 왼쪽 앞 모서리 유리 상자(앞으로 8 나옴, 1층 높이, 옅은 청록 금속 지붕)
    GX1, GY0, GY1, GH = 34, LF - 26, LF + 8, PG - 6
    m.box(0, GX1, GY0, GY1, 0, GH, 'g')
    for z in range(GH):
        c = 'n' if z < 2 else ('g' if z < 12 else ('G' if z < 26 else 'j'))
        m.paint(0, GX1, GY1 - 1, GY1, z, z + 1, c); m.paint(0, 1, GY0, GY1, z, z + 1, c)
        m.paint(GX1 - 1, GX1, LF, GY1, z, z + 1, c)
    for a in range(0, GX1, 4):                            # 세로 창살(촘촘)
        m.paint(a, a + 1, GY1 - 1, GY1, 0, GH, 'n')
    for a in range(GY0, GY1, 4):
        m.paint(0, 1, a, a + 1, 0, GH, 'n')
    for zz in (GH - 8, GH // 2):
        m.paint(0, GX1, GY1 - 1, GY1, zz, zz + 1, 'n'); m.paint(0, 1, GY0, GY1, zz, zz + 1, 'n')
    m.box(0, GX1 + 2, GY0, GY1 + 2, GH, GH + 2, 'm')      # 지붕 판(처마 2)
    m.paint(1, GX1 + 1, GY0, GY1 + 1, GH + 1, GH + 2, 'J')
    for a in range(4, GX1, 6):
        m.paint(a, a + 1, GY0, GY1 + 1, GH + 1, GH + 2, 'j')
    # 서쪽 끝 세모 벽돌 벽 둘(정면을 보는 판, 서쪽 끝이 가장 높고 오른쪽으로 내려감, 위쪽에 둥근 구멍). 뒤 것이 더 높다
    for (fy, fx0, fx1, peak, hx, hz) in ((40, 0, 34, 34, 10, 14), (10, 4, 44, 46, 12, 20)):
        for x in range(fx0, fx1):
            top = WT + 6 + int((peak - 6) * (fx1 - x) / float(fx1 - fx0))
            for z in range(WT, top):
                if math.hypot(x + 0.5 - (fx0 + hx), z + 0.5 - (WT + hz)) < 5:
                    continue
                c = 'Q' if z % 3 == 0 else ('r' if (x + (z // 3 % 2) * 4) % 8 == 0 else 'R')
                m.box(x, x + 1, fy, fy + 4, z, z + 1, c)
    # 지붕 태양광(기둥 위에 앞으로 기운 큰 판 하나)·실외기
    for y in range(24, 52):
        z = WT + 5 + (52 - y) // 2
        m.box(86, 122, y, y + 1, z, z + 1, 'd')
        for a in range(86, 122, 6):
            m.paint(a, a + 1, y, y + 1, z, z + 1, 'D')
        if y % 7 == 3:
            m.paint(86, 122, y, y + 1, z, z + 1, 'D')
    for a in (90, 118):
        m.box(a, a + 1, 26, 27, WT + 1, WT + 17, 'N'); m.box(a, a + 1, 50, 51, WT + 1, WT + 5, 'N')
    for a in (60, 72, 100, 112):
        m.box(a, a + 8, 8, 14, WT + 1, WT + 8, 'l'); m.paint(a, a + 8, 13, 14, WT + 2, WT + 7, 'M')
    for (cx, cy) in ((52, LF + 5), (84, LF + 5), (96, LF + 6)):   # 필로티 앞 둥근 관목
        for x in range(cx - 6, cx + 7):
            for y in range(cy - 5, cy + 6):
                for z in range(0, 10):
                    if ((x - cx) / 6.0) ** 2 + ((y - cy) / 5.0) ** 2 + ((z - 3) / 6.5) ** 2 <= 1:
                        m.put(x, y, z, 'V' if z > 6 and (x + y) % 3 else ('e' if z < 3 else 'v'))
    # ---- 잇는 동(왼쪽 동과 탑 사이, 조금 들어감)
    brick(WB, 150, 0, CF, TOP)
    roof(WB, 150, 0, CF, TOP)
    for z in (G - 2, G + F - 2, G + 2 * F - 2):
        front(CF, WB, 150, z, z + 2, 'w')
    win(CF, WB + 2, G + 2 * F + 5, w=6, h=13); win(CF, WB + 2, G + F + 5, w=6, h=13)
    back_wins(WB, 150, G, TOP)

    # ---- 오른쪽 긴 동: 벽돌 3층 + 흰 띠·청록 띠창 꼭대기 층, 지붕 처마, 앞면 왼쪽 반은 담쟁이
    brick(196, 392, 0, RF, TOP)
    front(RF, 196, 392, G + 2 * F - 3, TOP, 'H')         # 꼭대기 층 흰 띠
    m.paint(196, 392, 0, 1, G + 2 * F - 3, TOP, 'H')
    for z0 in (G + 2 * F + 3, G + 2 * F + 13):           # 띠창 두 줄
        front(RF, 200, 388, z0, z0 + 7, 't')
        for a in range(200, 388, 14):
            front(RF, a + 1, a + 13, z0 + 1, z0 + 6, 'T')
            front(RF, a + 2, a + 4, z0 + 4, z0 + 6, 'i')
    for z in (G, G + F):                                 # 2·3층 네모 창
        for a in range(204, 388, 14):
            win(RF, a, z + 6, w=8, h=12)
    for a in range(204, 388, 14):                        # 1층 창
        if 286 <= a <= 300:
            continue
        win(RF, a, 8, w=8, h=13)
    front(RF, 284, 306, 0, G - 4, 'F'); front(RF, 286, 304, 0, G - 6, 'g')   # 1층 출입문
    front(RF, 294, 296, 0, G - 6, 'F'); front(RF, 287, 289, 14, 20, 'i')
    side_wins(196, 0, RF, G, TOP - F)
    back_wins(196, 392, 0, TOP - F)
    # 지붕: 앞으로 4복셀 나온 처마
    m.box(194, 394, 0, RF + 4, TOP, TOP + 3, 'm')
    m.paint(194, 394, 0, RF + 4, TOP, TOP + 1, 'N'); m.paint(194, 394, 0, RF + 4, TOP + 2, TOP + 3, 'l')
    m.box(196, 392, 4, RF, TOP + 3, TOP + 4, 's')
    for a in range(198, 392, 4):
        m.paint(a, a + 1, 4, RF, TOP + 3, TOP + 4, 'S')
    m.box(194, 394, 0, 3, TOP + 3, TOP + 8, 'R')           # 뒤 난간벽
    for (cx, cy) in ((240, 30), (300, 44), (352, 26)):     # 지붕 위 환기구
        m.box(cx, cx + 8, cy, cy + 6, TOP + 4, TOP + 9, 'M'); m.box(cx - 1, cx + 9, cy - 1, cy + 7, TOP + 9, TOP + 10, 'N')
    # 담쟁이: 앞면 x 200~300, 1~3층, 창은 남기고 1~2복셀 튀어나온 잎 덩어리
    rng = np.random.default_rng(7)
    for x in range(198, 304):
        top = G + 2 * F - 4 - int(10 * abs(math.sin(x / 13.0))) - (x > 280) * (x - 280)
        for z in range(4, max(top, 4)):
            if m.solid[x, RF, z] or (280 <= x < 310 and z < G - 2):
                continue
            # 창 칸(틀·유리)은 비운다
            cc = m.col[x, RF - 1, z].tolist()
            if cc in [list(hexc(PAL[k])) for k in 'FGjiw']:
                if rng.random() > 0.15:
                    continue
            n = (math.sin(x * 0.7 + z * 0.3) + math.sin(x * 0.23 - z * 0.41)) * 0.5
            if n < -0.8 and rng.random() < 0.5:
                continue
            c = 'v' if n > 0.1 else ('e' if n < -0.3 else 'V')
            if rng.random() < 0.06:
                c = 'E'
            m.put(x, RF, z, c)
            if n > 0.35:
                m.put(x, RF + 1, z, 'V' if rng.random() < 0.5 else 'v')

    # ---- 오른쪽 끝 유리 동(앞 오른쪽 모서리를 둥글게 돈 통유리)
    EX0, EX1, ETOP, ER = 392, 440, TOP + 8, 22.0
    cx0, cy0 = EX1 - ER, EF - ER
    for x in range(EX0, EX1):
        for y in range(0, EF):
            if x + 0.5 > cx0 and y + 0.5 > cy0 and math.hypot(x + 0.5 - cx0, y + 0.5 - cy0) > ER:
                continue
            m.box(x, x + 1, y, y + 1, 0, ETOP, '4')
    shell = m.solid[EX0:EX1, :EF, 0].copy()
    p = np.pad(shell, 1)
    inner = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    for x in range(EX0, EX1):
        for y in range(0, EF):
            if not shell[x - EX0, y] or inner[x - EX0, y]:
                continue
            arc = x + (EF - y)                            # 겉면을 따라 가는 좌표
            for z in range(ETOP):
                t = z / ETOP
                c = '6' if (z % F) < 5 else ('4' if t < 0.6 else '5')
                if z % 8 == 0 or arc % 9 == 0: c = 'M'
                if (arc + z // 2) % 37 in (0, 1) and z % 8: c = 'i'
                m.paint(x, x + 1, y, y + 1, z, z + 1, c)
    m.paint(EX0, EX1, 0, EF, 0, 4, 'F')
    m.box(EX0, EX1, 0, EF, ETOP, ETOP + 1, 'm')
    m.carve(EX0 + 3, EX1, 0, EF, ETOP, ETOP + 1)
    for x in range(EX0, EX1):                             # 지붕: 겉테두리 판
        for y in range(0, EF):
            if shell[x - EX0, y]:
                m.box(x, x + 1, y, y + 1, ETOP, ETOP + 2, 'M' if not inner[x - EX0, y] else 'f')

    # ---- 유리 원통 탑 + 흰 핀 왕관
    for x in range(int(TCX - TR) - 1, int(TCX + TR) + 2):
        for y in range(int(TCY - TR) - 1, int(TCY + TR) + 2):
            dx, dy = x + 0.5 - TCX, y + 0.5 - TCY
            r = math.hypot(dx, dy)
            if r > TR:
                continue
            nv = np.array([dx / r, dy / r, 0.0]) if r > 0 else None
            if r < TR - 1.5:
                m.box(x, x + 1, y, y + 1, 0, TTOP + 3, 'g')
                m.box(x, x + 1, y, y + 1, TTOP + 3, TTOP + 4, 'f')
                continue
            ang = math.atan2(dy, dx)
            arc = int((ang + math.pi) * TR)
            for z in range(TTOP + 6):
                t = z / TTOP
                c = 'g' if t < 0.12 else ('G' if t < 0.45 else ('j' if t < 0.8 else 'J'))
                if z % 12 == 0: c = 'n'
                if arc % 11 == 0: c = 'n'
                if (arc + z // 3) % 29 in (0, 1) and z % 12: c = 'i'
                if z < 4: c = 'F'
                if z >= TTOP: c = 'm' if z < TTOP + 5 else 'l'   # 위 끝 콘크리트 띠
                m.box(x, x + 1, y, y + 1, z, z + 1, c, n=nv)
    # 흰 핀: 탑 둘레 앞쪽 반원에 7개. 납작한 띠(폭 4, 두께 2)가 땅에서 벽을 따라 오르다 위에서 바깥으로 휘어 탑보다 높이 솟는다
    for k in range(7):
        ang = math.radians(0 + k * 30)                    # 0° = +x(오른쪽), 90° = 앞
        ux, uy = math.cos(ang), math.sin(ang)
        vx, vy = -uy, ux
        top = FIN - (k % 2) * 10
        for z in range(0, top):
            t = z / FIN
            out = TR + 1.5 + (0 if t < 0.55 else 11 * ((t - 0.55) / 0.45) ** 2)
            for d in np.arange(0, 2.5, 0.5):
                for w in np.arange(-2.0, 2.01, 0.5):
                    px = TCX + ux * (out + d) + vx * w
                    py = TCY + uy * (out + d) + vy * w
                    c = 'H' if d < 1.5 else 'm'
                    if abs(w) > 1.6: c = 'l'
                    m.put(int(px), int(py), z, c, n=np.array([ux, uy, 0.0]))
    # 탑 1층 유리문(앞)
    for x in range(int(TCX) - 7, int(TCX) + 7):
        y = int(TCY + math.sqrt(max(TR * TR - (x + 0.5 - TCX) ** 2, 0))) - 1
        for z in range(0, 22):
            c = 'F' if x in (int(TCX) - 7, int(TCX), int(TCX) + 6) or z == 21 else ('g' if z < 8 else 'G')
            m.paint(x, x + 1, y, y + 2, z, z + 1, c)

    # 탑 위 초록 돔
    for x in range(int(TCX - 16), int(TCX + 17)):
        for y in range(int(TCY - 16), int(TCY + 17)):
            dx, dy = x + 0.5 - TCX, y + 0.5 - TCY
            r2 = dx * dx + dy * dy
            if r2 < 15 * 15:
                hz = int(math.sqrt(15 * 15 - r2) * 0.7)
                for z in range(TTOP + 4, TTOP + 4 + hz + 1):
                    nn = np.array([dx, dy, (z - TTOP - 4) / 0.7 + 0.5]); nn = nn / np.linalg.norm(nn)
                    m.put(x, y, z, 'x' if (x + y) % 7 else 'X', n=nn)
    # 뒤쪽(운동장 쪽) 벽돌 원통 계단실
    BCX, BCY, BR = 172.0, 15.0, 15.0
    for x in range(int(BCX - BR), int(BCX + BR) + 1):
        for y in range(0, int(BCY + BR) + 1):
            dx, dy = x + 0.5 - BCX, y + 0.5 - BCY
            r = math.hypot(dx, dy)
            if r > BR:
                continue
            nv = np.array([dx / r, dy / r, 0.0]) if r > 0 else None
            arc = int((math.atan2(dy, dx) + math.pi) * BR)
            for z in range(TOP + 12):
                c = 'Q' if z % 3 == 0 else ('r' if (arc + (z // 3 % 2) * 4) % 8 == 0 else 'R')
                if z >= TOP + 10: c = 'w'
                if r >= BR - 1.5 and arc % 16 < 5 and (z - G) % F in range(7, 18) and G <= z < TOP: c = 'G'
                m.box(x, x + 1, y, y + 1, z, z + 1, c, n=nv if r >= BR - 1.5 else None)
            m.box(x, x + 1, y, y + 1, TOP + 12, TOP + 13, 'x')
    for a in range(150, 196):                             # 원통과 양쪽 동을 잇는 벽
        m.box(a, a + 1, 20, 60, 0, TOP, 'R')
    m.box(150, 196, 20, 60, TOP, TOP + 1, 'x')
    # ---- 탑 앞 반원 계단(분홍 포장 두 단)
    for x in range(int(TCX - 52), int(TCX + 52)):
        for y in range(int(TCY), MY):
            r = math.hypot(x + 0.5 - TCX, y + 0.5 - TCY)
            if r <= TR or y < CF:
                continue
            if r < 44:
                m.box(x, x + 1, y, y + 1, 0, 2, 'P' if (x // 6 + y // 4) % 2 else 'p')
            elif r < 50:
                m.box(x, x + 1, y, y + 1, 0, 1, 'q')
    # 오른쪽 동 앞 화단·관목
    for x0 in (312, 344):
        m.box(x0, x0 + 26, RF + 6, RF + 12, 0, 3, 'o'); m.paint(x0, x0 + 26, RF + 6, RF + 12, 0, 1, 'O')
        for x in range(x0 + 1, x0 + 25):
            for y in range(RF + 7, RF + 11):
                hgt = 4 + ((x * 7 + y * 3) % 5 > 1) + (x // 4) % 2
                for z in range(3, 3 + hgt):
                    m.put(x, y, z, 'V' if z == 2 + hgt and (x + y) % 3 else ('e' if z < 5 else 'v'))
    return m

# ---------------------------------------------------------------- 우정2관
# 드론 영상(2021-03-15, 약 25~31초)의 실제 모습 + 위성사진 비율(길이 15.3칸 × 깊이 4.5칸).
# 바닥 248×80, 4층(1층 30 + 위층 24×3 = 102). 주황 벽돌 몸통 x 0~244·y 0~64, 2~4층 앞에 회색 금속 틀 발코니(y 64~70)와 난간,
# 왼쪽 끝 회색 틀 유리 상자, 1층은 초록 틀 유리 띠, 오른쪽 앞 모서리에 반쯤 박힌 검은 돌 원통 탑(중심 224, 58, 반지름 20, 지붕보다 높고 윗면 초록, 오른쪽 앞에 세로 창 줄),
# 초록 방수 평지붕. 마을회관(hall_model)과 같은 건물이 모티브지만 회관은 마을 칸(14×5)에 맞춘 비율·문 배치라 따로 그린다. 색은 회관 팔레트.
DX, DY, DZ = 248, 80, 140
DD, DBAL = 64, 70
DG, DF = 30, 24
DTOP = DG + 3 * DF        # 102
DBODY = 244
DTC = (224.0, 58.0, 20.0)
DTTOP = DTOP + 14


def dorm2():
    import hall_model as hm
    m = Model(DX, DY, DZ, hm.PAL)

    def ground(wx, wy):
        g = np.full((wx.size, 3), np.nan, np.float32)
        ins = (wx >= 0) & (wx < DX) & (wy >= 40) & (wy < DY)
        bx, by = np.floor(wx / 6), np.floor(wy / 4)
        tone = ((bx * 7 + by * 13 + bx * by) % 4).astype(int)
        cols = np.array([hexc(c) for c in ('#a9adb2', '#a1a5aa', '#b0b3b7', '#9c9fa5')], np.float32)
        g[ins] = cols[tone[ins]]
        line = ins & (((np.floor(wy) % 4) == 0) | ((np.floor(wx) % 6) == 0))
        g[line] *= 0.93
        return g
    m.ground = ground

    # 몸통: 위층(벽돌)과 들어간 1층
    m.box(0, DBODY, 0, DD, 0, DTOP, 'R')
    for z in range(DTOP):
        if z % 3 == 0:
            m.paint(0, DBODY, 0, DD, z, z + 1, 'Q')
        else:
            off = 0 if (z // 3) % 2 else 4
            for a in range(off, DBODY, 8):
                m.paint(a, a + 1, 0, DD, z, z + 1, 'r')
            for a in range(off + 2, DD, 8):
                m.paint(0, 1, a, a + 1, z, z + 1, 'r'); m.paint(DBODY - 1, DBODY, a, a + 1, z, z + 1, 'r')
    m.paint(0, DBODY, 0, DD, 0, 4, 'w')

    def win(y, a, z, w=13, h=15):
        m.paint(a, a + w, y, y + 1, z, z + h, 'F')
        m.paint(a + 1, a + w - 1, y, y + 1, z + 1, z + h - 1, 'G')
        m.paint(a + 1, a + w - 1, y, y + 1, z + 1, z + 5, 'g')
        m.paint(a + w // 2, a + w // 2 + 1, y, y + 1, z + 1, z + h - 1, 'F')
        m.paint(a + 2, a + 4, y, y + 1, z + h - 4, z + h - 2, 'i')

    BX0, BX1 = 36, 190
    SX0, SX1 = 198, 206      # 발코니 틀과 탑 사이 어두운 유리 계단실
    for k in range(3):
        z = DG + k * DF
        # 층 띠(금속판)와 발코니 바닥·흰 난간
        for (x0, x1, y0, y1) in ((0, DBODY, 0, 1), (0, 1, 0, DD), (DBODY - 1, DBODY, 0, DD)):
            m.paint(x0, x1, y0, y1, z - 3, z, 'm'); m.paint(x0, x1, y0, y1, z - 3, z - 2, 'M')
        m.box(BX0, BX1, DD, DBAL, z - 3, z, 'm')
        m.paint(BX0, BX1, DD, DBAL, z - 3, z - 2, 'M'); m.paint(BX0, BX1, DD, DBAL, z - 1, z, 'l')
        for x in range(BX0, BX1):
            if x % 5 == 0:                       # 얇은 난간: 살은 드문드문, 위 가로대만 이어진다(뒤 벽·창이 보이게)
                for zz in range(z, z + 6):
                    m.put(x, DBAL - 1, zz, 'H')
            m.put(x, DBAL - 1, z + 6, 'H'); m.put(x, DBAL - 1, z + 3, 'N')
        for a in range(BX0 + 4, BX1 - 14, 20):
            win(DD - 1, a, z + 1, w=15, h=18)
            m.paint(a - 2, a - 1, DD - 1, DD, z, z + DF - 3, 'M')
            if (a // 20 + k) % 2 == 0:               # 발코니 실외기
                m.box(a + 16, a + 19, DD, DD + 3, z, z + 5, 'a'); m.paint(a + 16, a + 19, DD + 2, DD + 3, z + 1, z + 4, 'A')
        for a in range(8, DBODY - 14, 20):
            win(0, a, z + 4)
    # 지붕 처마 띠, 발코니 오른쪽 끝 금속 기둥
    m.box(0, SX1, DD, DBAL + 1, DTOP - 4, DTOP, 'm'); m.paint(0, SX1, DD, DBAL + 1, DTOP - 4, DTOP - 3, 'M')
    m.box(BX1, SX0, DD, DBAL, DG - 3, DTOP, 'm')
    for zz in range(DG, DTOP, 10):
        m.paint(BX1, SX0, DD, DBAL, zz, zz + 1, 'M')

    # 왼쪽 끝 유리 상자(회색 틀 + 통유리, 옆면까지)
    m.box(0, BX0, DD, DBAL, DG - 3, DTOP, 'm')

    def curtain(P, a0, a1, mulls):
        """둥근 회색 틀 안 격자 유리(사용자 사진): 세로 창살 + 층마다·층 가운데 가로 창살, 어두운 유리에 위쪽만 밝게"""
        z0, z1 = DG + 2, DTOP - 6
        for z in range(z0, z1):
            t = (z - z0) / (z1 - z0)
            P(a0, a1, z, z + 1, 'g' if t < 0.45 else ('G' if t < 0.8 else 'j'))
        for k in range(3):
            zf = DG + k * DF
            if k:
                P(a0, a1, zf - 2, zf + 1, 'm'); P(a0, a1, zf - 2, zf - 1, 'N')
            P(a0, a1, zf + 12, zf + 13, 'm')
            P(a0 + 2, a0 + 4, zf + 15, zf + 19, 'J')
        for a in mulls:
            P(a, a + 1, z0, z1, 'm')
        P(a0 - 1, a0, z0, z1, 'N'); P(a1, a1 + 1, z0, z1, 'N'); P(a0, a1, z1 - 1, z1, 'N')
        for (a, z) in ((a0, z0), (a1 - 1, z0), (a0, z1 - 1), (a1 - 1, z1 - 1)):   # 유리 모서리 둥글게
            P(a, a + 1, z, z + 1, 'm')
    # ㄷ자 틀(사용자 2026-12-14): 왼쪽 기둥 + 위·아래 보가 발코니보다 앞으로 나오고 오른쪽은 열려 있다. 유리는 틀 안쪽으로 들어가 있다
    FR = DBAL + 3
    m.box(0, 7, DD, FR, DG - 4, DTOP, 'm')                       # 왼쪽 기둥
    m.box(0, BX0 + 2, DD, FR, DTOP - 6, DTOP, 'm')               # 위 보
    m.box(0, BX0 + 2, DD, FR, DG - 4, DG + 2, 'm')               # 아래 보
    m.paint(0, BX0 + 2, DD, FR, DG - 4, DG - 3, 'M'); m.paint(7, BX0 + 2, DD, FR, DTOP - 6, DTOP - 5, 'M')
    m.carve(7, BX0, DD + 3, DBAL, DG + 2, DTOP - 6)              # 틀 안을 파서 유리를 들인다
    curtain(lambda a0, a1, z0, z1, c: m.paint(a0, a1, DD + 2, DD + 3, z0, z1, c), 7, BX0, (21,))
    for (dx, dz) in ((0, 0), (1, 0), (0, 1)):                    # 틀 바깥 왼쪽 모서리 둥글게(위·아래)
        m.carve(dx, dx + 1, DD, FR, DG - 4 + dz, DG - 3 + dz)
        m.carve(dx, dx + 1, DD, FR, DTOP - 1 - dz, DTOP - dz)

    # 1층: 초록 틀 유리 띠와 유리문 둘, 뒤 창
    for a0 in range(34, 180, 17):
        if 96 <= a0 <= 112:
            continue
        m.paint(a0, a0 + 15, DD - 1, DD, 8, 25, 'F'); m.paint(a0 + 1, a0 + 14, DD - 1, DD, 9, 24, 'G')
        m.paint(a0 + 1, a0 + 14, DD - 1, DD, 9, 14, 'g'); m.paint(a0 + 7, a0 + 8, DD - 1, DD, 9, 24, 'F')
    for d0 in (10, 100):
        m.paint(d0 - 1, d0 + 15, DD - 1, DD, 0, 26, 'F'); m.paint(d0, d0 + 14, DD - 1, DD, 0, 24, 'g')
        m.paint(d0 + 1, d0 + 6, DD - 1, DD, 2, 23, 'G'); m.paint(d0 + 8, d0 + 13, DD - 1, DD, 2, 23, 'G')
        m.paint(d0 + 2, d0 + 4, DD - 1, DD, 17, 21, 'i')
        m.box(d0 - 3, d0 + 17, DD, DD + 4, 0, 2, 'w')
    for a in range(8, DBODY - 14, 20):
        win(0, a, 9)

    # 오른쪽 끝 돌 원통 탑: 돌 줄눈, 오른쪽 앞에 세로 유리 띠(문장·글자는 그리지 않는다)
    cx, cy, R = DTC
    for x in range(int(cx - R) - 1, DX):
        for y in range(int(cy - R) - 1, DY):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            if r > R:
                continue
            if r < R - 1.5:
                m.box(x, x + 1, y, y + 1, 0, DTTOP - 2, 'S'); m.box(x, x + 1, y, y + 1, DTTOP - 2, DTTOP - 1, 'x')
                continue
            nv = np.array([dx / r, dy / r, 0.0])
            ang = math.degrees(math.atan2(dy, dx))          # 앞 = 90°
            arc = int((math.atan2(dy, dx) + math.pi) * R)
            for z in range(DTTOP):
                row = z // 7
                c = 'S'
                if z % 7 == 0 or (arc + (row % 2) * 5) % 10 == 0: c = 's'
                elif (arc * 7 + z * 13 + row * 3) % 23 == 0: c = 't'
                if 18 <= ang <= 52 and 6 <= z < DTTOP - 6:
                    c = 'n' if (z % 10 == 0 or ang < 20 or ang > 50) else ('J' if z % 10 > 6 else ('G' if z < DTTOP * 0.4 else 'j'))
                if z >= DTTOP - 2: c = 't'
                m.box(x, x + 1, y, y + 1, z, z + 1, c, n=nv)
    # 발코니 틀과 탑 사이 어두운 유리 계단실, 그 아래 출입구 차양
    m.paint(SX0, SX1, DD - 1, DD, DG - 3, DTOP - 4, 'F')
    for zz in range(DG, DTOP - 6, 8):
        m.paint(SX0 + 1, SX1 - 1, DD - 1, DD, zz, zz + 6, 'g'); m.paint(SX0 + 1, SX1 - 1, DD - 1, DD, zz + 4, zz + 6, 'G')
    m.box(178, 206, DD, DD + 12, DG - 4, DG - 1, 'm'); m.paint(178, 206, DD, DD + 12, DG - 4, DG - 3, 'M')
    m.paint(184, 198, DD - 1, DD, 0, 24, 'F'); m.paint(185, 190, DD - 1, DD, 2, 23, 'G'); m.paint(192, 197, DD - 1, DD, 2, 23, 'G')

    # 지붕: 초록 방수 + 낮은 금속 턱, 뒤 오른쪽 흰 옥탑·뒤 왼쪽 흰 턱·실외기
    for x in range(DBODY):
        for y in range(DBAL + 1 if x < SX1 else DD):
            if math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R:
                continue
            ymax = (DBAL if x < SX1 else DD - 1)
            if x < 2 or x >= DBODY - 2 or y < 2 or y >= ymax - 1:
                m.box(x, x + 1, y, y + 1, DTOP, DTOP + 3, 'm'); m.paint(x, x + 1, y, y + 1, DTOP + 2, DTOP + 3, 'l')
            else:
                c = 'x'
                if (x // 40 + y // 32) % 2 == 0 and (x * 31 + y * 17) % 97 < 9: c = 'X'
                if x % 52 == 26 or y == 34: c = 'Y'
                m.box(x, x + 1, y, y + 1, DTOP, DTOP + 1, c)
    m.box(204, 238, 4, 22, DTOP + 1, DTOP + 12, 'a'); m.paint(204, 238, 21, 22, DTOP + 1, DTOP + 11, 'A'); m.paint(204, 238, 4, 22, DTOP + 11, DTOP + 12, 'l')
    m.box(2, 40, 2, 8, DTOP + 1, DTOP + 7, 'a'); m.paint(2, 40, 7, 8, DTOP + 1, DTOP + 6, 'A')
    for x0 in (90, 104):
        m.box(x0, x0 + 9, 8, 14, DTOP + 1, DTOP + 6, 'a'); m.paint(x0, x0 + 9, 13, 14, DTOP + 2, DTOP + 5, 'A')
    return m


# ---------------------------------------------------------------- 과학영재연구센터
# 바닥 모양은 위성사진(운동장 축에 맞춰 돌린 것, 12칸 × 18칸)에서 그대로 옮겼다: 서쪽 긴 동(x 0~82, y 78~288) + 북쪽 머리(비스듬한 다각형, 돔·갈색 덱)
# + 동쪽 낮은 날개(x 131~172, y 82~202) + 그 사이 안마당과 유리 아트리움. 벽은 항공 사진(ref-aerial, 남동쪽에서 봄: 긴 동 남쪽 끝·안마당 쪽·날개)과
# 드론 영상 8~20초(북동쪽에서 봄: 머리 북동 면·덱)를 따른다. 긴 동의 서쪽 면은 어느 자료에도 안 나와 남쪽 끝의 줄무늬 유리를 이어 그렸다.
RX, RY, RZ = 192, 288, 215
RTOP = G + 6 * F          # 174, 지상 7층(나무위키)
RDECK = RTOP - F          # 북동 갈색 덱(난간벽 안으로 한 층 내려앉음)
RWING = RTOP - 3 * F      # 동쪽 날개
RHEAD = [(0, 82), (12, 66), (146, 0), (191, 30), (170, 86), (131, 86), (131, 64), (82, 64), (82, 82)]
RDECKP = [(120, 13), (146, 0), (191, 30), (170, 86), (120, 86)]


def _inpoly(poly, xs, ys):
    ins = np.zeros(xs.shape, bool)
    n = len(poly)
    for i in range(n):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
        c = ((ay > ys) != (by > ys)) & (xs < (bx - ax) * (ys - ay) / (by - ay + 1e-9) + ax)
        ins ^= c
    return ins


def research():
    m = Model(RX, RY, RZ, PAL)
    xs, ys = np.meshgrid(np.arange(RX) + 0.5, np.arange(RY) + 0.5, indexing='ij')
    head = _inpoly(RHEAD, xs, ys)
    deck = _inpoly(RDECKP, xs, ys) & head
    bar = (xs < 82) & (ys >= 78)
    wing = (xs >= 131) & (xs < 172) & (ys >= 82) & (ys < 202)
    atrium = (xs >= 82) & (xs < 131) & (ys >= 168) & (ys < 212)
    court = (xs >= 82) & (xs < 131) & (ys >= 64) & (ys < 168)
    top = np.zeros((RX, RY), int)
    top[court] = G; top[atrium] = RWING - F; top[wing] = RWING
    top[wing & (ys >= 150)] = RWING - F                   # 날개 남쪽 끝은 한 단 더 낮다
    top[head | bar] = RTOP
    reg = np.zeros((RX, RY), 'U1'); reg[:] = ' '
    reg[court] = 'c'; reg[atrium] = 'a'; reg[wing] = 'w'; reg[head] = 'h'; reg[bar] = 'b'
    for x in range(RX):
        for y in range(RY):
            if top[x, y]:
                m.box(x, x + 1, y, y + 1, 0, int(top[x, y]), 'H')

    def stripes(u, z, zz):
        if zz < 2: return 'H'
        c = 'b' if zz % 6 < 2 else 'B'
        if zz > 15: c = 'C' if zz % 6 >= 2 else 'B'
        if u % 12 == 0: c = 'b'
        return c

    def style(x, y, z, face):
        r = reg[x, y]
        u = x if face in ('s', 'n') else y
        if r == 'c': return 'M'
        if z < G:                                         # 기단 층: 짙은 유리, 위에 흰 띠
            if z >= G - 3: return 'H'
            return 'n' if u % 8 == 0 or z < 2 else 'b'
        zz = (z - G) % F
        if r == 'a':                                      # 아트리움: 통유리
            return 'b' if u % 7 == 0 or zz == 0 else ('B' if zz < 14 else 'C')
        if r == 'w':                                      # 날개: 층마다 흰 띠 + 파란 유리
            if zz < 8: return 'H'
            return 'b' if u % 6 == 0 else ('B' if zz < 17 else 'C')
        if z >= RTOP - F + 2:                             # 긴 동·머리 꼭대기 층: 흰 띠에 작은 창
            if r == 'b' and face == 's' and 22 <= x < 70 and zz >= 6: return 'F' if x % 12 == 10 else 'n'   # 남쪽 끝 꼭대기 트인 곳
            if 9 <= zz < 16 and (u // 3) % 4 == 1: return 'g'
            return 'H'
        if r == 'b':
            if face == 'e':                               # 안마당 쪽: 큰 파란 유리벽
                return 'b' if u % 10 == 0 else ('B' if (z + u // 3) % 30 < 20 else 'C')
            if face == 's':                               # 남쪽 끝: 줄무늬 유리 + 왼쪽 아래 흰 세모
                d = abs(z - (G + 2 * F)) / float(1.5 * F)
                if d < 1 and x < 50 * (1 - d):
                    return 'g' if (z - G - 2 * F) in range(-6, 0) and 6 <= x < 24 and x % 8 < 5 else 'H'
            return stripes(u, z, zz)
        # 머리: 북동 면은 아래 흰 벽(작은 창) + 위 줄무늬 유리, 북서 비스듬한 면은 줄무늬 유리
        ne = deck[x, y] or x >= 120
        if ne and z < G + F:                               # 북동 머리 아래: 짙은 기둥만 선 필로티(나무위키 사진)
            return 'u' if u % 16 < 3 else 'k'
        if ne and z < G + 4 * F:
            if 9 <= zz < 15 and (u // 4) % 5 == 2: return 'g'
            return 'H'
        return stripes(u, z, zz)

    for x in range(RX):
        for y in range(RY):
            t = int(top[x, y])
            if not t:
                continue
            for face, (dx, dy) in (('e', (1, 0)), ('w', (-1, 0)), ('s', (0, 1)), ('n', (0, -1))):
                ax, ay = x + dx, y + dy
                o = int(top[ax, ay]) if 0 <= ax < RX and 0 <= ay < RY else 0
                for z in range(o, t):
                    m.paint(x, x + 1, y, y + 1, z, z + 1, style(x, y, z, face))
    # 지붕
    p = np.pad(top, 1)
    edge = (top > 0) & ((p[:-2, 1:-1] < top) | (p[2:, 1:-1] < top) | (p[1:-1, :-2] < top) | (p[1:-1, 2:] < top))
    e2 = np.pad(edge, 1); rim = edge | e2[:-2, 1:-1] | e2[2:, 1:-1] | e2[1:-1, :-2] | e2[1:-1, 2:]
    for x in range(RX):
        for y in range(RY):
            t = int(top[x, y]); r = reg[x, y]
            if not t:
                continue
            if r == 'c':
                m.box(x, x + 1, y, y + 1, t, t + 1, 'm' if (x // 8 + y // 8) % 2 else 'M')
            elif deck[x, y] and not rim[x, y]:            # 덱: 난간벽 높이는 그대로, 안만 한 층 내려앉음
                m.carve(x, x + 1, y, y + 1, RDECK, RTOP + 1)
                m.box(x, x + 1, y, y + 1, RDECK - 1, RDECK, 'U' if (x + y) % 4 else 'u')
            elif rim[x, y]:
                m.box(x, x + 1, y, y + 1, t, t + 3, 'H'); m.paint(x, x + 1, y, y + 1, t + 2, t + 3, 'h')
            elif r == 'a':
                m.box(x, x + 1, y, y + 1, t, t + 1, 'n' if x % 7 == 0 or y % 7 == 0 else 'b')
            elif r == 'w':
                m.box(x, x + 1, y, y + 1, t, t + 1, 'J' if 139 <= x < 164 and (y - 82) % 60 > 8 else 's')
            else:
                m.box(x, x + 1, y, y + 1, t, t + 1, 'x' if (x * 7 + y * 13) % 41 else 'X')
    # 태양광(긴 동 서쪽 가장자리 따라 긴 줄, 낮게 기움)
    for y in range(84, 262):
        for x in range(5, 30):
            z = RTOP + 3 + (30 - x) // 8
            m.box(x, x + 1, y, y + 1, RTOP + 1, z + 1, 'N'); m.paint(x, x + 1, y, y + 1, z, z + 1, 'D' if x % 8 == 5 or y % 9 == 0 else 'd')
    # 둥근 은색 천창(태양광 동쪽)
    for x in range(34, 78):
        for y in range(132, 194):
            hz = int(math.sqrt(max(22 ** 2 - (x + 0.5 - 56) ** 2, 0)) * 0.4)
            if hz > 0:
                m.box(x, x + 1, y, y + 1, RTOP + 1, RTOP + 1 + hz, 'l' if y % 6 else 'm', n=np.array([(x - 56) / 22.0, 0, 0.8]))
    # 은색 돔(머리 지붕, 흰 원통 받침)
    DCX, DCY, DR = 62.0, 58.0, 13.0
    for x in range(int(DCX - DR), int(DCX + DR) + 1):
        for y in range(int(DCY - DR), int(DCY + DR) + 1):
            dx, dy = x + 0.5 - DCX, y + 0.5 - DCY
            r2 = dx * dx + dy * dy
            if r2 > DR * DR:
                continue
            m.box(x, x + 1, y, y + 1, RTOP + 1, RTOP + 6, 'H')
            hz = int(math.sqrt(DR * DR - r2))
            for z in range(RTOP + 6, RTOP + 6 + hz + 1):
                nn = np.array([dx, dy, z - RTOP - 6 + 0.5]); nn = nn / np.linalg.norm(nn)
                m.put(x, y, z, 'N' if abs(dx) < 1.5 and dy > 0 else ('l' if (dx + dy) < -5 else 'm'), n=nn)
    return m


# ---------------------------------------------------------------- 나머지 건물(공용 도구)
# 바닥 크기·모양은 위성사진(돌린 것), 벽·지붕은 드론 영상 22~32초(운동장 둘레)와 34~44초(본관 서쪽)를 따른다.
def _walls(m, x0, x1, y0, y1, z1, wall, line, faces='nsew', step=12, ww=6, glass='g', g0=None):
    """벽 상자 + 층마다 창(면마다). 층 높이는 G·F"""
    m.box(x0, x1, y0, y1, 0, z1, wall)
    m.paint(x0, x1, y0, y1, 0, 3, 'W')
    for z in range(G, z1, F):
        m.paint(x0, x1, y0, y1, z - 1, z, line)
    for z in [3] + list(range(G, z1 - 12, F)):
        zb = z + 6
        for a in range(x0 + 5, x1 - ww - 3, step):
            if 's' in faces:
                m.paint(a, a + ww, y1 - 1, y1, zb, zb + 12, 'F'); m.paint(a + 1, a + ww - 1, y1 - 1, y1, zb + 1, zb + 11, glass); m.paint(a + 1, a + ww - 1, y1 - 1, y1, zb + 8, zb + 11, 'j')
            if 'n' in faces:
                m.paint(a, a + ww, y0, y0 + 1, zb, zb + 12, 'F'); m.paint(a + 1, a + ww - 1, y0, y0 + 1, zb + 1, zb + 11, glass)
        for a in range(y0 + 5, y1 - ww - 3, step):
            if 'e' in faces:
                m.paint(x1 - 1, x1, a, a + ww, zb, zb + 12, 'F'); m.paint(x1 - 1, x1, a + 1, a + ww - 1, zb + 1, zb + 11, glass); m.paint(x1 - 1, x1, a + 1, a + ww - 1, zb + 8, zb + 11, 'j')
            if 'w' in faces:
                m.paint(x0, x0 + 1, a, a + ww, zb, zb + 12, 'F'); m.paint(x0, x0 + 1, a + 1, a + ww - 1, zb + 1, zb + 11, glass)


def _flat(m, x0, x1, y0, y1, z, c='x', c2='X', rim='H', lip=2, rh=3):
    m.box(x0, x1, y0, y1, z, z + 1, c)
    for x in range(x0, x1):
        for y in range(y0, y1):
            if (x * 7 + y * 13) % 41 == 0:
                m.paint(x, x + 1, y, y + 1, z, z + 1, c2)
    if rim:
        m.box(x0, x1, y0, y0 + lip, z, z + rh, rim); m.box(x0, x1, y1 - lip, y1, z, z + rh, rim)
        m.box(x0, x0 + lip, y0, y1, z, z + rh, rim); m.box(x1 - lip, x1, y0, y1, z, z + rh, rim)


def _hip(m, x0, x1, y0, y1, z, rise, c, c2, over=3, slope=0.55):
    """우진각 지붕(처마 over). 기와 줄은 흐르는 쪽으로"""
    X0, X1, Y0, Y1 = x0 - over, x1 + over, y0 - over, y1 + over
    for x in range(max(X0, 0), min(X1, m.X)):
        for y in range(max(Y0, 0), min(Y1, m.Y)):
            ds = (x - X0 + 0.5, X1 - x - 0.5, y - Y0 + 0.5, Y1 - y - 0.5)
            k = int(np.argmin(ds)); d = ds[k]
            h = int(min(d * slope, rise))
            nn = [(-0.5, 0, 0.87), (0.5, 0, 0.87), (0, -0.5, 0.87), (0, 0.5, 0.87)][k]
            cc = c2 if ((y if k < 2 else x) % 4 == 0) else c
            if h >= rise - 1: cc = c2
            m.box(x, x + 1, y, y + 1, z, z + h + 1, cc, n=np.array(nn))
            if d < 1.5:
                m.paint(x, x + 1, y, y + 1, z, z + 1, 'l')


def _ac(m, x, y, z):
    m.box(x, x + 7, y, y + 5, z + 1, z + 7, 'l'); m.paint(x, x + 7, y + 4, y + 5, z + 2, z + 6, 'M')


# 학습관: 4.7칸 × 14.5칸, 총 3층(나무위키). 누런 벽 + 짙은 회색 기와 우진각 지붕(남북으로 긴 용마루), 동쪽 2·3층은 막힌 난간벽 복도(일부 분홍),
# 흰 틀 창, 남쪽 끝은 낮은 초록 평지붕 동
def study():
    m = Model(76 + 14, 232 + 8, 130, PAL); o = 4
    T3 = G + 2 * F
    _walls(m, o, o + 76, o, o + 192, T3, 'c', 'a', glass='J')
    for z in (G, G + F):                                  # 복도 판 + 난간벽
        m.box(o + 76, o + 81, o + 4, o + 188, z - 2, z, 'a')
        m.box(o + 80, o + 81, o + 4, o + 188, z, z + 9, 'c'); m.paint(o + 80, o + 81, o + 4, o + 188, z + 8, z + 9, 'h')
        m.paint(o + 80, o + 81, o + 70, o + 110, z, z + 8, '7')
    for a in range(o + 4, o + 188, 23):
        m.box(o + 79, o + 81, a, a + 2, 0, T3, 'c')
    _hip(m, o, o + 81, o, o + 192, T3, 22, 'z', 'Z')
    _walls(m, o + 4, o + 72, o + 192, o + 232, G + F, 'c', 'a', faces='sew', glass='J')
    _flat(m, o + 4, o + 72, o + 192, o + 232, G + F)
    for y in range(o + 198, o + 226):                     # 초록 유리 차양(평지붕 위)
        m.box(o + 12, o + 60, y, y + 1, G + F + 5, G + F + 6, 'T' if y % 5 else 't')
    for a in (o + 12, o + 59):
        m.box(a, a + 1, o + 198, o + 199, G + F + 1, G + F + 5, 'N'); m.box(a, a + 1, o + 225, o + 226, G + F + 1, G + F + 5, 'N')
    return m


# 식당: 7칸 × 9칸, 누런 벽 2층 + 짙은 기와 우진각 지붕, 북쪽은 실외기 놓인 초록 평지붕
def dining():
    m = Model(112 + 8, 144 + 8, 110, PAL); o = 4
    _walls(m, o, o + 112, o + 36, o + 144, G + F, 'c', 'a', step=14, ww=8)
    _hip(m, o, o + 112, o + 36, o + 144, G + F, 26, 'z', 'Z')
    _walls(m, o, o + 112, o, o + 36, G + F - 6, 'c', 'a', faces='new')
    _flat(m, o, o + 112, o, o + 36, G + F - 6)
    for a in range(o + 10, o + 100, 11):
        _ac(m, a, o + 8, G + F - 6)
    return m


# 자치관: 4.8칸 × 2.8칸, 누런 3층(나무위키), 층마다 막힌 난간벽 띠(남쪽), 1층 오른쪽 유리문, 회색 평지붕
def council():
    m = Model(77 + 8, 45 + 12, 110, PAL); o = 4
    T4 = G + 2 * F
    _walls(m, o, o + 77, o, o + 45, T4, 'c', 'a', faces='new')
    for z in range(G, T4 + 1, F):                         # 발코니 판 + 난간(남쪽으로 4 나옴)
        m.box(o, o + 77, o + 45, o + 49, z - 2, z, 'h')
        if z < T4:
            m.box(o, o + 77, o + 48, o + 49, z, z + 7, 'c'); m.paint(o, o + 77, o + 48, o + 49, z + 6, z + 7, 'h')
    for z in [3] + list(range(G, T4 - 12, F)):
        for a in range(o + 4, o + 70, 12):
            m.paint(a, a + 9, o + 44, o + 45, z + 4, z + 18, 'F'); m.paint(a + 1, a + 8, o + 44, o + 45, z + 5, z + 17, 'g')
    m.paint(o + 50, o + 66, o + 44, o + 45, 3, G - 6, 'F'); m.paint(o + 51, o + 65, o + 44, o + 45, 3, G - 7, 'n'); m.paint(o + 58, o + 59, o + 44, o + 45, 3, G - 7, 'F')
    _flat(m, o, o + 77, o, o + 45, T4, c='f', c2='M', rim='c')
    return m


# 우정1관: 3.1칸 × 9.2칸, 붉은 벽돌 4층 + 초록 평지붕, 북서쪽에 짙은 우진각 지붕 동, 서쪽에 층층이 둥근 흰 발코니
def dorm1():
    m = Model(50 + 30, 147 + 8, 150, PAL); o = 4; bx = 22
    T4 = G + 3 * F

    def bricks(x0, x1, y0, y1, z1):
        for z in range(0, z1, 3):
            m.paint(x0, x1, y0, y1, z, z + 1, 'L')
    m.box(bx, bx + 50, o, o + 147, 0, T4, 'I'); bricks(bx, bx + 50, o, o + 147, T4)
    m.paint(bx, bx + 50, o, o + 147, 0, 3, 'W')
    for z in [3] + list(range(G, T4 - 12, F)):            # 아치 창(동·남·서)
        zb = z + 5
        for a in range(o + 6, o + 138, 11):
            for xx in (bx + 49, bx):
                m.paint(xx, xx + 1, a, a + 6, zb, zb + 12, 'g'); m.paint(xx, xx + 1, a + 1, a + 5, zb + 12, zb + 13, 'g')
                m.paint(xx, xx + 1, a, a + 6, zb + 9, zb + 12, 'j'); m.paint(xx, xx + 1, a + 3, a + 4, zb, zb + 13, 'h')
        for a in range(bx + 5, bx + 42, 11):
            m.paint(a, a + 6, o + 146, o + 147, zb, zb + 12, 'g'); m.paint(a + 1, a + 5, o + 146, o + 147, zb + 12, zb + 13, 'g')
            m.paint(a + 3, a + 4, o + 146, o + 147, zb, zb + 13, 'h')
    _flat(m, bx, bx + 50, o + 44, o + 147, T4, rim='I')
    m.box(bx - 10, bx + 34, o + 4, o + 48, 0, T4 + 4, 'I'); bricks(bx - 10, bx + 34, o + 4, o + 48, T4 + 4)   # 북서 동
    _flat(m, bx, bx + 50, o, o + 44, T4, rim='I')
    _hip(m, bx - 10, bx + 34, o + 4, o + 48, T4 + 4, 14, 'z', 'Z', over=2)
    for z in range(G, T4 + 1, F):                         # 둥근 발코니(서쪽, 3단)
        for x in range(bx - 14, bx):
            for y in range(o + 60, o + 100):
                if ((x - bx) / 13.0) ** 2 + ((y - (o + 80)) / 19.0) ** 2 <= 1:
                    m.box(x, x + 1, y, y + 1, z - 2, z, 'H')
                    if ((x - bx) / 13.0) ** 2 + ((y - (o + 80)) / 19.0) ** 2 > 0.72 and z < T4:
                        m.box(x, x + 1, y, y + 1, z, z + 6, 'h')
    return m


# 아름관: 7.3칸 × 7.2칸, 엇갈려 붙은 세 동, 흰 벽 3층 + 초록빛 창 띠, 붉은 갈색 우진각 지붕
def areum():
    m = Model(117 + 8, 115 + 8, 120, PAL); o = 4
    T3 = G + 2 * F
    for (x0, x1, y0, y1) in ((70, 117, 0, 52), (35, 97, 26, 100), (0, 70, 50, 108)):
        _walls(m, o + x0, o + x1, o + y0, o + y1, T3, 'H', 's', step=10, ww=8, glass='T')
    for (x0, x1, y0, y1) in ((70, 117, 0, 52), (35, 97, 26, 100), (0, 70, 50, 108)):
        _hip(m, o + x0, o + x1, o + y0, o + y1, T3, 18, 'A', 'Y', over=2)
    return m


# 창조관: 7.5칸 × 12칸, 지상 3층(나무위키). 남북으로 긴 연초록 둥근 지붕, 옆벽은 황토 벽돌에 회색 돌판 칸·짙은 창·맨 위 초록 유리블록 네모,
# 남쪽 끝 벽은 흰색, 남쪽에 낮은 초록 평지붕 동
def changjo():
    m = Model(120 + 8, 192 + 8, 140, PAL); o = 4
    WH, RISE = G + 2 * F, 26
    m.box(o, o + 120, o, o + 170, 0, WH, '8'); m.paint(o, o + 120, o, o + 170, 0, 3, 'W')
    for z in range(0, WH, 3):
        m.paint(o, o + 120, o, o + 170, z, z + 1, '9')
    for xx in (o, o + 119):
        for k, a in enumerate(range(o + 8, o + 156, 20)):
            if k % 3 == 1:                                # 회색 돌판 칸(세로로 긴 창)
                m.paint(xx, xx + 1, a - 2, a + 16, 3, WH, 'm')
                m.paint(xx, xx + 1, a + 1, a + 13, 8, WH - 8, 'F'); m.paint(xx, xx + 1, a + 2, a + 12, 9, WH - 9, 'n')
                continue
            for z in (8, G + 6):
                m.paint(xx, xx + 1, a, a + 14, z, z + 15, 'F'); m.paint(xx, xx + 1, a + 1, a + 13, z + 1, z + 14, 'n')
                m.paint(xx, xx + 1, a, a + 14, z - 1, z, 'w')
            for b in (a + 1, a + 8):                      # 초록 유리블록
                m.paint(xx, xx + 1, b, b + 5, G + F + 8, G + F + 14, '4')
    m.box(o, o + 120, o + 166, o + 170, 0, WH, 'H'); m.box(o, o + 120, o, o + 3, 0, WH, 'H')
    for x in range(o - 2, o + 122):
        t = (x + 0.5 - (o + 60)) / 62.0
        h = int(RISE * math.sqrt(max(1 - t * t, 0)))
        for y in range(o, o + 170):
            end = y < o + 3 or y >= o + 166
            if o <= x < o + 120:
                m.box(x, x + 1, y, y + 1, WH, WH + h + 1, 'H' if end else ('2' if y % 8 == 0 else '1'), n=None if end else np.array([t, 0, math.sqrt(max(1 - t * t, 0.05))]))
            elif not end:
                m.box(x, x + 1, y, y + 1, WH - 1, WH + 1, '2')
    for a in range(o + 20, o + 100, 16):                  # 남쪽 끝 벽 창
        for z in (G + 8, G + F + 8):
            m.paint(a, a + 9, o + 169, o + 170, z, z + 13, 'F'); m.paint(a + 1, a + 8, o + 169, o + 170, z + 1, z + 12, 'g')
    _walls(m, o + 10, o + 110, o + 170, o + 192, G + 6, 'H', 's', faces='sew', step=16, ww=10)
    _flat(m, o + 10, o + 110, o + 170, o + 192, G + 6)
    return m


# 그린클럽: 5.2칸 × 9.5칸, 높은 철탑 기둥에 건 초록 그물 우리 + 남쪽 앞 벽돌 클럽하우스(짙은 지붕, 나무위키 사진)
def greenclub():
    m = Model(83 + 8, 152 + 8, 110, PAL); o = 2; NH = 90; ND = 118
    for x in range(o, o + 83):
        for y in range(o, o + ND):
            ex, ey = x in (o, o + 82), y in (o, o + ND - 1)
            post = (x - o) % 27 == 0 or (y - o) % 25 == 0 or x == o + 82 or y == o + ND - 1
            if (ex or ey):
                for z in range(NH):
                    if (ex and ey) or (post and (ex and (y - o) % 25 == 0 or ey and (x - o) % 27 == 0 or (ex and y == o + ND - 1) or (ey and x == o + 82))):
                        m.put(x, y, z, 'X')
                    elif (x + y + z) % 3 == 0:
                        m.put(x, y, z, '3')
            elif (x + y) % 3 == 0 and ((x - o) % 2 == 0):
                m.put(x, y, NH - 1, '3')
            if post and not (ex or ey) and ((x - o) % 27 == 0) != ((y - o) % 25 == 0):
                m.put(x, y, NH - 1, 'X')
    cx0, cy0 = o + 14, o + ND + 6                          # 클럽하우스
    m.box(cx0, cx0 + 62, cy0, cy0 + 22, 0, 20, '8'); m.paint(cx0, cx0 + 62, cy0, cy0 + 22, 0, 2, 'W')
    for z in range(0, 20, 3):
        m.paint(cx0, cx0 + 62, cy0, cy0 + 22, z, z + 1, '9')
    m.paint(cx0 + 18, cx0 + 30, cy0 + 21, cy0 + 22, 2, 16, 'h'); m.paint(cx0 + 23, cx0 + 24, cy0 + 21, cy0 + 22, 2, 16, 'm')
    _hip(m, cx0, cx0 + 62, cy0, cy0 + 22, 20, 8, 'z', 'Z', over=2)
    return m


# 학술정보관: 5.5칸 × 8.2칸. 드론 영상 34~44초(본관 서쪽 건너편): 회색 금속판 벽 3층, 초록 평지붕과 흰 난간벽, 실외기 줄, 흰 작은 관측 돔,
# 남서쪽 모서리는 한 단 높은 계단실
def library():
    m = Model(88 + 8, 131 + 8, 120, PAL); o = 4
    T3 = G + 2 * F
    _walls(m, o, o + 88, o, o + 131, T3, 'm', 'M', step=11, ww=7)
    for z in [3] + list(range(G, T3 - 12, F)):            # 창 아래 붉은 벽돌 칸(나무위키 정면 사진), 창은 짙게
        for a in range(o + 5, o + 78, 11):
            for yy in (o + 130, o):
                m.paint(a, a + 7, yy, yy + 1, max(z - 4, 3), z + 6, 'I'); m.paint(a + 1, a + 6, yy, yy + 1, z + 7, z + 17, 'n')
        for a in range(o + 5, o + 121, 11):
            for xx in (o, o + 87):
                m.paint(xx, xx + 1, a, a + 7, max(z - 4, 3), z + 6, 'I'); m.paint(xx, xx + 1, a + 1, a + 6, z + 7, z + 17, 'n')
    m.box(o + 34, o + 56, o + 131, o + 136, G - 6, G - 3, 'M')   # 현관 차양
    m.paint(o + 38, o + 52, o + 130, o + 131, 3, G - 7, 'F'); m.paint(o + 39, o + 51, o + 130, o + 131, 3, G - 8, 'n'); m.paint(o + 45, o + 46, o + 130, o + 131, 3, G - 8, 'F')
    _flat(m, o, o + 88, o, o + 131, T3, rim='l')
    m.box(o, o + 44, o + 96, o + 131, T3, T3 + 12, 'm'); _flat(m, o, o + 44, o + 96, o + 131, T3 + 12, rim='l')
    for k in range(4):
        _ac(m, o + 14 + (k % 2) * 9, o + 30 + (k // 2) * 8, T3); _ac(m, o + 40 + (k % 2) * 9, o + 44 + (k // 2) * 8, T3); _ac(m, o + 62, o + 70 + k * 7, T3)
    for x in range(o + 60, o + 76):                       # 흰 관측 돔
        for y in range(o + 26, o + 42):
            dx, dy = x + 0.5 - (o + 68), y + 0.5 - (o + 34)
            r2 = dx * dx + dy * dy
            if r2 <= 49:
                m.box(x, x + 1, y, y + 1, T3 + 1, T3 + 6, 'H')
                for z in range(T3 + 6, T3 + 7 + int(math.sqrt(49 - r2))):
                    nn = np.array([dx, dy, z - T3 - 5.5]); m.put(x, y, z, 'H' if dx + dy < 3 else 'l', n=nn / np.linalg.norm(nn))
    return m


# 교문: 항공 사진(ref-aerial 아래쪽). 길 위를 가로지르는 물결 모양 파란 지붕 띠와 받침 기둥, 옆에 파란 둥근 지붕 수위실. 글자·로고 없음
def gate():
    m = Model(96, 40, 50, PAL)
    for x in range(6, 90):
        yc = 14 + 6 * math.sin((x - 6) / 84.0 * 2 * math.pi)
        zc = 30 + int(3 * math.sin((x - 6) / 84.0 * 2 * math.pi + 1.2))
        for y in range(int(yc - 4), int(yc + 5)):
            m.put(x, y, zc, 'C' if abs(y - yc) < 3 else 'B'); m.put(x, y, zc - 1, 'B')
    for (x, y) in ((10, 16), (84, 12)):
        m.box(x, x + 3, y, y + 3, 0, 32, 'H')
    m.box(66, 82, 24, 38, 0, 14, 'H'); m.paint(69, 79, 37, 38, 5, 12, 'n')    # 수위실
    for x in range(64, 84):
        h = int(7 * math.sqrt(max(1 - ((x + 0.5 - 74) / 10.0) ** 2, 0)))
        if h:
            m.box(x, x + 1, 23, 39, 14, 14 + h, 'C' if x % 4 else 'B')
    return m


# 정자: 버스 주차장 옆(나무위키 5.9 사진). 붉은 갈색 육각 지붕, 나무 기둥
def pavilion():
    m = Model(40, 40, 40, PAL)
    for k in range(6):
        a = math.radians(k * 60 + 30)
        x, y = int(20 + 13 * math.cos(a)), int(20 + 13 * math.sin(a))
        m.box(x, x + 2, y, y + 2, 0, 18, 'O')
    for x in range(40):
        for y in range(40):
            dx, dy = x + 0.5 - 20, y + 0.5 - 20
            r = max(abs(dx) * 0.866 + abs(dy) * 0.5, abs(dy))    # 육각형 거리
            if r < 18:
                h = int((18 - r) * 0.55)
                m.box(x, x + 1, y, y + 1, 18, 19 + h, 'Y' if int(r) % 4 == 0 else 'A')
            if r < 13:
                m.box(x, x + 1, y, y + 1, 0, 2, 'o')
    return m


# 해태 돌상: 진입로 양쪽(드론 영상 60~94초). 돌 받침 위에 앉은 돌짐승
def lion():
    m = Model(14, 14, 22, PAL)
    m.box(2, 12, 2, 12, 0, 7, 'M'); m.paint(2, 12, 2, 12, 6, 7, 'm')
    m.box(4, 10, 3, 11, 7, 13, 'W'); m.box(4, 10, 7, 12, 12, 18, 'W'); m.box(5, 9, 8, 12, 18, 19, 'w')
    m.paint(5, 6, 11, 12, 15, 16, 'F'); m.paint(8, 9, 11, 12, 15, 16, 'F')
    return m


# 정원 달문: 둥근 구멍 뚫린 벽돌 담(드론 영상 78~94초)과 초록 둥근 지붕 통로
def moongate():
    m = Model(80, 20, 34, PAL)
    for x in range(48, 78):
        for z in range(0, 26 if 50 <= x < 76 else 22):
            if math.hypot(x + 0.5 - 63, z + 0.5 - 11) < 9:
                continue
            m.box(x, x + 1, 8, 11, z, z + 1, 'Q' if z % 3 == 0 else 'R')
    for x in range(2, 46):
        for y in range(4, 16):
            h = int(7 * math.sqrt(max(1 - ((y + 0.5 - 10) / 6.0) ** 2, 0)))
            if h and (x % 6 == 0 or y in (4, 15)):
                m.box(x, x + 1, y, y + 1, 0, 12, 'M')
            if h:
                m.put(x, y, 12 + h, 'T' if x % 6 else 't')
    return m


# 융합과학교육원(학교 밖 건물, 항공 사진): 왼쪽 흰 4층 동(초록 지붕·흰 돔) + 오른쪽 5층 동(파란 지붕) + 사이 회색 원통 계단실, 끝에 파란 세로 띠
def edu():
    m = Model(336 + 8, 144 + 8, 170, PAL); o = 4
    _walls(m, o, o + 200, o + 40, o + 144, G + 3 * F, 'H', 's', step=13, ww=8)
    _flat(m, o, o + 200, o + 40, o + 144, G + 3 * F)
    _walls(m, o + 214, o + 336, o, o + 144, G + 4 * F, 'l', 'm', step=13, ww=8)
    _flat(m, o + 214, o + 336, o, o + 144, G + 4 * F, c='C', c2='B')
    m.paint(o, o + 6, o + 143, o + 144, 3, G + 3 * F, 'B'); m.paint(o + 194, o + 200, o + 143, o + 144, 3, G + 3 * F, 'B')
    for x in range(o + 196, o + 220):
        for y in range(o + 118, o + 144):
            dx, dy = x + 0.5 - (o + 208), y + 0.5 - (o + 131)
            if dx * dx + dy * dy <= 144:
                r = math.hypot(dx, dy)
                m.box(x, x + 1, y, y + 1, 0, G + 4 * F + 8, 'm' if int(math.atan2(dy, dx) * 12) % 5 else 'M', n=np.array([dx / max(r, 1), dy / max(r, 1), 0]))
    for x in range(o + 86, o + 114):
        for y in range(o + 78, o + 106):
            dx, dy = x + 0.5 - (o + 100), y + 0.5 - (o + 92)
            r2 = dx * dx + dy * dy
            if r2 <= 169:
                m.box(x, x + 1, y, y + 1, G + 3 * F + 1, G + 3 * F + 5, 'H')
                for z in range(G + 3 * F + 5, G + 3 * F + 6 + int(math.sqrt(169 - r2) * 0.8)):
                    nn = np.array([dx, dy, (z - G - 3 * F - 4.5) / 0.8]); m.put(x, y, z, 'H' if dx + dy < 4 else 'l', n=nn / np.linalg.norm(nn))
    return m


ALL = {'campus-main': (main_hall, None, None, (28, 8)), 'campus-dorm2': (dorm2, None, None, (15.5, 5)), 'campus-research': (research, None, None, (12, 18)),
       'campus-study': (study, None, None, (4.7, 14.5)), 'campus-dining': (dining, None, None, (7, 9)), 'campus-council': (council, None, None, (4.8, 2.8)),
       'campus-dorm1': (dorm1, None, None, (3.1, 9.2)), 'campus-areum': (areum, None, None, (7.3, 7.2)), 'campus-changjo': (changjo, None, None, (7.5, 12)),
       'campus-greenclub': (greenclub, None, None, (5.2, 9.5)), 'campus-library': (library, None, None, (5.5, 8.2)),
       'campus-gate': (gate, None, None, (6, 2.5)), 'campus-pavilion': (pavilion, None, None, (2.5, 2.5)), 'campus-lion': (lion, None, None, (1, 1)),
       'campus-moongate': (moongate, None, None, (5, 1.25)), 'campus-edu': (edu, None, None, (21, 9))}
