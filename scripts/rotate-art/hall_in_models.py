"""마을회관 1·2층 실내 가구 8방향 모델과 놓는 자리(돌려 보는 시점, scene.ts hallFurniture).
1복셀 = 1픽셀(≈ 7 cm). 실내 가구 키는 캐릭터(화면 24px = 1.7 m)와 맞게 화면 높이로 정한다: 복셀 높이 = 실제 m / 0.07 / 0.785.
앞은 +y. 놓는 자리 PLACE의 face는 앞이 보는 땅 방향(0 남 +y, 2 동 +x, 4 북, 6 서), 게임은 그림 방향 번호에 (8 - face) % 8을 더한다.
바닥 그림(scripts/hall-art/floor.py)은 PLACE가 덮는 벽 칸(Y)을 바닥으로 그린다."""
import numpy as np
from voxlib import Model
from prop_models import ell, blob

P = {'k': '#2a2135', 'w': '#f4f1ea', 'W': '#d9d3c6', 's': '#c8ced3', 'S': '#9aa1a7', 'z': '#6f7880', 'Z': '#4a5058',
     'b': '#1f4fa3', 'B': '#2f6fd0', 'e': '#e3e6ea', 'E': '#9fcfe0', 'n': '#22262e', 'N': '#2d55c8', 'g': '#cfe6f2', 'G': '#9fb7c4',
     'r': '#d9473f', 'R': '#9c3434', 'y': '#f2c14e', 'Y': '#b08a32', 'v': '#7ccf7a', 'V': '#3fa86a', 'u': '#5b8def', 'U': '#3d7fd0',
     'o': '#ff7a3a', 'p': '#a8754c', 'P': '#8a5a3a', 'D': '#5a3a24', 't': '#ddd8cc', 'T': '#aaa497', 'c': '#4a5464', 'C': '#2c333e',
     'm': '#7a4a8a', 'M': '#5e3670', 'l': '#c9a54a', 'L': '#e6c96f', 'a': '#a0603c', 'A': '#7f4a2e', 'f': '#4f7d3a', 'F': '#3f6b30', 'q': '#86b85c',
     'x': '#d9c7ad', 'X': '#efe2cc', 'h': '#ffd36b', 'i': '#ff8fc8', 'j': '#7dff9a', 'd': '#bdb6aa', 'O': '#d9d3c8', 'Q': '#8f897f'}


def vend(kind):
    """자판기(폭 22, 깊이 13, 키 33 ≈ 1.8 m): 몸통 + 앞면 진열창(상품 네 줄) + 버튼·투입구 + 꺼내는 곳"""
    body, face = ('b', 'B') if kind == 'blue' else ('e', 'E')
    m = Model(22, 14, 34, P)
    m.box(0, 22, 0, 13, 0, 33, body)
    m.box(1, 21, 12, 13, 0, 33, face if kind == 'blue' else 'e')
    m.box(2, 15, 13, 14, 12, 30, 'g')                                   # 진열창
    goods = ('w', 'r', 'y', 'v') if kind == 'blue' else ('a', 'P', 'w', 'a')
    for i, c in enumerate(goods):
        z = 13 + i * 4
        m.box(2, 15, 13, 14, z, z + 1, 'S')
        for x in range(3, 15, 3):
            m.box(x, x + 2, 13, 14, z + 1, z + 3, c)
    m.box(16, 20, 13, 14, 18, 28, 'k'); m.box(17, 19, 13, 14, 20, 21, 'o' if kind == 'blue' else 'S')
    m.box(17, 19, 13, 14, 23, 24, 'y'); m.box(17, 19, 13, 14, 25, 26, 'y')
    m.box(3, 15, 13, 14, 3, 7, 'n')                                     # 꺼내는 곳
    m.box(0, 22, 0, 13, 33, 34, 'S')
    return m


