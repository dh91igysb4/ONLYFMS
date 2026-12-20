from PIL import Image
from hallkit import T, Kit, C, dk, lt, mix, gallery_medallion


# 돌려 보는 시점의 마을회관 바닥(위에서 내려다본 평면, 16px 칸, 42×18칸 = 672×288). build-hall-art.py가 부른다.
# 벽·가구는 게임이 세운다(scene.ts: 벽 블록·유리벽 판·가구 복셀 모델 rotArt 'hallin'). 여기는 바닥 무늬와 벽 블록 윗면(벽 칸)만 그린다.
# 칸 좌표는 maps/hall.ts·hall2.ts와 맞춘다.
TW, TH = 42, 18
CAP = '#d9d0c2'; CAPE = '#b9ad9b'


def rows_of(name):
  import os, re
  src = open(os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'games', 'fishing', 'maps', name)).read()
  return re.findall(r"^\s*'([YF]{42})',", src, re.M)


def cap_walls(k, rows, keep=()):
  """벽 칸(Y) = 벽 블록 윗면: 밝은 회벽 + 벽이 아닌 쪽 변에 어두운 테. keep 칸(가구 자리)은 바닥 그대로"""
  wall = lambda x, y: 0 <= y < TH and 0 <= x < TW and rows[y][x] == 'Y' and (x, y) not in keep
  for y in range(TH):
    for x in range(TW):
      if not wall(x, y):
        continue
      X, Y = x * T, y * T
      k.box(X, Y, X + T - 1, Y + T - 1, CAP)
      if (x * 7 + y * 3) % 5 == 0:
        k.dot(X + 5, Y + 9, '#d0c6b6'); k.dot(X + 11, Y + 4, '#d0c6b6')
      if not wall(x, y - 1): k.box(X, Y, X + T - 1, Y, CAPE)
      if not wall(x, y + 1): k.box(X, Y + T - 1, X + T - 1, Y + T - 1, CAPE)
      if not wall(x - 1, y): k.box(X, Y, X, Y + T - 1, CAPE)
      if not wall(x + 1, y): k.box(X + T - 1, Y, X + T - 1, Y + T - 1, CAPE)
  # 벽 밑 바닥 그늘(벽 쪽 2px)
  for y in range(TH):
    for x in range(TW):
      if wall(x, y):
        continue
      X, Y = x * T, y * T
      if wall(x, y - 1): k.shade(X, Y, X + T - 1, Y + 1, 0.84)
      if wall(x - 1, y): k.shade(X, Y, X + 1, Y + T - 1, 0.88)
      if wall(x + 1, y): k.shade(X + T - 2, Y, X + T - 1, Y + T - 1, 0.9)
      if wall(x, y + 1): k.shade(X, Y + T - 2, X + T - 1, Y + T - 1, 0.92)


def wood(k, x0, y0, x1, y1, a='#a87a52', b='#9a6e48', seam='#86603e'):
  for ty in range(y0, y1 + 1):
    for tx in range(x0, x1 + 1):
      for i in range(4):
        c = a if (i + tx) % 2 else b
        k.box(tx * T, ty * T + i * 4, tx * T + T - 1, ty * T + i * 4 + 3, c)
        k.box(tx * T, ty * T + i * 4 + 3, tx * T + T - 1, ty * T + i * 4 + 3, seam)
      k.box(tx * T + (5 if ty % 2 else 11), ty * T, tx * T + (5 if ty % 2 else 11), ty * T + T - 1, seam)


def mat(k, x0, x1, y0, y1):
  k.box(x0, y0, x1, y1, '#6e1a1e'); k.box(x0 + 2, y0 + 2, x1 - 2, y1 - 2, '#8a1f24')
  for xx in range(x0 + 4, x1 - 2, 3):
    k.box(xx, y0 + 2, xx, y1 - 2, '#761b20')


