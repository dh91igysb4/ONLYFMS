"""가축 복셀 모델(+x 쪽을 본다). 1복셀 ≈ 7 cm, 옛 그림(farmArt.ts)과 같은 비례·색:
닭 길이 9·키 10(약 40 cm, 읽히게 조금 키움), 돼지 몸길이 21·키 13(약 1.5 m), 소 몸길이 30·어깨 17(약 2.2 m·1.2 m)."""
import numpy as np
from voxlib import Model

K_OUT = '#2a2135'


def ellipsoid(m, cx, cy, cz, rx, ry, rz, c):
    """가운데 (cx, cy, cz), 반지름 rx·ry·rz 타원체를 칠하고 겉면 법선을 둔다(둥근 명암)"""
    for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for z in range(max(0, int(cz - rz) - 1), int(cz + rz) + 2):
                d = np.array([(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry, (z + 0.5 - cz) / rz])
                if d @ d <= 1:
                    n = d / (np.linalg.norm(d) + 1e-9)
                    m.put(x, y, z, c, n)


def legs(m, xs, ys, z1, c, hoof=None, w=2):
    for x in xs:
        for y in ys:
            m.box(x, x + w, y, y + w, 0, z1, c)
            if hoof:
                m.paint(x, x + w, y, y + w, 0, 1, hoof)


def chicken():
    m = Model(14, 10, 14, {'w': '#f7f4ec', 'W': '#cfc8b8', 'r': '#d8343a', 'y': '#f2a93b', 'k': K_OUT})
    cy = 5
    legs(m, [5, 7], [cy - 1, cy + 1], 3, 'y', w=1)
    ellipsoid(m, 6, cy, 5.5, 4.0, 3.6, 3.0, 'w')         # 몸(앞에서 봐도 통통하게: 실제 폭보다 넓다)
    m.paint(3, 9, 0, 10, 3, 5, 'W')                       # 배 그늘
    ellipsoid(m, 2.4, cy, 7.6, 1.6, 2.4, 2.4, 'w')        # 꽁지
    ellipsoid(m, 9.2, cy, 8.6, 1.8, 2.0, 2.0, 'w')        # 머리
    m.box(9, 11, cy - 1, cy + 1, 10, 11, 'r')             # 볏
    m.put(10, cy - 1, 11, 'r'); m.put(9, cy, 11, 'r')
    m.box(11, 12, cy - 1, cy + 1, 8, 9, 'y')              # 부리
    m.box(10, 11, cy - 1, cy + 1, 7, 8, 'r')              # 턱볏
    m.put(10, cy - 2, 9, 'k'); m.put(10, cy + 2, 9, 'k')  # 눈
    return m


def pig():
    m = Model(26, 12, 16, {'p': '#f2a7b0', 'P': '#d9808c', 'n': '#f7c4cb', 'h': '#8a5a50', 'k': K_OUT})
    cy = 6
    legs(m, [6, 15], [cy - 3, cy + 1], 5, 'p', 'h')
    ellipsoid(m, 11, cy, 8, 9.2, 4.2, 4.2, 'p')           # 몸
    m.paint(2, 21, 0, 12, 4, 6, 'P')                      # 배 그늘
    ellipsoid(m, 19.5, cy, 8.6, 3.4, 3.4, 3.2, 'p')       # 머리
    m.box(22, 24, cy - 1, cy + 2, 7, 10, 'n')             # 코
    m.put(23, cy - 1, 8, 'P'); m.put(23, cy + 1, 8, 'P')
    m.put(21, cy - 3, 10, 'k'); m.put(21, cy + 2, 10, 'k')  # 눈
    for y in (cy - 3, cy + 2):                            # 귀
        m.box(18, 20, y, y + 1, 11, 13, 'P')
    m.put(1, cy, 10, 'P'); m.put(0, cy, 11, 'P')          # 꼬리
    return m


def cow():
    m = Model(36, 14, 24, {'w': '#f4f1ea', 'W': '#cfc8bc', 'b': '#3a3236', 'u': '#e8a0a8', 'y': '#e8d9a8', 'h': '#2a2135', 'k': K_OUT})
    cy = 7
    legs(m, [6, 21], [cy - 4, cy + 2], 9, 'w', 'h', w=3)
    ellipsoid(m, 14, cy, 13, 12.5, 5.2, 5.2, 'w')         # 몸
    m.paint(2, 27, 0, 14, 8, 10, 'W')                     # 배 그늘
    # 얼룩(몸 겉만)
    for (x0, x1, z0, z1) in ((6, 12, 12, 17), (15, 20, 9, 14), (20, 24, 14, 18)):
        m.paint(x0, x1, 0, 14, z0, z1, 'b')
    m.carve(0, 36, 0, 14, 0, 0)
    ellipsoid(m, 11, cy, 8.2, 2.2, 1.8, 1.2, 'u')         # 젖
    m.box(25, 29, cy - 2, cy + 2, 13, 18, 'w')            # 목
    ellipsoid(m, 30, cy, 17.5, 3.2, 3, 3.4, 'w')          # 머리
    m.box(31, 34, cy - 2, cy + 2, 14, 17, 'u')            # 주둥이
    m.put(33, cy - 1, 15, 'k'); m.put(33, cy + 1, 15, 'k')
    m.put(31, cy - 3, 19, 'k'); m.put(31, cy + 2, 19, 'k')  # 눈
    for y in (cy - 3, cy + 2):                            # 뿔·귀
        m.box(29, 30, y, y + 1, 21, 23, 'y')
        m.box(28, 30, y - (1 if y < cy else -1), y + 1 - (1 if y < cy else -1), 18, 20, 'b')
    m.box(0, 2, cy, cy + 1, 9, 17, 'W')                   # 꼬리
    m.box(0, 2, cy, cy + 1, 7, 10, 'b')
    return m


ALL = {'chicken': chicken, 'pig': pig, 'cow': cow}