def fridge():
    """음료 냉장고(폭 22, 깊이 12, 키 33): 검은 몸통 + 유리문 선반 셋(병) + 파란 머리판"""
    m = Model(22, 13, 34, P)
    m.box(0, 22, 0, 12, 0, 33, 'n')
    m.box(0, 22, 0, 12, 28, 33, 'N'); m.paint(0, 22, 11, 12, 31, 32, 'u')
    m.box(2, 20, 12, 13, 3, 27, 'g')
    for i, z in enumerate((5, 12, 19)):
        m.box(2, 20, 12, 13, z, z + 1, 'G')
        for k, x in enumerate(range(3, 19, 3)):
            m.box(x, x + 2, 12, 13, z + 1, z + 5, ('r', 'y', 'v', 'u')[(i + k) % 4])
    m.box(19, 20, 12, 13, 10, 20, 'S')
    return m


def bin_(lid):
    m = Model(13, 12, 17, P)
    m.box(0, 13, 0, 12, 0, 15, 's'); m.box(0, 13, 0, 12, 0, 3, 'S')
    m.box(0, 13, 0, 12, 15, 17, lid); m.box(4, 9, 3, 9, 16, 17, 'Z')
    m.box(2, 11, 11, 12, 11, 12, lid)
    return m


def water():
    m = Model(11, 11, 28, P)
    m.box(0, 11, 0, 11, 0, 18, 'w'); m.paint(0, 11, 0, 11, 0, 2, 'W')
    m.box(3, 5, 10, 11, 10, 12, 'r'); m.box(6, 8, 10, 11, 10, 12, 'U')
    m.box(2, 9, 10, 11, 5, 6, 'S')
    ell(m, 5.5, 5.5, 3.6, 3.6, 18, 27, 'U'); ell(m, 5.5, 5.5, 2.4, 2.4, 27, 28, 'u')
    return m


def long_table():
    """스탠딩 테이블(길이 90, 폭 10, 키 15 ≈ 1.05 m) + 컵·메모"""
    m = Model(90, 10, 17, P)
    for x in (3, 44, 85):
        m.box(x, x + 2, 4, 6, 0, 14, 'z')
    m.box(0, 90, 0, 10, 14, 16, 's'); m.paint(0, 90, 9, 10, 14, 15, 'S')
    m.box(20, 23, 3, 6, 16, 17, 'w'); m.box(60, 66, 2, 7, 16, 17, 'w')
    return m


def plant():
    m = Model(16, 16, 30, P)
    for z in range(10):
        ell(m, 8, 8, 5 - z * 0.12, 5 - z * 0.12, z, z + 1, 'a' if z < 9 else 'A')
    blob(m, 8, 8, 18, 7, 7, 9, lambda x, y, z, nz: 'q' if nz > 0.6 else ('f' if nz > -0.2 else 'F'))
    return m


def counter():
    """라면가게 카운터(길이 60, 폭 12, 키 14) + 육수 솥 + 그릇. 앞(+y) = 손님 쪽"""
    m = Model(60, 13, 22, P)
    m.box(0, 60, 0, 12, 0, 13, 'P'); m.box(0, 60, 11, 12, 0, 13, 'D')
    m.box(0, 60, 0, 13, 13, 15, 'p')
    ell(m, 12, 5, 4, 4, 15, 21, 'S'); ell(m, 12, 5, 3, 3, 21, 22, 's')
    for x in (30, 40, 50):
        m.box(x, x + 5, 4, 9, 15, 17, 'w'); m.box(x + 1, x + 4, 5, 8, 17, 18, 'r')
    return m


def stool():
    m = Model(8, 8, 12, P)
    m.box(3, 5, 3, 5, 0, 9, 'D'); ell(m, 4, 4, 3.5, 3.5, 9, 11, 'r')
    return m