def hall_floor(keep):
  W, H = TW * T, TH * T
  im = Image.new('RGB', (W, H), (40, 33, 53))
  k = Kit(im)
  box, dot = k.box, k.dot
  CORR, CORR2 = '#4a5a75', '#536481'
  ROOM, ROOM2 = '#c4c6c6', '#b8babb'
  k.tiles(1, 1, TW - 2, TH - 2, CORR, CORR2, 0.86)
  for (x0, y0, x1, y1) in ((10, 1, 14, 6), (15, 1, 34, 6), (15, 11, 19, 16), (20, 11, 24, 16), (25, 11, 30, 16)):
    k.tiles(x0, y0, x1, y1, ROOM, ROOM2)
  k.tiles(35, 1, 40, 10, '#b9c0c7', '#aeb6be')        # 엘리베이터·계단 홀
  wood(k, 10, 11, 14, 16)                              # 6번 라면가게(준비 중) 마루
  # 명예의 전당 붉은 카펫(액자 벽 앞 긴 띠, 금테·마름모·술) + 구역 띠
  cx0, cy0, cx1, cy1 = 16 * T, 3 * T + 4, 33 * T + 15, 4 * T + 12
  box(cx0, cy0, cx1, cy1, '#9b2d30')
  box(cx0, cy0, cx1, cy0 + 2, '#c9a54a'); box(cx0, cy1 - 2, cx1, cy1, '#c9a54a')
  box(cx0 + 2, cy0 + 4, cx1 - 2, cy0 + 4, '#b8873a'); box(cx0 + 2, cy1 - 4, cx1 - 2, cy1 - 4, '#b8873a')
  for x in range(cx0 + 8, cx1 - 4, 12):
    my = (cy0 + cy1) // 2
    for dd in range(4):
      box(x - dd, my - 3 + dd, x + dd, my - 3 + dd, '#86262a'); box(x - dd, my + 3 - dd, x + dd, my + 3 - dd, '#86262a')
    dot(x, my, '#c9a54a')
  for x in (cx0 - 2, cx1 + 1):
    for yy in range(cy0 + 1, cy1, 3):
      box(x, yy, x + 1, yy + 1, '#e6c96f')
  box(16 * T, 5 * T + 10, 20 * T + 12, 5 * T + 12, '#5f8fb0'); box(16 * T, 5 * T + 10, 20 * T + 12, 5 * T + 10, '#86b0cc')
  box(22 * T, 5 * T + 10, 33 * T + 15, 5 * T + 12, '#c9a54a'); box(22 * T, 5 * T + 10, 33 * T + 15, 5 * T + 10, '#e6c96f')
  # 복도 가운데 안내 줄(로비 → 엘리베이터)
  for x in range(2 * T, 38 * T, 8):
    box(x, 8 * T + 15, x + 4, 8 * T + 16, '#7f90ad')
  # 출입구 매트 두 곳(아래 벽 문 앞)
  for (tx0, tx1) in ((3, 5), (31, 33)):
    mat(k, tx0 * T + 2, tx1 * T + T - 3, 15 * T + 6, 16 * T + 14)
  # 9번 옷 가게: 원형 러그
  k.d.ellipse([26 * T + 4, 14 * T + 2, 29 * T - 4, 16 * T + 10], fill=C('#d9c7ad'))
  k.d.ellipse([26 * T + 7, 14 * T + 5, 29 * T - 7, 16 * T + 7], fill=C('#c9b496'))
  # 로비 둥근 러그(이동기 앞)
  k.d.ellipse([3 * T + 2, 6 * T + 6, 7 * T + 12, 10 * T + 10], fill=C('#3f4c63'))
  k.d.ellipse([3 * T + 5, 6 * T + 9, 7 * T + 9, 10 * T + 7], fill=C('#46546e'))
  for a in range(0, 360, 30):
    import math
    cx, cy = 5 * T + 7, 8 * T + 8
    dot(int(cx + math.cos(math.radians(a)) * 26), int(cy + math.sin(math.radians(a)) * 24), '#c9a54a')
  cap_walls(k, rows_of('hall.ts'), keep)
  return im


