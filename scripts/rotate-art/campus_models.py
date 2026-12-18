"""학교 캠퍼스 건물 복셀 모델(사용자 안내도 모티브, 2026-12-14). 학교 문장과 이름 글자는 사용자 요청(2026-12-15)으로 사진에서 편 그림을 붙인다(복셀로 그리지 않는다).
1복셀 = 그림 1픽셀, 앞면 = y 큰 쪽. 그리는 단위의 층 높이는 1층 30·위층 24(본관·우정2관 공통)이고,
다 그린 뒤 _real_height가 높이를 REAL_H(0.7)배로 줄여 실제 비율로 맞추고, _upscale이 SCALE(3)배로 키운다.
그리는 단위 1복셀 = 약 22 cm(위성 1칸 = 16복셀 = 3.5 m), 다 키운 그림 1픽셀 = 약 7.3 cm라 캐릭터(24픽셀)가 실제 사람 키다.
"""
import functools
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
    'c': '#e6dcbc', 'a': '#c9bd98', 'z': '#4a4f57', 'Z': '#3b4047', 'A': '#7a3f3a', 'Y': '#693430',   # 연크림 벽(드론 35초 학습관 밝은 면 237,229,214)·짙은 기와·붉은 갈색 지붕
    'I': '#a5523d', 'L': '#8c4433', '1': '#a3c4a9', '2': '#8cae95', '3': '#3fae7c',                 # 붉은 벽돌·연초록 둥근 지붕·그물
    '4': '#6fb8a6', '5': '#a6dccb', '6': '#3f8372', '7': '#e7b3ad', '8': '#c9a27a', '9': '#b08a66',   # 초록빛 유리·분홍 난간벽·황토 벽돌
    '!': '#c79c90', '@': '#ad8478', '#': '#3f6b52', '$': '#4f7d62',   # 우정1관 연분홍 벽돌(드론 23초 남쪽 면 198,162,155)·줄눈, 짙은 초록 경사 처마
    '%': '#6b4a33', '&': '#5a3a2c', '*': '#4c3025', '+': '#c9ced2', '=': '#6fb48a', '?': '#bdb8ae', '^': '#a29d93', '(': '#b5473a', ')': '#9a3a30',
    '[': '#6b5953', ']': '#574843', '{': '#7a6862',                   # 본관 서쪽 동 회갈색 벽돌(드론 52초 중앙값 104,88,84)
    '<': '#6e3a2c', '>': '#5c3024',                                   # 식당 창 아래 갈색 벽돌
    '/': '#77575b', ':': '#664a4e',                                   # 아름관 지붕(드론 30초 중앙값 117,92,100: 회보랏빛 갈색)
    ';': '#5f6b70', ',': '#4f5a5f',                                   # 우정1관 탑 지붕(드론 30초 96,109,113: 짙은 회색)
    '`': '#77756c', '~': '#605d55',                                   # 해태 짙은 회색 돌
    '0': '#2c3238', '-': '#cdd1d3', '_': '#7c868c',                   # 짙은 창 유리·흰 창틀·회색 금속 차양
    '|': '#6c8686',                                                   # 본관 유리 탑 유리(사용자 사진 35·11 유리 평균 106,128,129 / 113,121,103)
    '.': '#644c40', '}': '#47352c', "'": '#8f6c5b', '"': '#97603a',   # '"': 학습관 현관 둥근 나무 기둥(사진 36: 151,94,55)                   # 본관 정면 나무 상자(사진 q3·26: 그늘 81,63,64 / 해 130,102,81)·판자 틈, 구리색 세로 띠(사진 1·q3)
    's': '#e4e6e3', 'S': '#cfd2cf', 'd': '#2f4f86', 'D': '#4a6fae',   # 흰 골판 지붕·태양광
    'ä': '#a0705a', 'ö': '#8c604c',                                   # 본관 뒤 별동 주황빛 갈색 벽돌(사진 q4·16, 색은 추정)
}

# ---------------------------------------------------------------- 고해상 세부(three.js 캠퍼스 전용)
# 2026-12-14 사용자 동의(본관 시안): 창살·난간·핀·기둥·원통처럼 1복셀(22 cm)로 뭉개지는 얇은 것·둥근 것은 복셀 대신
# 진짜 도형으로 남긴다. 좌표는 그리는 단위(복셀, 높이는 줄이기 전)이고 campus3d.py가 실제 높이로 바꿔 b-<이름>.det.json에 쓴다.
# 재질 번호(MAT): 0 무광 1 벽돌 2 유리 3 골판 금속 4 금속 5 방수 지붕 6 잎 7 태양광
MAT = {c: 1 for c in 'RQr[]{IL!@<>89%&*äö'}
MAT.update({c: 2 for c in 'GgiJjnTt0456BbC|'})
MAT.update({c: 3 for c in 'sS'})
MAT.update({c: 4 for c in 'mMlNfF_-+'})
MAT.update({c: 5 for c in 'xXy'})
MAT.update({c: 6 for c in 'vVeE'})
MAT.update({c: 7 for c in 'dD'})
# 같은 재질 안에서 그림으로 칠한 줄눈·비침은 재질(텍스처·반사)이 대신하므로 바탕색 하나로 합친다
MAT_BASE = {'Q': 'R', 'r': 'R', ']': '[', '{': '[', 'i': 'G', 'j': 'G', 'J': 'G', 'D': 'd', 'ö': 'ä'}