def box_(n=1):
    m = Model(12, 10, 8 * n + 1, P)
    for k in range(n):
        m.box(0, 12, 0, 10, k * 8, k * 8 + 7, 'x'); m.paint(0, 12, 0, 10, k * 8 + 6, k * 8 + 7, 'X')
        m.box(5, 7, 0, 10, k * 8, k * 8 + 7, 'X')
    return m


GLOWS = {'gold': 'h', 'pink': 'i', 'green': 'j'}


def desk(laptops=(), mess=False):
    """긴 탁자(길이 44, 폭 26, 키 14) + 노트북. laptops: (끝 0 왼쪽·1 오른쪽, 줄 0 뒤·1 앞, 빛 이름)"""
    m = Model(44, 26, 22, P)
    for (x, y) in ((2, 2), (40, 2), (2, 22), (40, 22)):
        m.box(x, x + 2, y, y + 2, 0, 13, 'z')
    m.box(0, 44, 0, 26, 13, 15, 't'); m.paint(0, 44, 25, 26, 13, 14, 'T')
    for (side, row, glow) in laptops:
        x0 = 2 if side == 0 else 32
        y0 = 4 if row == 0 else 16
        m.box(x0, x0 + 10, y0, y0 + 7, 15, 16, 's')
        sx = x0 + 9 if side == 0 else x0
        m.box(sx, sx + 1, y0, y0 + 7, 16, 22, 'k')
        m.box(sx - 1 if side == 0 else sx + 1, sx if side == 0 else sx + 2, y0 + 1, y0 + 6, 17, 21, GLOWS[glow])
    if mess:
        for (x, y, c) in ((14, 6, 'v'), (22, 18, 'r'), (28, 8, 'w'), (18, 12, 'y')):
            m.box(x, x + 3, y, y + 3, 15, 19 if c in 'vr' else 17, c)
    return m


def office_chair():
    m = Model(10, 10, 20, P)
    m.box(4, 6, 4, 6, 0, 8, 'C')
    m.box(1, 9, 1, 9, 8, 10, 'c')
    m.box(1, 9, 0, 2, 10, 19, 'C')                                  # 등받이(뒤 = -y)
    return m


def rack():
    """옷 걸이(길이 58, 키 28): 봉 + 양쪽 기둥 + 걸린 옷 열넷(앞뒤 두 줄)"""
    m = Model(58, 12, 30, P)
    cols = ['r', 'y', 'u', 'v', 'w', 'C', 'm', 'i', 'E']
    for x in (0, 56):
        m.box(x, x + 2, 5, 7, 0, 28, 'z'); m.box(x - 2 if x else 0, x + 4, 3, 9, 0, 1, 'Z')
    m.box(0, 58, 5, 7, 27, 28, 's')
    for i in range(8):
        x = 4 + i * 6
        for (y0, y1) in ((1, 5), (7, 11)):
            c = cols[(i * 4 + y0) % len(cols)]
            m.box(x, x + 5, y0, y1, 12, 26, c); m.paint(x, x + 5, y0, y1, 24, 26, 'w' if c != 'w' else 'W')
    return m


def mirror():
    m = Model(26, 5, 34, P)
    m.box(0, 26, 0, 5, 0, 2, 'Y')
    m.box(1, 25, 1, 3, 2, 33, 'l'); m.box(3, 23, 3, 4, 4, 31, 'g')
    m.box(6, 7, 3, 4, 20, 26, 'w'); m.box(9, 10, 3, 4, 14, 16, 'w')
    return m