def gallery_floor(keep):
  W, H = TW * T, TH * T
  im = hall_floor(set()).copy()
  k = Kit(im)
  box, dot, d = k.box, k.dot, k.d
  MARBLE = '#e8e4dc'; MARBLE2 = '#dcd6cb'; VEIN = '#d3cabd'
  CARPET = '#8e2a2e'; CARPETD = '#7a2327'; GOLD = '#c9a54a'; GOLDL = '#e6c96f'; GOLDD = '#9c7c32'
  PARQ = '#b98b5e'; PARQ2 = '#a97b50'
  GR = 35 * T - 1
  box(0, 0, GR, H - 1, '#28213a')
  k.tiles(1, 1, 34, 16, MARBLE, MARBLE2, 0.94)
  for pts in (((2, 6), (4, 6.6), (5.5, 7.8), (7, 8.2)), ((12, 5), (13.4, 5.8), (14.2, 7.4)), ((26, 3.2), (27.5, 4.4), (29.6, 4.9), (31, 6)),
              ((9, 11.3), (10.5, 12.4), (12.6, 12.8)), ((28, 9), (29.2, 10.6), (31.5, 11.4)), ((3, 12), (4.2, 13.5), (4.8, 15.6)),
              ((19.5, 6.5), (21, 5.6), (23.5, 5.4)), ((25, 11.5), (26.5, 12.2), (27, 13.6)), ((6, 2.5), (8.5, 3.2), (10, 2.4)), ((31, 13.6), (32.4, 15.2))):
    for (a, b) in zip(pts, pts[1:]):
      n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) * T)
      for i in range(n):
        if (i // 5) % 3 == 2:
          continue
        dot(int((a[0] + (b[0] - a[0]) * i / n) * T), int((a[1] + (b[1] - a[1]) * i / n) * T), VEIN)
  for (cx, cy) in ((11 * T + 8, 8 * T + 8), (23 * T, 8 * T + 8)):
    d.ellipse([cx - 13, cy - 13, cx + 13, cy + 13], fill=C('#cdbfa6'))
    d.ellipse([cx - 11, cy - 11, cx + 11, cy + 11], fill=C('#efe9de'))
    d.polygon([(cx, cy - 10), (cx + 3, cy - 3), (cx + 10, cy), (cx + 3, cy + 3), (cx, cy + 10), (cx - 3, cy + 3), (cx - 10, cy), (cx - 3, cy - 3)], fill=C(GOLD))
    d.polygon([(cx, cy - 10), (cx + 3, cy - 3), (cx, cy)], fill=C(GOLDL)); d.polygon([(cx - 10, cy), (cx - 3, cy - 3), (cx, cy)], fill=C(GOLDL))
    dot(cx, cy, CARPET)
  DIG = {1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.']}
  for kk, tx in enumerate((6, 10, 14, 18, 22)):
    for ty in (14, 15):
      for xx in range(tx, tx + 4):
        for i in range(4):
          c = PARQ if (i + xx) % 2 else PARQ2
          y = ty * T + i * 4
          box(xx * T, y, xx * T + T - 1, y + 3, c)
          box(xx * T, y + 3, xx * T + T - 1, y + 3, dk(c, 0.86))
        box(xx * T + T - 1 if (ty + xx) % 2 else xx * T + 7, ty * T, xx * T + T - 1 if (ty + xx) % 2 else xx * T + 7, ty * T + T - 1, dk(PARQ2, 0.8))
    box(tx * T, 14 * T, tx * T + 4 * T - 1, 14 * T, '#7a5634')
    px, py = tx * T + 2 * T - 5, 14 * T + 3
    box(px, py, px + 9, py + 8, '#f7f7f4'); box(px, py + 8, px + 9, py + 8, '#8f897f')
    for yy, row in enumerate(DIG[kk + 1]):
      for xx, ch in enumerate(row):
        if ch == '#':
          dot(px + 3 + xx, py + 2 + yy, '#2a2135')
  box(16 * T, 5 * T, 19 * T - 1, 13 * T - 1, CARPET); box(19 * T, 13 * T, GR, 14 * T - 1, CARPET); box(33 * T, 13 * T, GR, 17 * T - 1, CARPET)
  box(16 * T, 5 * T, 16 * T + 1, 13 * T - 1, GOLD); box(19 * T - 2, 5 * T, 19 * T - 1, 13 * T - 1, GOLD)
  box(16 * T + 4, 5 * T, 16 * T + 4, 13 * T - 1, GOLDD); box(19 * T - 5, 5 * T, 19 * T - 5, 13 * T - 1, GOLDD)
  for y in range(5 * T + 8, 12 * T, 12):
    mx = 17 * T + 8
    for dd in range(4):
      box(mx - dd, y - 3 + dd, mx + dd, y - 3 + dd, CARPETD); box(mx - dd, y + 3 - dd, mx + dd, y + 3 - dd, CARPETD)
    dot(mx, y, GOLD)
  gallery_medallion(k)
  box(19 * T, 13 * T, 33 * T - 1, 13 * T + 1, GOLD); box(19 * T, 14 * T - 2, 33 * T - 1, 14 * T - 1, GOLD)
  box(19 * T, 13 * T + 4, 33 * T - 1, 13 * T + 4, GOLDD); box(19 * T, 14 * T - 5, 33 * T - 1, 14 * T - 5, GOLDD)
  box(33 * T, 14 * T, 33 * T + 1, 17 * T - 1, GOLD); box(33 * T + 4, 14 * T + 4, 33 * T + 4, 17 * T - 1, GOLDD)
  # 신화 단상 자리(x14~20 y2~4): 보라 벨벳 + 금테(납작한 바닥 깔개, 받침대 셋이 위에 선다)
  box(14 * T, 2 * T, 21 * T - 1, 5 * T - 1, '#5b3a6e')
  box(14 * T, 2 * T, 21 * T - 1, 2 * T + 1, GOLD); box(14 * T, 5 * T - 2, 21 * T - 1, 5 * T - 1, GOLD)
  box(14 * T, 2 * T, 14 * T + 1, 5 * T - 1, GOLD); box(21 * T - 2, 2 * T, 21 * T - 1, 5 * T - 1, GOLD)
  for y in range(2 * T + 6, 5 * T - 4, 6):
    for x in range(14 * T + 6 + (y // 6) % 2 * 4, 21 * T - 4, 8):
      dot(x, y, '#6b4880')
  cap_walls(k, rows_of('hall2.ts'), keep)
  return im