class Det:
    """진짜 도형 목록. box: 가운데·크기·z축 돌림·기울임(도), cyl: 둥근 기둥, bar: 두 점 사이 둥근 살, ring: 수평 고리"""
    def __init__(self):
        self.items = []

    def box(self, x0, x1, y0, y1, z0, z1, c, rz=0.0, tilt=0.0, mat=None, real=False):
        """real이면 z는 실제 복셀(건물 바닥 기준, 0 아래도 된다: 땅 계단·마당)"""
        it = {'t': 'box', 'p': [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, rz, tilt], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat}
        if real:
            it['real'] = True
        self.items.append(it)

    def cyl(self, cx, cy, z0, z1, r, c, seg=48, cap=True, mat=None, r1=None, a0=None, a1=None):
        """둥근 기둥(r 아래 → r1 위). a0~a1°(동 0 → 남 90)를 주면 그 부채꼴 면만"""
        p = [cx, cy, z0, z1, r, r if r1 is None else r1, seg, 1 if cap else 0] + ([a0, a1] if a1 is not None else [])
        self.items.append({'t': 'cyl', 'p': p, 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def bar(self, a, b, r, c, mat=None):
        self.items.append({'t': 'bar', 'p': [*a, *b, r], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def ring(self, cx, cy, z, r, tube, c, mat=None):
        self.items.append({'t': 'ring', 'p': [cx, cy, z, r, tube], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def sph(self, cx, cy, z0, z1, r, c, gap_az=0.0, gap=0.0, tilt=0.0, rz=0.0, mat=None):
        """반구(돔·접시). 높이 z1 − z0(실제 높이 그대로, 줄이지 않는다), 꼭대기에서 밑까지 gap° 트인 틈(gap_az: 동 0 → 남 90), tilt°만큼 남쪽으로 숙임"""
        self.items.append({'t': 'sph', 'p': [cx, cy, z0, z1, r, gap_az, gap, tilt, rz], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def vault(self, cx, cy, z0, z1, length, hw, c, rz=0.0, mat=None):
        """반원통 천창: 축 길이 length(rz° 돌림, 0 = 동서), 반폭 hw, 밑 z0 → 위 z1"""
        self.items.append({'t': 'vault', 'p': [cx, cy, z0, z1, length, hw, rz], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def fan(self, cx, cy, z0, z1, r0, r1, a0, a1, c, mat=None, wave=None, real=False):
        """부채꼴 판(둥근 계단 한 단): 반지름 r0~r1, 각 a0~a1°(동 0 → 남 90), 높이 z0~z1.
        wave = (amp, lobes, phase): 반지름 += amp·cos(2π·lobes·t + phase), t = 각의 0~1(물결 앞선).
        real이면 z는 줄이기 전 그리는 단위가 아니라 실제 복셀(건물 바닥 기준, 0 아래도 된다: 땅 계단)"""
        it = {'t': 'fan', 'p': [cx, cy, z0, z1, r0, r1, a0, a1] + (list(wave) if wave else []), 'c': c, 'm': MAT.get(c, 0) if mat is None else mat}
        if real:
            it['real'] = True
        self.items.append(it)

    def roof(self, x0, x1, y0, y1, z0, z1, ix, iy, c, mat=None):
        """비탈 지붕: 바깥 사각형 높이 z0 → 동서 변은 ix, 남북 변은 iy만큼 안으로 들어간 사각형 높이 z1(0 폭이면 용마루). 윗면도 덮는다"""
        self.items.append({'t': 'roof', 'p': [x0, x1, y0, y1, z0, z1, ix, iy], 'c': c, 'm': MAT.get(c, 0) if mat is None else mat})

    def img(self, cx, cy, z0, z1, w, rz, src, c='H', rect=False, depth=0.0):
        """그림 판: 앞면 가운데 (cx, cy), 높이 z0~z1, 가로 폭 w, 앞면이 rz°(동 0 → 남 90)를 본다. 그림은 public/campus3d/<src>.
        rect면 네모 판(투명한 곳은 버림, 벽 글자), 아니면 둥근 판. depth: 앞면에서 벽 쪽 두께(도드라진 글자)"""
        it = {'t': 'img', 'p': [cx, cy, z0, z1, w, rz], 'src': src, 'c': c, 'm': 0}
        if rect:
            it['sh'] = 'rect'
        if depth:
            it['dp'] = round(depth, 3)
        self.items.append(it)

    def shift_y(self, sh):
        for it in self.items:
            p = it['p']
            if it['t'] == 'bar':
                p[1] += sh; p[4] += sh
            elif it['t'] == 'roof':
                p[2] += sh; p[3] += sh
            else:
                p[1] += sh

    def shift_z(self, sh):
        for it in self.items:
            p = it['p']
            if it['t'] == 'bar':
                p[2] += sh; p[5] += sh
            elif it['t'] == 'roof':
                p[4] += sh; p[5] += sh
            elif it['t'] in ('box', 'ring'):
                p[2] += sh
            else:                                         # cyl·sph·vault·fan: z0, z1
                p[2] += sh; p[3] += sh

    def rail(self, pts, z0, z1, c='l', post=4.0, r=0.18, mid=True):
        """꺾은선 pts를 따라 난간: 위 가로대 + (가운데 가로대) + post 간격 세로 살"""
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            self.bar((ax, ay, z1), (bx, by, z1), r * 1.3, c)
            if mid:
                self.bar((ax, ay, (z0 + z1) / 2), (bx, by, (z0 + z1) / 2), r, c)
            n = max(1, int(math.hypot(bx - ax, by - ay) / post))
            for k in range(n + 1):
                t = k / n
                self.bar((ax + (bx - ax) * t, ay + (by - ay) * t, z0), (ax + (bx - ax) * t, ay + (by - ay) * t, z1), r, c)


# ---------------------------------------------------------------- 본관
# 위성(돌린 것)에 모델 윗면을 겹쳐 맞춘 배치(campus_match.py top). 아래 좌표는 '옛 틀'(y 0 = 위성 Y 38.95)이고,
# 다 그린 뒤 모델을 뒤쪽으로 MSH만큼 늘려(y + 24) 긴 동 뒤의 벽돌 원통·뒤 별동을 그린다. 바닥 448×152(28×9.5칸).
# 왼쪽 동(x 0~140, 앞 86) · 잇는 동(140~148) · 오른쪽 긴 동(148~407 = 16.2칸, y 28~82 = 3.4칸, 흰 골판 지붕)
# · 유리 원통 탑(중심 168, 72, 반지름 13: 긴 동 앞 서쪽 끝에 반쯤 박힘, 윗면 평평한 초록 + 난간)
# · 동쪽 끝 뒤 알약 모양 천창 건물(x 407~435, y 20~60) · 앞 ㄷ자 쇠틀 마당(x 247~372)
MX, MY, MZ = 448, 136, 196          # 앞 8은 ㄷ자 마당이 긴 동 앞으로 51 나와서(드론 43초 점 찍기)
MSH = 24
G, F = 30, 24             # 우정2관과 같은 층 높이(1층 30·위층 24)
TOP = G + 3 * F           # 102
WB = 140                  # 왼쪽 동 폭(위성사진 8.8칸)
LF, CF, RF = 86, 84, 82
WY0, WX0, WX1 = 28, 148, 407     # 긴 동 뒤 끝·서쪽·동쪽
TCX, TCY, TR = 165.0, 87.0, 14.0   # 드론 43초 점 찍기: 탑 가운데는 긴 동 서쪽 끝 +17, 정면 벽보다 5 앞(위성 자리보다 앞으로 나옴)
TTOP = TOP + 6                 # 유리 원통 위 끝(드론 23초: 윗면이 긴 동 지붕보다 난간 하나 높이)


def main_hall():
    m = Model(MX, MY, MZ, PAL)
    det = m.det = getattr(m, 'det', None) or Det()

    def ground(wx, wy):
        g = np.full((wx.size, 3), np.nan, np.float32)
        wy = wy - MSH                                     # 옛 틀 좌표(모델을 뒤로 늘리기 전)
        ins = (wx >= 96) & (wx < 247) & (wy >= RF) & (wy < MY)
        ins |= (wx >= 0) & (wx < WB) & (wy >= LF) & (wy < MY)
        cell = (wx >= 250) & (wx < 369) & (wy >= RF + 3) & (wy < 124)
        bx, by = np.floor(wx / 8), np.floor(wy / 4)
        tone = ((bx * 5 + by * 11 + bx * by) % 4).astype(int)
        cols = np.array([hexc(c) for c in ('#b9b8b2', '#b1b0aa', '#c0bfb9', '#acaba5')], np.float32)   # 드론 43초: 탑 앞 광장은 연회색 돌
        g[ins] = cols[tone[ins]]
        line = ins & (((np.floor(wy) % 4) == 0) | ((np.floor(wx) % 8) == 0))
        g[line] *= 0.93
        dirt = np.array([hexc(c) for c in ('#7d6a52', '#71604a', '#86735a', '#6c5b46')], np.float32)
        g[cell] = dirt[tone[cell]]
        return g
    m.ground = ground

    def brick(x0, x1, y0, y1, z1, cs='RQr'):
        R_, Q_, r_ = cs
        m.box(x0, x1, y0, y1, 0, z1, R_)
        for z in range(z1):
            if z % 3 == 0:
                m.paint(x0, x1, y0, y1, z, z + 1, Q_)
            else:
                off = 0 if (z // 3) % 2 else 4
                for a in range(x0 + off, x1, 8):
                    m.paint(a, a + 1, y0, y1, z, z + 1, r_)
                for a in range(y0 + off + 2, y1, 8):
                    m.paint(x0, x0 + 1, a, a + 1, z, z + 1, r_); m.paint(x1 - 1, x1, a, a + 1, z, z + 1, r_)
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

    def back_wins(x0, x1, z0, z1, step=14, y=0):
        for z in range(z0, z1, F):
            for a in range(x0 + 6, x1 - 8, step):
                m.paint(a, a + 7, y, y + 1, z + 7, z + 18, 'F')
                m.paint(a + 1, a + 6, y, y + 1, z + 8, z + 17, 'G')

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
    #      나무위키 정면 사진: 지붕 높이는 긴 동(4층)과 같고, 필로티와 유리 상자는 한 층 반 높이다. 벽의 문장·학교 이름은 아래 det.img(사진에서 편 그림).
    WT = TOP - 8                                          # 드론 점구름: 서쪽 동 지붕 +40~41, 긴 동 +46~47(약 6복셀 낮음)
    WH = 108                                              # 높은 지붕(난간·태양광)은 긴 동 서쪽 끝 −40까지, 그 동쪽은 실외기 놓인 낮은 지붕(드론 43초 점 찍기)
    PG = G + 15                                           # 필로티 높이
    DK = '[{]'                                            # 드론 52초·위키 사진: 서쪽 동·잇는 동은 짙은 회갈색 벽돌(긴 동은 붉은 벽돌)
    LW = 10                                               # 서쪽 벽에 붙은 낮은 별동 폭(아래 유리 상자 뒤)
    PSX = (WH - LW) / 130.0                               # 사진 1 펴 놓은 그림(벽 끝 x 140으로 잰 옛 틀) → 모델 가로
    PX = lambda x: LW + (x - LW) * PSX
    brick(LW, WB, 0, LF, WT, DK)
    m.paint(LW, WB, 0, LF, 0, 5, '[')                     # 기단 돌 띠 없음(벽돌 그대로)
    roof(LW, WB, 0, LF, WT, lip=1, rim='w')
    m.carve(WH, WB, 0, LF, WT - 6, WT + 5)
    roof(WH, WB + 1, 0, LF, WT - 6, lip=1, rim='w')
    RH = 10                                               # 지붕 난간(드론 52초: 끝에서 들어간 높은 쇠 난간, 위 가로대 + 촘촘한 살, 약 1.5 m)
    det.rail([(LW + 4.5, LF - 4.5), (WH - 3.5, LF - 4.5), (WH - 3.5, 4.5), (LW + 4.5, 4.5), (LW + 4.5, LF - 4.5)], WT + 1, WT + RH, 'X', post=2.2, r=0.16)
    m.paint(LW, WH, LF - 2, LF, WT, WT + 3, '[')
    det.box(LW-.2,WH+.2,LF-2,LF+.42,WT+2.65,WT+3.1,'F')            # 앞 끝 돌 갓돌
    m.paint(WH, WB, LF - 1, LF, WT - 6, WT - 4, '[')
    # 위층 창 7개: 사용자 사진 1(서쪽 동 정면을 동남쪽 아래에서 찍은 것)을 벽면으로 펴서 잰 값. 펴 놓은 그림의 가로 축척은
    # 높은 벽 동쪽 끝(사진의 벽 끝 = 높은 지붕 끝 WH, 위성으로 약 100·드론 카메라로 108~112)과 서쪽 끝 LW로 맞춘다
    # (옛 판은 벽 끝을 잇는 동 앞 WB로 잡아 가로가 1.33배 늘어 있었다. 벽돌 줄눈 간격(표준 벽돌 한 줄 67 mm)으로 잰 축척도
    # 이쪽과 맞다). 펴 놓은 그림 x → 모델 LW + (x − LW)·PSX. 창 왼쪽 끝 28.4 + 8.56k, 폭 약 3.8,
    # 위·아래 끝은 지붕 끝 ↔ 차양 윗선(PG로 둠) 사이의 0.375·0.67 → 그리는 높이 60~76. 틀은 짙은 색, 가운데 가로 살(높이 절반),
    # 아래 칸 가운데 세로 살, 벽돌 벽에 1복셀 들어가 있다(사진)
    # 폭: 본관 사진 다섯 중 둘째(남쪽 위에서 거의 정면, 2026-12-15)에서 창 폭 = 창 간격의 0.58 → 5(옛 3.8은 좁았다)
    for k in range(7):
        a = round(PX(34.4 + k * 11.35)) - 0.5
        a = int(a)
        z0, z1 = 60, 76
        m.carve(a, a + 5, LF - 1, LF, z0, z1)
        m.paint(a, a + 5, LF - 2, LF - 1, z0, z1, 'F')
        m.paint(a + 1, a + 4, LF - 2, LF - 1, z0 + 1, z1 - 1, '0')
        m.paint(a + 1, a + 4, LF - 2, LF - 1, z0 + 9, z1 - 1, 'j')                # 위 칸은 하늘이 비친다(사진)
        m.paint(a + 1, a + 4, LF - 2, LF - 1, z0 + 8, z0 + 9, 'F')                # 가운데 가로 살
        det.box(a + 2.35, a + 2.65, LF - 1.0, LF - 0.8, z0 + 1, z0 + 8, 'F')       # 아래 칸 가운데 세로 살
    side_wins(LW, 0, LF - 30, PG + 4, PG + 4 + F)
    back_wins(LW, WB, G, WT)
    # 1층 필로티: 앞 12복셀을 파내고 흰 둥근 기둥 2개, 안쪽 벽은 벽돌 기둥 사이 어두운 문·창
    m.carve(34, WB, LF - 12, LF, 0, PG - 2)
    for cx in (52.5, 88.5):                               # 흰 둥근 기둥(지름 약 1 m): 사진 1을 편 그림에서 잰 가운데(드론 52초로 잡은 옛 68.5·112.5는 틀림)
        det.cyl(cx, LF - 1.8, 0, PG - 2, 1.71, 'H', seg=48)
    for a0, a1 in ((42, 60), (76, 104), (118, 136)):
        front(LF - 12, a0, a1, 0, PG - 6, 'F')
        front(LF - 12, a0 + 1, a1 - 1, 1, PG - 7, '0')     # 드론 52초: 필로티 안쪽은 그늘진 짙은 창
        front(LF - 12, a0 + 1, a1 - 1, PG - 13, PG - 7, 'F')
        front(LF - 12, (a0 + a1) // 2, (a0 + a1) // 2 + 1, 0, PG - 7, 'F')
    m.paint(34, WB, LF - 12, LF, PG - 3, PG - 2, 'N')       # 필로티 천장 그늘
    # 학교 문장과 이름 글자(사용자 요청 2026-12-15): 사진 1을 펴 놓은 그림에서 잰 값(가로는 위 창과 같은 PX). 세로 자리는
    # 창 위 끝(76) ↔ 벽돌 위 끝(WT) 사이 비율(펴 놓은 그림 y 350 ↔ 170), 크기는 가로 축척 그대로(둥근 문장이 둥글게).
    # 문장: 가운데 x 55.94·y 258.3, 파란 테 바깥 반지름 4.37 → 흰 테까지 지름 9.7(옛 틀) → 약 7.3(1.6 m), 판 두께는 사진 오른쪽 옆면.
    # 그림 logo-main.png는 같은 사진의 문장을 펴서 둥글게 맞춘 것
    FZ = lambda y: 76 + (350 - y) * (WT - 76) / 180.0
    LGX, LGZ, LGD, LGT = PX(55.94), FZ(258.3), 9.7 * PSX, 0.9 * PSX
    det.sph(LGX, LF, LGZ, LGZ + LGT, LGD / 2, 'W', tilt=90, rz=0)            # 판 몸통(흰 테)
    det.img(LGX, LF + LGT + 0.05, LGZ - LGD / 2 / 0.7, LGZ + LGD / 2 / 0.7, LGD, 90, 'logo-main.png')
    # 문장 오른쪽 이름 글자 세 줄(과학영재학교 / 경기과학고등학교 / Gyeonggi Science High School for the Gifted): 글자 덩이
    # 옛 틀 x 62.6~101.7, 펴 놓은 그림 y 187~335.75. 그림 logo-main-name.png는 글자 앞면만 색으로 갈라 낸 것(한글 크림, 영문
    # 옅은 파랑). 글자 두께 약 9 cm는 사진에 보이는 옆면 폭과 벽 호모그래피로 구한 사진기 자리로 잰 값이라 ±3 cm쯤 틀릴 수 있다
    NMX0, NMX1 = PX(62.625), PX(101.6875)
    NMH = (96.9125 - 78.319) * PSX                        # 그리는 높이(옛 틀 축척 그대로 줄임)
    NMZ = FZ((187 + 335.75) / 2)
    det.img((NMX0 + NMX1) / 2, LF + 0.42, NMZ - NMH / 2, NMZ + NMH / 2, NMX1 - NMX0, 90, 'logo-main-name.png', rect=True, depth=0.42)
    # 높은 벽 동쪽(WH~WB, 낮은 지붕) 정면의 「본관 Ivy Main Hall」 글자판(사용자 사진 26·드론 영상 56초): 사진 26을 영문 줄의
    # 'I'·마지막 'l' 네 끝으로 펴면 벽돌 줄이 가로로 서고, 벽돌(210 mm·한 줄 67 mm) 크기로 615 px = 1 m → 판 1.86 × 0.88 m
    # (8.5 × 4.0복셀). 드론 56초: 판은 바로 아래 흰 띠 위, 둘째 돌출창 아래에 있고 높이는 서쪽 동 창(60~76)으로 재면
    # 그리는 57.2~63(판 크기와 맞다). 가로 자리 x 120은 돌출창 간격으로 어림한 값이라 ±3쯤 틀릴 수 있다. 그림
    # logo-main-hall.png는 같은 사진에서 금색 한글·흰 영문 앞면만 갈라 낸 것
    # 2026-12-15 사용자 사진 q3(정면 오른쪽 아래에서 찍은 것)에 점을 찍어 다시 잼: 판은 필로티 위 흰 차양 띠 바로 위에 붙고
    # (드론 56초로 본 '판 아래 흰 띠'는 차양 띠였다), 가로 가운데는 x 132. 잰 틀: 가로는 차양 띠 줄에서 높은 벽 모서리(WH,
    # 사진 355 px) ↔ 유리 탑 왼쪽 끝(151, 740 px), 세로는 앞 땅(0, 1255 px)·차양 띠 위(41, 925 px)·높은 벽 갓돌 위(96, 665 px)
    # 세 점의 원근 맞춤. 판 자리 128.1~135.8(판 실제 폭 8.5와 맞음)·높이 41.8~48.9
    HMX, HMZ, HMW, HMH = 132.0, 47.2, 8.5, 4.0 / 0.675  # 근접 시점에서 차양에 영문이 가려지지 않게 한 칸 올림
    inset = 4  # 사진 01·26: 높은 동 동쪽 벽이 낮은 동보다 앞으로 나옴
    det.img(HMX, LF - inset + 1.21, HMZ - HMH / 2, HMZ + HMH / 2, HMW, 90, 'logo-main-hall.png', rect=True, depth=0.4)
    # 같은 틀로 잰 낮은 부분(WH~유리 탑) 정면: 위층 내민창 넷(유리 가로 116.5~121·125~130·133.7~138.8·142.5~147.2 → 가운데
    # 118.7부터 8.7 간격, 폭 4.6, 높이는 세 점 맞춤 52~73.5, 차양 띠 ↔ 갓돌 사이 비율 0.29~0.63 → 54~72: ±2쯤 틀릴 수 있다), 밝은 돌 위·아래 판
    # (사진 26), 앞으로 나온 깊이 2는 추정. 차양 띠 아래는 벽돌 기둥 셋(111~113·130~134.5·149.5~151, 기둥 앞면 = 벽 앞면)과
    # 그 사이에 걸린 짙은 갈색 나무판 상자 셋(사진 q3: 앞면 93~111·113~130·133~149.6, 높이 18~30). 상자는 기둥 사이를 채우고
    # 기둥 앞으로 약 1 m 나온다(사진 26 옆면, 추정), 상자 뒤·아래는 들어간 유리 벽(깊이 6 = 약 1.3 m, 사진 26 천장 판 폭으로 어림)
    # 지상 26번의 돌출창 아래·위 끝을 유리면으로 역투영. 세로살은 중앙 대신 양 끝.
    for cx in (117.3,127.3,137.2,146.8):
        det.box(cx-2.32,cx+2.32,LF-inset-.5,LF-inset+2,38,48,'g',real=True)
        det.box(cx-2.76,cx+2.76,LF-inset-.5,LF-inset+2.45,37.08,38,'^',real=True)
        det.box(cx-2.76,cx+2.76,LF-inset-.5,LF-inset+2.45,48,49.04,'^',real=True)
    m.box(WB, 151, CF, LF, 0, WT - 6, DK[0])                                                # 잇는 동 앞면을 탑까지 앞 벽과 같은 줄로(사진: 한 면)
    m.box(WH, 151, LF - 12, LF - 6, 0, PG - 2, DK[0])                                       # 낮은 부분 1층은 6만 들어간다
    m.carve(WB, 151, LF - 6, LF, 0, PG - 2)
    m.box(WB - 1, 151, LF - 12, LF + 1, PG - 4, PG - 1, 'H'); m.paint(WB - 1, 151, LF - 12, LF - 1, PG - 4, PG - 3, 'i')
    for a0, a1 in ((113, 130), (134, 150)):                                                 # 들어간 벽: 아래 출입 유리, 상자 위 띠창
        front(LF - 6, a0, a1, 0, PG - 4, 'F')
        front(LF - 6, a0 + 1, a1 - 1, 1, 17, 'n'); front(LF - 6, a0 + 1, a1 - 1, 31, PG - 5, 'G')
        for a in range(a0 + 4, a1 - 2, 4):
            front(LF - 6, a, a + 1, 1, PG - 5, 'F')
    for a0, a1 in ((111, 113), (130.7, 134.0), (149.5, 151)):                                # 벽돌 기둥(차양 띠 밑까지)
        det.box(a0, a1, LF - 6, LF - inset, 0, PG - 4, '{')
    for a0, a1, b0 in ((95, 110, LF - 12), (114, 128.5, LF - 6), (135.4, 149.5, LF - 6)):     # 나무판 상자(서쪽 것은 높은 동 필로티 안 벽에 붙음): 판자 줄 + 흰 밑판
        lip_y = LF + (3.6 if a0 < WH else .4)
        # 원래 단위를 줄이면 얇은 밑판·판재가 0 두께가 된다. 실척으로 지정하고 이음매는 GLB에서 만든다.
        det.box(a0, a1, b0, lip_y, 12.7, 20.2, '.', real=True)
        det.box(a0, a1, b0, lip_y, 12.5, 12.7, 'H', real=True)
    det.box(WH, WH + 1.35, LF - inset - .1, LF - inset + 1, PG - 1, WT - 3, "'")                       # 높은 벽 동쪽 모서리 구리색 세로 띠(사진 1·q3)
    det.rail([(WH + 2.5, LF - inset - .35), (150.5, LF - inset - .35)], WT - 4, WT + 1, 'H', post=.75, r=.07, mid=False)   # 낮은 지붕 앞 끝 흰 난간(사진 q3·26, 높이는 창 높이로 어림)
    # 필로티 위 흰 차양 띠(사진: 벽돌 벽 바로 아래 흰 띠 + 밝은 천장, 동쪽 끝은 서쪽 동 모서리를 지나 잇는 동 앞까지 이어짐).
    # 띠 두께는 펴 놓은 그림에서 벽 높이의 약 1/16(그리는 3), 앞으로 1복셀 나옴(사진 아래에서 띠 앞면이 벽보다 앞), 잇는 동 앞 길이는 추정
    m.box(34, WX0, LF - 12, LF + 1, PG - 4, PG - 1, 'H')
    m.paint(34, WX0, LF - 12, LF - 1, PG - 4, PG - 3, 'i')
    # 왼쪽 앞 모서리 유리 상자(앞으로 8 나옴, 1층 높이, 옅은 청록 금속 지붕)
    GX1, GY0, GY1, GH = 34, LF - 26, LF + 8, PG - 2      # 드론 52초: 필로티와 같은 높이
    m.box(0, GX1, GY0, GY1, 0, GH, 'n')                   # 드론 52초: 짙은 남색 통유리 + 가는 은색 세로 살, 위에 두꺼운 회색 금속 차양
    for z in range(GH):
        c = 'F' if z < 2 else ('0' if z < 10 else ('n' if z < 24 else 'g'))
        m.paint(0, GX1, GY1 - 1, GY1, z, z + 1, c); m.paint(0, 1, GY0, GY1, z, z + 1, c)
        m.paint(GX1 - 1, GX1, LF, GY1, z, z + 1, c)
    for a in range(0, GX1, 4):                            # 세로 창살(드론 92초: 가는 흰 살)
        m.paint(a, a + 1, GY1 - 1, GY1, 0, GH, 'l')
    for a in range(GY0, GY1, 4):
        m.paint(0, 1, a, a + 1, 0, GH, 'l')
    for zz in (GH - 8,):
        m.paint(0, GX1, GY1 - 1, GY1, zz, zz + 1, 'l'); m.paint(0, 1, GY0, GY1, zz, zz + 1, 'l')
    m.box(0, GX1 + 3, GY0, GY1 + 4, GH, GH + 4, 'H')      # 차양: 흰 처마 띠 + 옅은 청자색 금속 지붕(드론 74·92초)
    for z in range(GH + 4, GH + 9):                       # 낮은 모임지붕(가장자리에서 안쪽으로 오른다)
        k = z - GH - 4
        m.box(k + 1, GX1 + 2 - k, GY0, GY1 + 3 - k, z, z + 1, '1' if k % 2 == 0 else '2')
    # 서쪽 벽을 따라 낮은 별동(드론 74·92초: 흰 벽 + 벽에 기대 서쪽으로 내려가는 옅은 청자색 유리 지붕 띠, 유리 상자 지붕과 이어짐)
    m.box(0, LW, 10, GY0, 0, GH - 4, 'H'); m.paint(0, 1, 10, GY0, 0, 3, 'W')
    for a in range(14, GY0 - 6, 12):
        m.paint(0, 1, a, a + 6, 10, GH - 12, 'F'); m.paint(0, 1, a + 1, a + 5, 11, GH - 13, 'n')
    for x in range(0, LW):
        zt = GH - 4 + int(x * 1.2)
        m.box(x, x + 1, 10, GY0, zt, zt + 2, '1' if (x + 1) % 4 else 'M')
    # 서쪽 끝 세모 벽돌 벽 둘(정면을 보는 판, 서쪽 끝이 가장 높고 오른쪽으로 내려감, 위쪽에 둥근 구멍). 뒤 것이 더 높다
    # (드론 36·41·46초: 뒤 판 구멍이 앞 판 구멍보다 화면에서 약 두 층 높다. 2단 조형 벽)
    # 드론 36·46초: 두께 약 2 m의 큰 벽돌 판, 지붕 위로 약 두 층 솟고(오른쪽 끝 +46, 왼쪽 끝 더 높음) 위쪽에 지름 약 4 m의 깊은 둥근 구멍
    # 높이·자리는 드론 점구름(앞 판 위 끝 약 +55~61, 뒤 판은 앞 판 바로 뒤)
    for (fy, fx0, fx1, lo, hi, hx, hz) in ((LF - 19, LW, 35 + LW, 7, 41, 7, 18), (40, LW + 4, 46 + LW, 44, 58, 22, 32)):
        for x in range(fx0, fx1):
            top = WT + lo + int((hi - lo) * (fx1 - x) / float(fx1 - fx0))
            for z in range(WT, top):
                r = math.hypot(x + 0.5 - (fx0 + hx), (z + 0.5 - (WT + hz)) * 0.7)
                if r < (6 if fy>40 else 9):
                    m.box(x, x + 1, fy + 4, fy + 6, z, z + 1, '{') if r > (5 if fy>40 else 8) else None   # 구멍 속 벽돌 안벽(깊은 구멍)
                    continue
                c = '{' if z % 3 == 0 else (']' if (x + (z // 3 % 2) * 4) % 8 == 0 else '[')
                if r < 10.5:
                    c = '{' if int(math.degrees(math.atan2(z + 0.5 - (WT + hz), x + 0.5 - (fx0 + hx))) // 12) % 2 else ']'   # 구멍 둘레 세운 벽돌 테
                m.box(x, x + 1, fy, fy + 10, z, z + 1, c)
        # 비스듬한 위 끝: 복셀 계단 대신 매끈한 벽돌 비탈 판(사용자 사진 첫째·둘째, 2026-12-15: 판 위 끝은 곧은 비탈)
        run, rise = fx1 - fx0, hi - lo
        cx_, cy_ = (fx0 + fx1) / 2, fy + 5                # rz −90: 상자 가로(x) = 판 두께(남북), 세로(y) = 비탈 길이(동쪽이 아래)
        det.box(cx_ - 5.2, cx_ + 5.2, cy_ - run / 2, cy_ + run / 2, WT + (hi + lo) / 2 - 1.4, WT + (hi + lo) / 2 + 1.4, '[',
                rz=-90, tilt=math.degrees(math.atan2(rise, run)))
    # 지붕 태양광: 드론 35~50초에서 큰 판 하나(모듈 약 4×3)가 건물과 약 33° 비스듬히(정남을 보게) 돌아가 가파르게 기울었다.
    # 판 긴 축은 동쪽으로 갈수록 앞(y+), 낮은 변이 앞 왼쪽을 본다.
    # 크기: 사용자 사진 둘째(남쪽 위)에서 판 긴 변이 지붕 판 폭의 약 31%(옛 48 = 약 50%로 컸다) → 가로 모듈 넷(약 6.6 m)·비탈 셋(약 3 m)
    SCX, SCY, SU, SV = 88.0, 40.0, 15, 7
    ca, sa = math.cos(math.radians(33)), math.sin(math.radians(33))
    TL = math.degrees(math.atan(0.95))                    # 판 기울기(그리는 단위, 높이를 줄이면 약 34°)
    det.box(SCX - SU, SCX + SU, SCY - SV, SCY + SV, WT + 6 + SV * 0.95 - 0.5, WT + 6 + SV * 0.95 + 0.5, 'd', rz=33, tilt=TL)
    for su in (-1, 1):
        for sv in (-1, 1):
            u, v = su * (SU - 3), sv * (SV - 3)
            px, py = SCX + ca * u - sa * v, SCY + sa * u + ca * v
            det.bar((px, py, WT + 1), (px, py, WT + 6 + (SV - v) * 0.95 - 0.6), 0.35, 'N')
    for a in range(58, 108, 10):                          # 드론 36·46초: 높은 지붕 북쪽 끝을 따라 흰 실외기 다섯이 한 줄, 흰 쇠 울타리 안
        m.box(a, a + 8, 7, 13, WT + 1, WT + 9, 'l'); m.paint(a, a + 8, 12, 13, WT + 2, WT + 8, 'M')
        m.paint(a + 2, a + 6, 12, 13, WT + 3, WT + 7, 'N')
    det.rail([(55.5, 5.5), (55.5, 15.5), (109.5, 15.5), (109.5, 5.5)], WT + 1, WT + 12, 'l', post=2.5, r=0.15)
    for k in range(4):                                    # 낮은 지붕 실외기(드론 43초)
        _ac(m, WH + 4 + (k % 2) * 10, 20 + (k // 2) * 26, WT - 5)
    for (cx, cy) in ((52, LF + 5), (84, LF + 5), (96, LF + 6)):   # 필로티 앞 둥근 관목
        for x in range(cx - 6, cx + 7):
            for y in range(cy - 5, cy + 6):
                for z in range(0, 10):
                    if ((x - cx) / 6.0) ** 2 + ((y - cy) / 5.0) ** 2 + ((z - 3) / 6.5) ** 2 <= 1:
                        m.put(x, y, z, 'V' if z > 6 and (x + y) % 3 else ('e' if z < 3 else 'v'))
    # ---- 잇는 동(왼쪽 동과 탑 사이, 조금 들어감)
    brick(WB, WX0, 8, CF, WT - 6, DK)                     # 잇는 동: 서쪽 동 낮은 지붕과 같은 높이(드론 43초)
    roof(WB - 1, WX0, 8, CF, WT - 6)
    for z in (G - 2, G + F - 2, G + 2 * F - 2):
        front(CF, WB, WX0, z, z + 2, 'w')
    # 2026-12-15 사용자: 「본관」 판 아래 두 칸이 모두 같은 유리 칸(나무 상자 + 아래 출입 유리 + 위 띠창)이다. 잇는 동 앞면이
    # 차양 띠 아래까지 내려와 둘째 칸 동쪽 반을 벽돌로 막고 있었다 → 차양 밑은 들어간 유리 벽 줄(LF − 6)까지 파고 첫 칸처럼 유리를 다시 칠한다
    a0, a1 = 134, 150
    m.carve(WB, a1, LF - 6, CF, 0, PG - 4)                                                   # 긴 동 서쪽 끝 두 줄(148~150)도 벽돌 기둥(149.5~)까지 유리
    front(LF - 6, a0, a1, 0, PG - 4, 'F')
    front(LF - 6, a0 + 1, a1 - 1, 1, 17, 'n'); front(LF - 6, a0 + 1, a1 - 1, 31, PG - 5, 'G')
    for a in range(a0 + 4, a1 - 2, 4):
        front(LF - 6, a, a + 1, 1, PG - 5, 'F')
    m.box(WB - 1, 151, LF - 12, LF + 1, PG - 4, PG - 1, 'H'); m.paint(WB - 1, 151, LF - 12, LF - 1, PG - 4, PG - 3, 'i')   # 잇는 동 벽돌이 덮은 차양 띠를 다시

    # ---- 오른쪽 긴 동: 벽돌 3층 + 연회색 판 꼭대기 층, 지붕 처마, 앞면 왼쪽 반은 담쟁이
    # 사용자 사진(본관 사진 다섯, 2026-12-15) 넷째(남서 위에서)·셋째(남서 땅에서): 벽돌 층 창은 거의 네모(폭 = 창 간격의 약 0.5, 높이 = 층의 약 0.5)이고
    # 창마다 흰 머리돌(창보다 조금 넓은 띠)과 흰 창턱이 튀어나온다. 창 사이는 벽돌뿐이고 흰 세로 기둥띠는 꼭대기 층 판에서 조금만 내려온다.
    # 꼭대기 층은 연회색 판 띠에 기둥띠 사이마다 넓은 창 하나(가로 살 4칸, 층 높이의 약 0.55)
    # 벽돌 색: 사진 셋째(남서 땅)에서 서쪽 동과 긴 동 벽돌이 같은 짙은 회갈색(옛 붉은 밤색 'R'은 너무 붉었다). 뒤 별동만 밝은 주황 벽돌(q4)
    brick(WX0, WX1, WY0, RF, TOP, DK)
    # 서쪽 동의 옆면과 낮은 동의 창턱이 만나는 부분. 아래 유리 출입구는 그대로 둔다.
    m.carve(WH,151,LF-inset,LF+1,PG-4,WT+4)
    m.box(WH,151,LF-inset-2,LF-inset,PG-1,WT-4,'[')
    m.box(WH,151,LF-inset-2,LF-inset+1,PG-4,PG-1,'w')
    m.paint(WH,151,LF-inset-2,LF-inset+1,PG-2,PG-1,'[')
    m.paint(34,WH,LF,LF+1,PG-2,PG-1,'[')
    m.box(WH,151,LF-inset-2,LF-inset,WT-4,WT-3,'w')
    m.paint(WH-1,WH,LF-inset,LF,PG-1,WT+3,'[')
    # 필로티 안쪽 벽돌 기둥 및 낮은 벽. 보행 충돌 모델에도 포함.
    for x in (42,57,72,85,103):
        det.box(x,x+2.8,LF-12.1,LF-9,0,29,'[',real=True)
    for a,b in ((35,46),(55,69),(77,85)):
        det.box(a,b,LF-11,LF-5,0,15,'[',real=True)
    # 사진 넷째 확대(창 한 줄 따라 점 찍기, 층 간격 F를 자로): 판 띠 아래 끝은 3층 창 머리돌 위 끝에서 0.49F 위, 판 띠 높이 0.8F(처마 아래까지),
    # 꼭대기 창은 판 아래 끝에서 0.16F 위·높이 0.48F, 벽돌 창 유리 높이 0.5F·머리돌은 유리 위 0.14F, 흰 기둥띠 토막은 판 아래로 0.32F
    front(RF, WX0, WX1, G + 2 * F + 5, TOP, 'l')         # 꼭대기 층 연회색 판 띠
    m.paint(WX0, WX1, WY0, WY0 + 1, G + 2 * F, TOP, 'l')  # 뒷면(q4: 판 아래 끝 = 뒤 별동 지붕 높이)
    ZT = G + 2 * F + 9
    for a in range(WX0 + 32, WX1 - 8, 14):               # 꼭대기 층 넓은 창(기둥띠 사이)
        if a + 14 > WX1 - 2:
            break
        front(RF, a + 3, a + 13, ZT, ZT + 12, 'F'); front(RF, a + 4, a + 12, ZT + 1, ZT + 11, 'g')
        for k in (1, 2, 3):
            front(RF, a + 3 + round(k * 2.5), a + 4 + round(k * 2.5), ZT + 1, ZT + 11, 'F')
        front(RF, a + 4, a + 12, ZT + 6, ZT + 7, 'F')

    def head_sill(a, z, w, h):                           # 흰 머리돌·창턱(진짜 도형, 앞으로 튀어나옴)
        det.box(a - 1.2, a + w + 1.2, RF - 0.3, RF + 1.0, z + h + 0.3, z + h + 2.4, 'H')
        det.box(a - 0.8, a + w + 0.8, RF - 0.3, RF + 1.3, z - 1.6, z - 0.2, 'H')
    for z in (G, G + F):                                 # 2·3층 네모 창
        for a in range(WX0 + 34, WX1 - 10, 14):
            win(RF, a, z + 2, w=8, h=12); head_sill(a, z + 2, 8, 12)
    for a in range(WX0 + 34, WX1 - 10, 14):              # 1층 창
        if 290 <= a <= 318:
            continue
        win(RF, a, 8, w=8, h=13); head_sill(a, 8, 8, 13)
    for a in range(WX0 + 32, WX1 - 8, 14):               # 흰 세로 기둥띠: 꼭대기 층 판 + 그 아래로 조금(사진 넷째)
        front(RF + 1, a, a + 2, G + 2 * F - 3, TOP, 'H')
    # 옛 1층 출입문(ㄷ자 마당 가운데 칸)은 뺐다: 사진 m4로 마당은 갓돌 약 1 m 아래까지 흙이 찬 화단이라 1층 문은 흙에 묻힌다(2026-12-15)
    side_wins(WX1 - 1, WY0, RF, G, TOP - F)
    back_wins(WX0, WX1, 0, TOP - F, y=WY0)
    # 지붕: 앞으로 4복셀 나온 처마
    m.box(WX0 - 2, WX1 + 2, WY0 - 2, RF + 4, TOP, TOP + 3, 'm')
    m.paint(WX0 - 2, WX1 + 2, WY0 - 2, RF + 4, TOP, TOP + 1, 'N'); m.paint(WX0 - 2, WX1 + 2, WY0 - 2, RF + 4, TOP + 2, TOP + 3, 'l')
    m.box(WX0, WX1, WY0 + 2, RF, TOP + 3, TOP + 4, 's')
    for a in range(WX0 + 2, WX1, 4):
        m.paint(a, a + 1, WY0 + 2, RF, TOP + 3, TOP + 4, 'S')
    m.box(WX0 - 2, WX1 + 2, WY0 - 2, WY0 + 1, TOP + 3, TOP + 5, 'l')   # 뒤 끝 테(드론 43초: 붉은 난간벽 없음, 지붕과 같은 연회색)
    for (cx, cy) in ((240, 50), (300, 62), (352, 44)):     # 지붕 위 환기구
        m.box(cx, cx + 8, cy, cy + 6, TOP + 4, TOP + 9, 'M'); m.box(cx - 1, cx + 9, cy - 1, cy + 7, TOP + 9, TOP + 10, 'N')
    # 담쟁이: 앞면 x 200~300, 1~3층, 창은 남기고 1~2복셀 튀어나온 잎 덩어리
    rng = np.random.default_rng(7)
    for x in range(184, 280):
        top = G + 2 * F - 4 - int(10 * abs(math.sin(x / 13.0))) - (x > 256) * (x - 256)
        for z in range(4, max(top, 4)):
            if m.solid[x, RF, z]:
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

    # ---- 동쪽 끝 알약 모양 계단실(위성: 긴 동 북동 모서리에 반쯤 걸침, 드론 23초: 흰 격자 반투명 천창, 벚꽃 영상 165초:
    #      긴 동 동쪽 끝에 지붕보다 조금 높은 청록 유리 커튼월 계단실, 층마다 가로 띠·세로 살)
    PCX, PCY0, PCY1, PR, PH = 421.0, 34.0, 46.0, 14.0, TOP + 6
    for x in range(int(PCX - PR), int(PCX + PR) + 1):
        for y in range(int(PCY0 - PR), int(PCY1 + PR) + 1):
            cy = min(max(y + 0.5, PCY0), PCY1)
            dx, dy = x + 0.5 - PCX, y + 0.5 - cy
            r = math.hypot(dx, dy)
            if r > PR:
                continue
            edge = r > PR - 1.5
            nv = np.array([dx / r, dy / r, 0.0]) if (edge and r > 0) else None
            for z in range(PH):
                c = '6' if z % 6 else '4'
                if z < 4 or (z >= G - 3 and (z - G) % F in (F - 3, F - 2, F - 1, 0)): c = 'm'
                if edge and (int((math.atan2(dy, dx) + math.pi) * PR) + int(abs(y + 0.5 - cy) * 0.0)) % 5 == 0 and z >= 4: c = 'l'
                m.box(x, x + 1, y, y + 1, z, z + 1, c if edge else 'm', n=nv)
            if r > PR - 2.5:
                m.box(x, x + 1, y, y + 1, PH, PH + 3, 'm')          # 둘레 턱
            else:
                m.box(x, x + 1, y, y + 1, PH + 1, PH + 2, 'S' if (x % 5 == 0 or y % 5 == 0) else 's')

    # ---- 유리 원통 탑(진짜 원통): 돌 받침 + 짙은 회청색 유리 + 층마다 연회색 띠 + 은색 세로 살 + 흰 핀 다섯(드론 22·43초).
    #      꼭대기 흰 핀 왕관은 사용자 사진(본관 앞 주차장에서 찍은 것, 4032 세로)에서 점을 찍어 잰 값을 따른다.
    #      땅(탑 밑) y 3115 px ↔ 콘크리트 윗띠 위 끝 2058 px = 그리는 높이 TTOP + 3(111), 1 px = 0.105:
    #      유리 위 끝 2135 → 103, 핀 꺾임 ~1965 → +10, 가장 가까운 핀 위 끝 1773 → +30,
    #      고리 아래 묶음 6줄 2041~1970 → +1.8~+9.2, 위 묶음 6줄 1925~1830 → +14~+24(맨 위 굵음),
    #      맨 오른쪽 핀 옆모습: 꺾임 (905, 2020) → 위 끝 (990, 1887) = 바깥 85 px · 위 133 px → 위 끝이 6복셀 바깥.
    #      유리 바깥 가로 살 4줄 묶음 가운데 3022·2737·2457·2180 px → 10·40·70·98, 묶음 두께 약 4.
    #      사진 35의 5개 끝점과 휘어지는 지점으로 각도와 범위 추정. 가려진 뒤편은 생략.
    GTOP = TTOP - 5                                                      # 유리 위 끝(103)
    CT = TTOP + 3                                                        # 콘크리트 윗띠 위 끝(111)
    det.cyl(TCX, TCY, 0, 5, TR + 0.3, 'W', seg=64)                      # 돌 받침
    det.cyl(TCX, TCY, 5, GTOP, TR - 0.4, '|', seg=64, cap=False)        # 유리(사진: 밝은 청록 회색, 드론의 짙은 색은 먼 거리 탓)
    for k in range(24):                                                  # 세로 살
        a = 2 * math.pi * k / 24
        px, py = TCX + math.cos(a) * (TR - 0.2), TCY + math.sin(a) * (TR - 0.2)
        det.bar((px, py, 5), (px, py, GTOP), .195, 'F')
    det.cyl(TCX, TCY, GTOP, CT, TR + 0.1, 'w', seg=64)                  # 위 끝 콘크리트 띠(사진 77 px)
    det.cyl(TCX, TCY, CT, CT + 0.6, TR - 0.4, 'x', seg=64)              # 윗면 초록 방수

    def arc(r, z, rr, c='H', a0=55, a1=193, n=34):                       # 앞 반원 고리 조각(꺾은 살)
        pts = [(TCX + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, TCY + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            det.bar((ax, ay, z), (bx, by, z), rr, c)
    for zc in (10, 40, 70, 98):                                          # 유리 바깥 가로 살 묶음
        for dz in (-1.5, -0.5, 0.5, 1.5):
            arc(TR + .85, zc + 1.67 * dz, .136, 'l', 8, 189, 44)
    R0, KZ, FZ, OUT = TR + 0.9, CT + 10, CT + 30, 6.0                    # 핀 반지름·꺾임·위 끝·위 끝 바깥 거리
    sc = 0.7
    tr = math.atan2(OUT, (FZ - KZ) * sc)                                 # 실제 기울기(23°)
    for k in range(5):                                                   # 흰 핀 5개, 꺾임점 위쪽은 바깥으로 기욺
        ang = 55 + k * 34.5  # 사진 35의 핀 상단과 꺾임점에 맞춘 방위
        ux, uy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        cx, cy = TCX + ux * R0, TCY + uy * R0
        det.box(cx - .72, cx + .72, cy - .56, cy + .56, 0, KZ, 'w', rz=ang)
        L = math.hypot(OUT, (FZ - KZ) * sc)                              # 기운 조각 실제 길이(복셀)
        mx, my = TCX + ux * (R0 + OUT / 2), TCY + uy * (R0 + OUT / 2)
        td = math.degrees(math.atan(math.tan(tr) / sc))                  # det_json이 실제 기울기로 되돌린다
        det.box(mx - .56, mx + .56, my - .72 * math.cos(tr), my + .72 * math.cos(tr), (KZ + FZ) / 2 - L / 2, (KZ + FZ) / 2 + L / 2, 'w', rz=ang - 90, tilt=td)
    for i in range(6):                                                   # 고리 아래 묶음(곧은 핀 사이)
        arc(R0 - 0.6, CT + 1.8 + i * 1.48, .111, 'w')
    for i in range(6):                                                   # 고리 위 묶음(벌어진 핀을 따라 반지름이 커진다), 맨 위 굵음
        z = CT + 14 + i * 1.98
        arc(R0 - 0.6 + OUT * (z - KZ) / (FZ - KZ), z, .16 if i == 5 else .11, 'w')
    # 탑 1층에는 문이 없다(2026-12-15 사용자: 탑 아래 문을 없애고, 출입은 「본관」 판 아래 두 유리 칸)
    # 탑 윗면: 네모(긴 동 지붕 속, 복셀) + 앞 반원(진짜 원통), 둘레 흰 난간(드론 22~23초·위성)
    x0, x1, y0 = int(TCX - TR), int(TCX + TR) + 1, int(TCY - TR - 8)
    m.box(x0, x1, y0, int(TCY), TOP, TTOP + 3, 'H'); m.paint(x0, x1, y0, int(TCY), TOP + 2, TOP + 3, 'm')
    m.box(x0, x1, y0, int(TCY), TTOP + 3, TTOP + 4, 'x')
    det.rail([(x0 + 0.5, TCY), (x0 + 0.5, y0 + 0.5), (x1 - 0.5, y0 + 0.5), (x1 - 0.5, TCY)], TTOP + 4, TTOP + 7, 'H', post=3, r=0.2, mid=False)
    # 탑 앞 둥근 마당·계단은 땅(campus_terrain FAN_STEPS)이 그린다
    # 오른쪽 동 앞 화단·관목(동쪽 반은 쇠틀 마당이라 비운다)
    for x0 in (216,):
        m.box(x0, x0 + 26, RF + 6, RF + 12, 0, 3, 'o'); m.paint(x0, x0 + 26, RF + 6, RF + 12, 0, 1, 'O')
        for x in range(x0 + 1, x0 + 25):
            for y in range(RF + 7, RF + 11):
                hgt = 4 + ((x * 7 + y * 3) % 5 > 1) + (x // 4) % 2
                for z in range(3, 3 + hgt):
                    m.put(x, y, z, 'V' if z == 2 + hgt and (x + y) % 3 else ('e' if z < 5 else 'v'))
    # 동쪽 동 앞 ㄷ자 마당(드론 영상 23초 확대 + 사용자 사진 넷째, 2026-12-15): 건물과 같은 짙은 벽돌 벽이 지붕 없는 칸 셋을 두르고
    # 벽 위 끝에 흰 갓돌, 칸 안은 흙과 나무(사진: 붉은 단풍·초록 나무). 칸 사이 안 벽에 둥근 아치 구멍 둘(추정), 바깥 아치는 아래 남쪽 벽.
    # 건물 쪽 벽을 따라 초록 반투명 덮개 띠. 벽 높이·아치 자리(벽 길이의 1/3·2/3)는 추정
    PX0, PX1, PY0, PY1, PZ = 250, 371, RF, 133, 18   # 드론 43초 점 찍기: 긴 동 서쪽 끝 +102~+223, 정면 벽에서 51 앞까지
    cells = [PX0 + k * (PX1 - PX0) // 3 for k in range(4)]
    m.carve(PX0, PX1, PY0, PY1, 0, PZ + 2)
    walls = [(PX0, PX1, PY0, PY0 + 3), (PX0, PX1, PY1 - 3, PY1), (PX0, PX0 + 3, PY0, PY1), (PX1 - 3, PX1, PY0, PY1)] + [(c - 1, c + 2, PY0, PY1) for c in cells[1:3]]
    for (a0, a1, b0, b1) in walls:
        brick(a0, a1, b0, b1, PZ, DK)
        m.paint(a0, a1, b0, b1, 0, 5, DK[0])
        det.box(a0 - 0.4, a1 + 0.4, b0 - 0.4, b1 + 0.4, PZ, PZ + 1.2, 'H')                    # 흰 갓돌
    # 2026-12-15 사용자(본관 동쪽 아래에서 찍은 화면에 선을 그림): 마당 벽돌 덩이는 떠 있지 않고 땅까지 내려가며 아치로 뚫려 있다.
    # 마당 남쪽 반(땅 단 y ARY부터)은 앞 광장(−38)보다 한 층 높게 떠 있었다. 사진 m4(남동 위에서, 마당이 크게 보임)에 점을 찍어 봄:
    # 아치는 칸마다 남쪽 벽에 하나(남쪽을 보는 벽 셋에 하나씩, 동쪽 바깥 벽 아래쪽은 아치 없는 민 벽), 폭 = 칸 남쪽 벽의 약 절반(20),
    # 아치 꼭대기는 갓돌에서 벽 높이의 약 1/4 아래(바닥 −26보다 7 위), 아치 안은 어둡다(칸 흙 밑 빈 곳). 칸 흙은 갓돌 아래 약 1 m(사진).
    # 그래서 칸 흙을 SOIL까지 올리고, 남쪽 반은 흙판 밑을 비워 아치로 드나드는 아래 빈 곳(땅 −38)으로 둔다. 바닥 아래 부분(실제 높이 −14~0)은
    # 진짜 도형 벽돌 상자(det real). 아치 반원 가운데는 바닥 3 아래(실제), 자리·크기는 사진 어림이라 ±2쯤 틀릴 수 있다
    SOIL, ARC_TOP, ARY = 13, 11, 106                        # 흙 위 끝·흙판 밑(그리는 z), 땅 단(옛 틀 y: 땅 Z_SLOPES 띠 남쪽 끝 = 세계 665)
    AR2, ASP, DEEP = 10.0, -3.0, -14.0                     # 남쪽 아치 반지름, 반원 가운데 높이(실제, 바닥 기준), 벽 아래 끝(실제, 땅 −38 밑)
    AR, AH = 4.5, 13                                       # 남북 벽 아치 반폭, 아치 꼭대기 높이(그리는 단위)
    for (a0, a1) in [(c - 1, c + 2) for c in cells[1:3]]:   # 안 벽만(옛 동·서 바깥 벽 아치는 남쪽 벽 아치를 잘못 읽은 것: 사진 m4의 동쪽 벽은 민 벽)
        for ac in (PY0 + (PY1 - PY0) / 3, PY0 + 2 * (PY1 - PY0) / 3):
            for y in range(int(ac - AR - 1), int(ac + AR + 1)):
                dy = abs(y + 0.5 - ac)
                if dy > AR:
                    continue
                zt = AH - AR / 0.7 + math.sqrt(AR * AR - dy * dy) / 0.7     # 높이를 0.7배로 줄인 뒤 반원이 되게
                m.carve(a0, a1, y, y + 1, 0, int(round(zt)))
    inner = [(PX0 + 3 if k == 0 else cells[k] + 2, PX1 - 3 if k == 2 else cells[k + 1] - 1) for k in range(3)]
    for k in range(3):                                    # 칸 안: 흙 + 작은 나무 하나씩
        c0, c1 = cells[k] + 2, cells[k + 1] - 1
        m.box(c0, c1, PY0 + 3, PY1 - 3, 0, SOIL, 'O'); m.paint(c0, c1, PY0 + 3, PY1 - 3, SOIL - 1, SOIL, 'o')
        i0, i1 = inner[k]
        m.carve(i0, i1, ARY, PY1 - 3, 0, ARC_TOP)          # 흙판 밑 빈 곳(남쪽 반)
        m.paint(i0, i1, ARY - 1, ARY, 0, ARC_TOP, 'N')     # 빈 곳 뒷벽(어둡게)
        tx, ty = (c0 + c1) // 2 + (k - 1) * 4, (PY0 + PY1) // 2 + (3 if k % 2 else -3)
        lift = SOIL - 2
        m.box(tx, tx + 2, ty, ty + 2, SOIL, 16 + lift, 'k')   # 드론 43초(3월): 잎 없는 나무, 줄기에서 갈라진 가지
        for (bx_, by_) in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1)):
            for t in range(1, 9):
                m.put(tx + bx_ * t, ty + by_ * t, 14 + t + lift, 'k' if t < 5 else 'U')
                if t % 3 == 0:
                    m.put(tx + bx_ * t + by_, ty + by_ * t + bx_, 15 + t + lift, 'U')
        ac = (i0 + i1) / 2.0                               # 남쪽 벽 아치(반원 윗부분은 복셀 벽에서 판다)
        for x in range(int(ac - AR2 - 1), int(ac + AR2 + 1)):
            dx = abs(x + 0.5 - ac)
            if dx > AR2:
                continue
            zt = (ASP + math.sqrt(AR2 * AR2 - dx * dx)) / 0.7
            if zt > 0.5:
                m.carve(x, x + 1, PY1 - 3, PY1, 0, int(round(zt)))
    # 바닥 아래(실제 −14~0): 남쪽 벽(아치 사이 기둥), 동·서·안 벽의 남쪽 반, 빈 곳 뒷벽
    hw = math.sqrt(AR2 * AR2 - ASP * ASP)                  # 바닥 높이에서 아치 반폭(그 아래는 거의 곧은 다리)
    xs = [PX0] + sum([[(a + b) / 2.0 - hw, (a + b) / 2.0 + hw] for a, b in inner], []) + [PX1]
    for x0, x1 in zip(xs[0::2], xs[1::2]):
        det.box(x0, x1, PY1 - 3, PY1, DEEP, 0, DK[0], real=True)
    for a0, a1 in [(PX0, PX0 + 3), (PX1 - 3, PX1)] + [(c - 1, c + 2) for c in cells[1:3]]:
        if a0 in (PX0, PX1 - 3):
            det.box(a0, a1, ARY - 1, PY1 - 3, DEEP, 0, DK[0], real=True)
        else:
            # 사진 020의 안쪽 아치. 측벽 기둥은 남겨 두고 두 칸 사이의 보행 공간을 연다.
            for lo, hi in ((ARY - 1, 110), (126, PY1 - 3)):
                det.box(a0, a1, lo, hi, DEEP, 0, DK[0], real=True)
    det.box(PX0 + 3, PX1 - 3, ARY - 1, ARY, DEEP, 0, 'N', real=True)
    for x in range(PX0 + 3, PX1 - 3):                     # 드론 43초: 건물 쪽 초록 덮개 띠가 세 칸 모두에 걸친다
        for y in range(PY0 + 3, PY0 + 13):
            m.put(x, y, PZ + 1, '=' if (x // 3) % 4 else '+')
    for x in (PX0 + 3, (PX0 + cells[2]) // 2, cells[2] - 2, (cells[2] + PX1) // 2, PX1 - 4):
        m.box(x, x + 1, PY0 + 12, PY0 + 13, PZ - 1, PZ + 1, 'M')

    # ---- 뒤로 MSH 늘린 틀(y + 24)에서: 긴 동 뒤 벽돌 원통 계단실(위성: 중심 x 177·긴 동 뒤 끝에서 약 1.5칸 뒤, 반지름 16,
    #      드론 22초: 윗면 평평한 초록), 원통과 긴 동을 잇는 짧은 동, 긴 동 뒤 벽돌 별동 둘(위성 초록 지붕, 드론 22초: 긴 동보다 한 층 낮음)
    m = _grow_y(m, MSH)
    BY = WY0 + MSH                                        # 긴 동 뒤 끝(늘린 틀)
    BCX, BCY, BR = 177.0, 32.5, 16.0                      # 드론 점구름(COLMAP 21~56초): 위성 자리보다 1칸 앞(남)
    # 드론 22·43·46초: 창 없는 짙은 회갈색 벽돌 원통(진짜 원통), 위에 흰 테와 흰 난간벽, 윗면 초록 방수
    # 사용자 사진 16(앞 잔디에서 북쪽으로)·33(뒤 길에서): 위 끝까지 벽돌이고 얇은 밝은 갓돌만 있다(옛 흰 테 5는 뺌).
    # 좁은 세로 창: 사진 16(운동장 쪽에서 남쪽으로 찍음, 앞에 긴 동 뒷면의 흰 띠)에서 원통 폭 558 px(지름 32)를 자로, 창 세 줄 가운데가
    # 원통 가운데에서 왼쪽 221·164·88 px → 카메라 방향(북, 270°)에서 동쪽으로 52·36·18° → 322·306·288°. 창 폭 약 2, 맨 위 창 위 끝은 원통 위에서 120 px 아래(그리는 약 10).
    # 사진 33: 창은 층마다 한 줄, 창 높이는 줄 간격의 약 절반 → 층 높이 F마다 높이 12. 동쪽 면은 담쟁이에 가려 창이 안 보인다
    det.cyl(BCX, BCY, 0, TOP + 14.4, BR, ']', seg=72, cap=False)
    det.cyl(BCX, BCY, TOP + 14.4, TOP + 15, BR + 0.25, 'W', seg=72, cap=False)      # 갓돌
    det.cyl(BCX, BCY, TOP + 12, TOP + 12.6, BR - 0.6, 'x', seg=72)
    det.cyl(BCX, BCY, TOP + 12.6, TOP + 15, BR - 0.6, ']', seg=72, cap=False)       # 안쪽 난간벽(벽돌)
    for ang in (288, 306, 322):
        a = math.radians(ang)
        wx, wy = BCX + math.cos(a) * (BR + 0.05), BCY + math.sin(a) * (BR + 0.05)
        for zt in (TOP + 5, TOP - 19, TOP - 43, TOP - 67):
            det.box(wx - 1.3, wx + 1.3, wy - 0.25, wy + 0.25, zt - 12, zt, 'F', rz=ang - 90)
            det.box(wx - 0.9, wx + 0.9, wy - 0.3, wy + 0.3, zt - 11, zt - 1, 'g', rz=ang - 90)
    brick(170, 186, int(BCY), BY, TOP, DK)                # 잇는 동(위성의 흰 작은 지붕)
    m.box(169, 187, int(BCY), BY, TOP, TOP + 2, 'l')
    for (x0, x1, y0) in ((257, 290, BY - 28), (327, 400, BY - 35)):
        brick(x0, x1, y0, BY, G + 2 * F, 'äöö')           # 긴 동보다 밝은 주황 벽돌(사진 q4 해질녘·16 그늘에서 비교, 색은 추정)
        roof(x0, x1, y0, BY, G + 2 * F)
        back_wins(x0, x1, 0, G + 2 * F, y=y0)
        for z in range(0, G + 2 * F, F):
            for a in range(y0 + 6, BY - 8, 14):
                for xx in (x0, x1 - 1):
                    m.paint(xx, xx + 1, a, a + 7, z + 7, z + 18, 'F'); m.paint(xx, xx + 1, a + 1, a + 6, z + 8, z + 17, 'G')
    for k in range(5):                                    # 동쪽 별동 지붕 실외기(드론 22초)
        _ac(m, 336 + k * 12, BY - 28, G + 2 * F + 1)
    # 서쪽 별동 뒤 파란 지붕 단층 건물(위성: x 246~301 맨 뒤, 드론 23초: 흰 벽 + 하늘색 박공 지붕)
    m.box(244, 300, 1, 22, 0, G, 'H'); m.paint(244, 300, 1, 22, 0, 3, 'W')
    for a in range(250, 296, 10):
        m.paint(a, a + 5, 21, 22, 8, 20, 'F'); m.paint(a + 1, a + 4, 21, 22, 9, 19, 'g')
    for y in range(0, 23):
        h = int(min(y, 22 - y) * 0.6)
        m.box(242, 302, y, y + 1, G, G + h + 1, 'J' if y % 3 else 'j')
    # 2026-12-14 건축물현황도 배치도(공식, ref-siteplan-campus.png): 건물 13곳 모서리로 겹치면 다른 건물은 2 m 안으로 맞는데
    # 본관 긴 동만 동쪽 끝이 약 31복셀 길다(서쪽 끝은 배치에서 11복셀 서쪽으로 옮긴다). 긴 동 안의 비슷한 세로 줄 MSQ개를 빼 줄인다.
    # 그러면 알약 천창 동(407~435)이 배치도 동쪽 끝 별동 자리(1320~1342 px)에 온다
    m = _squeeze_x(m, WX0 + 4, WX1 - 4, MSQ)
    # 사진 020에서 중앙 화단 위로 하늘이 보인다. 폭 보정 후 중앙 칸 남쪽의 흙판과
    # 옛 모형 나무를 걷어내고, 아래 마당의 나무와 원형 화단은 런타임에 배치한다.
    m.carve(280, 314, 130, 154, 0, 38)
    for x in (277, 314):
        for y in range(134, 150):
            arch = math.sqrt(8**2 - (y + .5 - 142)**2)
            m.carve(x, x + 3, y, y + 1, 0, round(arch / .7))
    # 현관 마당·계단(땅 campus_terrain FAN_STEPS·RECT_STEPS와 같은 자리·높이, 2026-12-15 사용자 "이게 건물 입구냐"): 땅 높이 격자는 2복셀
    # 간격이라 단이 비탈로 뭉개져서, 같은 높이의 돌 판을 진짜 도형으로 덧놓는다(걷기는 땅 높이가 맡는다). 높이는 실제 복셀(바닥 −26 기준).
    # 평면은 위성(서쪽 둥근 끝 가운데 (716, 648) 반지름 25, 동쪽은 Y 673에서 곧게 탑 밑 X 731까지), 단은 사진 q3·13(4단, 깊이 합 7).
    # 줄인 뒤 틀(x = 세계 − 581, y = 세계 − 535.2)
    FCX, FCY = 716.0 - 581.0, 648.0 - 535.2
    FR0, FR1, FN, FDROP = 18.0, 25.0, 4, 28.3 - 26.0
    FA0, FA1 = 90.0, 160.0                       # 둥근 끝: 남(곧은 단과 이어짐) → 서쪽 화분 턱
    SX1 = 731.0 - 581.0                          # 곧은 단 동쪽 끝(탑 밑 옆벽)
    DY = 104.0                                   # 문 벽(LF − 6)
    LX0 = 110.0                                  # 마당 서쪽 끝(화분 턱, 위성 건널목 X 47 바로 동쪽)
    EY = 675.0 - 535.2                           # 계단 동쪽 마당 남쪽 끝(길 쪽 옆벽)
    EX1 = 760.0 - 581.0
    zb = -FDROP - 0.6
    h = dict(real=True)
    m.det.fan(FCX, FCY, zb, 0.06, 0, FR0, FA0, 180, 'w', **h)                                   # 마당(화강석, 사진 q3 밝은 회색)
    m.det.box(LX0, FCX, DY, FCY, zb, 0.06, 'w', **h)
    m.det.box(FCX, SX1, DY, FCY + FR0, zb, 0.06, 'w', **h)
    m.det.box(SX1, EX1-.08, DY, EY-.08, zb, 0.06, 'w', **h)
    for k in range(1, FN + 1):
        zt = -FDROP * k / FN + 0.06
        r0, r1 = FR0 + (FR1 - FR0) * (k - 1) / FN, FR0 + (FR1 - FR0) * k / FN
        m.det.fan(FCX, FCY, zb, zt - 0.12, r0, r1, FA0, FA1, 'W', **h)                          # 단 몸통
        m.det.fan(FCX, FCY, zt - 0.12, zt, r0, r1 - 0.25, FA0, FA1, 'w', **h)                   # 디딤판
        m.det.fan(FCX, FCY, zt - 0.12, zt + 0.02, r1 - 0.25, r1, FA0, FA1, 'h', **h)            # 코(밝은 띠)
        m.det.box(FCX, SX1, FCY + r0, FCY + r1, zb, zt - 0.12, 'W', **h)                       # 곧은 단
        m.det.box(FCX, SX1, FCY + r0, FCY + r1 - 0.25, zt - 0.12, zt, 'w', **h)
        m.det.box(FCX, SX1, FCY + r1 - 0.25, FCY + r1, zt - 0.12, zt + 0.02, 'h', **h)
    m.det.fan(FCX, FCY, zb, 0.3, FR0, FR1, FA1, FA1 + 1.6, 'W', **h)                           # 옆벽(화강석, 마당 + 턱 0.3): 서쪽 끝
    m.det.box(SX1-.08, SX1 + 1.5, FCY + FR0, FCY + FR1 + 0.5, zb, 0.3, 'W', **h)               # 동쪽 끝(탑 밑)
    m.det.box(SX1, EX1, EY - 0.7, EY, -5.0, 0.3, 'W', **h)                                     # 계단 동쪽 마당 길 쪽 옆벽(사진 13)
    m.det.box(EX1 - 0.7, EX1, FCY + 15, EY, -5.0, 0.3, 'W', **h)                               # 그 동쪽 끝(사진 밖, 단순한 벽)
    return m


MSQ = 21


def _squeeze_x(m, x0, x1, n):
    """x0~x1 안에서 이웃과 가장 비슷한 세로 줄 n개를 고르게 빼서 모델을 x로 줄인다(진짜 도형·땅 함수도 옮긴다)"""
    sol, col = m.solid, m.col
    diff = np.array([((sol[x] != sol[x - 1]).sum() + ((col[x] != col[x - 1]).any(-1) & sol[x] & sol[x - 1]).sum()) for x in range(m.X)], float)
    drop = []
    edges = np.linspace(x0, x1, n + 1).astype(int)
    for a, b in zip(edges, edges[1:]):
        xs = list(range(a, b))
        drop.append(min(xs, key=lambda x: (diff[x], abs(x - (a + b) / 2))))
    keep = np.array(sorted(set(range(m.X)) - set(drop)))
    k = Model(len(keep), m.Y, m.Z, PAL)
    k.solid, k.col, k.rnorm = sol[keep].copy(), col[keep].copy(), m.rnorm[keep].copy()
    dr = np.array(sorted(drop), float)

    def f(x):                                             # 옛 x → 새 x(빼낸 줄 하나마다 1씩 당긴다)
        return x - np.clip(np.asarray(x, float)[..., None] - dr, 0, 1).sum(-1)
    old = np.arange(m.X + 1, dtype=float); new = f(old)
    if m.ground is not None:
        g0 = m.ground
        k.ground = lambda wx, wy: g0(np.interp(wx, new, old), wy)
    det = getattr(m, 'det', None)
    if det is not None:
        for it in det.items:
            p = it['p']; t = it['t']
            if t == 'box':
                if abs(p[6]) < 1e-6 or abs(abs(p[6]) - 180) < 1e-6:
                    a, b = f(p[0] - p[3] / 2), f(p[0] + p[3] / 2); p[0], p[3] = (a + b) / 2, b - a
                elif abs(abs(p[6]) - 90) < 1e-6:
                    p[0] = float(f(p[0]))
                else:
                    p[0] = float(f(p[0]))
            elif t == 'bar':
                p[0], p[3] = float(f(p[0])), float(f(p[3]))
            elif t == 'roof':
                p[0], p[1] = float(f(p[0])), float(f(p[1]))
            elif t == 'vault' and abs(p[6]) < 1e-6:
                a, b = f(p[0] - p[4] / 2), f(p[0] + p[4] / 2); p[0], p[4] = (a + b) / 2, b - a
            else:
                p[0] = float(f(p[0]))
        k.det = det
    return k


def _grow_y(m, sh):
    """모델을 뒤(y 0 쪽)로 sh 늘린다. 그린 것은 y + sh로 옮기고, 땅 함수도 옮긴다"""
    n = Model(m.X, m.Y + sh, m.Z, PAL)
    n.solid[:, sh:] = m.solid; n.col[:, sh:] = m.col; n.rnorm[:, sh:] = m.rnorm
    n.ground = m.ground
    if getattr(m, 'det', None) is not None:
        m.det.shift_y(sh); n.det = m.det
    return n

# ---------------------------------------------------------------- 우정2관
# 드론 영상(2021-03-15, 약 25~31초)의 실제 모습 + 위성사진 비율(길이 15.3칸 × 깊이 4.5칸).
# 바닥 248×80, 4층(1층 30 + 위층 24×3 = 102). 주황 벽돌 몸통 x 0~244·y 0~64, 2~4층 앞에 회색 금속 틀 발코니(y 64~70)와 난간,
# 왼쪽 끝 회색 틀 유리 상자, 1층은 초록 틀 유리 띠, 오른쪽 앞 모서리에 반쯤 박힌 검은 돌 원통 탑(중심 224, 58, 반지름 20, 지붕보다 높고 윗면 초록, 오른쪽 앞에 세로 창 줄),
# 초록 방수 평지붕. 마을회관(hall_model)과 같은 건물이 모티브지만 회관은 마을 칸(14×5)에 맞춘 비율·문 배치라 따로 그린다. 색은 회관 팔레트.
DX, DY, DZ = 256, 80, 140     # 2026-12-14 고해상: 위성 D자 탑이 몸통 동쪽 끝(244) 밖 254까지 → 폭 256
DD, DBAL = 64, 70
DG, DF = 30, 24
DTOP = DG + 3 * DF        # 102
DBODY = 244
DTC = (241.0, 64.0, 13.5)      # 경기 영상 정면: 보이는 폭 약 27(228~254.5). 위성 D자: 북쪽 곧은 변 y 55, 남쪽 끝 78
DTTOP = DTOP + 14


def dorm2():
    import hall_model as hm
    m = Model(DX, DY, DZ, hm.PAL)
    det = m.det = Det()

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

    # 몸통: 주황 벽돌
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

    def win(y, a, z, w=13, h=15):                          # 뒤(북쪽) 면 창: 정면 사진이 없어 옛 모양 그대로
        m.paint(a, a + w, y, y + 1, z, z + h, 'F')
        m.paint(a + 1, a + w - 1, y, y + 1, z + 1, z + h - 1, 'G')
        m.paint(a + 1, a + w - 1, y, y + 1, z + 1, z + 5, 'g')
        m.paint(a + w // 2, a + w // 2 + 1, y, y + 1, z + 1, z + h - 1, 'F')
        m.paint(a + 2, a + 4, y, y + 1, z + h - 4, z + h - 2, 'i')

    # ---- 남쪽 정면: 어텍컵 경기 영상 128초(운동장 가운데 위에서 정면으로 찍힘)에서 칸을 센 것. 화면 5.58px = 1복셀(건물 왼쪽 끝 ~ 탑 오른쪽 끝 = 254.5)
    # 발코니 칸은 11칸(칸 폭 17.44, 0번 칸 가운데 x 34.9). 칸마다 흰 틀 두 짝 미닫이 창(폭 10, 발코니 바닥부터 높이 14) 하나.
    # 층마다 한 칸은 발코니 앞면까지 나온 통유리 칸(4층 4번·3층 8번·2층 6번 칸으로 서로 어긋난다). 왼쪽: 4층 0번 칸·2층 0~1번 칸은 밝은 통유리.
    # 회색 틀은 S자: 처마 → 4층 오른쪽 끝에서 내려와 → 4·3층 사이 띠 → 3층 왼쪽 끝에서 내려와 → 3·2층 사이 띠 → 2층 오른쪽 끝에서 내려와 → 2층 바닥 띠
    P, C0 = 17.44, 34.9
    ctr = lambda i: C0 + P * i
    XR0, XR1 = 217, 221                                    # 오른쪽 세로 틀(4층·2층)
    XL0, XL1 = 26, 30                                      # 3층 왼쪽 세로 틀
    SX0, SX1 = 221, 228                                    # 틀과 탑 사이 유리 계단실
    FLOORS = {2: dict(x0=48, x1=XR0, wins=(1, 2, 3, 5, 6, 7, 8, 9, 10), bay=4),
              1: dict(x0=XL1, x1=XR1, wins=(0, 1, 2, 3, 4, 5, 6, 7, 9, 10), bay=8),
              0: dict(x0=64, x1=XR0, wins=(2, 3, 4, 5, 7, 8, 9, 10), bay=6)}
    SL = 4                                                 # 발코니 바닥 띠 두께

    def slab(x0, x1, z):
        m.box(x0, x1, DD, DBAL, z - SL, z, 'm')
        m.paint(x0, x1, DD, DBAL, z - SL, z - SL + 1, 'M'); m.paint(x0, x1, DD, DBAL, z - 1, z, 'l')
    slab(0, XR1, DG); slab(XL0, XR1, DG + DF); slab(25, XR1, DG + 2 * DF)
    # 이름 글자 「우정2관 / Ivan Dorm for Boys」(사용자 사진 p5·p1, 2026-12-15): 왼쪽 유리 상자 바로 오른쪽, 4·3층 사이 회색 띠 위 끝에
    # 붙은 금색 한글 + 흰 영문. 사진 p5에서 3층 창 폭(10) = 145 px로 재면 글자 덩이 x 27.4~40.1, 띠 위 끝에서 아래로 약 6. 그 자리의 띠는
    # 사진에서 더 두꺼워(약 6.4) 글자 뒤만 띠를 아래로 늘린다. 글자 모양은 글꼴(campus_signs.py)
    det.box(XL0, 42, DD, DBAL, DG + 2 * DF - 6.6, DG + 2 * DF - SL, 'm')
    D2W = 12.7
    det.img(33.75, DBAL + 0.3, DG + 2 * DF - 0.3 - D2W * 0.3353 / 0.7, DG + 2 * DF - 0.3, D2W, 90, 'sign-dorm2.png', rect=True, depth=0.3)
    m.box(0, 238, DD, DBAL + 1, DTOP - 4, DTOP, 'm'); m.paint(0, 238, DD, DBAL + 1, DTOP - 4, DTOP - 3, 'M')   # 처마 띠(탑까지)
    m.box(XR0, XR1, DD, DBAL, DG + 2 * DF, DTOP - 4, 'm')        # 4층 오른쪽 세로 틀
    m.box(XR0, XR1, DD, DBAL, DG, DG + DF - SL, 'm')             # 2층 오른쪽 세로 틀
    m.box(XL0, XL1, DD, DBAL, DG + DF, DG + 2 * DF - SL, 'm')    # 3층 왼쪽 세로 틀
    m.box(XR0, XR1, DD - 1, DBAL - 2, DG + DF, DG + 2 * DF - SL, 'R')   # 3층 오른쪽 끝은 벽돌 기둥(틀 없음)

    def round_in(xc, zc, sx, sz, r=3):
        """틀 안쪽 모서리 둥글게: 모서리 (xc, zc)에서 안쪽(sx, sz)으로 r칸, 4분원 밖을 틀 색으로 메운다(발코니 앞면 한 겹)"""
        for i in range(r):
            for j in range(r):
                if (r - i - 0.5) ** 2 + (r - j - 0.5) ** 2 > r * r - 1.0:
                    x = xc + (i if sx > 0 else -i - 1); z = zc + (j if sz > 0 else -j - 1)
                    m.box(x, x + 1, DBAL - 1, DBAL, z, z + 1, 'm')
    round_in(XR0, DG + 2 * DF, -1, 1); round_in(XR0, DTOP - 4, -1, -1)
    round_in(XL1, DG + DF, 1, 1); round_in(XL1, DG + 2 * DF - SL, 1, -1)
    round_in(XR0, DG, -1, 1); round_in(XR0, DG + DF - SL, -1, -1)

    def win2(a, z, w=10, h=14):
        """발코니 창: 흰 틀 두 짝 미닫이, 어두운 유리, 바닥부터"""
        y = DD - 1
        m.paint(a, a + w, y, y + 1, z, z + h, 'H')
        m.paint(a + 1, a + w - 1, y, y + 1, z + 1, z + h - 1, 'q')
        m.paint(a + w // 2, a + w // 2 + 1, y, y + 1, z + 1, z + h - 1, 'H')

    def glass_bay(x0, x1, z, light=False, mull=None):
        """발코니 앞면까지 나온 통유리 칸: 짙은 틀, 세로 3등분, 허리에 밝은 띠"""
        zt = z + DF - SL
        m.box(x0, x1, DD, DBAL, z, zt, 'J' if light else 'j')
        g1, g2 = ('i', 'J') if light else ('G', 'j')
        m.paint(x0, x1, DBAL - 1, DBAL, z, z + 8, g1); m.paint(x0, x1, DBAL - 1, DBAL, z + 10, zt, g2)
        m.paint(x0, x1, DBAL - 1, DBAL, z + 8, z + 10, 'J' if not light else 'i')
        for zz in (z, z + 8, z + 10, zt - 1):
            m.paint(x0, x1, DBAL - 1, DBAL, zz, zz + 1, 'F')
        w = x1 - x0
        for a in (mull if mull is not None else (x0, x0 + w // 3, x0 + (2 * w) // 3, x1 - 1)):
            m.paint(a, a + 1, DBAL - 1, DBAL, z, zt, 'F')
        for xs in (x0, x1 - 1):                              # 옆면 틀
            m.paint(xs, xs + 1, DD, DBAL, z, z + 1, 'F'); m.paint(xs, xs + 1, DD, DBAL, zt - 1, zt, 'F')

    for k, fl in FLOORS.items():
        z = DG + k * DF
        zt = z + DF - SL
        bx0 = int(round(ctr(fl['bay']) - 8.7)); bx1 = bx0 + 17
        glass_bay(bx0, bx1, z)
        for i in fl['wins']:
            win2(max(int(round(ctr(i) - 5)), fl['x0'] + 1), z + 1)
        # 난간(진짜 살, 통유리 칸에서 끊긴다) + 바닥 실외기 + 세대 사이 홈통
        for (ra, rb) in ((fl['x0'], bx0), (bx1, fl['x1'])):
            det.rail([(ra, DBAL - 0.5), (rb, DBAL - 0.5)], z, z + 7.5, 'H', post=1.6, r=0.13, mid=False)
            det.bar((ra, DBAL - 0.5, z + 6.6), (rb, DBAL - 0.5, z + 6.6), 0.13, 'H')
            det.bar((ra, DBAL - 0.5, z + 0.6), (rb, DBAL - 0.5, z + 0.6), 0.13, 'H')
        ws = set(fl['wins'])
        for i in range(10):
            if i in ws and i + 1 in ws:
                gc = ctr(i) + P / 2
                for xa in (gc - 4.2, gc + 0.8):
                    det.box(xa, xa + 3.4, DBAL - 4.2, DBAL - 1.6, z, z + 3.4, 'a')
                    det.cyl(xa + 1.7, DBAL - 1.55, z + 0.5, z + 2.9, 1.1, 'N', seg=12)
                if i % 2 == 1:
                    det.bar((gc, DD + 0.45, z), (gc, DD + 0.45, zt), 0.35, 'h')
    # 왼쪽 밝은 통유리: 4층 0번 칸(25~45) + 회색 기둥, 2층 0~1번 칸(25~61) + 짙은 기둥
    glass_bay(25, 45, DG + 2 * DF, light=True, mull=(25, 32, 44))
    m.box(45, 48, DD, DBAL, DG + 2 * DF, DTOP - 4, 'm')
    glass_bay(25, 61, DG, light=True, mull=(25, 36, 44, 50, 56, 60))
    m.box(61, 64, DD, DBAL, DG, DG + DF - SL, 'N')

    # 왼쪽 끝 짙은 유리 상자(2~4층, x 0~25): ㄷ자 회색 틀(왼쪽 기둥 + 위·아래 보)이 발코니보다 앞으로 나오고 유리는 틀 안쪽(사용자 2026-12-14)
    FR, GB = DBAL + 3, 25
    m.box(0, GB, DD, DBAL, DG - 3, DTOP, 'm')
    m.box(0, 5, DD, FR, DG - 4, DTOP, 'm')                       # 왼쪽 기둥
    m.box(0, GB + 2, DD, FR, DTOP - 6, DTOP, 'm')                # 위 보
    m.box(0, GB + 2, DD, FR, DG - 4, DG + 2, 'm')                # 아래 보
    m.paint(0, GB + 2, DD, FR, DG - 4, DG - 3, 'M'); m.paint(5, GB + 2, DD, FR, DTOP - 6, DTOP - 5, 'M')
    m.carve(5, GB, DD + 3, FR, DG + 2, DTOP - 6)
    gy = DD + 2
    m.paint(5, GB, gy, gy + 1, DG + 2, DTOP - 6, 'q')
    for a in (5, 11, 18, GB - 1):                          # 세로 창살 3칸
        m.paint(a, a + 1, gy, gy + 1, DG + 2, DTOP - 6, 'F')
    for k in (1, 2):                                       # 층 바닥 높이의 밝은 회색 판(사진: 창살 사이 작은 판 둘)
        zf = DG + k * DF
        m.paint(5, GB, gy, gy + 1, zf - 4, zf - 3, 'F'); m.paint(5, GB, gy, gy + 1, zf, zf + 1, 'F')
        m.paint(6, 18, gy, gy + 1, zf - 3, zf, 'M')
    for (dx, dz) in ((0, 0), (1, 0), (0, 1)):                    # 틀 바깥 왼쪽 모서리 둥글게(위·아래)
        m.carve(dx, dx + 1, DD, FR, DG - 4 + dz, DG - 3 + dz)
        m.carve(dx, dx + 1, DD, FR, DTOP - 1 - dz, DTOP - dz)

    # 1층(사진: 가운데는 풋살장 그물·현수막에 가려 일부만 보임): 왼쪽 차양 밑 유리문 넷, 벽돌 벽, 회색 셔터 칸, 오른쪽 절반은 회색 머리띠 아래 어두운 유리 띠,
    # 오른쪽 끝 차양 밑 유리문 + 벽돌
    m.box(0, 64, DD, DD + 9, DG - 8, DG - 4, 'm'); m.paint(0, 64, DD, DD + 9, DG - 8, DG - 7, 'M')          # 왼쪽 차양
    m.paint(29, 46, DD - 1, DD, 0, 20, 'F')
    for a in (30, 34, 38, 42):
        m.paint(a, a + 3, DD - 1, DD, 1, 19, 'q')
    m.box(27, 48, DD, DD + 4, 0, 2, 'w')
    m.paint(83, 95, DD - 1, DD, 2, 18, 'M'); m.paint(83, 95, DD - 1, DD, 17, 18, 'N')                       # 회색 셔터 칸
    m.paint(110, 199, DD - 1, DD, 20, 26, 'M')                                                              # 유리 띠 머리
    m.paint(110, 199, DD - 1, DD, 4, 20, 'q')
    for a in range(110, 200, 9):
        m.paint(a, a + 1, DD - 1, DD, 4, 20, 'F')
    m.paint(110, 199, DD - 1, DD, 12, 13, 'F')
    m.box(200, 243, DD, DD + 12, DG - 8, DG - 4, 'm'); m.paint(200, 243, DD, DD + 12, DG - 8, DG - 7, 'M')  # 오른쪽 차양(탑까지)
    m.paint(206, 216, DD - 1, DD, 0, 20, 'F'); m.paint(207, 211, DD - 1, DD, 1, 19, 'q'); m.paint(212, 215, DD - 1, DD, 1, 19, 'q')
    m.box(204, 220, DD, DD + 6, 0, 2, 'w')
    for a in range(8, DBODY - 14, 20):                     # 뒤(북쪽) 창
        for k in range(3):
            win(0, a, DG + k * DF + 4)
        win(0, a, 9)
    for k in range(3):                                     # 옆·뒤 층 띠
        z = DG + k * DF
        for (x0, x1, y0, y1) in ((0, DBODY, 0, 1), (0, 1, 0, DD), (DBODY - 1, DBODY, 0, DD)):
            m.paint(x0, x1, y0, y1, z - 3, z, 'm'); m.paint(x0, x1, y0, y1, z - 3, z - 2, 'M')

    # 틀과 탑 사이 유리 계단실(사진: 층 바닥마다 흰 띠, 그 사이 통유리 — 위쪽은 밝고 아래는 어둡다)
    m.paint(SX0, SX1 + 2, DD - 1, DD, DG - 4, DTOP - 4, 'q')
    for k in range(3):
        z = DG + k * DF
        m.paint(SX0, SX1 + 2, DD - 1, DD, z - 4, z, 'l')
        m.paint(SX0, SX1 + 2, DD - 1, DD, z + 11, z + DF - 4, 'j'); m.paint(SX0, SX1 + 2, DD - 1, DD, z + 10, z + 11, 'F')

    # 동쪽 끝 검은 돌 탑(경기 영상 128초·드론 29초·위성): 남쪽 반원 + 북쪽 곧은 변의 D자, 정면에서 보이는 폭 약 27(화면 145px), 몸통 지붕보다 반 층 높고
    # 윗면 초록·흰 테두리. 동남쪽 곡면은 격자 유리벽이고 돌과의 경계가 비스듬하다(카메라가 탑에서 남서 약 20° 쪽이라 고쳐 읽으면 아래 57° → 꼭대기 106°, 동 0·남 90)
    cx, cy, R = DTC
    YN, ZT = 55.0, DTTOP - 2
    det.cyl(cx, cy, 0, ZT, R, 'Z', seg=64, a0=0, a1=180)
    det.box(cx - R, cx + R, YN, cy, 0, ZT, 'Z')
    for zz in range(7, int(ZT), 7):                        # 돌 판 줄눈
        det.cyl(cx, cy, zz, zz + 0.3, R + 0.05, 'z', seg=64, cap=False, a0=0, a1=180)
    E0, E1 = 57.0, 106.0
    edge = lambda z: E0 + (E1 - E0) * min(max((z - 5.0) / (ZT - 9.0), 0.0), 1.0)
    for z0 in range(5, int(ZT) - 4, 4):                    # 유리벽(4복셀 띠마다 경계를 옮긴다)
        det.fan(cx, cy, z0, z0 + 4, R - 0.6, R + 0.2, 0, edge(z0 + 2), 'j' if z0 > ZT * 0.45 else 'G')
    for z0 in range(5, int(ZT) - 3, 8):
        det.fan(cx, cy, z0 - 0.2, z0 + 0.2, R + 0.15, R + 0.4, 0, edge(z0), 'm')
    for ang in range(0, int(E1), 13):
        zs = 5.0 if ang <= E0 else 5.0 + (ang - E0) / (E1 - E0) * (ZT - 9.0)
        a = math.radians(ang)
        det.bar((cx + (R + 0.3) * math.cos(a), cy + (R + 0.3) * math.sin(a), zs), (cx + (R + 0.3) * math.cos(a), cy + (R + 0.3) * math.sin(a), ZT - 4), 0.2, 'm')
    det.box(cx + R - 0.2, cx + R + 0.2, YN + 1, cy, 5, ZT - 4, 'G')                                      # 동쪽 곧은 면도 유리
    det.cyl(cx, cy, ZT, ZT + 0.4, R - 1.2, 'x', seg=64, a0=0, a1=180)
    det.box(cx - R + 1.2, cx + R - 1.2, YN + 1.2, cy, ZT, ZT + 0.4, 'x')
    det.fan(cx, cy, ZT, ZT + 2.2, R - 1.2, R + 0.3, 0, 180, 'l')       # 흰 테두리(난간벽)
    det.box(cx - R - 0.3, cx + R + 0.3, YN - 0.3, YN + 1.2, ZT, ZT + 2.2, 'l')
    for xs in (cx - R - 0.3, cx + R - 1.2):
        det.box(xs, xs + 1.5, YN, cy, ZT, ZT + 2.2, 'l')

    # 탑 시계(사용자 사진 10·34: 운동장 쪽에서 찍은 것). 탑 보이는 폭(193 px = 지름 27)을 자로 삼아 점을 찍었다:
    # 시계 가운데는 탑 가운데에서 오른쪽 35 px·14.5 px(사진 10·34) → 카메라 방향에서 21°·9°, 카메라 방향은 오른쪽 유리 띠 폭
    # (18·23 px → 유리 경계 106°에서 36°·40°)으로 160°·156° → 시계 방향 139°·147°(평균 143°, 동 0·남 90).
    # 반지름 38·36 px → 5.3·5.0복셀, 가운데는 탑 위 끝에서 41·38 px 아래 → 실제 5.7·5.3복셀(그리는 약 8).
    # 흰 판 + 검은 눈금 12개 + 검은 바늘(사진 34 낮). 바늘 각도는 시각마다 달라 10시 10분으로 둔다(추정)
    CA, CRR, CZ = math.radians(143), 5.1, DTTOP - 8
    ux, uy = math.cos(CA), math.sin(CA)
    bx, by = cx + ux * (R + 0.55), cy + uy * (R + 0.55)
    det.sph(bx, by, CZ, CZ + 0.35, CRR, 'H', tilt=90, rz=math.degrees(CA) - 90)     # 판: 납작한 둥근 판을 세워 143° 쪽으로
    tx, ty = -uy, ux                                                     # 판 위 가로(오른쪽) 방향
    sc = 0.7
    def on(dr, dz_real, out=0.45):                                       # 판 위 점(가로 dr, 세로 dz 실제 복셀)
        return (bx + ux * out + tx * dr, by + uy * out + ty * dr, CZ + dz_real / sc)
    for k in range(12):
        a = math.radians(k * 30)
        det.bar(on(math.sin(a) * (CRR - 1.4), math.cos(a) * (CRR - 1.4)), on(math.sin(a) * (CRR - 0.4), math.cos(a) * (CRR - 0.4)), 0.32, 'Z')
    for ang, ln, rr in ((-60, 2.6, 0.3), (60, 3.8, 0.22)):              # 시침·분침
        a = math.radians(ang)
        det.bar(on(0, 0, 0.55), on(math.sin(a) * ln, math.cos(a) * ln, 0.55), rr, 'Z')

    # 지붕: 초록 방수 + 낮은 금속 턱, 앞 처마 위 흰 파이프 난간(경기 영상 146초), 실외기
    for x in range(DBODY):
        for y in range(DBAL + 1 if x < 238 else DD):
            if (math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R and y + 0.5 >= cy) or (abs(x + 0.5 - cx) <= R and YN <= y + 0.5 < cy):
                continue
            ymax = (DBAL if x < 238 else DD - 1)
            if x < 2 or x >= DBODY - 2 or y < 2 or y >= ymax - 1:
                m.box(x, x + 1, y, y + 1, DTOP, DTOP + 3, 'm'); m.paint(x, x + 1, y, y + 1, DTOP + 2, DTOP + 3, 'l')
            else:
                c = 'x'
                if (x // 40 + y // 32) % 2 == 0 and (x * 31 + y * 17) % 97 < 9: c = 'X'
                if x % 52 == 26 or y == 34: c = 'Y'
                m.box(x, x + 1, y, y + 1, DTOP, DTOP + 1, c)
    det.rail([(2, DBAL - 0.5), (cx - R - 1, DBAL - 0.5)], DTOP + 3, DTOP + 8, 'H', post=6.0, r=0.15)
    # 동·서 끝 높은 흰 파라펫(드론 29초·위성): 북쪽 변 서쪽 0~45·동쪽 192~244, 동쪽 끝은 남으로 꺾인다. 그 사이 북쪽 변에 금속 파이프 난간
    for (x0, x1, y0, y1) in ((0, 45, 0, 4), (0, 4, 0, 12), (192, DBODY, 0, 4), (DBODY - 4, DBODY, 0, 14)):
        # The parapet projects slightly past the outer face of the roof band.
        det.box(x0-.08 if x0==0 else x0, x1+.08 if x1==DBODY else x1,
                y0-.08, y1, DTOP, DTOP + 10, 'H')
        det.box(x0 - 0.2, x1 + 0.2, y0 - 0.2, y1 + 0.2, DTOP + 10, DTOP + 10.6, 'l')
    det.rail([(45, 1.2), (192, 1.2)], DTOP + 3, DTOP + 8, 'm', post=8.0, r=0.2, mid=False)
    for x0 in (90, 104):
        m.box(x0, x0 + 9, 8, 14, DTOP + 1, DTOP + 6, 'a'); m.paint(x0, x0 + 9, 13, 14, DTOP + 2, DTOP + 5, 'A')
    return m


# ---------------------------------------------------------------- 과학영재연구센터
# 바닥 모양은 위성사진(운동장 축에 맞춰 돌린 것, 12칸 × 18칸)에서 그대로 옮겼다: 서쪽 긴 동(x 0~82, y 78~288) + 북쪽 머리(비스듬한 다각형, 돔·갈색 덱)
# + 동쪽 낮은 날개(x 131~172, y 82~202) + 그 사이 안마당과 유리 아트리움. 벽은 항공 사진(ref-aerial, 남동쪽에서 봄: 긴 동 남쪽 끝·안마당 쪽·날개)과
# 드론 영상 8~20초(북동쪽에서 봄: 머리 북동 면·덱)를 따른다. 긴 동의 서쪽 면은 어느 자료에도 안 나와 남쪽 끝의 줄무늬 유리를 이어 그렸다.
RX, RY, RZ = 192, 320, 245
RTOP = G + 6 * F          # 174, 지상 7층(나무위키)
RDECK = RTOP - F          # 북동 갈색 덱(난간벽 안으로 한 층 내려앉음)
RWING = RTOP - 3 * F      # 동쪽 날개
# 위성 겹침(campus_match.py top): 북서 모서리가 크게 깎이고(서쪽 벽 y 72 → (36, 19)) 북쪽 변은 완만하게 북동 꼭짓점으로 오른다. 갈색 덱은 서쪽 변이 비스듬하다
# 2026-12-14 배치도(ref-siteplan-src.png) + 위성 4배 확대: 긴 동 폭은 약 16 m(BARW), 긴 동 동쪽 벽은 북쪽에서 비스듬히 벌어져
# 북동 덱 모서리 (112,51)에 닿는다. 안마당(감성마당)은 그 동쪽이고 북쪽 끝이 뾰족하다. 7층 덩이 남쪽 끝은 y 270
BARW, BARY1 = 76, 270
RHEAD = [(0, 82), (0, 72), (36, 19), (141, 0), (188, 29), (170, 86), (131, 86), (131, 73), (112, 51), (BARW, 98), (BARW, 82)]
RB1 = 30                  # 지하 1층 높이: 남쪽 광장(EL 72.1)에서는 지하 1층이 드러나고, 1층 바닥(EL 76.7)이 동쪽 광장 높이다(배치도 땅 높이)
RCOURT = 15               # 안마당 바닥(EL 79.0) = 1층 바닥 + 2.3 m
RPOD = [(BARW, 238), (171, 272), (118, 300), (BARW, 300)]    # 남동 기단 세모(위성: 갈색 마루 덱, 항공 사진: 아래는 유리벽)
RDECKP = [(111, 50), (141, 0), (188, 29), (170, 86), (111, 86)]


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
    bar = (xs < BARW) & (ys >= 78) & (ys < BARY1)
    wing = (xs >= 131) & (xs < 172) & (ys >= 82) & (ys < 202)
    # 2026-12-14 층별 안내도(ref-src-floors.png) + 드론 19초 + 나무위키 안마당 사진: 긴 동과 날개 사이는 유리 덩이가 아니라
    # 1층 바닥까지 뚫린 안마당이다(둘레가 파란 유리벽이라 위성에서 짙은 유리 띠로 보였다). 4·5층만 남쪽에서 비스듬한 복도로 이어진다
    court = (xs >= BARW) & (xs < 131) & (ys >= 51) & (ys < 202) & ~head
    # 7층 남동 모서리는 쉼터 테라스(안내도 728 노을쉼터, 드론 19초 갈색 바닥): 세모로 잘려 7층 바닥 높이(크기는 드론 눈대중)
    sdeck = bar & ((xs - 55) / 21.0 + (ys - 226) / 44.0 > 1)      # 배치도: 모서리 (76,226) → (55,270)
    top = np.zeros((RX, RY), int)
    # 안마당 바닥(EL 79.0)은 북쪽 끝에서 계단으로 필로티 땅(EL 80.9쯤, 2층 높이)까지 오른다(배치도 계단 띠 + 나무위키 안마당 사진)
    ct_ = ys - (60 + (xs - 91) * 25 / 39.0)
    cz = RCOURT + 2 * (6 - np.clip(np.floor(ct_ / 14.0 * 6) + 1, 0, 6))
    top[court] = np.where(ct_ < 0, RCOURT + 12, cz)[court].astype(int); top[wing] = RWING
    # 날개 지붕은 북쪽 덱 높이에서 남쪽 끝 4층 높이까지 한 판으로 기운 경사 지붕이다(항공 사진: 연회색 비탈, 남쪽 면은 기단 + 유리 띠 셋.
    # 2026-12-14 사용자 "계단식이 아니라 경사로 느낌" → 옛 계단 세 단을 경사로)
    # 2026-12-14 사용자 "경사로가 U턴을 한 번" + 드론 18·21초: 날개 지붕 가운데에 남북으로 흰 칸막이 벽이 있고 남쪽 끝에서 끊긴다
    # → 동쪽 길(덱 옆)은 덱 높이에서 남쪽으로 내려가고, 남쪽 끝 평평한 곳에서 돌아 서쪽 길(안마당 쪽)이 북쪽으로 한 층 더 내려간다(방향은 추정)
    WY0, WY1, WU = 82, 202, 188          # 날개 북·남 끝, U턴 평지 시작
    WXM = 151                            # 칸막이 서쪽 끝(벽 두께 2)
    yw = np.clip((ys - WY0) / float(WU - WY0), 0, 1)
    WD = F / 2                           # 길 하나가 내려가는 높이(드론 18초: 칸막이가 낮아 두 길 높이 차가 크지 않다, 추정)
    laneB = RDECK - yw * WD              # 동쪽 길: 북 RDECK → 남 RDECK − WD
    laneA = RDECK - 2 * WD + yw * WD     # 서쪽 길: 남 RDECK − WD → 북 RDECK − 2WD
    top[wing] = np.round(np.where(xs[wing] >= WXM + 1, laneB[wing], laneA[wing])).astype(int)
    top[head | bar] = RTOP
    top[deck | sdeck] = RDECK          # 덱은 둘레 벽 없이 7층 바닥 높이(드론 11·19초: 낮은 난간벽만 있고 바로 아래가 줄무늬 유리)
    reg = np.zeros((RX, RY), 'U1'); reg[:] = ' '
    reg[court] = 'c'; reg[wing] = 'w'; reg[head] = 'h'; reg[bar] = 'b'
    # 동쪽 면 무늬(나무위키 외관 사진 + 드론 9~13·19초, 높이·자리는 사진 눈대중): 북동 덩이는 필로티 위 흰 벽, 그 위 줄무늬 유리.
    # 흰 벽은 남쪽으로 화살촉처럼 뾰족해지고(끝 y≈135), 줄무늬 띠는 남쪽으로 갈수록 얇아진다. 날개 남쪽은 3~5층 유리 + 층마다 밝은 판 띠
    ZPG = RCOURT + 12                    # 필로티 땅(배치도 EL 80.9쯤: 1층 바닥보다 4.2 m 위, 지형이 채운다)
    ZP, ZWT = G + F + 7, G + 3 * F + 14  # 필로티 위 끝(땅에서 1.4층, 나무위키 외관 사진), 흰 벽 위 끝
    YT, YK, YC = 135.0, 110.0, 104.0     # 화살촉 끝, 윗변이 꺾이는 곳, 흰 계단실 벽 남쪽 끝

    def east(y, z):
        zu = ZWT if y <= YK else ZWT - (ZWT - (G + 2 * F)) * (y - YK) / (YT - YK)       # 흰 벽 윗변
        zl = (0 if y >= 56 else ZP) if y < YC else G + (2 * F) * (y - YC) / (YT - YC)   # 흰 벽 아랫변
        if y < YT and zl <= z < zu:
            return 'H'
        zb = ZWT if y <= YK else ZWT + (G + 4 * F - ZWT) * (y - YK) / (202.0 - YK)       # 줄무늬 띠 아랫변
        if z >= zb:                                      # 날개 쪽 흰 줄은 부채꼴로 벌어져서 진짜 살로 따로 붙인다
            return 'H' if y < 86 and (z - ZWT) % 6 == 5 else 'B'
        return None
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
        if r == 'c': return 'W'
        if face == 'e' and r in ('w', 'h') and x >= 168:
            c = east(y + 0.5, z)
            if c: return c
        if z < G:                                         # 기단 층: 짙은 유리, 위에 흰 띠
            if z >= G - 3: return 'H'
            return 'n' if u % 8 == 0 or z < 2 else 'b'
        zz = (z - G) % F
        if r == 'w':                                      # 날개 3~5층: 파란 유리, 동·남쪽 면은 층마다 밝은 판 띠(드론 13초)
            if z >= G + 4 * F:
                return 'H' if (z - G - 4 * F) % 5 == 4 else 'B'
            if zz < 2: return 'b'
            if face in ('e', 's') and 9 <= zz < 20:
                return 'N' if u % 5 == 0 or zz in (9, 14) else 'l'
            return 'b' if u % 6 == 0 else 'B'
        if z >= RTOP - F + 2:                             # 긴 동·머리 꼭대기 층: 흰 띠에 작은 창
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
        if ne and z < ZP:                                  # 북동 머리 아래: 필로티(나무위키 사진, 뒤에서 진짜로 파낸다)
            return 'b'
        if ne and z < ZWT:
            if 9 <= zz < 15 and (u // 4) % 7 == 2 and G + F <= z < G + 3 * F: return 'g'
            return 'H'
        if ne and z < RDECK + 8:                           # 흰 벽 위: 파란 유리에 흰 가로줄(6층 합동강의실)
            return 'H' if (z - ZWT) % 6 == 5 else 'B'
        return stripes(u, z, zz)

    for x in range(RX):
        for y in range(RY):
            t = int(top[x, y])
            if not t:
                continue
            for face, (dx, dy) in (('e', (1, 0)), ('w', (-1, 0)), ('s', (0, 1)), ('n', (0, -1))):
                ax, ay = x + dx, y + dy
                o = int(top[ax, ay]) if 0 <= ax < RX and 0 <= ay < RY else 0
                dk = 0 <= ax < RX and 0 <= ay < RY and deck[ax, ay]
                for z in range(o, t):
                    c = style(x, y, z, face)
                    if dk and z >= RDECK:                 # 덱에 면한 7층 벽: 짙은 통유리(드론 11초, 테라스쉼터 앞)
                        c = 'H' if z >= RTOP - 3 else ('F' if (x if face in ('s', 'n') else y) % 7 == 0 else 'n')
                    m.paint(x, x + 1, y, y + 1, z, z + 1, c)
    # 지붕
    p = np.pad(top, 1)
    edge = (top > 0) & ((p[:-2, 1:-1] < top) | (p[2:, 1:-1] < top) | (p[1:-1, :-2] < top) | (p[1:-1, 2:] < top))
    wp = np.pad(wing, 1)                                  # 경사 날개 안에서 남쪽으로 한 칸씩 낮아지는 것은 테두리가 아니다
    edge &= ~(wing & (wp[:-2, 1:-1] | ~(p[:-2, 1:-1] < top)) & (wp[2:, 1:-1] | ~(p[2:, 1:-1] < top))
              & (wp[1:-1, :-2] | ~(p[1:-1, :-2] < top)) & (wp[1:-1, 2:] | ~(p[1:-1, 2:] < top)))
    e2 = np.pad(edge, 1); rim = edge | e2[:-2, 1:-1] | e2[2:, 1:-1] | e2[1:-1, :-2] | e2[1:-1, 2:]
    for x in range(RX):
        for y in range(RY):
            t = int(top[x, y]); r = reg[x, y]
            if not t:
                continue
            if r == 'c':                                  # 안마당 바닥: 밝은 돌 포장(나무위키 안마당 사진)
                m.box(x, x + 1, y, y + 1, t, t + 1, 'W' if x % 12 == 0 or y % 12 == 0 else 'w')
            elif (deck[x, y] or sdeck[x, y]) and not edge[x, y]:   # 덱: 갈색 마루
                m.box(x, x + 1, y, y + 1, RDECK - 1, RDECK, 'U' if (x + y) % 4 else 'u')
            elif deck[x, y] or sdeck[x, y]:               # 덱 바깥 끝: 낮은 흰 난간벽(약 1.1 m)
                m.box(x, x + 1, y, y + 1, t, t + 7, 'H'); m.paint(x, x + 1, y, y + 1, t + 6, t + 7, 'h')
            elif rim[x, y]:
                m.box(x, x + 1, y, y + 1, t, t + 3, 'H'); m.paint(x, x + 1, y, y + 1, t + 2, t + 3, 'h')
            elif r == 'w':
                m.box(x, x + 1, y, y + 1, t, t + 1, '?')   # 드론 18·21초: 날개 지붕은 연회색 경사로(파란 천창 없음)
            else:
                m.box(x, x + 1, y, y + 1, t, t + 1, 'x' if (x * 7 + y * 13) % 41 else 'X')
    # 고해상 세부(2026-12-14 본관 방식): 태양광·둥근 천창·돔·접시 안테나·경사 지붕 판은 진짜 도형
    det = m.det = getattr(m, 'det', None) or Det()
    # 북동 덩이 아래 필로티: 4~6층만 동쪽으로 내밀고(안내도: 1~3층은 좁다) 그 아래는 검붉은 둥근 기둥(나무위키 외관·안마당 사진)
    pil = deck & (xs >= 146)
    for x in range(RX):
        for y in range(RY):
            if pil[x, y]:
                m.carve(x, x + 1, y, y + 1, 0, ZP)
            elif deck[x, y] and x >= 143:
                m.paint(x, x + 1, y, y + 1, 0, ZP, 'b')
    # 사진 03: 안마당 계단 위에서 흰 연결동 아래로 통과한다. 기존 평면의 사선 양 끝
    # (112,51)~(131,73)을 필로티까지 연장. 통로 안쪽 폭과 기둥 위치는 사진 기준 근사.
    along = ((xs - 112) * 19 + (ys - 51) * 22) / (19**2 + 22**2)
    passage = head & (xs < 146) & (along >= 0) & (along <= 1)
    m.solid[passage, ZPG + 1:ZP] = False
    m.col[passage, ZPG] = m.C['w']
    m.col[passage, ZP] = m.C['H']
    for cx, cy in ((112, 51), (131, 73), (130, 37), (144, 58)):
        det.cyl(cx, cy, ZPG - 3, ZP, 1.55, 'r', seg=20, mat=0)
    for cx in (152, 167, 182):
        for cy in (8, 26, 44, 62, 80):
            if pil[cx - 3, cy] and deck[min(cx + 4, RX - 1), cy] and deck[cx, max(cy - 4, 0)] and deck[cx, cy + 4]:
                det.cyl(cx, cy, ZPG - 3, ZP, 2.6, 'r', seg=20, mat=0)
    # 날개 2층은 트인 층(나무위키 안마당 사진: 2층 높이 필로티에서 안마당을 내려다본다, 드론 13초: 검붉은 기둥 + 동쪽 끝 난간 길)
    OY0 = int(YC)
    m.carve(131, 172, OY0, WY1, G, G + F)
    m.paint(131, 172, OY0, WY1, G - 1, G, 'm')
    m.paint(131, 172, OY0 - 1, OY0, G, G + F, 'H')
    for cx in (136, 167):
        for cy in range(OY0 + 8, WY1, 18):
            det.cyl(cx, cy, G, G + F, 2.2, 'r', seg=20, mat=0)
    # 배치도: 날개 동쪽 땅은 EL 80.3으로 이 트인 층 바닥과 거의 같다 → 동쪽은 땅에서 바로 들어오고(옛 바깥 계단 삭제) 난간은 안마당 쪽만
    det.rail([(171.4, WY1 - 0.6), (131.6, WY1 - 0.6), (131.6, OY0)], G, G + 7, 'l', post=3.0, r=0.16)
    # 연결 동(위성 4배 확대: 긴 동 y 178~208 ↔ 날개 y 162~188을 잇는 짙은 유리 지붕, 폭 약 26. 안내도: 4·5층이 날개까지 고리,
    # 나무위키: "3층의 연결통로는 창문이 없고 바람을 쐴 수 있다" → 3층은 난간만 있는 트인 통로, 4·5층은 유리, 아래는 트임(추정))
    bx0, by0, bx1, by1 = float(BARW), 193.0, 131.0, 175.0
    bl = math.hypot(bx1 - bx0, by1 - by0); brz = math.degrees(math.atan2(by1 - by0, bx1 - bx0))
    bcx, bcy = (bx0 + bx1) / 2, (by0 + by1) / 2
    BW = 12.0
    det.box(bcx - bl / 2, bcx + bl / 2, bcy - BW, bcy + BW, G + 2 * F, G + 4 * F, 'B', rz=brz)
    for z in (G + F, G + 2 * F, G + 3 * F, G + 4 * F):
        det.box(bcx - bl / 2, bcx + bl / 2, bcy - BW - 0.7, bcy + BW + 0.7, z - 2, z + 2, 'H', rz=brz)
    det.box(bcx - bl / 2, bcx + bl / 2, bcy - BW + 1.5, bcy + BW - 1.5, G + 4 * F + 2, G + 4 * F + 3, 'n', rz=brz)   # 짙은 유리 지붕
    ux, uy = (bx1 - bx0) / bl, (by1 - by0) / bl             # 복도 축, 옆 방향은 (-uy, ux)
    for sgn in (-1, 1):
        det.box(bcx - bl / 2, bcx + bl / 2, bcy - 0.6, bcy + 0.6, G + 4 * F + 2, G + 4 * F + 5, 'H', rz=brz)
        det.items[-1]['p'][0], det.items[-1]['p'][1] = bcx - uy * sgn * (BW + 0.1), bcy + ux * sgn * (BW + 0.1)
        ex0, ey0 = bx0 - uy * sgn * BW, by0 + ux * sgn * BW  # 3층 트인 통로 난간
        det.rail([(ex0, ey0), (ex0 + ux * bl, ey0 + uy * bl)], G + F + 2, G + F + 9, 'l', post=3.0, r=0.16)
        for k in (1, 3):                                    # 통로를 받치는 흰 기둥(안마당 바닥까지)
            det.cyl(bx0 + ux * bl * k / 4 - uy * sgn * (BW - 2), by0 + uy * bl * k / 4 + ux * sgn * (BW - 2), RCOURT, G + F - 2, 1.6, 'H', seg=16)
    for k in range(1, 8):
        det.box(-0.4, 0.4, -BW - 0.4, BW + 0.4, G + 2 * F + 2, G + 4 * F - 2, 'b', rz=brz)
        det.items[-1]['p'][0], det.items[-1]['p'][1] = bx0 + (bx1 - bx0) * k / 8.0, by0 + (by1 - by0) * k / 8.0
    # 날개 동쪽 면 줄무늬 띠의 흰 가로줄: 북쪽(덱 옆)에서 넓고 남쪽 끝으로 모인다(드론 13초)
    for k in range(6):
        det.bar((172.3, 86, ZWT + 6 * k + 5.5), (172.3, WY1, G + 4 * F + (k + 0.8) * (WD + 3) / 6.0), 0.45, 'H')
    # 7층 남동 쉼터의 비스듬한 벽(복셀 층계를 덮는 매끈한 흰 벽 + 창)
    sl = math.hypot(21, 44); srz = math.degrees(math.atan2(44, -21))
    for (a0, a1, z0, z1, c, off) in ((-sl / 2, sl / 2, RDECK, RTOP + 3, 'H', 0.9), (-14, -4, RDECK + 9, RDECK + 17, 'n', 1.3), (6, 16, RDECK + 9, RDECK + 17, 'n', 1.3)):
        det.box(a0, a1, -0.8, 0.8, z0, z1, c, rz=srz)
        t = (a0 + a1) / 2 / sl
        det.items[-1]['p'][0] = 65.5 - 21 * t + off * 44 / sl; det.items[-1]['p'][1] = 248 + 44 * t + off * 21 / sl
    # 안마당 쪽 비스듬한 벽(긴 동 북동 모서리 (112,51) → (BARW,98))도 매끈한 파란 유리 판 + 층마다 흰 띠로 덮는다
    wl = math.hypot(112 - BARW, 98 - 51); wrz = math.degrees(math.atan2(98 - 51, BARW - 112))
    wcx, wcy = (112 + BARW) / 2.0, (51 + 98) / 2.0
    wnx, wny = (98 - 51) / wl, (112 - BARW) / wl            # 안마당 쪽(남동) 바깥 방향

    def _wallbox(z0, z1, c, off, a0=-wl / 2, a1=wl / 2):
        det.box(a0, a1, -0.6, 0.6, z0, z1, c, rz=wrz)
        t = (a0 + a1) / 2 / wl
        det.items[-1]['p'][0] = wcx + (BARW - 112) * t + off * wnx; det.items[-1]['p'][1] = wcy + (98 - 51) * t + off * wny
    _wallbox(RCOURT, RTOP - F + 2, 'B', 0.6)
    _wallbox(RTOP - F + 2, RTOP + 3, 'H', 0.6)
    for z in range(G, RTOP - F, F):
        _wallbox(z - 1.5, z + 1.5, 'H', 0.9)
    for k in range(1, 6):
        _wallbox(RCOURT, RTOP - F + 2, 'b', 0.9, -wl / 2 + wl * k / 6.0 - 0.4, -wl / 2 + wl * k / 6.0 + 0.4)
    # 날개 경사로 판(복셀 층계를 덮는 매끈한 판): 동쪽 길·서쪽 길·남쪽 U턴 평지, 가운데 흰 칸막이
    tl = math.degrees(math.atan(WD / float(WU - WY0)))
    det.box(WXM + 2, 170, WY0 + 1, WU, RDECK - WD / 2 + 1.2, RDECK - WD / 2 + 2.0, '?', tilt=tl)
    det.box(133, WXM, WY0 + 1, WU, RDECK - 1.5 * WD + 1.2, RDECK - 1.5 * WD + 2.0, '?', tilt=-tl)
    det.box(133, 170, WU, WY1 - 2, RDECK - WD + 1.2, RDECK - WD + 2.0, '?')
    for k in range(12):                                   # 칸막이: 낮은 길 바닥부터 높은 길 위 3까지, 조각마다 높이를 따라 올린다
        a0 = WY0 + 1 + k * (WU - WY0 - 1) / 12.0; a1 = a0 + (WU - WY0 - 1) / 12.0
        t0 = (((a0 + a1) / 2) - WY0) / float(WU - WY0)
        lo, hi = RDECK - 2 * WD + t0 * WD + 1, RDECK - t0 * WD + 1
        det.box(WXM, WXM + 2, a0, a1, min(lo, hi), max(lo, hi) + 3, 'H')
    # 태양광(긴 동 서쪽 가장자리 따라 긴 줄, 위성: 긴 동 폭의 약 40%). 드론 18·21초: 서쪽이 높고 안마당 쪽으로 낮게 기운 판이
    # 남북으로 이어진다(모듈 격자). 그리는 단위 기울기 21° = 실제 약 15°
    TLR = 21.0
    rise = 32 * math.tan(math.radians(TLR))
    for y0 in range(84, 262, 18):
        y1 = min(y0 + 17, 262)
        zc = RTOP + 3 + rise / 2
        det.box(y0, y1, -37, -5, zc - 0.4, zc + 0.4, 'd', rz=-90, tilt=TLR)     # rz −90: 판의 x = 북쪽, y = 동쪽
        it = det.items[-1]; it['p'][0], it['p'][1] = 21.0, (y0 + y1) / 2         # 가운데를 실제 자리로
        for (px, ph) in ((8, rise), (34, 0.0)):
            for py in (y0 + 2, y1 - 2):
                det.bar((px, py, RTOP + 1), (px, py, RTOP + 2.6 + ph * (37 - px) / 32.0), 0.35, 'N')
    # 둥근 은색 천창(태양광 동쪽, 드론 18·21초: 반투명 회색 반원통, 축은 남북)
    det.vault(56, 160, RTOP + 1, RTOP + 9, 62, 16, 'l', rz=90, mat=3)
    det.box(39, 73, 128, 192, RTOP + 0.5, RTOP + 1.2, 'M')
    # 실외기 무리(드론 18초: 태양광 북쪽 끝과 돔 사이)
    for k in range(6):
        _ac(m, 28 + (k % 3) * 9, 68 + (k // 3) * 7, RTOP)
    # 은색 천체 관측 돔(흰 원통 받침, 가운데 여닫이 틈)
    DCX, DCY, DR = 55.0, 50.0, 16.0                       # 위성: 지름 약 32복셀, 드론 14초: 반짝이는 은색
    det.cyl(DCX, DCY, RTOP + 1, RTOP + 6, DR + 0.6, 'H', seg=64)
    det.sph(DCX, DCY, RTOP + 6, RTOP + 6 + DR, DR, 'l', gap_az=200, gap=9, mat=4)
    det.sph(DCX, DCY, RTOP + 6, RTOP + 6 + DR - 0.6, DR - 0.6, 'F')
    # 접시 안테나 둘(드론 15·18·21초: 머리 지붕 동쪽 가장자리와 안마당 쪽 모서리)
    for (ax, ay, az) in ((168, 52, 20), (90, 62, 250)):
        det.bar((ax, ay, RTOP + 1), (ax, ay, RTOP + 9), 0.4, 'M')
        det.sph(ax, ay, RTOP + 7, RTOP + 8.2, 4.2, 'h', tilt=55, rz=az, mat=4)
    # ---- 지하 1층과 남쪽 기단(2026-12-14 배치도 땅 높이 + 항공 사진 ref-aerial.png). 여기까지는 1층 바닥(EL 76.7, 동쪽 광장)을 z 0으로
    # 그렸다. 전체를 RB1만큼 올리고, 남쪽 광장(EL 72.1)에서 드러나는 지하 1층을 그 아래에 넣는다. 동·북쪽은 지형이 덮는다
    m.solid[:, :, RB1:] = m.solid[:, :, :RZ - RB1].copy(); m.solid[:, :, :RB1] = False
    m.col[:, :, RB1:] = m.col[:, :, :RZ - RB1].copy()
    m.rnorm[:, :, RB1:] = m.rnorm[:, :, :RZ - RB1].copy()
    det.shift_z(RB1)
    pod = (_inpoly(RPOD, xs, ys) | ((xs < 112) & (ys >= BARY1) & (ys < 300))) & ~(head | bar)
    full = head | bar | wing | court | pod
    fp = np.pad(full, 1)
    fedge = full & ~(fp[:-2, 1:-1] & fp[2:, 1:-1] & fp[1:-1, :-2] & fp[1:-1, 2:])
    mul = (np.floor(xs) + np.floor(ys)) % 8 == 0
    m.solid[full, :RB1] = True; m.col[full, :RB1] = m.C['H']; m.rnorm[full, :RB1] = 0
    m.col[fedge & ~mul, 2:RB1 - 4] = m.C['b']; m.col[fedge & mul, 2:RB1 - 4] = m.C['n']; m.col[fedge, :2] = m.C['W']
    # 기단 지붕: 갈색 마루 덱(위성), 긴 동 바로 앞은 밝은 바닥 띠(위성 흰 띠, 높이는 덱과 같다고 봄 — 추정), 가장자리는 흰 테
    deckc = pod & ~fedge
    m.col[deckc & ((np.floor(xs) + np.floor(ys)) % 4 != 0), RB1 - 1] = m.C['U']
    m.col[deckc & ((np.floor(xs) + np.floor(ys)) % 4 == 0), RB1 - 1] = m.C['u']
    m.col[deckc & (xs < BARW) & (ys < 288), RB1 - 1] = m.C['w']
    # 세모 기단의 남동 변은 비스듬해서 매끈한 유리 판으로 덮는다
    pl = math.hypot(171 - 118, 300 - 272); prz = math.degrees(math.atan2(300 - 272, 118 - 171))
    pnx, pny = (300 - 272) / pl, (171 - 118) / pl

    def _podbox(z0, z1, c, off, a0=-pl / 2, a1=pl / 2):
        det.box(a0, a1, -0.6, 0.6, z0, z1, c, rz=prz)
        t = (a0 + a1) / 2 / pl
        det.items[-1]['p'][0] = 144.5 + (118 - 171) * t + off * pnx; det.items[-1]['p'][1] = 286 + (300 - 272) * t + off * pny
    _podbox(0, RB1 - 4, 'b', 0.5)
    _podbox(RB1 - 4, RB1 + 0.5, 'H', 0.8)
    for k in range(1, 8):
        _podbox(0, RB1 - 4, 'n', 0.8, -pl / 2 + pl * k / 8.0 - 0.35, -pl / 2 + pl * k / 8.0 + 0.35)
    # 남쪽 현관(항공 사진: 기단 유리벽 가운데 흰 캐노피)
    m.col[58:102, 299, 2:RB1 - 12] = m.C['n']
    det.box(52, 108, 300, 308, RB1 - 12, RB1 - 10.5, 'H')
    for cx in (55, 105):
        det.cyl(cx, 306.5, 0, RB1 - 12, 0.8, 'M', seg=12)
    return m


# ---------------------------------------------------------------- 나머지 건물(공용 도구)
# 바닥 크기·모양은 위성사진(돌린 것), 벽·지붕은 드론 영상 22~32초(운동장 둘레)와 34~44초(본관 서쪽)를 따른다.
def _walls(m, x0, x1, y0, y1, z1, wall, line, faces='nsew', step=12, ww=6, glass='g', g0=None, fr='F', g=None):
    """벽 상자 + 층마다 창(면마다). 층 높이는 G·F(g: 이 건물만 1층 높이가 다를 때)"""
    gg = G if g is None else g
    m.box(x0, x1, y0, y1, 0, z1, wall)
    m.paint(x0, x1, y0, y1, 0, 3, 'W')
    for z in range(gg, z1, F):
        m.paint(x0, x1, y0, y1, z - 1, z, line)
    for z in [3] + list(range(gg, z1 - 12, F)):
        zb = z + 6 if z != 3 else min(9, gg - 13)
        for a in range(x0 + 5, x1 - ww - 3, step):
            if 's' in faces:
                m.paint(a, a + ww, y1 - 1, y1, zb, zb + 12, fr); m.paint(a + 1, a + ww - 1, y1 - 1, y1, zb + 1, zb + 11, glass); m.paint(a + 1, a + ww - 1, y1 - 1, y1, zb + 8, zb + 11, 'j')
            if 'n' in faces:
                m.paint(a, a + ww, y0, y0 + 1, zb, zb + 12, fr); m.paint(a + 1, a + ww - 1, y0, y0 + 1, zb + 1, zb + 11, glass)
        for a in range(y0 + 5, y1 - ww - 3, step):
            if 'e' in faces:
                m.paint(x1 - 1, x1, a, a + ww, zb, zb + 12, fr); m.paint(x1 - 1, x1, a + 1, a + ww - 1, zb + 1, zb + 11, glass); m.paint(x1 - 1, x1, a + 1, a + ww - 1, zb + 8, zb + 11, 'j')
            if 'w' in faces:
                m.paint(x0, x0 + 1, a, a + ww, zb, zb + 12, fr); m.paint(x0, x0 + 1, a + 1, a + ww - 1, zb + 1, zb + 11, glass)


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
    """우진각 지붕(처마 over) — 진짜 도형(det.roof, 2026-12-14 사용자: 계단 모양 지붕을 매끈하게): 비탈 면 + 흰 처마 띠 + 처마 밑판,
    흐르는 쪽 기와 골(c2 가는 살, 3복셀마다)과 내림마루·용마루. 지붕 면 높이 함수를 돌려준다(환기구 등을 얹을 때)"""
    det = m.det = getattr(m, 'det', None) or Det()
    X0, X1, Y0, Y1 = x0 - over, x1 + over, y0 - over, y1 + over
    I = rise / slope                                       # 비탈이 꼭대기에 닿는 안쪽 거리
    hx, hy = (X1 - X0) / 2, (Y1 - Y0) / 2
    det.box(X0, X1, Y0, Y1, z - 0.6, z, 'l')                # 처마 밑판
    det.roof(X0 - 0.2, X1 + 0.2, Y0 - 0.2, Y1 + 0.2, z - 0.8, z + 0.12, 0.45, 0.45, 'l')   # 흰 처마 띠
    det.roof(X0, X1, Y0, Y1, z, z + min(rise, min(hx, hy) * slope), I, I, c)

    def surf(x, y):
        d = min(x - X0, X1 - x, y - Y0, Y1 - y)
        return z + min(max(d, 0) * slope, rise)
    lift = 0.25
    sides = (((X0, Y0), (X1, Y0), (0, 1)), ((X1, Y0), (X1, Y1), (-1, 0)), ((X1, Y1), (X0, Y1), (0, -1)), ((X0, Y1), (X0, Y0), (1, 0)))
    for (ax, ay), (bx_, by_), (nx, ny) in sides:            # 기와 골: 처마에서 안쪽으로(내림마루·꼭대기까지)
        L = math.hypot(bx_ - ax, by_ - ay); ux, uy = (bx_ - ax) / L, (by_ - ay) / L
        for k in range(1, int(L / 3)):
            sdist = k * 3.0
            ln = min(sdist, L - sdist, I, min(hx, hy))
            if ln < 1.0:
                continue
            px, py = ax + ux * sdist, ay + uy * sdist
            qx, qy = px + nx * ln, py + ny * ln
            det.bar((px, py, z + lift), (qx, qy, surf(qx, qy) + lift), 0.22, c2)
    J = min(I, hx, hy)                                     # 내림마루(네 모서리) + 용마루
    tops = [(X0 + J, Y0 + J), (X1 - J, Y0 + J), (X1 - J, Y1 - J), (X0 + J, Y1 - J)]
    for (cx_, cy_), (tx_, ty_) in zip(((X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)), tops):
        det.bar((cx_, cy_, z + lift), (tx_, ty_, surf(tx_, ty_) + lift), 0.5, c2)
    zt = surf(tops[0][0], tops[0][1]) + lift
    for (p_, q_) in zip(tops, tops[1:] + tops[:1]):
        if math.hypot(q_[0] - p_[0], q_[1] - p_[1]) > 0.5:
            det.bar((p_[0], p_[1], zt), (q_[0], q_[1], zt), 0.6, c2)
    return surf


def _ac(m, x, y, z):
    m.box(x, x + 7, y, y + 5, z + 1, z + 7, 'l'); m.paint(x, x + 7, y + 4, y + 5, z + 2, z + 6, 'M')


# 학습관: 4.7칸 × 14.5칸, 총 3층(나무위키). 누런 벽 + 짙은 회색 기와 우진각 지붕(남북으로 긴 용마루), 동쪽 2·3층은 막힌 난간벽 복도(일부 분홍),
# 흰 틀 창, 남쪽 끝은 낮은 초록 평지붕 동
def study():
    m = Model(76 + 14, 249 + 7, 130, PAL); o = 4
    # 2026-12-15 사용자: 학습관 1층에서 구름다리로 본관 2층에 바로 간다(다리 바닥 = 1층 바닥 = 다리 앞 땅). 본관 2층(−26 + 21 = −5)과
    # 학습관 1층(−13)이 8 어긋나 사용자 선택으로 학습관 1층 바닥을 본관 2층 높이로 올리고(BASE_Z −5) 2층 위는 그대로 둔다
    # → 1층 층고만 그리는 11(실제 8)만큼 낮다. 서쪽·북쪽 땅(−13)과는 밑단 벽으로 잇는다
    G = GS = 30 - 11
    T3 = G + 2 * F
    _walls(m, o, o + 76, o, o + 212, T3, 'c', 'a', glass='0', fr='H', step=14, ww=11, g=GS)   # 위성 겹침: 기와 지붕 길이 약 13.3칸. 나무위키: 누런 벽, 넓은 흰 틀 창
    for z in (G, G + F):                                  # 복도 판 + 난간벽
        m.box(o + 76, o + 81, o + 4, o + 208, z - 2, z, 'a')
        m.box(o + 80, o + 81, o + 4, o + 208, z, z + 9, 'c'); m.paint(o + 80, o + 81, o + 4, o + 208, z + 8, z + 9, 'h')
        m.paint(o + 80, o + 81, o + 70, o + 110, z, z + 8, '7')
    for a in range(o + 4, o + 208, 23):
        m.box(o + 79, o + 81, a, a + 2, 0, T3, 'c')
    sroof = _hip(m, o, o + 81, o, o + 212, T3, 22, 'z', 'Z')
    _walls(m, o, o + 76, o + 212, o + 232, G + F, 'c', 'a', faces='sew', glass='0', fr='H', step=14, ww=11, g=GS)
    _flat(m, o, o + 76, o + 212, o + 232, G + F)
    # 고해상 세부(2026-12-14 본관 방식). 드론 22·25·29·33초 + 위성(match/top-학습관.png, 1복셀 ≈ 3픽셀)
    det = m.det = getattr(m, 'det', None) or Det()
    R = lambda rx, ry: (o + rx, o + ry)
    # 남쪽 1층 동(위성: 평지붕 마당 남쪽으로 약 17복셀 더 나온 흰 띠 = 경사 유리 차양, 드론 22초: 1층 높이 초록 평지붕 + 앞 흰 난간벽)
    YS0, YS1 = o + 232, o + 249
    _walls(m, o, o + 81, YS0, YS1, G, 'c', 'a', faces='sew', glass='0', fr='H', step=14, ww=11, g=GS)
    _flat(m, o, o + 81, YS0, YS1, G)
    # 2층 평지붕 마당 남쪽 끝 흰 난간벽(드론 22초)
    m.box(o, o + 76, YS0 - 1, YS0, G + F, G + F + 5, 'l')
    # 연초록 반투명 경사 차양: 2층 난간벽 위에서 1층 앞 끝으로 내려온다. 동쪽 약 4/5만 덮고 서쪽 끝은 트인 초록 지붕(드론 22초)
    za, zb = G + F + 4, G + 5
    cx0, cx1 = o + 17, o + 81
    tl = math.degrees(math.atan((za - zb) / (YS1 - 1 - YS0)))
    det.box(cx0, cx1, YS0, YS1 - 1, (za + zb) / 2 - 0.4, (za + zb) / 2 + 0.4, '4', tilt=tl, mat=2)
    for k in range(12):                                   # 흰 살(경사 방향)
        x = cx0 + 0.4 + k * (cx1 - cx0 - 0.8) / 11
        det.bar((x, YS0, za + 0.5), (x, YS1 - 1, zb + 0.5), 0.35, 'H')
    det.bar((cx0, YS1 - 1, zb + 0.5), (cx1, YS1 - 1, zb + 0.5), 0.45, 'H')
    det.bar((cx0, YS0 + 0.3, za + 0.5), (cx1, YS0 + 0.3, za + 0.5), 0.45, 'H')
    det.bar((cx0, YS0, za + 0.5), (cx0, YS1 - 1, zb + 0.5), 0.45, 'H')
    # 남동쪽에서 남쪽(본관 서쪽 동 뒤)으로 이어지는 초록 반투명 아치 보행 통로(드론 22초: 1층 앞 끝에서 본관 뒤까지, 약 22 m)
    vx, vl = o + 54, 102
    vy = YS1 + vl / 2
    det.vault(vx, vy, 13, 20, vl, 8, '4', rz=90, mat=2)
    for k in range(0, int(vl) + 1, 8):                    # 흰 기둥 + 아치 살
        y = YS1 + k
        det.bar((vx - 7.6, y, 0), (vx - 7.6, y, 13), 0.4, 'H'); det.bar((vx + 7.6, y, 0), (vx + 7.6, y, 13), 0.4, 'H')
    det.bar((vx - 7.8, YS1, 13), (vx - 7.8, YS1 + vl, 13), 0.4, 'H'); det.bar((vx + 7.8, YS1, 13), (vx + 7.8, YS1 + vl, 13), 0.4, 'H')
    # 2026-12-15 사용자(위 화면에 파란 상자): 1층 남쪽 앞은 1층 바닥 높이의 땅(전체 X 600~692, Y 505~536, 지형 Z_SLOPES)이고, 그 땅과 같은
    # 바닥 높이의 구름다리로 본관 2층(뒤 벽 Y 559.2)에 간다. 땅 끝(Y 536) 남쪽은 본관 뒤 길(−16 → −28.3)이라 다리는 그 위를 건넌다.
    # 아래 z는 실제 복셀(이 건물 바닥 −5 기준). 땅 옆면 옹벽(돌), 다리 바닥판·땅까지 내려가는 기둥, 건너는 칸 양옆 유리판(통로 지붕과 같은 색, 높이는 지붕 아래 끝까지: 추정)
    TY1, MY = 284.0, 307.2                                 # 땅 남쪽 끝, 본관 뒤 벽(이 모델 y)
    det.box(-7.2, 84.8, TY1 - 0.6, TY1, -23.3, 0, 'w', real=True)          # 남쪽 옹벽(다리 밑 뒤 길 −28.3까지, 2026-12-16 길을 넓힘)
    det.box(-15.2, -7.2, TY1 - 0.6, TY1, -23.3, -8, 'w', real=True)        # 그 서쪽(식당 동쪽 땅 −13 ~ 뒤 길)
    det.box(84.2, 84.8, 253.0, TY1, -23.3, 0, 'w', real=True)              # 동쪽 옹벽(늘린 계단 5 쪽)
    det.box(112.8, 113.4, 260.0, 302.0, -23.3, -10.5, 'w', real=True)     # 계단 5 동쪽 옆벽(동쪽 땅 −16~−24가 계단보다 최대 1.6 m 높다)
    det.box(-7.2, -6.6, YS1, TY1, -9, 0, 'w', real=True)                    # 서쪽 옹벽(식당 쪽 땅 −13까지)
    det.box(vx - 8, vx + 8, TY1, MY, -0.8, 0, 'l', real=True)              # 다리 바닥판
    for y in (TY1 + 7.5, TY1 + 15.5):                                       # 다리 기둥(뒤 길 바닥까지)
        for sx in (-7.6, 7.6):
            det.box(vx + sx - 0.7, vx + sx + 0.7, y - 0.7, y + 0.7, -24, -0.8, 'H', real=True)   # 쇠 기둥 약 0.3 m(추정)
    for sx in (-7.9, 7.9):                                                  # 건너는 칸 양옆 유리
        det.box(vx + sx - 0.15, vx + sx + 0.15, TY1, MY, 0, 9, '4', mat=2, real=True)
    det.box(o, o + 81, o, YS1, -9, 0, 'W', real=True)                       # 밑단 벽: 1층을 올려 서쪽·북쪽 땅(−13)과 바닥(−5) 사이가 드러난다
    # 서쪽 식당과 사이 좁은 반투명 지붕 통로(드론 22·25초, 설명 04): 학습관 벽에서 식당 쪽으로 낮아지는 외쪽 유리 지붕 + 남쪽 1층 높이 초록 판
    gx0, gx1, gy0 = o - 19, o, o + 176
    det.box(gx0, gx1, gy0, YS0, G + 9.5, G + 10.3, '5', rz=90, tilt=math.degrees(math.atan(5 / 19)), mat=2)
    for k in range(8):
        y = gy0 + k * (YS0 - gy0) / 7
        det.bar((gx1, y, G + 12.6), (gx0, y, G + 7.6), 0.3, 'M')
    det.box(gx0, gx1, YS0, YS1, G - 2, G, 'x'); det.box(gx0, gx1, YS1 - 1, YS1, G, G + 3, 'l')
    # 용마루 가운데 쪽 작은 환기구(설명 05, 드론 22·25·29초: 북쪽에서 약 1/3) + 동쪽 남 끝 비탈 작은 환기구(드론 22·25초)
    det.box(o + 38.5, o + 42.5, o + 70, o + 74, T3 + 22, T3 + 26, 'Z'); det.box(o + 38, o + 43, o + 69.5, o + 74.5, T3 + 26, T3 + 27, 'Z')
    det.cyl(o + 62, o + 190, sroof(o + 62, o + 190) - 1, sroof(o + 62, o + 190) + 3, 1.3, 'Z', seg=16)
    # 동쪽 마당 쪽 1층 기와 현관(사용자 사진 36·p2, 2026-12-15): 기와 박공 지붕, 둥근 붉은 갈색 나무 기둥 둘, 나무 보와 박공 판, 판 위
    # 「학습관 Study Hall」 판(연회보라 바탕 금색 한글·흰 영문), 바닥에서 세 단 내려가는 계단. 자리: 사진 p2(아름관 계단 위에서 남쪽으로 찍은 것)의
    # 학습관 동쪽 면 소실점 비율로 잰 깊이 → 전체 y 약 350(모델 o + 94), 고해상 위성 회색 지붕 y 343~358과 맞음. 폭은 사진 36의 문 폭(약 3.6 m로 잡음)으로
    # 잰 기둥 사이 약 4.8 m(±1 m 추정), 앞으로 나온 깊이도 사진 36 비율로 어림(추정). 판 글자 모양은 글꼴(campus_signs.py)
    # 동쪽 벽돌 마당(땅 +10)은 학습관 바닥(−13)보다 한 층 높아 마당에서는 2층(G) 복도 높이로 드나든다. 현관 바닥은 마당보다 세 단 높다(사진 36).
    # 기둥 높이는 사진 36에서 앞 기둥과 뒤 유리문 높이를 거리 비율로 맞춰 약 2.5 m(16), 지붕 용마루는 3층 창턱쯤(사진 36·p2, 추정)
    PY, PX0, PZ = o + 94, o + 81, G + 6
    m.carve(o + 80, o + 81, PY - 9, PY + 9, G, G + 9)                                       # 현관 앞 복도 난간벽을 연다
    m.paint(o + 75, o + 76, PY - 8, PY + 8, G, G + 17, 'F'); m.paint(o + 75, o + 76, PY - 7, PY + 7, G + 1, G + 16, '0')   # 유리 출입문
    det.box(o + 76, PX0 + 12, PY - 14, PY + 14, G - 2, PZ, 'w')                           # 현관 바닥(돌)
    for k in range(3):                                                                     # 마당으로 내려가는 세 단(사진 36)
        det.box(PX0 + 12 + k * 1.4, PX0 + 13.4 + k * 1.4, PY - 14, PY + 14, G - 2, PZ - 1 - k, 'w')
    for sy in (-11, 11):
        det.cyl(PX0 + 9.5, PY + sy, PZ, PZ + 16, 0.75, '"', seg=16)                       # 둥근 나무 기둥
        det.box(o + 76, PX0 + 10.2, PY + sy - 0.6, PY + sy + 0.6, PZ + 14, PZ + 16.5, '.')   # 옆 보
    det.box(PX0 + 8.8, PX0 + 10.2, PY - 12.5, PY + 12.5, PZ + 14, PZ + 16.5, '.')         # 앞 보
    det.box(o + 76, PX0 + 11, PY - 13, PY + 13, PZ + 16.5, PZ + 17, '}')                  # 짙은 나무 천장
    det.roof(o + 76, PX0 + 13.5, PY - 14.5, PY + 14.5, PZ + 17, PZ + 27, 0, 14.5, 'z')    # 기와 박공 지붕(용마루가 벽에 수직)
    STW = 9.6
    det.img(PX0 + 13.8, PY, PZ + 17.4, PZ + 17.4 + STW * 0.4695 / 0.7, STW, 0, 'sign-study.png', rect=True, depth=0.12)
    # 북서 모서리 서쪽 땅 실외기 6대(2열 × 3, 드론 29·33초)
    for i in range(2):
        for j in range(3):
            x0, y0 = o - 13 + i * 6, o + 12 + j * 7
            det.box(x0, x0 + 5, y0, y0 + 6, -8, -2.4, 'l', real=True)               # 땅(−13) 위(1층 바닥 −5 기준 실제 복셀)
            det.fan(x0 + 2.5, y0 + 3, -2.4, -2.2, 0, 1.8, 0, 360, 'N', real=True)
    return m


# 식당: 7칸 × 9칸. 드론 영상 34·46초(남쪽 위에서): 2층 몸통은 회색 콘크리트 틀 + 창 아래 짙은 갈색 벽돌 칸(창은 블라인드라 밝다), 그 위 가운데를 짙은 기와 우진각 지붕이 덮고
# 남쪽(본관 쪽)은 난간 두른 초록 평지붕 마당, 북쪽은 실외기·환기통이 놓인 초록 평지붕. 1층 남쪽 가운데 유리 출입구(위치는 사진 해상도상 추정)
def dining():
    m = Model(100 + 8, 144 + 8, 110, PAL); o = 4
    H2 = G + F
    m.box(o, o + 100, o, o + 144, 0, H2, 'm'); m.paint(o, o + 100, o, o + 144, 0, 3, 'W')
    m.paint(o, o + 100, o, o + 144, G - 1, G, 'M'); m.paint(o, o + 100, o, o + 144, H2 - 2, H2, 'l')
    for z in (3, G):
        for a in range(o + 4, o + 92, 14):
            for (yy, P) in ((o + 143, lambda a0, a1, z0, z1, c: m.paint(a0, a1, o + 143, o + 144, z0, z1, c)),
                            (o, lambda a0, a1, z0, z1, c: m.paint(a0, a1, o, o + 1, z0, z1, c))):
                P(a, a + 10, z + 1, z + 8, '<'); P(a, a + 10, z + 4, z + 5, '>'); P(a, a + 10, z + 8, z + 19, '_'); P(a + 1, a + 9, z + 9, z + 18, 'l'); P(a + 1, a + 9, z + 9, z + 12, '0'); P(a + 5, a + 6, z + 9, z + 18, '_')
        for a in range(o + 4, o + 136, 14):
            for xx in (o, o + 99):
                m.paint(xx, xx + 1, a, a + 10, z + 1, z + 8, '<'); m.paint(xx, xx + 1, a, a + 10, z + 8, z + 19, '_'); m.paint(xx, xx + 1, a + 1, a + 9, z + 9, z + 18, 'l'); m.paint(xx, xx + 1, a + 1, a + 9, z + 9, z + 12, '0')
    m.paint(o + 40, o + 60, o + 143, o + 144, 0, G - 6, 'F'); m.paint(o + 41, o + 59, o + 143, o + 144, 0, G - 7, 'n')   # 출입구
    m.box(o + 36, o + 64, o + 144, o + 149, G - 6, G - 3, 'l')
    _hip(m, o, o + 100, o + 30, o + 122, H2, 22, 'z', 'Z', over=3, slope=0.5)   # 위성 겹침: 지붕이 몸통 폭 전체를 덮는다
    _flat(m, o, o + 100, o + 122, o + 144, H2, rim=None)
    _flat(m, o, o + 100, o, o + 30, H2, rim=None)
    # 고해상 세부(2026-12-14 본관 방식). 자리는 위성(정사영, match/top-식당.png: 몸통 1복셀 ≈ 2.95픽셀)과 드론 22·23·25·36초
    det = m.det = getattr(m, 'det', None) or Det()
    R = lambda rx, ry: (o + rx, o + ry)
    # 두 평지붕 테라스 둘레 흰 난간벽 위 쇠 파이프 난간(드론 22·36초). 기와 지붕 쪽 변은 막지 않는다
    for (y0, y1, ye) in ((0, 30, 0), (122, 144, 143)):     # ye: 바깥 변(북쪽 0, 남쪽 143)
        m.box(o, o + 100, o + ye, o + ye + 1, H2, H2 + 3, 'l')
        m.box(o, o + 1, o + y0, o + y1, H2, H2 + 3, 'l'); m.box(o + 99, o + 100, o + y0, o + y1, H2, H2 + 3, 'l')
        yo, yi = (0.6, 29.5) if y0 == 0 else (143.4, 122.5)
        det.rail([R(0.6, yi), R(0.6, yo), R(99.4, yo), R(99.4, yi)], H2 + 3, H2 + 8, 'l', post=3.5, r=0.15)
    # 북쪽 기계실 테라스: 흰 주방 공조기·후드 큰 상자(서쪽), 작은 실외기 셋, 4팬 실외기 둘(동쪽), 북서 모서리 굴뚝
    m.box(*R(20, 36), *R(14, 30), H2 + 1, H2 + 13, 'l'); m.paint(*R(20, 36), *R(14, 30), H2 + 12, H2 + 13, 'h')
    m.box(*R(24, 33), *R(6, 14), H2 + 1, H2 + 9, 'l')
    for k in range(3):
        m.box(o + 49 + k * 5, o + 53 + k * 5, *R(16, 26), H2 + 1, H2 + 8, 'l')
        m.paint(o + 49 + k * 5, o + 53 + k * 5, *R(16, 26), H2 + 7, H2 + 8, 'h')
    for k in range(2):                                    # 위에서 팬 넷이 보이는 큰 실외기
        x0, y0 = o + 71 + k * 7.5, o + 14
        m.box(int(x0), int(x0 + 7), y0, y0 + 13, H2 + 1, H2 + 10, 'l'); m.paint(int(x0), int(x0 + 7), y0, y0 + 13, H2 + 9, H2 + 10, 'h')
        for (fx, fy) in ((1.8, 3.2), (5.2, 3.2), (1.8, 9.8), (5.2, 9.8)):
            det.cyl(int(x0) + fx, y0 + fy, H2 + 10, H2 + 10.4, 1.5, 'N', seg=20)
    det.cyl(*R(9, 17), H2 + 1, H2 + 4, 3.2, 'M', seg=32)                        # 굴뚝 받침
    det.cyl(*R(9, 17), H2 + 4, H2 + 62, 1.6, 'l', seg=24, mat=4)              # 높은 쇠 굴뚝(드론 36초: 지붕 위로 높이 솟음)
    det.cyl(*R(9, 17), H2 + 62, H2 + 64, 2.2, 'M', seg=24)
    for k in range(2):                                    # 서쪽 끝 작은 실외기 둘(드론 22초)
        m.box(o + 3, o + 8, o + 21 + k * 4, o + 24 + k * 4, H2 + 1, H2 + 5, 'l')
    # 남쪽 면 서쪽의 은색 쌍 배기 덕트: 1층에서 벽을 타고 올라 테라스 위로 나와 기와 지붕 쪽으로 꺾인다(드론 22·36초, 설명 04)
    for k in range(2):
        x0 = 15 + k * 5
        det.box(*R(x0, x0 + 4), o + 144, o + 147.5, 4, H2 + 9, 'l', mat=4)          # 벽 앞 세로 덕트
        det.box(*R(x0, x0 + 4), o + 124, o + 147.5, H2 + 5, H2 + 9, 'l', mat=4)      # 테라스 위 가로 덕트
        det.box(*R(x0, x0 + 4), o + 121, o + 125, H2 + 5, H2 + 14, 'l', mat=4)      # 기와 처마 밑으로 들어가는 끝
    # 남쪽 현관(바닥 = 이 건물 바닥) 앞 층계참·계단의 동쪽 옆벽(2026-12-15 추정, 사용자 확인 전): 남쪽·동쪽 길이 주차장 높이(바닥 −10.3)라
    # 문 앞 층계참(전체 y 540~550)과 계단(y 550~573.5, 땅 campus_terrain Z_SLOPES)의 동쪽 끝(전체 x 552)이 길 위로 솟는다. 옆벽 위 = 디딤 + 0.5
    XW, YL, YS, DZ = 552.0 - 488.0, 550.0 - 388.0, 550.0 - 388.0 + 10.3 / 7.0 * 16, -10.3
    det.box(XW, XW + 0.6, 147.0, YL, DZ, 0.5, 'W', real=True)
    n = 10
    for k in range(n):
        ya, yb = YL + (YS - YL) * k / n, YL + (YS - YL) * (k + 1) / n
        det.box(XW, XW + 0.6, ya, yb, DZ, DZ * (k + 0.5) / n + 0.5, 'W', real=True)
    # 건물 밑(바닥 0 아래)이 남쪽·동쪽 길(−10.3) 위로 드러나지 않게 밑단 벽
    det.box(4, 104, 147.0, 148.0, DZ, 0, 'W', real=True)
    det.box(103.0, 104.0, 100.0, 148.0, DZ, 0, 'W', real=True)
    return m


# 자치관: 4.8칸 × 2.8칸(위성사진). 드론 영상 23초(위에서 봄): 누런 4층(남쪽 면 기준, 창 줄 4개. 나무위키는 3층이라 가장 아래 줄은 비탈 아래 반지하로 본다),
# 남쪽 면은 층마다 앞으로 나온 판 + 막힌 난간벽 띠가 건물 길이 전체로 이어지고 그 뒤로 가로로 긴 띠창, 동·서 끝 면은 창이 거의 없다.
# 회색 평지붕 + 낮은 난간벽, 북동 모서리 계단 덮개와 철 난간, 흰 물탱크
def council():
    m = Model(77 + 16, 45 + 14, 140, PAL); o = 4
    T4 = G + 3 * F
    m.box(o, o + 77, o, o + 45, 0, T4, 'c'); m.paint(o, o + 77, o, o + 45, 0, 3, 'W')
    for z in range(G, T4, F):
        m.paint(o, o + 77, o, o + 45, z - 1, z, 'a')
    for z in [3] + list(range(G, T4 - 12, F)):            # 남쪽 띠창(세로 창살만), 북쪽은 띄엄띄엄 창
        m.paint(o + 2, o + 75, o + 44, o + 45, z + 5, z + 17, 'F'); m.paint(o + 2, o + 75, o + 44, o + 45, z + 6, z + 16, 'g')
        m.paint(o + 2, o + 75, o + 44, o + 45, z + 13, z + 16, 'j')
        for a in range(o + 2, o + 76, 6):
            m.paint(a, a + 1, o + 44, o + 45, z + 6, z + 16, 'F')
        for a in range(o + 6, o + 68, 12):
            m.paint(a, a + 8, o, o + 1, z + 6, z + 17, 'F'); m.paint(a + 1, a + 7, o, o + 1, z + 7, z + 16, 'g')
        for xx in (o, o + 76):                            # 끝 면은 가운데 작은 창 하나
            m.paint(xx, xx + 1, o + 20, o + 25, z + 7, z + 15, 'F'); m.paint(xx, xx + 1, o + 21, o + 24, z + 8, z + 14, 'g')
    m.paint(o + 58, o + 70, o + 44, o + 45, 0, G - 8, 'F'); m.paint(o + 59, o + 69, o + 44, o + 45, 0, G - 9, 'n')   # 1층 유리문
    m.paint(o + 64, o + 65, o + 44, o + 45, 0, G - 9, 'F')
    for z in range(G, T4 + 1, F):                         # 앞으로 5 나온 판 + 막힌 난간벽(맨 위는 지붕 난간벽)
        m.box(o - 1, o + 78, o + 45, o + 50, z - 3, z, 'h'); m.paint(o - 1, o + 78, o + 45, o + 50, z - 3, z - 2, 'a')
        hh = 9 if z < T4 else 5
        m.box(o - 1, o + 78, o + 49, o + 50, z, z + hh, 'c'); m.paint(o - 1, o + 78, o + 49, o + 50, z + hh - 1, z + hh, 'h')
        m.box(o - 1, o, o + 45, o + 50, z, z + hh, 'c'); m.box(o + 77, o + 78, o + 45, o + 50, z, z + hh, 'c')
    _flat(m, o, o + 77, o, o + 45, T4, c='f', c2='M', rim='c', rh=5)
    # 고해상 세부(2026-12-14 본관 방식). 드론 22~25초 + 위성(match/top-자치관.png). 옛 계단 덮개·옥상 안 난간은 드론에 없어 뺐다
    det = m.det = getattr(m, 'det', None) or Det()
    m.box(o + 8, o + 14, o + 6, o + 12, T4 + 1, T4 + 6, 'l')                 # 서북 모서리 작은 흰 설비
    # 네 변 낮은 난간벽 위 은색 쇠 파이프 난간(드론 22·25초: 지붕 둘레 겹선)
    det.rail([(o + 0.5, o + 0.5), (o + 76.5, o + 0.5), (o + 76.5, o + 44.5), (o + 0.5, o + 44.5), (o + 0.5, o + 0.5)], T4 + 5, T4 + 12, 'l', post=4.5, r=0.16)
    # 동북 모서리 흰 둥근 물탱크(둥근 지붕) + 그 서쪽 흰 환기 관(드론 22·25초)
    det.cyl(o + 68, o + 9, T4 + 1, T4 + 13, 4.6, 'H', seg=40)
    det.sph(o + 68, o + 9, T4 + 13, T4 + 15, 4.6, 'H')
    det.cyl(o + 60, o + 4.5, T4 + 1, T4 + 9, 0.9, 'l', seg=16)
    # 동쪽 면 바깥 철제 비상계단(설명 06, 드론 22초: 동쪽 변 가운데~남쪽, 위성 흰 덩이 자리): 층마다 발판 + 꺾인 계단 + 난간 + 기둥
    sx0, sx1, sy0, sy1 = o + 77, o + 87, o + 26, o + 37
    for (px, py) in ((sx1 - 0.5, sy0 + 0.5), (sx1 - 0.5, sy1 - 0.5), (sx0 + 0.6, sy0 + 0.5), (sx0 + 0.6, sy1 - 0.5)):
        det.bar((px, py, 0), (px, py, T4 + 8), 0.4, 'M', mat=4)
    floors = [G + k * F for k in range(3)] + [T4]
    for zf in floors:                                     # 층 발판(남쪽)
        det.box(sx0, sx1, sy1 - 4, sy1, zf - 0.8, zf, 'M', mat=4)
    for zf, zn in zip(floors, floors[1:]):
        zm = (zf + zn) / 2
        det.box(sx0, sx1, sy0, sy0 + 4, zm - 0.8, zm, 'M', mat=4)       # 반 층 발판(북쪽)
        dz = zm - zf; ln = (sy1 - 4) - (sy0 + 4)
        t = math.degrees(math.atan(dz / ln))
        det.box(sx0 + 5.2, sx1, sy0 + 4, sy1 - 4, (zf + zm) / 2 - 0.5, (zf + zm) / 2 + 0.5, 'M', tilt=t, mat=4)          # 위로: 남 → 북(동쪽 반)
        det.box(sx0, sx0 + 4.8, sy0 + 4, sy1 - 4, (zm + zn) / 2 - 0.5, (zm + zn) / 2 + 0.5, 'M', rz=180, tilt=t, mat=4)  # 위로: 북 → 남(서쪽 반)
        det.rail([(sx0, sy0 + 0.2), (sx1 - 0.2, sy0 + 0.2), (sx1 - 0.2, sy0 + 4)], zm, zm + 7, 'l', post=3.5, r=0.14)
    for zf in floors:                                     # 발판 바깥 변 난간
        det.rail([(sx1 - 0.2, sy1 - 4), (sx1 - 0.2, sy1 - 0.2), (sx0, sy1 - 0.2)], zf, zf + 7, 'l', post=3.5, r=0.14)
    return m


# 우정1관: 3.1칸 × 9.2칸. 드론 영상 27·33초(위에서) + 사진(ref-field-dorms 동쪽 면, ref-stairs-brick 남서쪽).
# 연분홍 벽돌 4층(운동장 쪽 기준) + 층마다 흰 돌 띠. 지붕은 초록 평지붕 둘레를 짙은 초록 경사 처마(맨사드)가 두르고 흰 처마선.
# 남쪽 끝 면은 창 없이 양 모서리에 둥근 벽돌 기둥(흰 띠), 1층 가운데 유리 현관. 동쪽(운동장) 면은 벽돌 기둥으로 6칸을 나누고 칸마다 짝 아치 창.
# 북서쪽에 한 층 높은 동(짙은 초록 우진각 지붕, 남쪽 면에 작은 둥근 창), 그 남쪽 서쪽 면에 3단 흰 둥근 발코니와 초록 둥근 경사 지붕. 지붕 가운데 장대 하나
def dorm1():
    m = Model(50 + 46, 147 + 8, 170, PAL); o = 4; bx = 38
    T4 = G + 3 * F
    L = o + 147

    det = m.det = getattr(m, 'det', None) or Det()
    # 정면 사진(p1 동쪽 면·q4 동쪽 면 남쪽 끝·v5 북쪽 면·v17, 2026-12-15) 점 찍기: 벽돌 기둥 사이 한 칸에 층마다 넓은 낮은 아치 창 하나
    # (v5: 창 폭 = 기둥 간격의 0.66, 기둥 폭 0.21, 창 네모 + 아치 높이 = 층 높이의 0.42~0.54). 흰 띠는 층 바닥이 아니라 창 네모 윗선(아치가
    # 시작하는 높이)을 따라 벽 전체를 돌고 창마다 아치를 타고 넘는다. 창 아래 흰 창턱, 창 아래쪽에 짙은 난간
    ROWS = [3] + list(range(G, T4 - 12, F))
    WR, WA = 8, 3                                         # 창 네모 높이, 아치 높이(창턱 z + 5부터)

    def bricks(x0, x1, y0, y1, z0, z1, rows=ROWS):
        for z in range(z0, z1, 3):
            m.paint(x0, x1, y0, y1, z, z + 1, '@')
        for z in rows:
            m.paint(x0, x1, y0, y1, z + 5 + WR, z + 5 + WR + 2, 'h')
    m.box(bx, bx + 50, o, L, 0, T4, '!'); bricks(bx, bx + 50, o, L, 0, T4)
    m.paint(bx, bx + 50, o, L, 0, 3, 'W')

    def arch(P, a, zb):                                   # 높은 동 아치 창(사진 없음, 옛 모양)
        P(a, a + 5, zb, zb + 11, 'g'); P(a + 1, a + 4, zb + 11, zb + 13, 'g'); P(a, a + 5, zb + 8, zb + 11, 'j')
        P(a, a + 5, zb - 1, zb, 'h')

    def win(P, at, c, w, zb):
        """넓은 낮은 아치 창 하나: P(a0, a1, z0, z1, c)는 벽 칠하기, at(u, z)는 벽 앞 점(진짜 도형), c = 창 가운데, w = 폭"""
        R = (w * w / 4 + WA * WA) / (2 * WA)                # 낮은 아치(현 w, 높이 WA)의 반지름
        P(round(c - w / 2), round(c + w / 2), zb, zb + WR, 'g')
        for j in range(WA):
            hw = math.sqrt(max(0.0, R * R - (j + 0.5 + R - WA) ** 2))
            P(round(c - hw), round(c + hw), zb + WR + j, zb + WR + j + 1, 'g')
        zc, RB = zb + WR - (R - WA), R + 1.0              # 아치 띠: 유리 아치 바깥 1
        t0 = math.asin(min(1.0, (zb + WR + 1 - zc) / RB))
        pts = [at(c + RB * math.cos(t), zc + RB * math.sin(t)) for t in np.linspace(t0, math.pi - t0, 9)]
        for a_, b_ in zip(pts, pts[1:]):
            det.bar(a_, b_, 0.55, 'h')
        det.bar(at(c - w / 2 - 0.6, zb - 0.5), at(c + w / 2 + 0.6, zb - 0.5), 0.55, 'h')           # 창턱
        det.bar(at(c - w / 2, zb + 3), at(c + w / 2, zb + 3), 0.2, 'N')                              # 난간
        for k in (1, 2):
            det.bar(at(c - w / 2 + w * k / 3, zb), at(c - w / 2 + w * k / 3, zb + WR + WA - 0.6), 0.16, 'N')
    E = lambda a0, a1, z0, z1, c: m.paint(bx + 49, bx + 50, a0, a1, z0, z1, c)
    Wf = lambda a0, a1, z0, z1, c: m.paint(bx, bx + 1, a0, a1, z0, z1, c)
    Nf = lambda a0, a1, z0, z1, c: m.paint(a0, a1, o, o + 1, z0, z1, c)
    atE = lambda u, z: (bx + 50.3, u, z)
    atW = lambda u, z: (bx - 0.3, u, z)
    atN = lambda u, z: (u, o - 0.3, z)
    # 동쪽(운동장 쪽): 네 모서리 둥근 기둥 사이 8칸(p1 기둥 자리를 원근 한 축 맞춤: 칸 간격이 같다), 남쪽 끝 둥근 기둥 바로 옆이 첫 창(q4).
    # 남쪽에서 셋째 칸과 넷째 칸 사이는 굵은 둥근 기둥(처마가 그 둘레로 꺾여 나온다, p1)
    CR = 4.0                                              # 모서리 둥근 기둥 반지름(드론 22·25초: 남쪽 면 폭의 약 1/7)
    PE = (L - o - 3) / 8
    bays = [o + 1.5 + PE * k for k in range(9)]
    for z in ROWS:
        for k in range(8):
            cy = (bays[k] + bays[k + 1]) / 2
            win(E, atE, cy, PE * 0.66, z + 5)
            if cy > o + 80:                               # 서쪽 면 남쪽 부분(둥근 발코니 남쪽, v17 같은 창)
                win(Wf, atW, cy, PE * 0.66, z + 5)
    for k in range(1, 8):                                 # 동쪽 벽돌 기둥(2 튀어나옴), k = 5는 둥근 기둥
        yb = bays[k]
        if k == 5:
            det.cyl(bx + 50.5, yb, 0, T4 - 2, 3.0, '!', seg=32)
            for z in ROWS:
                det.cyl(bx + 50.5, yb, z + 5 + WR, z + 7 + WR, 3.25, 'h', seg=32)
            continue
        m.box(bx + 50, bx + 52, round(yb - 1.75), round(yb + 1.75), 0, T4, '!'); bricks(bx + 50, bx + 52, round(yb - 1.75), round(yb + 1.75), 0, T4)
    # 북쪽(우정2관 쪽, v5): 모서리 둥근 기둥 사이 3칸, 기둥 둘
    PN = (50 - 3) / 3
    for z in ROWS:
        for k in range(3):
            win(Nf, atN, bx + 1.5 + PN * (k + 0.5), PN * 0.66, z + 5)
    for k in (1, 2):
        xb = bx + 1.5 + PN * k
        m.box(round(xb - 1.75), round(xb + 1.75), o - 2, o, 0, T4, '!'); bricks(round(xb - 1.75), round(xb + 1.75), o - 2, o, 0, T4)
    # 남쪽 끝: 둥근 벽돌 기둥 둘(아래 진짜 도형) + 유리 현관(차양)
    m.paint(bx + 9, bx + 41, L - 1, L, 0, G - 2, 'F'); m.paint(bx + 10, bx + 40, L - 1, L, 0, G - 3, 'n'); m.paint(bx + 10, bx + 40, L - 1, L, G - 10, G - 3, 'G')
    for a in range(bx + 10, bx + 40, 6):
        m.paint(a, a + 1, L - 1, L, 0, G - 3, 'F')
    m.box(bx + 10, bx + 40, L, L + 5, G - 6, G - 3, 'l'); m.paint(bx + 10, bx + 40, L, L + 5, G - 6, G - 5, 'M')
    # 경사 처마(맨사드)를 두른 초록 평지붕: 처마 비탈은 아래 진짜 도형(det.roof), 여기는 안쪽 평지붕과 처마 밑 받침만
    m.box(bx + 6, bx + 44, o + 6, L - 6, T4 - 2, T4 + 4, '!')
    for x in range(bx + 6, bx + 44):
        for y in range(o + 6, L - 6):
            m.box(x, x + 1, y, y + 1, T4 + 4, T4 + 5, 'X' if (x * 7 + y * 13) % 41 == 0 else 'x')
    # 북서쪽 높은 동(위성 겹침: 몸통 북쪽 끝에서 약 2칸 남쪽, 서쪽으로 1칸 나옴)
    tx0, tx1, ty0, ty1, TT = bx - 18, bx + 16, o + 32, o + 77, T4 + 14
    m.box(tx0, tx1, ty0, ty1, 0, TT, '!'); bricks(tx0, tx1, ty0, ty1, 0, TT, rows=[3] + list(range(G, TT - 12, F)))
    m.paint(tx0, tx1, ty0, ty1, TT - 3, TT, 'h')
    for z in [3] + list(range(G, TT - 12, F)):
        for a in range(ty0 + 6, ty1 - 6, 12):
            arch(lambda a0, a1, z0, z1, c: m.paint(tx0, tx0 + 1, a0, a1, z0, z1, c), a, z + 5)
        for a in range(tx0 + 6, tx1 - 4, 12):
            arch(lambda a0, a1, z0, z1, c: m.paint(a0, a1, ty0, ty0 + 1, z0, z1, c), a, z + 5)
    for x in range(tx0, tx1):                             # 남쪽 면 작은 둥근 창(맨 위층)
        for z in range(TT - 16, TT - 6):
            if math.hypot(x + 0.5 - (tx0 + 10), z + 0.5 - (TT - 11)) < 3:
                m.paint(x, x + 1, ty1 - 1, ty1, z, z + 1, 'n')
    # 높은 동 우진각 지붕은 아래 진짜 도형(det.roof). 드론 30초는 짙은 회색(지상 사진은 초록, 영상을 따름)
    # 서쪽 면 둥근 발코니(높은 동 바로 남쪽, 몸통 서쪽 벽·높은 동 남쪽 벽 모서리가 중심): 사용자 교정(2026-12-14) — 흰 발코니는 위 두 층뿐이고
    # 맨 아래(벽돌 마당 높이 G)는 출입문, 그 앞 넓은 회색 부채꼴 계단(약 12단)이 마당으로 내려간다(드론 29초: 계단 반지름 ≈ 발코니의 2배, 위성 회색 부채꼴 반지름 약 34).
    # 맨 위는 초록 둥근 경사 지붕
    CXB, CYB, RB, RS0, RS1, NS = bx + 0.0, ty1 + 0.0, 17.0, 15.0, 34.0, 12
    ZY = G - 16                                           # 계단 아래 끝(벽돌 마당, 땅 +10 안팎). 층계참·계단은 아래 진짜 도형(det.fan)
    # 고해상 세부(2026-12-14 본관 방식). 드론 22·25·29·33초 + 위성(match/top-우정1관.png, 1복셀 ≈ 3.1픽셀)
    det = m.det = getattr(m, 'det', None) or Det()
    # 출입문 앞 층계참 + 부채꼴 계단 12단(매끈한 부채꼴 판, 콘크리트 디딤판·코 밝은 띠)
    det.fan(CXB, CYB, 0, G - 0.6, 0, RS0, 90, 180, 'W')
    det.fan(CXB, CYB, G - 0.6, G, 0, RS0, 90, 180, 'M', mat=0)
    d = (RS1 - RS0) / NS
    for k in range(NS):
        r0, zt = RS0 + k * d, G - (k + 1) * (G - ZY) / NS
        det.fan(CXB, CYB, 0, zt - 0.5, r0, r0 + d, 90, 180, 'W')
        det.fan(CXB, CYB, zt - 0.5, zt, r0, r0 + d - 0.3, 90, 180, 'M', mat=0)
        det.fan(CXB, CYB, zt - 0.5, zt + 0.08, r0 + d - 0.3, r0 + d, 90, 180, 'h')
    # 둥근 발코니 두 층: 앞선이 물결(드론 29초: 탑 쪽 큰 불룩 → 오목 → 몸통 쪽 작은 불룩), 흰 바닥판 + 흰 난간벽, 안쪽 유리 벽
    WV = (2.6, 1.6, -2 * math.pi * 1.6 * 0.25)
    for z in (G + F, G + 2 * F):
        det.fan(CXB, CYB, z - 2, z, 0, RB, 90, 180, 'H', wave=WV)
        det.fan(CXB, CYB, z, z + 8, RB - 1.0, RB, 90, 180, 'h', wave=WV)
        det.fan(CXB, CYB, z, z + 18, RB * 0.45, RB * 0.45 + 0.6, 90, 180, 'g', mat=2)
        for k in range(1, 6):                             # 유리 벽 세로 살
            a = math.radians(90 + 15 * k)
            det.bar((CXB + math.cos(a) * RB * 0.47, CYB + math.sin(a) * RB * 0.47, z), (CXB + math.cos(a) * RB * 0.47, CYB + math.sin(a) * RB * 0.47, z + 18), 0.25, 'N')
    det.fan(CXB, CYB, G, G + 18, RB * 0.45, RB * 0.45 + 0.6, 90, 180, 'n', mat=2)          # 1층 짙은 유리 출입문 벽
    for k in range(0, 7):
        a = math.radians(90 + 15 * k)
        det.bar((CXB + math.cos(a) * RB * 0.47, CYB + math.sin(a) * RB * 0.47, G), (CXB + math.cos(a) * RB * 0.47, CYB + math.sin(a) * RB * 0.47, G + 18), 0.3, 'F')
    det.fan(CXB, CYB, G + 18, G + 20, 0, RB * 0.45 + 1.5, 90, 180, 'h')
    # 맨 위 초록 둥근 경사 지붕(본 지붕 맨사드와 같은 짙은 초록 비탈 + 흰 처마 띠 + 안쪽 초록 평지붕)
    det.fan(CXB, CYB, T4 - 3, T4 - 1.6, 0, RB + 1.2, 90, 180, 'h')
    det.cyl(CXB, CYB, T4 - 1.6, T4 + 4.5, RB + 1.2, '#', seg=48, r1=RB - 6, a0=90, a1=180)
    det.fan(CXB, CYB, T4 - 1.6, T4 + 4.4, 0, RB - 6, 90, 180, 'x')
    # 네 모서리 둥근 벽돌 기둥(흰 띠는 창 아치 띠 높이). 남쪽 둘은 드론 22·25초, 북쪽 둘은 v5(북서)·p1(북동)
    for (cxp, cyp) in ((bx + 1.5, L - 1.5), (bx + 48.5, L - 1.5), (bx + 1.5, o + 1.5), (bx + 48.5, o + 1.5)):
        det.cyl(cxp, cyp, 0, T4 - 2, CR, '!', seg=40)               # 맨사드 처마 아래까지(드론 22초)
        for z in ROWS:
            det.cyl(cxp, cyp, z + 5 + WR, z + 7 + WR, CR + 0.25, 'h', seg=40)
    # 본 지붕 맨사드 처마(매끈한 비탈 + 흰 처마 띠)와 높은 동 우진각 지붕
    det.roof(bx - 2.4, bx + 52.4, o - 2.4, L + 2.4, T4 - 2.8, T4 - 1.9, 0.3, 0.3, 'H')
    det.roof(bx - 2, bx + 52, o - 2, L + 2, T4 - 2, T4 + 4.6, 8, 8, '#')
    det.roof(tx0 - 3.4, tx1 + 3.4, ty0 - 3.4, ty1 + 3.4, TT - 0.9, TT, 0.3, 0.3, 'H')
    det.roof(tx0 - 3, tx1 + 3, ty0 - 3, ty1 + 3, TT, TT + 11, 20, 20, ';')
    # 지붕 남쪽 흰 장대 + 꼭대기 등(위성 얼룩 자리, 설명 08)
    det.bar((bx + 22, o + 116, T4 + 5), (bx + 22, o + 116, T4 + 30), 0.35, 'H')
    det.sph(bx + 22, o + 116, T4 + 30, T4 + 31.2, 1.0, 'H')
    # 높은 동 뒤(북쪽) 본 지붕 위 실외기 넷 한 줄(위성 x +14~30·y 8~14, 드론 29·33초)
    for k in range(4):
        x0 = bx + 14 + k * 4.2
        det.box(x0, x0 + 3.8, o + 8, o + 14, T4 + 5, T4 + 11, 'l')
        det.cyl(x0 + 1.9, o + 11, T4 + 11, T4 + 11.3, 1.5, 'N', seg=20)
    # 높은 동 지붕 가운데 작은 환기통(위성 흰 점, 드론 22초)
    det.cyl((tx0 + tx1) / 2, (ty0 + ty1) / 2, TT + 10, TT + 15, 1.4, 'l', seg=16)
    det.cyl((tx0 + tx1) / 2, (ty0 + ty1) / 2, TT + 15, TT + 16, 2.0, 'M', seg=16)
    # 이름 글자 「우정1관 / Ivan Dorm for Boys」(사용자 사진 p1·q4, 2026-12-15): 동쪽(운동장 쪽) 면 남쪽에서 둘째 칸,
    # 맨 위층 창턱 아래 벽돌 벽. 폭 7.2(1.6 m, 창 폭의 약 0.6배). 글자 모양은 글꼴(campus_signs.py)
    D1W = 7.2                                             # q4: 위층 창턱 아래 벽돌의 위에서 0.35~0.64
    D1H = D1W * 0.3265 / 0.7
    det.img(bx + 50.3, (bays[6] + bays[7]) / 2, 74.5, 74.5 + D1H, D1W, 0, 'sign-dorm1.png', rect=True, depth=0.3)
    # 남쪽 끝 1층 초록빛 유리 기단(둥근 기둥 사이로 조금 나옴, 설명 08·드론 22초)
    det.box(bx + 9, bx + 41, L, L + 3, 0, G - 6, '4', mat=2)
    for a in range(bx + 9, bx + 42, 4):
        det.bar((a, L + 3, 0), (a, L + 3, G - 6), 0.25, 'M')
    return m


# 아름관: 위성사진 바닥(남쪽 앞면은 한 줄로 곧고, 북쪽 뒷면이 왼쪽 얕음 · 가운데 · 오른쪽 깊음으로 계단처럼 물러남, 7.7칸 × 6.7칸).
# 드론 영상 33초(위에서): 흰 벽 3층에 회색 판 세로 띠, 큰 창(회색 틀 + 초록빛 유리), 앞면 가운데에서 조금 오른쪽에 1~3층을 꿰뚫는 초록 격자 유리 계단실,
# 붉은 갈색 지붕 하나가 앞쪽을 덮고 뒤쪽 깊은 부분은 낮은 지붕, 오른쪽 뒤 날개는 붉은 벽돌 뒷벽
def areum():
    m = Model(123 + 8, 108 + 12, 120, PAL); o = 4
    T3 = G + 2 * F
    FY = o + 108
    # 위성 겹침: 남동쪽(x 95~123, y 62~)은 아름관이 아니다(바깥 계단과 우정1관 북서 동). 그래서 x 95~123 부분은 앞면이 y 62
    parts = ((0, 40, 55, 108), (40, 70, 31, 108), (70, 95, 1, 108), (95, 123, 1, 62))     # (x0, x1, 뒷벽 y, 앞벽 y)
    for (x0, x1, y0, y1) in parts:
        _walls(m, o + x0, o + x1, o + y0, o + y1, T3, 'H', 's', step=10, ww=8, glass='T', faces='nwe' if y1 == 108 else 'nwes')
    m.paint(o + 70, o + 123, o + 1, o + 2, 0, T3, 'I')    # 오른쪽 뒤 날개 벽돌 뒷벽
    # 드론 33초: 오른쪽 뒤 날개의 남쪽·동쪽 면(앞 지붕 오른쪽 옆으로 보이는 벽)은 주황 벽돌
    m.paint(o + 95, o + 123, o + 61, o + 62, 0, T3, 'I'); m.paint(o + 122, o + 123, o + 1, o + 62, 0, T3, 'I')
    for z in range(0, T3, 3):
        m.paint(o + 70, o + 123, o + 1, o + 2, z, z + 1, 'L')
        m.paint(o + 95, o + 123, o + 61, o + 62, z, z + 1, 'L'); m.paint(o + 122, o + 123, o + 1, o + 62, z, z + 1, 'L')
    # 앞면: 회색 판 세로 띠 + 큰 창 둘씩
    for z in [3] + list(range(G, T3 - 12, F)):
        for a in range(o + 4, o + 82, 19):
            if o + 64 <= a <= o + 84:
                continue
            m.paint(a, a + 14, FY - 1, FY, z + 5, z + 18, 'N'); m.paint(a + 1, a + 13, FY - 1, FY, z + 6, z + 17, 'T')
            m.paint(a + 1, a + 13, FY - 1, FY, z + 13, z + 17, '5'); m.paint(a + 7, a + 8, FY - 1, FY, z + 6, z + 17, 'N')
    for a in range(o + 1, o + 95, 19):
        if not (o + 64 <= a <= o + 86):
            m.paint(a, a + 3, FY - 1, FY, 3, T3, 'm')
    # 가운데 오른쪽 초록 격자 유리 계단실(앞으로 3 나옴)
    gx0, gx1 = o + 66, o + 84
    m.paint(gx0, gx1, FY - 1, FY, 0, T3, 'm'); m.carve(gx0 + 2, gx1 - 2, FY - 4, FY, 3, T3 - 2)
    for z in range(3, T3 - 2):
        for x in range(gx0 + 2, gx1 - 2):
            c = 'N' if (x - gx0) % 5 == 2 or z % 8 == 0 else ('4' if z < T3 * 0.6 else '5')
            m.put(x, FY - 5, z, c)
    m.paint(gx0 + 4, gx1 - 4, FY - 5, FY - 4, 3, 20, 'F'); m.paint(gx0 + 5, gx1 - 5, FY - 5, FY - 4, 3, 19, 'n')
    m.box(gx0 - 2, gx1 + 2, FY, FY + 6, G - 6, G - 3, 'l')
    # 이름 글자 「아름관」(사용자 사진 q1, 2026-12-15): 초록 유리 계단실 아래 끝, 1·2층 사이 회색 판에 금색 글자. 폭은 계단실 유리 폭의 약 0.9배(12).
    # 사진의 아래 작은 영문 줄은 해상도가 낮아 읽히지 않아 넣지 않는다. 글자 모양은 글꼴(campus_signs.py)
    det = m.det = getattr(m, 'det', None) or Det()
    det.box(gx0 + 2, gx1 - 2, FY - 5, FY, G - 1, G + 7, 'm')
    ARW = 12.0
    det.img((gx0 + gx1) / 2, FY + 0.3, G + 0.8, G + 0.8 + ARW * 0.2798 / 0.7, ARW, 90, 'sign-areum.png', rect=True, depth=0.3)
    # 지붕: 앞을 덮는 큰 우진각 + 뒤쪽 낮은 지붕 둘
    # 위성 겹침: 붉은 갈색 지붕은 앞쪽 x 0~95와 오른쪽 뒤 날개(y 1~62)
    roofs = [_hip(m, o + 70, o + 123, o + 1, o + 62, T3, 11, '/', ':', over=2, slope=0.4),
             _hip(m, o + 40, o + 95, o + 31, o + 58, T3, 11, '/', ':', over=2, slope=0.4),
             _hip(m, o, o + 95, o + 55, FY, T3, 14, '/', ':', over=3, slope=0.4)]

    # 고해상 세부(2026-12-14 본관 방식). 드론 22·25·29·33초 + 위성(match/top-아름관.png, 1복셀 ≈ 3.1픽셀)
    det = m.det = getattr(m, 'det', None) or Det()
    top = lambda x, y: max(f(x + 0.5, y + 0.5) for f in roofs) + 1
    # 하늘색 환기구 다섯(위성 파란 점 자리: 앞 지붕 서쪽 끝·가운데 단차·동쪽, 뒤 지붕 둘): 하늘색 상자 + 흰 모자
    for (vx, vy) in ((10, 69), (43, 70), (88, 72), (60, 35), (85, 31)):
        x, y = o + vx, o + vy; z = top(x, y) - 1
        det.box(x - 2.2, x + 2.2, y - 2.2, y + 2.2, z, z + 6, 'C')
        det.box(x - 2.8, x + 2.8, y - 2.8, y + 2.8, z + 6, z + 7, 'H')
        det.cyl(x, y, z + 7, z + 8.5, 1.0, 'H', seg=12)
    # 동쪽 단차 모서리(앞 동 동쪽 벽 · 뒤 날개 남쪽 벽돌 벽 사이)의 흰 쇠틀 설비 발코니: 실외기 넷이 남북으로 한 줄, 옆에 사다리(설명 07, 드론 22·25·33초, 위성 밝은 띠 y 47~73)
    fx0, fx1, fy0, fy1, fz = o + 95.5, o + 104.5, o + 50, o + 72, T3 + 2
    det.box(fx0, fx1, fy0, fy1, fz - 0.8, fz, 'l', mat=4)
    for (px, py) in ((fx0 + 0.4, fy1 - 0.4), (fx1 - 0.4, fy1 - 0.4), (fx0 + 0.4, o + 62.5), (fx1 - 0.4, o + 62.5)):
        det.bar((px, py, 0 if py > o + 62 else T3 - 14), (px, py, fz + 9), 0.4, 'H')
    det.rail([(fx0, fy0 + 0.3), (fx0, fy1 - 0.3), (fx1, fy1 - 0.3), (fx1, fy0 + 0.3)], fz, fz + 8, 'H', post=3.5, r=0.16)
    for k in range(4):
        y0 = fy0 + 1 + k * 5.2
        det.box(fx0 + 1, fx1 - 1, y0, y0 + 4.6, fz, fz + 7, 'l')
        det.cyl((fx0 + fx1) / 2, y0 + 2.3, fz + 7, fz + 7.3, 1.9, 'N', seg=20)
    for sx in (fx1 + 0.3, fx1 + 2.3):                     # 사다리(땅 → 발코니)
        det.bar((sx, fy1 - 3, 0), (sx, fy1 - 3, fz + 6), 0.2, 'H')
    for z in range(3, int(fz + 6), 3):
        det.bar((fx1 + 0.3, fy1 - 3, z), (fx1 + 2.3, fy1 - 3, z), 0.15, 'H')
    return m


# 창조관: 7.5칸 × 12칸, 지상 3층(나무위키). 드론 영상 27초: 남북으로 긴 연초록 둥근 지붕, 서쪽 긴 면은 황토 벽돌 칸 + 회색 돌판 칸(키 큰 창),
# 남쪽 끝에 처마 높이까지 올라온 흰 동(초록 평지붕·실외기, 서쪽 모서리 세로 짙은 유리 틈, 남쪽 면 작은 창), 그 위로 둥근 지붕 끝 벽(흰 테두리, 가운데 둥근 창).
# 북쪽 끝 면은 자료에 안 나와 흰 벽으로 둔다(추정)
def changjo():
    m = Model(120 + 8, 196 + 8, 140, PAL); o = 4
    WH, RISE = G + 2 * F, 26
    m.box(o, o + 120, o, o + 170, 0, WH, '8'); m.paint(o, o + 120, o, o + 170, 0, 3, 'W')
    for z in range(0, WH, 3):
        m.paint(o, o + 120, o, o + 170, z, z + 1, '9')
    det = m.det = getattr(m, 'det', None) or Det()
    # 2026-12-14 고해상: 긴 면을 드론 25~33초 + 나무위키 사진대로 나눈다(북 → 남): 작은 문·차양 / 벽돌 2칸 / 회색 돌판 큰 유리 칸(처마보다 높음)
    # / 벽돌 3칸(맨 남쪽 칸 1층이 현관·차양). 벽돌 칸은 1·2층 짙은 띠창 + 흰 돌 띠, 처마 밑에 초록 유리블록(아래가 층진 모양).
    # 동쪽 면(그물 우리 쪽)은 자료가 없어 서쪽과 같은 칸 나눔으로 둔다(추정)
    BAYS = (o + 19, o + 41, o + 95, o + 117, o + 139)     # 벽돌 칸 시작(폭 22)
    SY_A, SY_B = o + 63, o + 95                           # 돌판 칸
    for xx, west in ((o, True), (o + 119, False)):
        for z in (G - 2, G + F - 2):                      # 층 사이 흰 돌 띠
            m.paint(xx, xx + 1, o + 3, o + 166, z, z + 2, 'w')
        for k, a in enumerate(BAYS):
            door = west and k == 4
            for z in (7, G + 5):
                if door and z == 7:
                    continue
                m.paint(xx, xx + 1, a + 2, a + 20, z, z + 15, 'F')
                for q in range(4):
                    m.paint(xx, xx + 1, a + 3 + q * 4, a + 7 + q * 4 - (0 if q == 3 else 1), z + 1, z + 14, 'n')
                m.paint(xx, xx + 1, a + 1, a + 21, z - 1, z, 'w')
            for b in (a + 2, a + 13):                     # 초록 유리블록(나무위키 사진: 네모 아래에 좁은 단)
                m.paint(xx, xx + 1, b, b + 7, G + F + 10, G + F + 19, '4')
                m.paint(xx, xx + 1, b + 2, b + 5, G + F + 6, G + F + 10, '4')
                m.paint(xx, xx + 1, b + 3, b + 4, G + F + 3, G + F + 6, '4')
        # 돌판 칸: 벽에서 1 나오고 처마보다 5 높다. 두 층을 잇는 짙은 유리 둘 + 가운데 흰 기둥
        bx = xx - 1 if west else xx + 1
        m.box(min(bx, xx), max(bx, xx) + 1, SY_A, SY_B, 0, WH + 5, 'm')
        m.paint(bx, bx + 1, SY_A, SY_B, WH + 3, WH + 5, 'l'); m.paint(bx, bx + 1, SY_A, SY_B, 0, 3, 'W')
        for (ga, gb) in ((SY_A + 3, SY_A + 14), (SY_A + 18, SY_A + 29)):
            m.paint(bx, bx + 1, ga, gb, 6, WH - 6, 'F'); m.paint(bx, bx + 1, ga + 1, gb - 1, 7, WH - 7, 'n')
            m.paint(bx, bx + 1, ga, gb, G - 1, G + 1, 'F'); m.paint(bx, bx + 1, ga, gb, G + F - 1, G + F + 1, 'F')
            m.paint(bx, bx + 1, (ga + gb) // 2, (ga + gb) // 2 + 1, 7, WH - 7, 'F')
        m.paint(bx, bx + 1, SY_A + 15, SY_A + 17, 3, WH + 3, 'H')
    # 서쪽 현관(맨 남쪽 벽돌 칸 1층): 들어간 문 + 회색 차양(이름 글씨는 넣지 않는다) + 계단
    ea = BAYS[4]
    m.paint(o, o + 1, ea + 3, ea + 19, 0, G - 10, 'F'); m.paint(o, o + 1, ea + 5, ea + 17, 0, G - 11, '0')
    det.box(o - 7, o + 0.5, ea, ea + 22, G - 10, G - 2, '_')
    det.box(o - 7.2, o - 6.9, ea + 0.5, ea + 21.5, G - 9.2, G - 2.8, 'M')
    for k in range(3):
        det.box(o - 9 - k * 2.5, o, ea + 1, ea + 21, 0, 3.6 - k * 1.2, 'w')
    # 북쪽 끝 작은 문 + 흰 차양(드론 25초)
    m.paint(o, o + 1, o + 7, o + 14, 0, G - 9, 'F'); m.paint(o, o + 1, o + 8, o + 13, 0, G - 10, '0')
    det.box(o - 5, o + 0.5, o + 5, o + 16, G - 8, G - 6, 'H')
    # 둥근(배럴) 지붕: 진짜 반타원 원통(반폭 62, 높이 RISE, 축 남북) + 8복셀마다 골 + 양 끝 박공벽과 흰 테두리 + 남쪽 끝 둥근 창
    VX, VY0, VY1 = o + 60, o + 3, o + 166
    m.box(o, o + 120, o + 166, o + 170, 0, WH, 'c'); m.box(o, o + 120, o, o + 3, 0, WH, 'c')
    det.vault(VX, (VY0 + VY1) / 2, WH, WH + RISE, VY1 - VY0, 62, '1', rz=90)
    for yy in range(o + 8, o + 166, 8):
        det.vault(VX, yy + 0.5, WH, WH + RISE + 0.25, 0.7, 62.25, '2', rz=90)
    for (ya, yb) in ((o, o + 3), (o + 166, o + 170)):     # 박공벽은 베이지(드론 25초), 테두리만 흰색
        det.vault(VX, (ya + yb) / 2, WH, WH + RISE, yb - ya, 60, 'c', rz=90)
        det.vault(VX, (ya + yb) / 2, WH + RISE * 0.02, WH + RISE + 0.8, yb - ya - 0.6, 60.8, 'H', rz=90)
    for xx in (o - 2, o + 120):                           # 처마 물받이
        det.box(xx, xx + 2, o + 3, o + 166, WH - 1, WH + 1, '2')
    det.sph(VX, o + 170, WH + 14, WH + 14.35, 7, 'm', tilt=90)
    det.sph(VX, o + 170.1, WH + 14, WH + 14.35, 5.5, 'n', tilt=90)
    det.box(VX - 5.5, VX + 5.5, o + 170.3, o + 170.6, WH + 13.6, WH + 14.4, 'm')
    det.box(VX - 0.4, VX + 0.4, o + 170.3, o + 170.6, WH + 8.6, WH + 19.4, 'm')
    # 남쪽 흰 돌판 동(처마 높이, 초록 평지붕). 위성·드론 25초: 남쪽 면이 활처럼 둥글게 나온다 → 곧은 몸(복셀) + 둥근 앞면(부채꼴 판)
    SAG = 9.0                                             # 활 깊이(위성 눈대중)
    SY0, SY1 = o + 170, o + 196
    SYF = int(SY1 - SAG)
    m.box(o, o + 120, SY0, SYF, 0, WH, 'h'); m.paint(o, o + 120, SY0, SYF, 0, 3, 'W')
    for z in (G - 1, G + F - 1):
        m.paint(o, o + 120, SY0, SYF, z, z + 1, 'w')
    R = (60.0 ** 2 + SAG ** 2) / (2 * SAG); ccy = SY1 - R
    ha = math.degrees(math.asin(60.0 / R))
    det.fan(VX, ccy, 0, WH, R - SAG - 10, R, 90 - ha, 90 + ha, 'h', mat=0)
    det.fan(VX, ccy, 0, 3, R - 2, R + 0.3, 90 - ha, 90 + ha, 'W', mat=0)
    for z in (G - 1, G + F - 1):
        det.fan(VX, ccy, z, z + 1, R - 2, R + 0.15, 90 - ha, 90 + ha, 'w', mat=0)
    det.fan(VX, ccy, WH, WH + 1, R - SAG - 10, R - 2, 90 - ha, 90 + ha, 'x')
    det.fan(VX, ccy, WH, WH + 3, R - 2, R, 90 - ha, 90 + ha, 'H', mat=0)
    for z in (8, G + 6, G + F + 6):                       # 남쪽 면 가운데: 층마다 창 하나(드론 25초)
        det.box(VX - 6, VX + 6, SY1 - 0.4, SY1 + 0.3, z, z + 12, 'F'); det.box(VX - 5, VX + 5, SY1 - 0.2, SY1 + 0.45, z + 1, z + 11, 'n')
    for ya in (SY0 + 3, SY0 + 11):                        # 서쪽 면: 전 층을 잇는 짙은 유리 틈 둘(나무위키 사진)
        m.paint(o, o + 1, ya, ya + 6, 3, WH - 3, 'F'); m.paint(o, o + 1, ya + 1, ya + 5, 4, WH - 4, 'n')
        for z in (G, G + F):
            m.paint(o, o + 1, ya, ya + 6, z - 1, z + 1, 'F')
    for z in (8, G + 6, G + F + 6):
        m.paint(o + 119, o + 120, SY0 + 4, SY0 + 13, z, z + 12, 'F'); m.paint(o + 119, o + 120, SY0 + 5, SY0 + 12, z + 1, z + 11, 'g')
    _flat(m, o, o + 120, SY0, SYF, WH, rim=None)
    m.box(o, o + 2, SY0, SYF, WH, WH + 3, 'H'); m.box(o + 118, o + 120, SY0, SYF, WH, WH + 3, 'H')
    # 옥상 쇠 파이프 난간(둥근 앞면을 따라) + 박공벽 앞 실외기 2 + 2(위성)
    arc = [(VX + R * math.cos(math.radians(a)) * 0.995, ccy + R * math.sin(math.radians(a)) * 0.995) for a in np.linspace(90 + ha, 90 - ha, 13)]
    det.rail([(o + 1, SY0 + 1)] + arc + [(o + 119, SY0 + 1)], WH + 3, WH + 9, 'l', post=4.0, r=0.16)
    for ax in (o + 34, o + 43, o + 72, o + 81):
        _ac(m, ax, SY0 + 2, WH)
    return m


# 그린클럽: 위성사진(창조관 동쪽): 초록 그물 우리 7칸 × 9.2칸 + 남쪽 짙은 회색 박공지붕 클럽하우스(6.7칸 × 2.7칸) + 그 남동쪽 붉은 우진각 지붕 건물.
# 드론 영상 27초: 그물은 사방·윗면을 다 덮고 철 기둥이 서 있으며 높이는 창조관 둥근 지붕보다 조금 낮다
def greenclub():
    m = Model(150, 230, 100, PAL)
    NX, NY, NH = 112, 146, 84
    for x in range(NX):
        for y in range(NY):
            ex, ey = x in (0, NX - 1), y in (0, NY - 1)
            px_, py_ = x % 28 == 0 or x == NX - 1, y % 29 == 0 or y == NY - 1
            if ex or ey:
                for z in range(NH):
                    a = y if ex else x
                    if (ex and py_) or (ey and px_):          # 나무위키 사진: 초록 철탑(격자 기둥)
                        m.put(x, y, z, '#' if (z // 4) % 2 else '$')
                    elif a % 6 == 0 or z % 6 == 0 or z == NH - 1:
                        m.put(x, y, z, '3')
            elif (x % 6 == 0 or y % 6 == 0):
                m.put(x, y, NH - 1, '3')
            if px_ and py_ and not (ex or ey):
                m.put(x, y, NH - 1, '#')
    # 클럽하우스(박공지붕, 용마루는 동서)
    cx0, cx1, cy0, cy1, CH = 22, 130, 142, 186, 24
    m.box(cx0, cx1, cy0, cy1, 0, CH, 'I'); m.paint(cx0, cx1, cy0, cy1, 0, 3, 'W')   # 나무위키 사진: 붉은 주황 벽돌, 짙은 너와 박공지붕, 흰 문
    for z in range(0, CH, 3):
        m.paint(cx0, cx1, cy0, cy1, z, z + 1, 'L')
    for a in range(cx0 + 6, cx1 - 12, 16):
        m.paint(a, a + 10, cy1 - 1, cy1, 6, 18, 'F'); m.paint(a + 1, a + 9, cy1 - 1, cy1, 7, 17, 'g')
    det = m.det = getattr(m, 'det', None) or Det()       # 박공지붕: 진짜 비탈 면(동서 용마루) + 너와 골 + 박공 벽돌 세모
    GX0, GX1, GY0, GY1 = cx0 - 2, cx1 + 2, cy0 - 3, cy1 + 3
    GR = (GY1 - GY0) / 2 * 0.5; gm = (GY0 + GY1) / 2
    det.box(GX0, GX1, GY0, GY1, CH - 0.6, CH, 'l')
    det.roof(GX0, GX1, GY0, GY1, CH, CH + GR, 0, (GY1 - GY0) / 2, 'z')
    for xg in (cx0, cx1):                                  # 박공 끝 벽(세모)
        for k in range(int(GR)):
            hw_ = (GR - k - 0.5) / GR * ((cy1 - cy0) / 2)
            det.box(xg - 0.5, xg + 0.5, gm - hw_, gm + hw_, CH + k, CH + k + 1, 'I')
    for xr in range(cx0, cx1 + 1, 4):
        for ys in (GY0, GY1):
            det.bar((xr, ys, CH + 0.2), (xr, gm, CH + GR + 0.2), 0.25, 'Z')
    det.bar((GX0, gm, CH + GR + 0.3), (GX1, gm, CH + GR + 0.3), 0.6, 'Z')
    m.box(68, 84, cy1, cy1 + 4, 0, 20, 'H'); m.paint(71, 81, cy1 + 3, cy1 + 4, 0, 16, 'l'); m.paint(75, 77, cy1 + 3, cy1 + 4, 0, 16, 'm')   # 흰 현관
    # 붉은 우진각 지붕 건물
    rx0, rx1, ry0, ry1, RH = 86, 140, 176, 226, 26
    m.carve(rx0 - 3, rx1 + 3, ry0 - 3, ry1 + 3, 0, 60)
    m.box(rx0, rx1, ry0, ry1, 0, RH, 'c'); m.paint(rx0, rx1, ry0, ry1, 0, 3, 'W')
    for a in range(rx0 + 6, rx1 - 8, 12):
        m.paint(a, a + 8, ry1 - 1, ry1, 7, 19, 'F'); m.paint(a + 1, a + 7, ry1 - 1, ry1, 8, 18, 'g')
    for a in range(ry0 + 6, ry1 - 8, 12):
        m.paint(rx0, rx0 + 1, a, a + 8, 7, 19, 'F'); m.paint(rx0, rx0 + 1, a + 1, a + 7, 8, 18, 'g')
    _hip(m, rx0, rx1, ry0, ry1, RH, 14, '(', ')', over=3)
    m.box((rx0 + rx1) // 2 - 6, (rx0 + rx1) // 2 + 6, (ry0 + ry1) // 2 - 4, (ry0 + ry1) // 2 + 4, RH + 10, RH + 16, 'H')
    return m


# 학술정보관: 5.5칸 × 8.2칸. 드론 영상 34~44초(본관 서쪽 건너편): 회색 금속판 벽 3층, 초록 평지붕과 흰 난간벽, 실외기 줄, 흰 작은 관측 돔,
# 남서쪽 모서리는 한 층 높은 동
def library():
    """위성 겹침: 북동 모서리가 파인 네모(파인 곳 x 74~88, y 0~22), 흰 관측 돔은 파인 곳 바로 서쪽. 남서쪽 한 층 높은 동(드론 38·41초)"""
    m = Model(88 + 8, 131 + 8, 120, PAL); o = 4
    T3 = G + 2 * F
    NX, NY = o + 74, o + 22                               # 파인 곳 서쪽 끝·남쪽 끝
    _walls(m, o, o + 88, NY, o + 131, T3, 'm', 'M', step=11, ww=7)
    _walls(m, o, NX, o, NY + 1, T3, 'm', 'M', step=11, ww=7, faces='nwe')
    # 나무위키 정면 사진: 회색 판 벽의 굵은 기둥·층 띠 격자, 칸마다 아래는 붉은 벽돌 판(층 높이의 약 40%), 위는 짙은 틀 창(세로 살)
    def facade(P, a0, a1):
        P(a0, a1, 0, T3, 'M')
        n = max(1, round((a1 - a0) / 17.0)); bw = (a1 - a0) / float(n)
        for i in range(n):
            b0, b1 = int(a0 + i * bw) + 3, int(a0 + (i + 1) * bw) - 2
            for zb, fh in ((0, G), (G, F), (G + F, F)):
                sp, z0 = zb + int(fh * 0.4), zb + (4 if zb == 0 else 2)
                P(b0, b1, z0, sp, 'I')
                for z in range(z0, sp, 3):
                    P(b0, b1, z, z + 1, 'L')
                P(b0, b1, sp, zb + fh - 2, 'F'); P(b0 + 1, b1 - 1, sp + 1, zb + fh - 3, 'n')
                for c in range(b0 + 4, b1 - 1, 4):
                    P(c, c + 1, sp + 1, zb + fh - 3, 'F')
                P(b0 + 1, b1 - 1, zb + fh - 6, zb + fh - 3, 'g')
        P(a0, a1, 0, 2, '_'); P(a0, a1, T3 - 4, T3, 'm')
    PY = lambda yy: (lambda a0, a1, z0, z1, c: m.paint(a0, a1, yy, yy + 1, z0, z1, c))
    PX = lambda xx: (lambda a0, a1, z0, z1, c: m.paint(xx, xx + 1, a0, a1, z0, z1, c))
    facade(PY(o + 130), o, o + 88); facade(PY(o), o, NX); facade(PY(NY), NX, o + 88)
    facade(PX(o), o, o + 131); facade(PX(NX - 1), o, NY)
    # 동쪽 면(주차장 쪽, 2026-12-15 사용자 사진: 본관 현관 둥근 계단 옆에서 서쪽을 봄). 굵은 기둥 사이 6칸, 창 높이는 층 띠가 아니라
    # 사진에서 잼: 땅 ↔ 지붕 난간 위(81) 사이 비율로 1층 창 10~21, 2층 창 33~44, 3층 창 58~67(원근 때문에 ±2쯤 틀릴 수 있다).
    # 붉은 벽돌 판은 바둑무늬: 가운데 두 칸(남쪽에서 3·4번째)은 2·3층 창 사이, 나머지 칸은 1·2층 창 사이와 3층 창 위,
    # 모든 칸 1층 창 아래(맨 남쪽 칸은 나무에 가려 안 보여 대칭으로 둠). 창은 좁은·넓은·좁은 세 판.
    # 현관은 남쪽에서 4번째 칸 1층: 들어간 유리 두 짝 문(네 판, 1층 창 높이까지)과 그 위로 조금 나온 회색 이름 띠(글자는 사진에서 읽히지 않음)
    EA0, EA1, EX = NY, o + 131, o + 87
    P = PX(EX)
    P(EA0, EA1, 0, T3, 'M')
    ebw = (EA1 - EA0) / 6.0
    for i in range(6):                                     # i = 0이 북쪽 칸
        b0, b1 = int(EA0 + i * ebw) + 3, int(EA0 + (i + 1) * ebw) - 2
        mid = i in (2, 3)
        for z0, z1 in [(2, 10)] + ([(44, 58)] if mid else [(21, 33), (67, 73)]):
            if i == 2 and z0 == 2:
                continue                                   # 현관 칸
            P(b0, b1, z0, z1, 'I')
            for z in range(z0, z1, 3):
                P(b0, b1, z, z + 1, 'L')
        for z0, z1 in ((10, 21), (33, 44), (58, 67)):
            if i == 2 and z0 == 10:
                continue
            P(b0, b1, z0, z1, 'F'); P(b0 + 1, b1 - 1, z0 + 1, z1 - 1, 'n')
            P(b0 + 3, b0 + 4, z0 + 1, z1 - 1, 'F'); P(b1 - 4, b1 - 3, z0 + 1, z1 - 1, 'F')
    P(EA0, EA1, 0, 2, '_'); P(EA0, EA1, T3 - 4, T3, 'm')
    DB0, DB1 = int(EA0 + 2 * ebw) + 3, int(EA0 + 3 * ebw) - 2
    m.carve(EX, EX + 1, DB0, DB1, 0, 21)                   # 현관: 벽 한 칸 들어간 유리문
    PD = PX(EX - 1)
    PD(DB0, DB1, 0, 21, 'F'); PD(DB0 + 1, DB1 - 1, 1, 20, 'n')
    for c in (DB0 + 3, (DB0 + DB1) // 2, DB1 - 4):
        PD(c, c + 1, 1, 20, 'F')
    m.box(EX + 1, EX + 2, int(EA0 + 2 * ebw), int(EA0 + 3 * ebw) + 1, 21, 28, 'M')   # 이름 띠(기둥 가운데에서 기둥 가운데까지)
    m.paint(EX + 1, EX + 2, int(EA0 + 2 * ebw), int(EA0 + 3 * ebw) + 1, 21, 22, 'm')
    _flat(m, o, o + 88, NY, o + 131, T3, rim='l')
    _flat(m, o, NX, o, NY + 2, T3, rim='l')
    m.carve(o + 2, NX - 2, NY - 1, NY + 2, T3 + 1, T3 + 3)  # 두 지붕 사이 난간 턱 없앰
    # 한 층 높은 동: 위성(정사영)에서 서쪽 벽에 붙어 지붕 가운데쯤(북쪽 벽 그림자 y 50~54) 가로로 놓였고, 드론 36·42초에도 그 남쪽에
    # 아래 지붕(실외기·홈통 끝)이 더 있다. 폭 x 0~58, 깊이 y 54~80(위성). 회색 판 벽에 작은 창, 초록 지붕 + 쇠 난간
    RX0, RX1, RY0, RY1, RH = o, o + 58, o + 54, o + 80, 22
    m.box(RX0, RX1, RY0, RY1, T3, T3 + RH, 'l')
    for a in range(RX0, RX1, 9):
        m.paint(a, a + 1, RY0, RY1, T3, T3 + RH, 'm')
    for a in range(RX0 + 10, RX1 - 6, 16):                 # 작은 창
        m.paint(a, a + 5, RY1 - 1, RY1, T3 + 8, T3 + 14, 'F'); m.paint(a + 1, a + 4, RY1 - 1, RY1, T3 + 9, T3 + 13, 'n')
    m.paint(RX0, RX0 + 1, RY0 + 16, RY0 + 21, T3 + 8, T3 + 14, 'F'); m.paint(RX0, RX0 + 1, RY0 + 17, RY0 + 20, T3 + 9, T3 + 13, 'n')
    _flat(m, RX0, RX1, RY0, RY1, T3 + RH, rim=None)
    m.box(RX0 + 26, RX0 + 31, RY0 + 12, RY0 + 17, T3 + RH + 1, T3 + RH + 2, 'X')   # 지붕 점검구(드론 36초)
    # 고해상 세부(2026-12-14 본관 방식). 자리는 드론 36초 화면에서 지붕 테두리 기준 상대 위치로 읽었다(가로 약 10.7픽셀/복셀,
    # 세로는 원근으로 줄어 개수·크기로 맞춤): 아래 rx, ry는 지붕 북서 모서리(o, o)에서 잰 값
    det = m.det = getattr(m, 'det', None) or Det()
    R = lambda rx, ry: (o + rx, o + ry)
    # 쇠 파이프 난간: 아래 지붕 테두리(난간벽 위) + 높은 동 네 변
    det.rail([R(0.8, 0.8), R(73.2, 0.8), R(73.2, 22.8), R(87.2, 22.8), R(87.2, 130.2), R(0.8, 130.2), R(0.8, 0.8)], T3 + 3, T3 + 8, 'l', post=3.5, r=0.14)
    det.rail([(RX0 + 0.6, RY0 + 0.6), (RX1 - 0.6, RY0 + 0.6), (RX1 - 0.6, RY1 - 0.6), (RX0 + 0.6, RY1 - 0.6), (RX0 + 0.6, RY0 + 0.6)], T3 + RH + 1, T3 + RH + 7, 'l', post=2.2, r=0.16)
    det.bar((RX0 + 12, RY0 + 6, T3 + RH + 1), (RX0 + 12, RY0 + 6, T3 + RH + 16), 0.35, 'N')    # 가로등
    det.sph(RX0 + 12, RY0 + 6, T3 + RH + 16, T3 + RH + 17.5, 1.2, 'h')
    # 흰 빗물 홈통: 높은 동 남쪽 면 위에서 아래 지붕까지(드론 36·42초)
    det.bar((RX0 + 28, RY1 + 0.6, T3 + RH + 1), (RX0 + 28, RY1 + 0.6, T3 + 3), 0.5, 'H')
    det.bar((RX0 + 28, RY1 + 0.6, T3 + 3), (RX0 + 28, RY1 + 2.5, T3 + 1.2), 0.5, 'H')

    def unit(x0, x1, y0, y1, h=8):                        # 위로 바람 내는 실외기(위에서 팬 두 개)
        m.box(x0, x1, y0, y1, T3 + 1, T3 + 1 + h, 'l'); m.paint(x0, x1, y0, y1, T3 + h, T3 + 1 + h, 'h')
        cx = (x0 + x1) / 2.0
        for cy in ((y0 * 3 + y1) / 4.0, (y0 + y1 * 3) / 4.0) if (y1 - y0) >= (x1 - x0) else ((y0 + y1) / 2.0,):
            det.cyl(cx, cy, T3 + 1 + h, T3 + 1.4 + h, min(x1 - x0, y1 - y0) * 0.36, 'N', seg=20)
    # 자리: 위성(정사영)의 흰 덩이·긴 줄 + 드론 36초의 순서(서쪽 줄 넷 | 낮은 덕트 받침 | 동쪽 줄 둘, 북동에 초록 덮개)
    for k in range(4):                                    # 가운데 서쪽 줄 넷
        unit(*R(38, 45), *R(8 + k * 8, 15 + k * 8))
    m.box(*R(46, 49), *R(9, 44), T3 + 1, T3 + 3, 'M')  # 사이 낮은 덕트 받침
    m.box(*R(50, 55), *R(9, 17), T3 + 1, T3 + 4, 'X')    # 초록 장비 덮개
    for k in range(2):                                    # 가운데 동쪽 줄 둘
        unit(*R(50, 56), *R(22 + k * 8, 29 + k * 8))
    for k in range(2):                                    # 서쪽 큰 실외기 한 쌍(위성 x 13~28, y 29~37)
        unit(*R(13 + k * 8, 20 + k * 8), *R(29, 37), h=9)
    unit(*R(11, 16), *R(40, 46), h=6)
    det.vault(*R(29.5, 45), T3 + 1, T3 + 5, 13, 2.6, '4', mat=2)           # 초록 반투명 아치 덮개(위성 x 23~36, y 43~47)
    for c, n in ((71, 2), (79, 3)):                       # 동쪽 가장자리 두 줄(움푹 들어간 곳 남쪽, 드론 36초)
        for k in range(n):
            unit(*R(c, c + 6), *R(24 + k * 7, 30 + k * 7))
    unit(*R(28, 33), *R(81, 86), h=5)                     # 높은 동 남쪽 아래 지붕의 작은 실외기(드론 36초 아래 끝)
    # 흰 천체 관측 돔: 흰 원통 받침 + 반구, 가운데 여닫이 틈(드론 34~44초: 받침이 돔 반지름만큼 높다)
    DCX, DCY = R(62, 13)
    det.cyl(DCX, DCY, T3 + 1, T3 + 10, 7.2, 'H', seg=48)
    det.sph(DCX, DCY, T3 + 10, T3 + 10 + 7.2, 7.2, 'H', gap_az=250, gap=10)
    det.sph(DCX, DCY, T3 + 10, T3 + 10 + 6.6, 6.6, 'F')
    det.ring(DCX, DCY, T3 + 10, 7.25, 0.25, 'l')
    # 움푹 들어간 곳(북동)의 작은 초록 반투명 아치 캐노피: 돔 바로 동쪽, 지붕보다 낮다(드론 38·42초)
    det.vault(*R(81, 11), T3 - 12, T3 - 3, 21, 5.5, '4', rz=90, mat=2)
    det.box(*R(75, 87), *R(0.5, 21.5), T3 - 13, T3 - 12, 'l')
    return m


# 본관 ㄷ자 마당 앞 둥근 초록 유리 지붕 계단(드론 영상 23초 확대): 마당 가운데 칸 앞에서 아래 길로 휘어 내려가는 계단 통로를
# 반원 단면 초록 유리 지붕(흰 갈빗대)이 덮는다. 바닥 52×44(3.3칸 × 2.8칸), 휜 정도·높이는 영상 눈대중(추정)
def main_stair():
    W, D = 52, 44
    m = Model(W, D, 30, PAL)
    cx, cy, r0, r1 = W - 2.0, 2.0, 27.0, 41.0
    rm, hw = (r0 + r1) / 2, (r1 - r0) / 2
    for x in range(W):
        for y in range(D):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            if not (r0 <= r <= r1) or dx > 0 or dy < 0:
                continue
            ang = math.degrees(math.atan2(dy, -dx))       # 0 = 서쪽, 90 = 남쪽
            d = r - rm
            step = int(ang // 9)
            m.box(x, x + 1, y, y + 1, 0, 1 + (step % 2), 'h' if step % 2 else 'w')    # 계단 디딤판
            if abs(d) > hw - 1.5:                         # 양옆 낮은 벽
                m.box(x, x + 1, y, y + 1, 0, 9, 'l')
            hz = 9 + int(math.sqrt(max(hw * hw - d * d, 0)) * 0.9)
            rib = abs(ang % 12) < 1.6
            nv = np.array([dx / r * d / hw, dy / r * d / hw, 1.0])
            m.put(x, y, hz, 'H' if rib else ('5' if d < 0 else '4'), n=nv / np.linalg.norm(nv))
            if rib and abs(d) > hw - 1.5:
                m.box(x, x + 1, y, y + 1, 9, hz, 'H')
    return m


# 아름관 앞 바깥 계단(드론 29·33초): 아름관 앞면 초록 유리 계단실 앞에서 남쪽으로 학습관 마당(한 단 아래)까지 내려가는 계단,
# 흰 판 지붕이 계단을 따라 세 토막으로 층층이 덮는다. 폭은 유리 계단실 폭(약 1.2칸). 그린 단위(실제 높이로 0.7배 줄기 전): 높이 차 20
def areum_stair():
    W, D, DROP = 20, 46, 20
    m = Model(W, D, DROP + 22, PAL)
    top = lambda y: DROP if y < 10 else (0 if y >= 40 else DROP - 2 * ((y - 10) // 3 + 1))
    for y in range(D):
        z = top(y)
        m.box(2, W - 2, y, y + 1, 0, max(z, 1), 'w')
        m.paint(2, W - 2, y, y + 1, max(z, 1) - 1, max(z, 1), 'h' if (y - 10) % 3 == 0 and 10 <= y < 40 else 'w')
        for x in (0, 1, W - 2, W - 1):                    # 양옆 낮은 벽
            m.box(x, x + 1, y, y + 1, 0, max(z, 0) + 5, 'l')
    for (y0, y1) in ((0, 15), (15, 30), (30, D)):         # 흰 판 지붕 세 토막 + 기둥
        hz = max(top(y) for y in range(y0, y1)) + 17
        m.box(0, W, y0, y1, hz, hz + 1, 'H'); m.paint(0, W, y0, y0 + 1, hz, hz + 1, 'l')
        for y in range(y0, y1, 4):
            m.paint(0, W, y, y + 1, hz, hz + 1, 'h')
        for (x, y) in ((0, y0), (W - 1, y0), (0, y1 - 1), (W - 1, y1 - 1)):
            m.box(x, x + 1, y, y + 1, max(top(y), 0) + 5, hz, 'H')
    return m


# 교문: 안내도 ①(수일로 쪽 길 양옆). 길 양쪽에 비스듬히 잘린 회색 돌 문주가 둘씩(키 큰 것 + 낮은 것) 마주 선다. 사진 자료가 없어 안내도 그림을 따른다.
# 글자·로고 없음. 가운데 길 폭 약 3.2칸
def gate():
    m = Model(96, 20, 40, PAL)

    def slab(x0, x1, za, zb, y0=4, y1=13):
        for x in range(x0, x1):
            t = (x - x0 + 0.5) / (x1 - x0)
            zt = int(za + (zb - za) * t)
            m.box(x, x + 1, y0, y1, 0, zt, '?')
            m.paint(x, x + 1, y0, y1, zt - 1, zt, '^'); m.paint(x, x + 1, y0, y1, 0, 2, '^')
        m.paint(x0, x0 + 1, y0, y1, 0, 60, '^'); m.paint(x1 - 1, x1, y0, y1, 0, 60, '^')
    slab(4, 13, 30, 22); slab(15, 21, 15, 10, 6, 11)
    slab(83, 92, 22, 30); slab(75, 81, 10, 15, 6, 11)
    return m


# 정자: 버스 주차장 옆(나무위키 「정자 및 주변」 사진·드론 영상 57초). 육각 평면, 갈색 육모 지붕(꼭대기 뾰족), 기둥 사이는 트였고 낮은 마루와 난간만 있다
def pavilion():
    m = Model(40, 40, 40, PAL)
    hexd = lambda dx, dy: max(abs(dx) * 0.866 + abs(dy) * 0.5, abs(dy))
    for x in range(40):
        for y in range(40):
            dx, dy = x + 0.5 - 20, y + 0.5 - 20
            r = hexd(dx, dy)
            if r < 13:
                m.box(x, x + 1, y, y + 1, 0, 3, 'o')
            if 11.5 <= r < 12.5 and not (dy > 9 and abs(dx) < 4):
                m.put(x, y, 8, '%')
                if (x + y) % 3 == 0: m.box(x, x + 1, y, y + 1, 3, 8, '%')
            if r < 12.5:
                m.put(x, y, 18, '%')
    for k in range(6):
        ang = math.radians(k * 60 + 30)
        x, y = int(round(19 + 11.5 * math.cos(ang))), int(round(19 + 11.5 * math.sin(ang)))
        m.box(x, x + 2, y, y + 2, 3, 19, '%')
    det = m.det = getattr(m, 'det', None) or Det()       # 육모 지붕: 진짜 육각뿔(밑 반지름 18 → 꼭대기, 비탈 0.7) + 내림마루 + 꼭지
    RR = 18 / 0.866
    det.cyl(20, 20, 18.6, 19.2, RR, 'U', seg=6)
    det.cyl(20, 20, 19.2, 19.2 + 18 * 0.7, RR, 'U', seg=6, r1=0.4)
    for k in range(6):
        a = math.radians(k * 60 + 30)                     # three 육각 꼭짓점(남 90°부터 60°마다) = 기둥 자리
        det.bar((20 + RR * math.cos(a), 20 + RR * math.sin(a), 19.4), (20, 20, 19.2 + 18 * 0.7), 0.45, 'u')
    det.cyl(20, 20, 31.5, 35, 1.0, 'k', seg=12)
    return m


# 해태 돌상: 진입로 양쪽(드론 영상 57~75초). 앞뒤로 긴 돌 받침(위아래 테두리) 위에 웅크리고 앉은 돌짐승, 몸은 높이보다 앞뒤가 길다
def lion():
    """드론 65~74초: 진입로 양쪽 회색 화강암 받침(사람 허리 높이) 위에 길을 보고 선 짙은 회색 돌 해태(네 다리로 서서 고개를 든 모습)"""
    m = Model(14, 18, 20, PAL)
    m.box(2, 12, 2, 16, 0, 1, '^'); m.box(3, 11, 3, 15, 1, 6, '?'); m.box(2, 12, 2, 16, 6, 7, '^')
    for (lx, ly) in ((4, 4), (8, 4), (4, 11), (8, 11)):                # 다리
        m.box(lx, lx + 2, ly, ly + 2, 7, 11, '`')
    m.box(4, 10, 4, 13, 10, 14, '`'); m.paint(4, 10, 4, 13, 13, 14, '~')   # 몸통
    m.box(5, 9, 3, 5, 13, 15, '~')                                     # 꼬리 말림
    m.box(3, 11, 11, 15, 12, 18, '`'); m.paint(3, 11, 11, 15, 16, 18, '~')   # 갈기 머리(고개 듦)
    m.box(5, 9, 14, 17, 13, 16, '`')                                   # 주둥이
    m.paint(5, 6, 16, 17, 15, 16, 'F'); m.paint(8, 9, 16, 17, 15, 16, 'F')
    m.put(4, 12, 18, '~'); m.put(9, 12, 18, '~')                       # 귀
    return m


# 정원 달문: 드론 영상 75~90초. 짙은 갈색 담에 바닥까지 트인 ∩ 모양 둥근 문(사람이 지나간다), 그 왼쪽 뒤로 조금 떨어져
# 은색 쇠 테 아치 터널(윗부분만 반투명 초록 덮개, 옆은 트임)
def moongate():
    m = Model(84, 26, 24, PAL)
    gx0, gx1, gy0, gy1, GH = 60, 80, 17, 20, 16
    for x in range(gx0, gx1):
        for z in range(GH):
            dx = x + 0.5 - (gx0 + gx1) / 2
            if abs(dx) < 6 and (z < 8 or math.hypot(dx, z + 0.5 - 8) < 6):
                continue
            m.box(x, x + 1, gy0, gy1, z, z + 1, '&' if z % 3 else '*')
    m.box(gx0 - 1, gx1 + 1, gy0 - 1, gy1 + 1, GH, GH + 1, '&')
    tx0, tx1, ty0, ty1 = 2, 48, 3, 15
    cyy, R = (ty0 + ty1) / 2, 6.0
    det = m.det = getattr(m, 'det', None) or Det()       # 초록 통로 지붕: 진짜 반원통 + 6복셀마다 쇠 테(반원) + 다리
    det.vault((tx0 + tx1) / 2, cyy, 5, 5 + R, tx1 - tx0, R, '=')
    for x in list(range(tx0, tx1, 6)) + [tx1 - 1]:
        det.vault(x + 0.5, cyy, 5, 5 + R + 0.3, 0.6, R + 0.3, '+')
        for yy in (cyy - R + 0.4, cyy + R - 0.4):
            det.box(x + 0.2, x + 0.8, yy - 0.3, yy + 0.3, 0, 5.2, '+')
    for x in range(tx0, tx1):                             # 양옆 아래 가로대
        m.put(x, ty0, 3, '+'); m.put(x, ty1 - 1, 3, '+')
    return m


# 구령대 + 구름다리(2026-12-15 사용자 "운동장이랑 본관 사이에 구령대랑 구름다리"). 2026-12-15 사용자 "사진에서 점 찍어서 해": 아래 값은 모두 점을 찍어 잰 것.
# - 바닥 자리: 네이버 위성(흰 틀 X 57.65~60.35·Y 35.2~36.45, 그 남쪽 좁은 흰 단 X 58~60·Y 36.45~37.1, 청록 띠 X 58.4~59.0·Y 37.1~40).
# - 앞 모양: 사용자 사진(운동장 북쪽에서 거의 정면, 원본 4032 px의 x 1474~1901): 폭 427 px = 9.45 m(위성)로 잡으면
#   지붕 위 4.58 m, 무대 0.71 m, 트인 곳 위 끝 가운데 3.74 m·양 끝 3.05 m(넓은 활 모양), 뒷벽 반원 창은 동쪽에서 폭의 0.31~0.52, 높이 약 1.7~2.8 m.
# - 남쪽: 사용자 사진(본관 뒤 길에서 동쪽): 구령대 남쪽은 운동장 높이의 단(스테인리스 난간)이고, 그 옆에 청록 반투명 지붕의 다리가 운동장 높이로 붙는다.
#   다리는 그 단에서 본관 뒤 길 위를 건너 본관 북쪽 벽으로 간다(다리 높이 = 운동장, 지붕 경사는 사진 한 장뿐이라 대략).
# 바닥 = 본관 뒤 길(−16). 그리는 높이 = 실제 / 0.7
def podium():
    m = Model(52, 80, 60, PAL)
    M = 1 / 0.21875 / 0.7                                # m → 그리는 단위
    FL = 23                                              # 운동장(실제 16)
    UP = round(FL + 0.71 * M)                            # 무대
    SPR, CRN, TOPZ = FL + 3.05 * M, FL + 3.74 * M, round(FL + 4.58 * M)
    X0, X1, Y0, Y1, WT = 4, 48, 3, 22, 2
    hw = (X1 - X0) / 2 - WT
    cx = (X0 + X1) / 2
    for x in range(X0, X1):
        dx = abs(x + 0.5 - cx)
        side = dx >= hw
        top_open = SPR + (CRN - SPR) * math.sqrt(max(0.0, 1 - (dx / hw) ** 2)) if not side else 0
        for y in range(Y0, Y1):
            m.box(x, x + 1, y, y + 1, 0, UP, 'H')
            if side or y >= Y1 - WT:
                m.box(x, x + 1, y, y + 1, UP, TOPZ, 'H')
            else:
                m.box(x, x + 1, y, y + 1, int(round(top_open)), TOPZ, 'H')
    for x in range(X0, X1):                               # 안쪽 면(뒷벽·천장·옆벽 안쪽)은 그늘이라 한 단 어두운 흰색(사진)
        dx = abs(x + 0.5 - cx)
        if dx < hw:
            zo = int(round(SPR + (CRN - SPR) * math.sqrt(max(0.0, 1 - (dx / hw) ** 2))))
            m.paint(x, x + 1, Y1 - WT, Y1 - WT + 1, UP, zo, 'w')
            m.paint(x, x + 1, Y0 + 1, Y1 - WT, zo, zo + 1, 'w')
        elif dx < hw + 1:
            m.paint(x, x + 1, Y0 + 1, Y1 - WT, UP, TOPZ - 2, 'w')
    m.paint(X0 + WT, X1 - WT, Y0, Y1 - WT, UP - 1, UP, '3')   # 초록 무대 바닥
    m.paint(X0, X1, Y0, Y1, TOPZ - 1, TOPZ, '2')          # 회청록 평지붕(위성·드론)
    W = X1 - X0                                           # 뒷벽 반원 창(트임): 동쪽에서 폭의 0.31~0.52(북쪽에서 본 사진의 왼쪽), 아래 끝 1.7 m, 위 끝 2.8 m
    wx0, wx1 = X1 - 0.52 * W, X1 - 0.31 * W
    wr = (wx1 - wx0) / 2; wc = (wx0 + wx1) / 2
    zb, zt = FL + 1.7 * M, FL + 2.8 * M
    zc = zt - wr
    for x in range(X0, X1):
        for z in range(int(zb), int(zt) + 1):
            dx = x + 0.5 - wc
            if abs(dx) < wr and (z + 0.5 < zc or math.hypot(dx, z + 0.5 - zc) < wr):
                m.solid[x, Y1 - WT:Y1, z] = False
    sw = round(0.2 * W)                                   # 앞 양 끝 초록 계단(사진: 폭의 약 0.2씩)
    for xs, xe in ((X0 + WT, X0 + WT + sw), (X1 - WT - sw, X1 - WT)):
        for k, y in enumerate(range(0, Y0)):
            zt_ = FL + (UP - FL) * (k + 1) / (Y0 + 1)
            m.box(xs, xe, y, y + 1, 0, int(round(zt_)), 'H')
            m.paint(xs, xe, y, y + 1, int(round(zt_)) - 1, int(round(zt_)), '3')
    # 남쪽 단(운동장 높이, 위성 흰 띠) + 스테인리스 난간(사진)
    LX0, LX1, LY0, LY1 = 10, 42, Y1, 33
    m.box(LX0, LX1, LY0, LY1, 0, FL, 'h'); m.paint(LX0, LX1, LY0, LY1, FL - 1, FL, '?')
    for a_ in range(LX0 + 2, LX1 - 2, 6):
        m.paint(a_, a_ + 1, LY1 - 1, LY1, 0, FL - 1, 'w')
    det = m.det = getattr(m, 'det', None) or Det()
    RH = 1.1 * M
    BX0, BX1 = 16, 26
    det.rail([(LX0 + 0.3, LY0), (LX0 + 0.3, LY1 - 0.3), (BX0, LY1 - 0.3)], FL, FL + RH, 'l', post=2.5, r=0.12)
    det.rail([(BX1, LY1 - 0.3), (LX1 - 0.3, LY1 - 0.3), (LX1 - 0.3, LY0)], FL, FL + RH, 'l', post=2.5, r=0.12)
    # 구름다리: 운동장 높이 바닥, 짙은 틀 + 청록 반투명 벽, 청록 반투명 박공 지붕(사진)
    BY0, BY1, WH = LY1, 80, 2.4 * M
    det.box(BX0, BX1, BY0, BY1, FL - 3, FL, 'M')
    det.box(BX0 + 0.6, BX1 - 0.6, BY0, BY1, FL - 3.6, FL - 3, 'N')
    for xx in (BX0, BX1 - 0.35):
        det.box(xx, xx + 0.35, BY0, BY1, FL, FL + WH, '4')
    for yy in list(range(BY0, BY1, 5)) + [BY1 - 0.4]:
        for xx in (BX0 + 0.2, BX1 - 0.2):
            det.box(xx - 0.3, xx + 0.3, yy - 0.3, yy + 0.3, FL, FL + WH, 'F')
    for xx in (BX0 + 0.2, BX1 - 0.2):
        for zz in (FL + 0.3, FL + RH, FL + WH - 0.2):
            det.bar((xx, BY0, zz), (xx, BY1, zz), 0.28, 'F')
    det.roof(BX0 - 0.6, BX1 + 0.6, BY0, BY1, FL + WH, FL + WH + 0.7 * M, (BX1 - BX0) / 2 + 0.6, 0, '4')
    return m


# 운동장 시설(2026-12-15 사용자 "운동장이랑 우정2관 사이에 초록색 그물벽" + 사용자 사진): 북쪽 골대 뒤 공 막이 그물벽
# (네이버 위성 기둥 줄 X 56.0~64.5·Y 15.85, 사진: 연두색 네모 쇠기둥(중간 이음판), 아래 약 1.2 m는 짙은 청록 골 진 보호판, 그 위 초록 그물,
# 높이는 우정2관 3층 창 가운데쯤 ≈ 7 m(사진 원근으로 잰 추정)), 축구 골대 둘(파란 보호대 감은 기둥, 은색 가로대, 흰 그물, 자리는 골라인 가운데)
def field_gear():
    m = Model(160, 300, 52, PAL)
    det = m.det = getattr(m, 'det', None) or Det()
    WX0, WX1, WY, WH, PAD = 16, 152, 5.6, 46, 8
    m.box(WX0, WX1, 5, 6, 0, 1, '^')                       # 받침 턱
    det.box(WX0, WX1, WY - 0.25, WY + 0.25, 1, PAD, '6')  # 짙은 청록 보호판
    for k in range(int((WX1 - WX0) / 2.2)):                # 보호판 세로 골
        x = WX0 + 1.1 + k * 2.2
        det.box(x - 0.2, x + 0.2, WY + 0.2, WY + 0.45, 1.5, PAD - 0.5, '#')
    n = 15
    for k in range(n + 1):                                # 연두 네모 쇠기둥 + 이음판
        x = WX0 + (WX1 - WX0) * k / n
        det.box(x - 0.6, x + 0.6, WY + 0.3, WY + 1.5, 0, WH + 1, 'E')
        for zz in (PAD + 12, PAD + 26):
            det.box(x - 0.9, x + 0.9, WY + 0.2, WY + 1.8, zz, zz + 0.6, 'E')
    det.bar((WX0, WY + 0.9, WH), (WX1, WY + 0.9, WH), 0.3, 'E')
    det.bar((WX0, WY + 0.9, PAD), (WX1, WY + 0.9, PAD), 0.25, 'E')
    for k in range(int((WX1 - WX0) / 2.3) + 1):            # 그물(약 0.5 m 눈)
        x = WX0 + k * 2.3
        det.bar((x, WY, PAD), (x, WY, WH), 0.06, '#')
    z = PAD + 1.6
    while z < WH:
        det.bar((WX0, WY, z), (WX1, WY, z), 0.06, '#'); z += 3.2
    GW, GD, GH, R = 33.5, 8.0, 16.0, 0.3                  # 7.32 m × 2 m 깊이 × 2.44 m(그리는 높이)
    for gy, sg in ((14.4, -1), (289.6, 1)):
        x0, x1, yb = 80 - GW / 2, 80 + GW / 2, gy + sg * GD
        for x in (x0, x1):
            det.cyl(x, gy, 0, GH, R, 'l', seg=12)
            det.cyl(x, gy, 0, GH * 0.7, R * 2.6, 'C', seg=16)   # 파란 보호대
            det.bar((x, gy, GH), (x, gy + sg * 3, GH), R * 0.8, 'l')
            det.bar((x, gy + sg * 3, GH), (x, yb, 0), R * 0.6, 'm')
            det.bar((x, gy, 0.2), (x, yb, 0.2), R * 0.6, 'm')
        det.bar((x0, gy, GH), (x1, gy, GH), R, 'l')
        det.bar((x0, gy + sg * 3, GH), (x1, gy + sg * 3, GH), R * 0.6, 'm')
        det.bar((x0, yb, 0.2), (x1, yb, 0.2), R * 0.6, 'm')
        for k in range(1, 12):                            # 흰 그물: 뒤 비탈 면의 가는 줄
            x = x0 + GW * k / 12
            det.bar((x, gy + sg * 3, GH), (x, yb, 0.3), 0.07, 'H')
        for k in range(1, 5):
            t = k / 5
            det.bar((x0, gy + sg * (3 + (GD - 3) * t), GH * (1 - t)), (x1, gy + sg * (3 + (GD - 3) * t), GH * (1 - t)), 0.07, 'H')
    return m


# ---------------------------------------------------------------- 실제 높이
# 드론 23초 화면을 운동장 선으로 푼 카메라로 재면 우정2관 위층이 16.6복셀(3.65 m)인데 그리는 단위는 24다(약 1.45배).
# 그린 모델을 세로 10층마다 3층씩 빼서 0.7배로 줄인다. 빼는 층은 바로 아래 층과 가장 같은 층(벽 가운데)이라
# 1복셀 띠·창틀 같은 경계는 남는다. 가로(위성 바닥)는 그대로다.
REAL_H = 0.7


def _real_height(m, keep=7, block=10):
    sol, col = m.solid, m.col
    diff = np.zeros(m.Z)
    for z in range(1, m.Z):
        a, b = sol[:, :, z], sol[:, :, z - 1]
        diff[z] = (a != b).sum() + ((col[:, :, z] != col[:, :, z - 1]).any(-1) & a & b).sum()
    order = (5, 2, 8, 3, 7, 1, 9, 4, 6, 0)                 # 값이 같으면 띄엄띄엄 뺀다
    drop = []
    for z0 in range(0, m.Z, block):
        zs = [z for z in range(z0, min(z0 + block, m.Z)) if z > 0]
        n = int(round(len(range(z0, min(z0 + block, m.Z))) * (block - keep) / block))
        zs.sort(key=lambda z: (diff[z], order.index(z - z0)))
        drop += zs[:n]
    ks = np.array(sorted(set(range(m.Z)) - set(drop)))
    n = Model(m.X, m.Y, len(ks), PAL)
    n.solid, n.col, n.rnorm = sol[:, :, ks].copy(), col[:, :, ks].copy(), m.rnorm[:, :, ks].copy()
    n.ground = m.ground
    n.keep = ks                                           # 남긴 층(그리는 단위 z) → 진짜 도형 높이 바꾸기에 쓴다
    n.det = getattr(m, 'det', None)
    return n


# 사용자 결정(2026-12-14): 미터당 픽셀 3배 = 캐릭터 키가 실제 사람 키(1.75 m). 그리는 좌표는 그대로 두고 다 그린 모델을
# 가로·세로·높이 모두 SCALE배로 키운다. 겹치기·지형 시안 도구는 SCALE = 1로 바꿔 옛 단위로 쓴다.
SCALE = 3


class _Big:
    """키운 모델(voxlib.render가 읽는 필드만). 둥근 면 법선은 float16으로 줄여 메모리를 아낀다"""
    def __init__(self, m, k):
        self.X, self.Y, self.Z = m.X * k, m.Y * k, m.Z * k
        rep = lambda a: np.repeat(np.repeat(np.repeat(a, k, 0), k, 1), k, 2)
        self.solid = rep(m.solid)
        self.col = rep(m.col)
        self.rnorm = rep(m.rnorm.astype(np.float16))
        g = m.ground
        self.ground = None if g is None else (lambda wx, wy: g(wx / k, wy / k))


def _thin(b, m, k):
    """그린 단위 1칸 두께의 선·판을 키운 뒤 1복셀로 줄인다(k = 3일 때 가운데 한 겹만 남김).
    - 색 선: 양옆이 모두 찬 칸이고 색이 둘 다 다르면(벽돌 줄눈·창틀·띠·창살) 바깥 두 겹을 이웃 색으로 칠한다.
    - 세운 얇은 판·기둥: 가로로 양옆이 모두 비고 위나 아래로 이어졌으면(난간 살·유리판) 바깥 두 겹을 비운다."""
    sol, col = m.solid, m.col
    for ax in (2, 1, 0):
        def sh(a, d):
            r = np.zeros_like(a)
            src = [slice(None)] * a.ndim; dst = [slice(None)] * a.ndim
            if d > 0:
                src[ax] = slice(0, -1); dst[ax] = slice(1, None)
            else:
                src[ax] = slice(1, None); dst[ax] = slice(0, -1)
            r[tuple(dst)] = a[tuple(src)]
            return r
        sp, sn, cp, cn = sh(sol, 1), sh(sol, -1), sh(col, 1), sh(col, -1)
        line = sol & sp & sn & (cp != col).any(-1) & (cn != col).any(-1)
        if ax == 2:
            plate = np.zeros_like(sol)                    # 가로 판(처마·기운 태양광)은 두께 그대로
        else:                                             # 세운 판·기둥만(위나 아래가 이어진 칸)
            up = np.zeros_like(sol); up[:, :, :-1] = sol[:, :, 1:]
            dn = np.zeros_like(sol); dn[:, :, 1:] = sol[:, :, :-1]
            plate = sol & ~sp & ~sn & (up | dn)
        rep = lambda a: np.repeat(np.repeat(np.repeat(a, k, 0), k, 1), k, 2)
        for j, cc in ((0, cp), (k - 1, cn)):
            sl = [slice(None)] * 3; sl[ax] = slice(j, None, k); sl = tuple(sl)
            # 이 겹의 모양: 다른 두 축은 k배, 이 축은 원래 크기
            def rep2(a):
                for o in (0, 1, 2):
                    if o != ax:
                        a = np.repeat(a, k, o)
                return a
            L, P = rep2(line), rep2(plate)
            bc = b.col[sl]; bs = b.solid[sl]
            bc[L] = rep2(cc)[L]
            bs[P] = False
    return b


def _upscale(m, k):
    return m if k == 1 else _thin(_Big(m, k), m, k)


def _realize(fn):
    @functools.wraps(fn)
    def build():
        return _upscale(_real_height(fn()), SCALE)
    return build


for _n in ('main_hall', 'dorm2', 'research', 'study', 'dining', 'council', 'dorm1', 'areum', 'changjo', 'greenclub', 'library',
           'gate', 'pavilion', 'lion', 'moongate', 'main_stair', 'areum_stair', 'podium', 'field_gear'):
    globals()[_n] = _realize(globals()[_n])


ALL = {_k: (_f, _a, _b, (_w * SCALE, _h * SCALE)) for _k, (_f, _a, _b, (_w, _h)) in {'campus-main': (main_hall, None, None, (27, 10)), 'campus-dorm2': (dorm2, None, None, (16, 5)), 'campus-research': (research, None, None, (12, 20)),
       'campus-study': (study, None, None, (4.7, 14.5)), 'campus-dining': (dining, None, None, (7, 9)), 'campus-council': (council, None, None, (4.8, 2.8)),
       'campus-dorm1': (dorm1, None, None, (3.1, 9.2)), 'campus-areum': (areum, None, None, (7.7, 6.75)), 'campus-changjo': (changjo, None, None, (7.5, 12.25)),
       'campus-greenclub': (greenclub, None, None, (9.4, 14.4)), 'campus-library': (library, None, None, (5.5, 8.2)),
       'campus-gate': (gate, None, None, (6, 2.5)), 'campus-pavilion': (pavilion, None, None, (2.5, 2.5)), 'campus-lion': (lion, None, None, (1, 1)),
       'campus-moongate': (moongate, None, None, (5, 1.25)), 'campus-mstair': (main_stair, None, None, (3.25, 2.75)), 'campus-astair': (areum_stair, None, None, (1.25, 2.875)),
       'campus-podium': (podium, None, None, (3.25, 5)), 'campus-field': (field_gear, None, None, (10, 18.75))}.items()}