def fitting():
    """탈의실(30×30, 키 36): 뒤·옆 벽 + 앞(+y) 커튼"""
    m = Model(30, 30, 38, P)
    m.box(0, 30, 0, 2, 0, 36, 'W'); m.box(0, 2, 0, 30, 0, 36, 'W'); m.box(28, 30, 0, 30, 0, 36, 'W')
    m.box(0, 30, 0, 30, 36, 38, 'S')
    for x in range(2, 28):
        m.box(x, x + 1, 27 + (x % 2), 28 + (x % 2), 2, 34, 'm' if (x // 2) % 2 else 'M')
    return m


def stairs():
    """계단(가로 48 × 세로 96, 동쪽 +x로 오른다): 단 아홉 + 남북 난간"""
    m = Model(48, 96, 40, P)
    for i in range(9):
        x0 = i * 5
        z = 4 + i * 3
        c = '#cfc8bc'
        m.box(x0, 48, 4, 92, 0, z, 'd' if i % 2 else 'O')
        m.paint(x0, x0 + 1, 4, 92, z - 1, z, 'w')
    for y in (2, 92):
        m.box(0, 48, y, y + 2, 0, 3, 'P')
        for i in range(10):
            x = min(46, i * 5)
            m.box(x, x + 1, y, y + 2, 3 + i * 3, 13 + i * 3, 'D')
        for x in range(48):
            m.box(x, x + 1, y, y + 2, 12 + int(x * 0.6), 14 + int(x * 0.6), 'p')
    return m


def pedestal(gold=False):
    top, body, dark = ('L', 'l', 'Y') if gold else ('O', 'd', 'Q')
    m = Model(14, 14, 18, P)
    m.box(0, 14, 0, 14, 0, 3, dark); m.box(2, 12, 2, 12, 3, 14, body)
    m.box(1, 13, 1, 13, 14, 17, top)
    m.box(4, 10, 12, 13, 7, 10, 'l' if not gold else 'w')
    return m


def infodesk():
    m = Model(22, 13, 18, P)
    m.box(0, 22, 0, 13, 0, 14, 'P'); m.paint(0, 22, 12, 13, 0, 14, 'D')
    for x in (4, 10, 16):
        m.box(x, x + 1, 12, 13, 2, 12, 'D')
    m.box(0, 22, 0, 13, 14, 16, 'p')
    m.box(3, 11, 3, 8, 16, 17, 'w'); m.box(14, 17, 4, 7, 16, 19, 'l')
    m.box(19, 20, 2, 3, 16, 22, 'Z'); m.box(18, 21, 1, 4, 22, 23, 'V')
    return m


ALL = {
    'hall-vend-blue': ((lambda: vend('blue')), None, None, (2, 1)),
    'hall-vend-white': ((lambda: vend('white')), None, None, (2, 1)),
    'hall-fridge': (fridge, None, None, (2, 1)),
    'hall-bin-blue': ((lambda: bin_('U')), None, None, (1, 1)),
    'hall-bin-green': ((lambda: bin_('V')), None, None, (1, 1)),
    'hall-bin-grey': ((lambda: bin_('S')), None, None, (1, 1)),
    'hall-water': (water, None, None, (1, 1)),
    'hall-longtable': (long_table, None, None, (2, 1)),
    'hall-plant': (plant, None, None, (2, 1)),
    'hall-counter': (counter, None, None, (2, 1)),
    'hall-stool': (stool, None, None, (1, 1)),
    'hall-box': (box_, None, None, (1, 1)),
    'hall-box2': ((lambda: box_(2)), None, None, (1, 1)),
    'hall-desk': (desk, None, None, (2, 1)),
    'hall-desk7a': ((lambda: desk([(0, 0, 'gold')])), None, None, (2, 1)),
    'hall-desk7b': ((lambda: desk([(1, 0, 'gold')])), None, None, (2, 1)),
    'hall-desk8a': ((lambda: desk([(0, 0, 'pink'), (1, 0, 'pink'), (0, 1, 'green')], True)), None, None, (2, 1)),
    'hall-desk8b': ((lambda: desk([(0, 0, 'pink'), (1, 0, 'green'), (1, 1, 'pink')], True)), None, None, (2, 1)),
    'hall-chair': (office_chair, None, None, (1, 1)),
    'hall-rack': (rack, None, None, (2, 1)),
    'hall-mirror': (mirror, None, None, (1, 1)),
    'hall-fitting': (fitting, None, None, (2, 1)),
    'hall-stairs': (stairs, None, None, (0, 0)),
    'hall-pedestal': (pedestal, None, None, (2, 1)),
    'hall-pedestal-gold': ((lambda: pedestal(True)), None, None, (2, 1)),
    'hall-infodesk': (infodesk, None, None, (2, 1)),
}

T = 16


def tile(tx, ty, w=1, h=1):
    return (tx * T, ty * T, w * T, h * T)


# (모델, 맵, x, y, 폭, 높이(월드 px), face). 맵 'both'는 1·2층 공용(오른쪽 계단 구역)
PLACE = [
    ('hall-vend-blue', 'hall', 17, 17, 13, 22, 2), ('hall-vend-white', 'hall', 17, 41, 13, 22, 2),
    ('hall-bin-blue', 'hall', 162, 18, 12, 13, 2), ('hall-bin-green', 'hall', 162, 32, 12, 13, 2), ('hall-bin-grey', 'hall', 162, 46, 12, 13, 2),
    ('hall-fridge', 'hall', 227, 17, 12, 22, 6), ('hall-fridge', 'hall', 227, 41, 12, 22, 6),
    ('hall-water', 'hall', 163, 99, 11, 11, 2),
    ('hall-longtable', 'hall', 147, 179, 10, 90, 6),
    ('hall-plant', 'hall', *tile(1, 15), 0), ('hall-plant', 'hall', *tile(8, 15), 0),
    ('hall-counter', 'hall', 166, 232, 60, 12, 4),
    *[('hall-stool', 'hall', x, 218, 8, 8, 0) for x in (172, 188, 204, 220)],
    ('hall-box2', 'hall', 178, 196, 12, 10, 0), ('hall-box', 'hall', 214, 198, 12, 10, 0),
    ('hall-desk7a', 'hall', 258, 189, 44, 26, 0), ('hall-desk7b', 'hall', 258, 237, 44, 26, 0),
    ('hall-desk8a', 'hall', 338, 189, 44, 26, 0), ('hall-desk8b', 'hall', 338, 237, 44, 26, 0),
    *[('hall-chair', 'hall', x, y, 10, 10, f) for (x, f) in ((245, 2), (305, 6), (325, 2), (385, 6)) for y in (190, 206, 238, 254)],
    ('hall-rack', 'hall', 403, 194, 58, 28, 0), ('hall-rack', 'hall', 403, 226, 58, 28, 0),
    ('hall-mirror', 'hall', 486, 194, 10, 44, 6),
    ('hall-fitting', 'hall', *tile(29, 15, 2, 2), 6),
    ('hall-stairs', 'both', 608, 176, 48, 96, 0),
    *[('hall-pedestal-gold', 'hall2', tx * T + 1, 3 * T + 1, 14, 14, 0) for tx in (15, 17, 19)],
    *[('hall-pedestal', 'hall2', tx * T + 1, ty * T + 1, 14, 14, 0) for ty in (7, 10) for tx in range(8, 27, 3) if (tx, ty) != (17, 10)],
    ('hall-infodesk', 'hall2', 17 * T - 3, 12 * T + 2, 22, 13, 0),
]


def place_for(level):
    return [p for p in PLACE if p[1] in (level, 'both')]


def keep_tiles(level):
    """가구가 덮는 칸(칸 가운데가 놓인 사각형 안): 바닥 그림이 벽 윗면 대신 바닥으로 그리고, 게임은 블록으로 세우지 않는다"""
    out = set()
    for (_n, _lv, x, y, w, h, _f) in place_for(level):
        for ty in range(int(y // T), int((y + h) // T) + 1):
            for tx in range(int(x // T), int((x + w) // T) + 1):
                cx, cy = tx * T + T / 2, ty * T + T / 2
                if x - 3 <= cx <= x + w + 3 and y - 3 <= cy <= y + h + 3:
                    out.add((tx, ty))
    return out
