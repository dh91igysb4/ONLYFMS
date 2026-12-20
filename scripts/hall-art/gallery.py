from PIL import Image
import interior
from hallkit import T, Kit, C, dk, lt, mix, gallery_medallion


def render():
  # 마을회관 2층 전시관 배경(입체 3/4 시점 픽셀, 16px 타일, 1층과 같은 42×18칸 = 672×288). maps/hall2.ts와 좌표를 맞춘다.
  # 오른쪽 엘리베이터·계단 구역(유리벽 x35부터)은 1층 그림(interior.py)을 그대로 쓰고, 왼쪽 x0~34만 전시관으로 덮는다.
  # 전시한 물고기(유리 상자)·확장 전 공사 테이프·테마는 게임이 덧그린다(scene.ts drawGallery). 위 벽 창 자리는 scene.ts HALL2_WINDOWS와 같다.
  # 바닥 장식(줄눈·결·상감·조명 자국)은 걷는 칸에 납작하게만 그리고, 서 있는 물건은 못 걷는 칸(받침대·데스크)에만 둔다. build-hall-art.py가 부른다.
  TW, TH = 42, 18
  W, H = TW * T, TH * T
  im = interior.render().copy()
  k = Kit(im)
  box, dot, shade, shadow = k.box, k.dot, k.shade, k.shadow
  d = k.d
  WALL = '#efe9df'; WALLF = '#d7cfc2'
  MARBLE = '#e8e4dc'; MARBLE2 = '#dcd6cb'; VEIN = '#d3cabd'; VEIN2 = '#d3cabd'
  CARPET = '#8e2a2e'; CARPETD = '#7a2327'; GOLD = '#c9a54a'; GOLDL = '#e6c96f'; GOLDD = '#9c7c32'
  STONE = '#bdb6aa'; STONEL = '#d9d3c8'; STONED = '#8f897f'
  WOOD = '#8a5a3a'; WOODL = '#a8754c'
  PARQ = '#b98b5e'; PARQ2 = '#a97b50'
  GR = 35 * T - 4   # 전시관 오른쪽 끝 픽셀(유리벽 x35 왼쪽 반 앞까지)
  # 전시관 자리를 비우고 대리석(줄눈) + 칸을 건너 흐르는 결
  box(0, 0, GR, H - 1, '#28213a')
  k.tiles(1, 1, 34, 16, MARBLE, MARBLE2, 0.94)
  box(34 * T, 1 * T, GR, 17 * T - 1, MARBLE)
  for (pts, c) in ((((2, 6), (4, 6.6), (5.5, 7.8), (7, 8.2)), VEIN), (((12, 5), (13.4, 5.8), (14.2, 7.4)), VEIN), (((26, 3.2), (27.5, 4.4), (29.6, 4.9), (31, 6)), VEIN),
                   (((9, 11.3), (10.5, 12.4), (12.6, 12.8)), VEIN), (((28, 9), (29.2, 10.6), (31.5, 11.4)), VEIN), (((3, 12), (4.2, 13.5), (4.8, 15.6)), VEIN2),
                   (((19.5, 6.5), (21, 5.6), (23.5, 5.4)), VEIN2), (((25, 11.5), (26.5, 12.2), (27, 13.6)), VEIN2), (((6, 2.5), (8.5, 3.2), (10, 2.4)), VEIN2), (((31, 13.6), (32.4, 15.2)), VEIN2)):
    # 결은 점선처럼 끊어 가늘게(금이 간 것처럼 보이지 않게)
    for (a, b) in zip(pts, pts[1:]):
      n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) * T)
      for i in range(n):
        if (i // 5) % 3 == 2:
          continue
        dot(int((a[0] + (b[0] - a[0]) * i / n) * T), int((a[1] + (b[1] - a[1]) * i / n) * T), c)
  # 바닥 상감: 왼쪽·오른쪽 전설 줄 사이 별 무늬(납작한 돌 상감)
  for (cx, cy) in ((11 * T + 8, 9 * T), (23 * T, 9 * T)):
    d.ellipse([cx - 11, cy - 7, cx + 11, cy + 7], fill=C('#cdbfa6'))
    d.ellipse([cx - 9, cy - 5, cx + 9, cy + 5], fill=C('#efe9de'))
    d.polygon([(cx, cy - 6), (cx + 2, cy - 1), (cx + 10, cy), (cx + 2, cy + 1), (cx, cy + 6), (cx - 2, cy + 1), (cx - 10, cy), (cx - 2, cy - 1)], fill=C(GOLD))
    d.polygon([(cx, cy - 6), (cx + 2, cy - 1), (cx, cy)], fill=C(GOLDL)); d.polygon([(cx - 10, cy), (cx - 2, cy - 1), (cx, cy)], fill=C(GOLDL))
    dot(cx, cy, '#8e2a2e')
  # 확장 구역(아래 띠 y14~15, x6~25): 나무 마루(널 이음·결) + 테두리 + 번호판
  DIG = {1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.']}
  for kk, tx in enumerate((6, 10, 14, 18, 22)):
    for ty in (14, 15):
      for xx in range(tx, tx + 4):
        for i in range(4):
          c = PARQ if (i + xx) % 2 else PARQ2
          y = ty * T + i * 4
          box(xx * T, y, xx * T + T - 1, y + 3, c)
          box(xx * T, y + 3, xx * T + T - 1, y + 3, dk(c, 0.86))
          box(xx * T + (3 + 5 * ((i + ty) % 3)), y + 1, xx * T + (6 + 5 * ((i + ty) % 3)), y + 1, lt(c, 1.03, 4))
        box(xx * T + T - 1 if (ty + xx) % 2 else xx * T + 7, ty * T, xx * T + T - 1 if (ty + xx) % 2 else xx * T + 7, ty * T + T - 1, dk(PARQ2, 0.8))
    box(tx * T, 14 * T, tx * T + 4 * T - 1, 14 * T, '#7a5634')
    px, py = tx * T + 2 * T - 5, 14 * T + 3
    box(px, py, px + 9, py + 8, '#f7f7f4'); box(px, py + 8, px + 9, py + 8, STONED); box(px + 9, py, px + 9, py + 8, '#d6d0c4')
    for yy, row in enumerate(DIG[kk + 1]):
      for xx, ch in enumerate(row):
        if ch == '#':
          dot(px + 3 + xx, py + 2 + yy, '#2a2135')
  # 붉은 카펫(칸을 꽉 채운다, 테마 바닥과 칸 경계가 맞게): 데스크 → 단상(x16~18 y5~12), 데스크 오른쪽 → 유리문(y13 x19~34, x33~34 y13~16)
  def carpet(x0, y0, x1, y1):
    box(x0, y0, x1, y1, CARPET)
  carpet(16 * T, 5 * T, 19 * T - 1, 13 * T - 1); carpet(19 * T, 13 * T, GR, 14 * T - 1); carpet(33 * T, 13 * T, GR, 17 * T - 1)
  # 금테 + 안쪽 실선 + 마름모 무늬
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
  for x in range(19 * T + 8, 33 * T - 4, 12):
    dot(x, 13 * T + 7, GOLD); dot(x - 1, 13 * T + 8, CARPETD); dot(x + 1, 13 * T + 8, CARPETD); dot(x, 13 * T + 9, GOLD)
  box(33 * T, 14 * T, 33 * T + 1, 17 * T - 1, GOLD); box(33 * T + 4, 14 * T + 4, 33 * T + 4, 17 * T - 1, GOLDD)
  # 신화 단상(위 가운데, x14~20 y2~4): 벨벳 윗면 + 금테 + 앞 챌면(한 단)
  box(14 * T, 2 * T, 21 * T - 1, 5 * T - 1, '#5b3a6e')
  box(14 * T, 2 * T, 21 * T - 1, 2 * T + 2, GOLDL); box(14 * T, 2 * T + 3, 21 * T - 1, 2 * T + 3, GOLDD)
  box(14 * T, 2 * T, 14 * T + 1, 5 * T - 6, GOLD); box(21 * T - 2, 2 * T, 21 * T - 1, 5 * T - 6, GOLD)
  for y in range(2 * T + 8, 5 * T - 8, 6):
    for x in range(14 * T + 6 + (y // 6) % 2 * 4, 21 * T - 4, 8):
      dot(x, y, '#6b4880')
  box(14 * T, 5 * T - 6, 21 * T - 1, 5 * T - 6, GOLDL)                      # 단 앞 모서리
  box(14 * T, 5 * T - 5, 21 * T - 1, 5 * T - 2, '#432a52')                   # 챌면
  for x in range(14 * T + 4, 21 * T - 2, 8):
    box(x, 5 * T - 4, x + 1, 5 * T - 3, GOLDD)
  box(14 * T, 5 * T - 1, 21 * T - 1, 5 * T - 1, GOLD)
  shade(14 * T, 5 * T, 16 * T - 1, 5 * T + 1, 0.85); shade(19 * T, 5 * T, 21 * T - 1, 5 * T + 1, 0.85)

  # 받침대: 오른쪽 아래 그늘 + 조명 자국(앞 칸) + 기둥(윗판·몸통 명암·밑동) + 금 명판(신화는 금 받침)
  def pedestal(tx, ty, mythic=False):
    x, y = tx * T, ty * T
    if not mythic:
      cx, cy = x + T / 2, y + T + 2
      for yy in range(y + T - 2, y + T + 8):
        for xx in range(x - 3, x + T + 3):
          if ((xx - cx) / 10) ** 2 + ((yy - cy) / 5) ** 2 <= 1:
            shade(xx, yy, xx, yy, 1.04)
    shadow(x + 4, y + T - 3, x + T + 1, y + T + 1)
    shadow(x + T - 2, y + 5, x + T + 1, y + T - 2)
    top, topl, body, bodyd = (GOLDL, '#f3dc8f', GOLD, GOLDD) if mythic else (STONEL, '#ece7de', STONE, STONED)
    box(x + 1, y + T - 4, x + T - 2, y + T - 1, bodyd)          # 밑동
    box(x + 1, y + T - 4, x + T - 2, y + T - 4, body)
    box(x + 3, y + 5, x + T - 4, y + T - 5, body)               # 몸통
    box(x + 3, y + 5, x + 4, y + T - 5, topl)
    box(x + T - 6, y + 5, x + T - 4, y + T - 5, bodyd)
    box(x + 2, y + 1, x + T - 3, y + 4, top)                    # 윗판
    box(x + 2, y + 1, x + T - 3, y + 1, topl)
    box(x + 2, y + 4, x + T - 3, y + 4, bodyd)
    box(x + 5, y + 8, x + T - 6, y + 10, GOLD if not mythic else '#f7f0d8')   # 명판
    box(x + 6, y + 9, x + T - 7, y + 9, GOLDD if not mythic else GOLDD)
  for tx in (15, 17, 19):
    pedestal(tx, 3, True)
  for ty in (7, 10):
    for tx in range(8, 27, 3):
      if (tx, ty) != (17, 10):
        pedestal(tx, ty)
  # 안내 데스크(17,12): 윗면(나무) + 앞판(널) + 방명록·펜·종·스탠드
  x, y = 17 * T, 12 * T
  shadow(x + 1, y + T - 1, x + T + 4, y + T + 2)
  box(x - 2, y + 1, x + T + 1, y + 8, WOODL); box(x - 2, y + 1, x + T + 1, y + 1, '#c08e60')
  box(x - 2, y + 9, x + T + 1, y + T - 1, WOOD); box(x - 2, y + 9, x + T + 1, y + 9, '#6e4630')
  for xx in (x + 2, x + 7, x + 12):
    box(xx, y + 11, xx, y + T - 2, '#74492f')
  box(x - 2, y + T - 1, x + T + 1, y + T - 1, '#5a3a24')
  box(x + 2, y + 3, x + 9, y + 7, '#f3efe4'); box(x + 5, y + 3, x + 6, y + 7, '#cfc7ba'); box(x + 3, y + 4, x + 4, y + 4, '#9aa3ab'); box(x + 7, y + 5, x + 8, y + 5, '#9aa3ab')
  box(x + 10, y + 6, x + 13, y + 6, '#2a2135')                                       # 펜
  box(x + 11, y + 2, x + 13, y + 4, GOLD); dot(x + 12, y + 2, GOLDL)                 # 종
  box(x - 1, y + 2, x + 0, y + 6, '#3a3f45'); box(x - 2, y + 1, x + 1, y + 2, '#2f6b4f')   # 스탠드

  # ---- 바깥 벽(1층과 같은 4띠 벽면, 창 자리는 scene.ts HALL2_WINDOWS). 오른쪽 구역(x35~)은 1층 그림 그대로
  box(0, 0, GR, T - 1, WALLF)
  k.top_wall(0, GR)
  WINS = (2, 7, 12, 17, 22, 27)
  for wx in WINS:
    k.window(wx * T, 2 * T)
  # 창 사이 벽면 그림(작은 금 액자 + 그림등)
  ARTS = (('#7fb3d6', '#3f6f9a', '#f2c14e'), ('#e7a86a', '#b0564a', '#f7e3a0'), ('#8fae7a', '#4f7d3a', '#d9efc0'), ('#6f5d8e', '#2a2135', '#f2c14e'), ('#9fd0e0', '#3f8fa8', '#f4f0e8'))
  for i, (a, b, c) in enumerate(ARTS):
    gx = (WINS[i] + 2) * T + 1
    mx = gx + ((WINS[i + 1] * T) - gx) // 2
    box(mx - 10, 4, mx + 10, 10, GOLD); box(mx - 9, 5, mx + 9, 9, a); box(mx - 9, 8, mx + 9, 9, b)
    box(mx - 4 + i, 6, mx - 2 + i, 7, c); box(mx - 10, 10, mx + 10, 10, GOLDD)
    box(mx - 3, 3, mx + 3, 3, '#3a3f45')
  box(0, T, T - 1, H - 1, WALL); box(T - 2, T, T - 1, H - T, '#d9d0c2')
  box(0, H - T, GR, H - 1, WALL); box(0, H - T, GR, H - T + 1, '#c9bfb0'); box(0, H - T + 2, GR, H - T + 3, WALLF)
  k.floor_contact(T, GR)
  shade(T, T + 2, T + 1, H - T - 1, 0.88)
  # 왼쪽 벽 액자(전시관 분위기): 금테 + 그림(바다·숲·노을)
  for i, ty in enumerate((3, 8, 12)):
    y = ty * T
    box(2, y, T - 3, y + T + 4, GOLDD); box(2, y, T - 4, y + T + 3, GOLD)
    sky, land, acc = (('#9fd0e6', '#3f7fa8', '#f4f0e8'), ('#bfe0c0', '#4f7d3a', '#2f5a2a'), ('#f2b27a', '#8e4a5e', '#f7e3a0'))[i]
    box(4, y + 2, T - 6, y + T + 1, sky); box(4, y + 10, T - 6, y + T + 1, land)
    box(5, y + 5, 7, y + 6, acc); dot(8, y + 12, lt(land, 1.1, 20))
    shade(T, y + 2, T + 1, y + T + 4, 0.86)
  # 화분(빈 모서리)
  k.plant(1 * T + 4, 1 * T + 5)
  k.plant(34 * T + 1, 1 * T + 5)
  return im
