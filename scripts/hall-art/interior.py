from PIL import Image
from hallkit import T, Kit, C, dk, lt, mix


def render():
  # 마을회관 1층 실내 배경(입체 3/4 시점 픽셀, 16px 타일, 평면 v7). 명예의 전당 액자·박제·텔레포터는 게임이 따로 그린다. build-hall-art.py가 부른다.
  # 칸 좌표는 maps/hall.ts와 맞춘다(그림은 걷기를 바꾸지 않는다). 가구는 밝은 윗면 + 어두운 앞면 + 오른쪽 아래 그늘(집 안 그림 houseArt.ts와 같은 결).
  TW, TH = 42, 18
  W, H = TW * T, TH * T
  im = Image.new('RGB', (W, H), (40, 33, 53))
  k = Kit(im)
  box, dot, shade, shadow = k.box, k.dot, k.shade, k.shadow
  d = k.d
  WALL = '#efe9df'; WALLF = '#d7cfc2'
  CORR = '#4a5a75'; CORR2 = '#536481'
  ROOM = '#c4c6c6'; ROOM2 = '#b8babb'
  GLASS = '#bfe3ef'; FROST = '#e9f5f8'; STEEL = '#9aa3ab'; STEELD = '#6f7880'
  WOOD = '#8a5a3a'

  # ---- 바닥: 전체 복도(파란 타일, 줄눈) → 방은 회색 타일로 덮는다
  k.tiles(1, 1, TW - 2, TH - 2, CORR, CORR2, 0.86)
  TOP = [(10, 1, 14, 6, '1'), (15, 1, 34, 6, 'H')]
  BOT = [(10, 11, 14, 16, '6'), (15, 11, 19, 16, '7'), (20, 11, 24, 16, '8'), (25, 11, 30, 16, '9')]
  for (x0, y0, x1, y1, n) in TOP + BOT:
    k.tiles(x0, y0, x1, y1, ROOM, ROOM2)
  k.tiles(38, 1, 40, 6, '#b9c0c7', '#aeb6be')      # 엘리베이터 홀
  k.tiles(38, 11, 40, 16, '#c9c4bb', '#bdb7ad')    # 계단참
  # 6번(라면가게 준비 중) 바닥은 나무 마루
  for ty in range(11, 17):
    for tx in range(10, 15):
      for i in range(4):
        c = '#a87a52' if (i + tx) % 2 else '#9a6e48'
        box(tx * T, ty * T + i * 4, tx * T + T - 1, ty * T + i * 4 + 3, c)
        box(tx * T, ty * T + i * 4 + 3, tx * T + T - 1, ty * T + i * 4 + 3, '#86603e')
      box(tx * T + (5 if ty % 2 else 11), ty * T, tx * T + (5 if ty % 2 else 11), ty * T + T - 1, '#86603e')
  # ---- 바깥 벽: 위는 4띠 벽면, 왼쪽·오른쪽·아래는 벽 윗면 + 안쪽 모서리 그늘
  k.top_wall(0, W - 1)
  # 창(1번 방 위는 나무틀 큰 창이라 그 자리 창은 건너뛴다)
  for x in range(T * 3, W - T * 3, T * 5):
    if 10 * T <= x + 2 * T and x <= 15 * T:
      continue
    k.window(x, 2 * T)
  k.window(11 * T, 3 * T, view=('#cfe6c4', '#7fae7a'), frame='#c79a55', panes=3)
  # 게시판(로비 위 벽): 코르크 판 + 메모
  box(5 * T + 6, 4, 8 * T - 4, 10, '#7a5634'); box(5 * T + 7, 5, 8 * T - 5, 9, '#c49a6a')
  for (nx, c) in ((5 * T + 9, '#f3efe4'), (5 * T + 15, '#f2c14e'), (5 * T + 21, '#9fd0e0'), (5 * T + 27, '#f28ac0'), (6 * T + 17, '#f3efe4')):
    box(nx, 6, nx + 3, 8, c); dot(nx + 1, 6, '#d23a3a')
  # 시계(복도 위)
  d.ellipse([15 * T + 4, 3, 15 * T + 12, 11], fill=C('#5e4636'))
  d.ellipse([15 * T + 5, 4, 15 * T + 11, 10], fill=C('#f7f4ec'))
  box(15 * T + 8, 5, 15 * T + 8, 7, '#2a2135'); box(15 * T + 8, 7, 15 * T + 10, 7, '#2a2135')
  # 소화기함(엘리베이터 쪽 복도 위)
  box(36 * T + 10, 4, 36 * T + 15, 12, '#a8322d'); box(36 * T + 11, 5, 36 * T + 14, 6, '#f4f0e8'); box(36 * T + 12, 8, 36 * T + 13, 11, '#d6463f')
  # 왼쪽·오른쪽·아래 벽
  box(0, T, T - 1, H - 1, WALL); box(T - 2, T, T - 1, H - T, '#d9d0c2')
  box(W - T, T, W - 1, H - 1, WALL); box(W - T, T, W - T + 1, H - T, '#d9d0c2')
  box(0, H - T, W - 1, H - 1, WALL); box(0, H - T, W - 1, H - T + 1, '#c9bfb0'); box(0, H - T + 2, W - 1, H - T + 3, WALLF)
  k.floor_contact(T, W - T - 1)
  shade(T, T + 2, T + 1, H - T - 1, 0.88)            # 왼쪽 벽 옆 그늘
  # 출입구 두 곳(아래 벽, 유리 양문 + 매트 + 비상구 표시)
  for (tx0, tx1) in ((3, 5), (31, 33)):
    x0, x1 = tx0 * T, tx1 * T + T - 1
    box(x0, H - T, x1, H - 1, GLASS); box(x0, H - T, x1, H - T + 1, STEEL)
    mid = (tx0 + tx1 + 1) * T // 2
    box(mid - 1, H - T, mid, H - 1, STEEL)
    for xx in (x0 + 2, x1 - 3):
      box(xx, H - T + 3, xx + 1, H - 4, WOOD)
    box(x0 + 3, H - T + 5, x0 + 6, H - T + 9, '#e6f4fa'); box(mid + 4, H - T + 5, mid + 7, H - T + 9, '#e6f4fa')
    # 매트: 테두리 + 골
    box(x0 + 4, H - T - 11, x1 - 4, H - T - 2, '#6e1a1e')
    box(x0 + 6, H - T - 9, x1 - 6, H - T - 4, '#8a1f24')
    for xx in range(x0 + 8, x1 - 6, 3):
      box(xx, H - T - 9, xx, H - T - 4, '#761b20')
    # 비상구 표시(문 왼쪽 벽 윗면)
    box(x0 - 11, H - T + 6, x0 - 3, H - T + 10, '#2f9a5a'); box(x0 - 9, H - T + 7, x0 - 8, H - T + 9, '#f4f0e8'); box(x0 - 6, H - T + 7, x0 - 5, H - T + 9, '#f4f0e8')

  # ---- 방 유리벽: 스테인리스 기둥 + 유리 + 불투명 띠 + 반사, 문 칸은 비움
  def glass_h(x0, x1, y, door=None):
    box(x0, y - 2, x1, y + 2, GLASS); box(x0, y - 1, x1, y, FROST)
    box(x0, y + 2, x1, y + 2, '#9fc7d6')
    shade(x0, y + 3, x1, y + 3, 0.85)
    for x in range(x0, x1 + 1, T):
      box(x, y - 3, x + 1, y + 3, STEEL); box(x + 1, y - 3, x + 1, y + 3, STEELD)
      if x + 8 < x1:
        box(x + 6, y - 2, x + 7, y - 2, '#ffffff')
    box(x1 - 1, y - 3, x1, y + 3, STEEL)
    if door:
      dx0, dx1 = door
      for yy in range(y - 3, y + 4):
        for xx in range(dx0, dx1 + 1):
          k.px[xx, yy] = C(CORR if ((xx // T) + (yy // T)) % 2 else CORR2)
      box(dx0, y - 3, dx0 + 1, y + 3, STEEL); box(dx1 - 1, y - 3, dx1, y + 3, STEEL)
      box(dx0 + 3, y - 1, dx0 + 4, y + 1, WOOD); box(dx1 - 4, y - 1, dx1 - 3, y + 1, WOOD)

  def glass_v(x, y0, y1):
    box(x - 2, y0, x + 2, y1, GLASS); box(x - 1, y0, x, y1, FROST)
    box(x + 2, y0, x + 2, y1, '#9fc7d6')
    shade(x + 3, y0, x + 3, y1, 0.88)
    for y in range(y0, y1 + 1, T):
      box(x - 3, y, x + 3, y + 1, STEEL); box(x - 3, y + 1, x + 3, y + 1, STEELD)
      if y + 8 < y1:
        dot(x - 1, y + 6, '#ffffff'); dot(x - 1, y + 7, '#ffffff')

  # 위 줄: 아래쪽 면이 복도
  for (x0, y0, x1, y1, n) in TOP:
    y = (y1 + 1) * T
    if n == '1':
      glass_h(x0 * T, (x1 + 1) * T, y, door=(x0 * T + T + 4, x0 * T + 2 * T + 12))
    glass_v(x0 * T, y0 * T, (y1 + 1) * T)
  glass_v(35 * T, 1 * T, 7 * T)
  # 아래 줄: 위쪽 면이 복도
  for (x0, y0, x1, y1, n) in BOT:
    y = y0 * T
    glass_h(x0 * T, (x1 + 1) * T, y, door=(x0 * T + T + 4, x0 * T + 2 * T + 12) if n != '9' else ((x1 - 1) * T + 4, x1 * T + 12))
    glass_v(x0 * T, y0 * T, (y1 + 1) * T)
  glass_v(31 * T, 11 * T, 17 * T)
  # 동아리실 복도 ↔ 엘리베이터·계단 구역 사이 유리벽 + 가운데 유리 양문
  glass_v(35 * T, 7 * T, 17 * T)
  DY0, DY1 = 14 * T, 16 * T + 4
  box(35 * T - 3, DY0, 35 * T + 3, DY1, CORR)
  box(35 * T - 1, DY0, 35 * T, DY1, '#d6eef6')
  box(35 * T - 3, DY0, 35 * T + 3, DY0 + 1, STEEL); box(35 * T - 3, DY1 - 1, 35 * T + 3, DY1, STEEL); box(35 * T - 3, (DY0 + DY1) // 2, 35 * T + 3, (DY0 + DY1) // 2, STEEL)
  for yy in ((DY0 + DY1) // 2 - 6, (DY0 + DY1) // 2 + 4):
    box(35 * T - 5, yy, 35 * T - 4, yy + 3, WOOD); box(35 * T + 4, yy, 35 * T + 5, yy + 3, WOOD)
  # 엘리베이터·계단 쪽 벽(세로 복도 오른쪽): 벽 윗면 + 모서리
  def wall_v(x0, y0, x1, y1):
    box(x0, y0, x1, y1, WALL); box(x0, y0, x0, y1, '#c9bfb0'); box(x1, y0, x1, y1, WALLF)
  def wall_h(x0, y0, x1, y1):
    box(x0, y0, x1, y1, WALL); box(x0, y1, x1, y1, '#c9bfb0'); shade(x0, y1 + 1, x1, y1 + 2, 0.85)
  wall_v(38 * T - 3, 1 * T, 38 * T + 1, 7 * T); wall_h(38 * T, 7 * T - 3, 41 * T, 7 * T + 1)
  wall_v(38 * T - 3, 14 * T, 38 * T + 1, 17 * T); wall_h(38 * T, 11 * T - 3, 41 * T, 11 * T + 1)
  shade(38 * T + 2, 1 * T, 38 * T + 3, 7 * T - 4, 0.86); shade(38 * T + 2, 14 * T, 38 * T + 3, 17 * T - 1, 0.86)

  # ---- 엘리베이터: 카 바닥(줄무늬 철판) + 손잡이 + 문 두 짝(왼쪽 벽) + 호출 버튼
  ex0, ey0, ex1, ey1 = 38 * T + 6, 2 * T, 40 * T + 10, 6 * T + 8
  box(ex0 - 2, ey0 - 2, ex1 + 2, ey1 + 2, '#7d858c')
  box(ex0, ey0, ex1, ey1, '#a9b0b7')
  for yy in range(ey0 + 2, ey1, 4):
    for xx in range(ex0 + 2 + (yy // 4) % 2 * 2, ex1 - 1, 5):
      box(xx, yy, xx + 1, yy, '#c3c9ce')
  box(ex0, ey0, ex1, ey0 + 4, '#c9cfd4'); box(ex0, ey0 + 5, ex1, ey0 + 5, '#8e959c')   # 뒷벽 + 손잡이
  box(ex0 + 4, ey0 + 2, ex1 - 4, ey0 + 2, '#e6eaed')
  box(ex1 - 3, ey0 + 6, ex1, ey1, '#bfc6cc'); box(ex1 - 3, ey0 + 6, ex1 - 3, ey1, '#dfe4e8')    # 옆 거울
  box(38 * T - 4, 3 * T + 3, 38 * T + 2, 5 * T + 5, '#8e959c')
  box(38 * T - 3, 3 * T + 4, 38 * T + 1, 5 * T + 4, '#d3d8dc'); box(38 * T - 3, 4 * T + 4, 38 * T + 1, 4 * T + 4, '#7d858c')
  box(38 * T - 3, 3 * T + 4, 38 * T - 3, 5 * T + 4, '#eef1f3')
  box(38 * T - 7, 5 * T + 7, 38 * T - 4, 5 * T + 13, '#3a3f45'); dot(38 * T - 6, 5 * T + 8, '#f2c14e'); dot(38 * T - 6, 5 * T + 11, '#f2c14e')
  box(38 * T - 7, 3 * T - 2, 38 * T - 4, 3 * T + 1, '#1f242b'); dot(38 * T - 6, 3 * T - 1, '#ff7a3a')
  # ---- 계단: 단마다 밝은 코(앞 모서리) + 어두운 챌면, 위아래 난간
  sx0, sy0, sy1 = 38 * T + 3, 11 * T + 4, 16 * T + 12
  for i in range(9):
    x = sx0 + i * 5
    base = mix('#cfc8bc', '#8f887c', i / 8)
    box(x, sy0, x + 4, sy1, base)
    box(x, sy0, x, sy1, lt(base, 1.08, 10))
    box(x + 4, sy0, x + 4, sy1, dk(base, 0.78))
  for yy in (sy0 - 2, sy1 + 1):
    box(sx0, yy, sx0 + 44, yy + 1, '#6f5443'); box(sx0, yy, sx0 + 44, yy, '#a07a55')
    for xx in range(sx0 + 2, sx0 + 45, 10):
      box(xx, yy - 1, xx + 1, yy + 2, '#5e4636')

  # ---- 가구·표시
  # 자판기 두 대: 왼쪽 벽에 붙어 앞면이 오른쪽(로비)을 본다. 윗면 + 앞면(진열창·버튼·투입구) + 아래 옆면, 오른쪽 아래 그늘
  for i, (body, face, goods) in enumerate((('#1f4fa3', '#2f6fd0', ('#e9eef5', '#d9473f', '#f2c14e', '#7ccf7a')), ('#e3e6ea', '#9fcfe0', ('#c98d4a', '#8a5a3a', '#f3efe4', '#c98d4a')))):
    y = 1 * T + 3 + i * (T + 12)
    x0, x1 = 1 * T + 1, 2 * T + 3
    shadow(x0 + 4, y + T + 7, x1 + 3, y + T + 10); shadow(x1 + 1, y + 3, x1 + 3, y + T + 8)
    box(x0, y, x1, y + T + 6, dk(body, 0.85))            # 몸통
    box(x0, y, x1 - 4, y + 3, lt(body, 1.1, 14))          # 윗면
    box(x1 - 3, y, x1, y + T + 6, face)                   # 앞면(오른쪽)
    for j, c in enumerate(goods):
      box(x1 - 3, y + 3 + j * 3, x1 - 1, y + 4 + j * 3, c)
    box(x1 - 3, y + 15, x1, y + 15, '#2a2135')
    box(x1 - 2, y + 17, x1 - 1, y + 18, '#ff7a3a' if i == 0 else '#3a3f45')
    box(x1 - 3, y + T + 3, x1, y + T + 5, '#0c1a33' if i == 0 else '#5b6168')   # 꺼내는 곳
    box(x0, y + T + 7, x1, y + T + 8, dk(body, 0.62))     # 아래 옆면
    for j in range(3):
      box(x0 + 3, y + 6 + j * 4, x1 - 7, y + 6 + j * 4, lt(body, 1.05, 6) if i == 0 else '#cfd3d8')
  # 스탠딩 테이블: 6번 방 왼쪽 유리벽에 붙어 일자로(윗면 + 앞 모서리 + 그늘), 컵·메모
  shadow(9 * T + 3, 16 * T + 13, 9 * T + 15, 16 * T + 15)
  box(9 * T + 2, 11 * T + 3, 9 * T + 13, 16 * T + 12, '#c8ced3')
  box(9 * T + 2, 11 * T + 3, 9 * T + 3, 16 * T + 12, '#e4e8eb')
  box(9 * T + 12, 11 * T + 3, 9 * T + 13, 16 * T + 12, '#9aa1a7')
  box(9 * T + 2, 16 * T + 12, 9 * T + 13, 16 * T + 13, '#6f7880')
  box(9 * T + 6, 12 * T + 4, 9 * T + 9, 12 * T + 7, '#f4f1ea'); box(9 * T + 6, 12 * T + 4, 9 * T + 9, 12 * T + 4, '#8a5a3a')
  box(9 * T + 5, 14 * T + 2, 9 * T + 10, 14 * T + 8, '#f7f4ec'); box(9 * T + 6, 14 * T + 4, 9 * T + 9, 14 * T + 4, '#9aa3ab'); box(9 * T + 6, 14 * T + 6, 9 * T + 8, 14 * T + 6, '#9aa3ab')

  # ---- 명예의 전당(2~5 합침): 액자 뒤 짙은 진열 벽판(1줄), 붉은 카펫(무늬·금테·술), 구역 띠
  box(16 * T, 1 * T, 35 * T - 4, 2 * T - 2, '#2f3a4a')
  box(16 * T, 1 * T, 35 * T - 4, 1 * T + 1, '#7a5232'); box(16 * T, 2 * T - 3, 35 * T - 4, 2 * T - 2, '#5e3f27')
  shade(16 * T, 2 * T - 1, 35 * T - 4, 2 * T, 0.82)
  for x in range(16 * T + 8, 35 * T - 8, T):
    dot(x, 1 * T + 4, '#4a5a70')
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
  box(16 * T, 5 * T + 10, 23 * T + 12, 5 * T + 12, '#5f8fb0'); box(16 * T, 5 * T + 10, 23 * T + 12, 5 * T + 10, '#86b0cc')
  box(25 * T, 5 * T + 10, 33 * T + 15, 5 * T + 12, '#c9a54a'); box(25 * T, 5 * T + 10, 33 * T + 15, 5 * T + 10, '#e6c96f')

  # ---- 7·8번 방: 긴 탁자 둘(윗면·앞면·다리·그늘) + 양옆 의자, 노트북
  def desk_room(x0, y0):
    out = []
    for (ty0, ty1) in ((y0 + 1, y0 + 2), (y0 + 4, y0 + 5)):
      tx, txx = (x0 + 1) * T + 6, (x0 + 4) * T - 6
      top, bot = ty0 * T - 4, (ty1 + 1) * T - 4
      shadow(tx + 3, bot + 1, txx + 3, bot + 4); shadow(txx + 1, top + 3, txx + 3, bot)
      box(tx, top, txx, bot - 3, '#ddd8cc'); box(tx, top, txx, top + 1, '#f2eee5')
      box(tx, bot - 2, txx, bot, '#aaa497')
      box(tx + 1, bot + 1, tx + 2, bot + 2, '#5d646b'); box(txx - 2, bot + 1, txx - 1, bot + 2, '#5d646b')
      for j, cy in enumerate((ty0 * T + 4, ty1 * T + 4)):
        for side, cx in ((0, x0 * T + 7), (1, (x0 + 4) * T + 2)):
          shadow(cx + 2, cy + 8, cx + 9, cy + 10)
          box(cx, cy - 2, cx + 7, cy + 7, '#4a5464'); box(cx, cy - 2, cx + 7, cy - 1, '#5d6b7a')
          box(cx, cy + 6, cx + 7, cy + 7, '#2c333e')
          bx = cx if side == 0 else cx + 5
          box(bx, cy - 4, bx + 2, cy + 9, '#2c333e'); box(bx, cy - 4, bx + 2, cy - 3, '#465061')
          out.append((side, cx, cy))
    return out

  def laptop(cx, cy, side, glow):
    lx = cx + 15 if side == 0 else cx - 16
    box(lx, cy - 1, lx + 8, cy + 7, '#b9bec4'); box(lx, cy + 6, lx + 8, cy + 7, '#8e959c')
    for r in range(3):
      box(lx + 2 if side == 0 else lx + 3, cy + 1 + r * 2, lx + 5 if side == 0 else lx + 6, cy + 1 + r * 2, '#9aa1a7')
    sx = lx + 7 if side == 0 else lx
    box(sx, cy - 3, sx + 1, cy + 9, '#2a2f38'); box(sx + (-2 if side == 0 else 2), cy - 2, sx + (-1 if side == 0 else 3), cy + 8, glow)
  NERD = ['...kkkkkkkk...', '..kaaaaaaaak..', '.kaAaaAaaAaak.', '.kaaaaaaaaaak.', '.kaaAaaaaAaak.',
          '.ksGGGssGGGsk.', '.kGwwGkkGwwGk.', '.ksGGGssGGGrk.', '.kssrssmmsssk.', '..kSssssssSk..', '...kSSSSSSk...',
          '..kffqffffqfk.', '.kfFqffFffqFk.', 'kffqqqqqqqqqfk', 'kFfqFffqFffqFk']

  def lite(h):
    return '#%02x%02x%02x' % tuple(min(255, int(int(h[i:i + 2], 16) * 1.45) + 20) for i in (1, 3, 5))
  NERD_FAT = ['....kkkkkkkk....', '...kaaaaaaaak...', '..kaAaaAaaAaak..', '.kaaaaaaaaaaaak.', '.kaaAaaaaaaAaak.',
              '.ksGGGssssGGGsk.', '.kGwwGkkkkGwwGk.', '.ksGGGssssGGGrk.', '.kssrsssmmssssk.', 'kSssssssssssssSk', '.kSSssssssssSSk.',
              '..kSSSSSSSSSSk..', '.kffqffffffqffk.', 'kfFqffFffFffqFfk', 'kffqqqqqqqqqqqfk', 'kFfqFffqFffqFFfk']
  NOGL = {14: ['.kssssssssssk.', '.kssessssessk.', '.kssssssssrsk.'], 16: ['.kssssssssssssk.', '.kssessssssessk.', '.ksssssssssssrk.']}

  def nerd(x, y, shirt, hair, plaid=True, headset=False, glasses=True, fat=False):
    rows = list(NERD_FAT if fat else NERD)
    if not glasses:
      rows[5:8] = NOGL[len(rows[0])]
    pal = {'k': '#2a2135', 'a': hair, 'A': lite(hair), 's': '#efc6a0', 'S': '#d49f7a', 'G': '#15161b', 'w': '#dde9f2', 'r': '#d9574f', 'm': '#8e5f52', 'e': '#2a2135',
           'f': shirt, 'F': dk(shirt, 0.62), 'q': lite(shirt) if plaid else shirt}
    for yy, row in enumerate(rows):
      for xx, ch in enumerate(row):
        if ch in pal:
          dot(x + xx, y + yy, pal[ch])
    Wd = len(rows[0])
    if headset:
      for xx in range(2, Wd - 2):
        dot(x + xx, y, '#1b1d22')
      box(x, y + 4, x + 1, y + 7, '#1b1d22'); box(x + Wd - 2, y + 4, x + Wd - 1, y + 7, '#1b1d22'); box(x, y + 5, x + 1, y + 6, '#d23a3a'); box(x + Wd - 2, y + 5, x + Wd - 1, y + 6, '#d23a3a')

  def can(x, y): box(x, y, x + 2, y + 4, '#2b2b2b'); box(x, y + 1, x + 2, y + 2, '#8be04a'); dot(x, y, '#9aa3ab')
  def ramen(x, y): box(x, y, x + 4, y + 4, '#f4f1ea'); box(x, y, x + 4, y + 1, '#d23a3a'); box(x + 1, y + 2, x + 3, y + 3, '#e9c56a'); box(x, y + 4, x + 4, y + 4, '#c9c4b8')
  def figure(x, y): box(x + 1, y, x + 2, y + 1, '#f2a6c8'); box(x, y + 2, x + 3, y + 4, '#7fb8f0'); box(x + 1, y + 5, x + 2, y + 5, '#2a2135')
  # 8번(들어갈 수 없음): 6명 + 벽 포스터(유리벽 안쪽 아래 벽)
  seats = desk_room(20, 11)
  looks = [('#8a3b3b', '#1a1716', True, False, True, False, '#ff8fc8'), ('#2f3f63', '#211a16', True, True, False, True, '#ff8fc8'), ('#3f5a3a', '#141214', True, False, True, False, '#7dff9a'),
           ('#6e7178', '#1f1a17', False, True, False, False, '#ff8fc8'), ('#4b3f63', '#16141a', True, False, True, False, '#7dff9a'), ('#7a6a3a', '#231c18', True, False, False, True, '#ff8fc8')]
  for (side, cx, cy), (sh, hr, pl, hs, gl, fat, glow) in zip([seats[i] for i in (0, 1, 2, 4, 5, 7)], looks):
    laptop(cx, cy, side, glow)
    if fat:
      nerd(cx - 4, cy - 11, sh, hr, pl, hs, gl, True)
    else:
      nerd(cx - 3, cy - 10, sh, hr, pl, hs, gl)
  can(21 * T + 14, 12 * T + 0); ramen(22 * T + 6, 13 * T - 2); figure(23 * T + 2, 12 * T - 1); can(22 * T + 12, 15 * T + 6); ramen(21 * T + 12, 15 * T); can(23 * T, 16 * T - 4)
  # 8번 구석: 피자 상자 더미
  for j in range(3):
    box(20 * T + 3, 16 * T + 8 - j * 3, 20 * T + 12, 16 * T + 10 - j * 3, '#d8b27a'); box(20 * T + 3, 16 * T + 8 - j * 3, 20 * T + 12, 16 * T + 8 - j * 3, '#efd2a0')
  lx, ly = 21 * T + 8, 11 * T - 6
  box(lx, ly, lx + 5, ly + 5, '#e2b33c'); box(lx, ly + 4, lx + 5, ly + 5, '#b8892a'); box(lx + 1, ly - 3, lx + 4, ly - 1, '#2a2135'); box(lx + 2, ly - 2, lx + 3, ly - 1, '#e2b33c')
  # 7번: 같은 배치, 노트북 두 대(행동하면 게임 탭)
  s7 = desk_room(15, 11)
  laptop(s7[0][1], s7[0][2], 0, '#ffd36b'); laptop(s7[5][1], s7[5][2], 1, '#ffd36b')
  # 6번: 곤의 라면가게(준비 중) — 노렌 + 카운터·의자·상자(들어갈 수 없는 방)
  box(10 * T + T + 4, 11 * T + 1, 10 * T + 2 * T + 12, 11 * T + 9, '#c23b2e'); box(10 * T + T + 4, 11 * T + 1, 10 * T + 2 * T + 12, 11 * T + 2, '#8a2a20')
  for xx in range(10 * T + T + 6, 10 * T + 2 * T + 12, 4):
    box(xx, 11 * T + 9, xx + 1, 11 * T + 12, '#c23b2e')
  box(10 * T + T + 12, 11 * T + 4, 10 * T + T + 16, 11 * T + 7, '#f4f0e8')
  rx0, rx1, ry0 = 10 * T + 6, 15 * T - 6, 14 * T + 10
  shadow(rx0 + 3, ry0 + 13, rx1 + 3, ry0 + 16)
  box(rx0, ry0, rx1, ry0 + 6, '#c09a72'); box(rx0, ry0, rx1, ry0 + 1, '#dcbb92')           # 카운터 윗면
  box(rx0, ry0 + 7, rx1, ry0 + 12, '#7a4f30'); box(rx0, ry0 + 7, rx1, ry0 + 7, '#5e3c24')  # 앞판
  box(rx0 + 6, ry0 + 1, rx0 + 13, ry0 + 5, '#9aa3ab'); box(rx0 + 7, ry0 + 1, rx0 + 12, ry0 + 2, '#c8ced3')   # 육수 솥
  box(rx1 - 14, ry0 + 2, rx1 - 4, ry0 + 4, '#f4f1ea'); box(rx1 - 13, ry0 + 2, rx1 - 11, ry0 + 4, '#d23a3a')  # 그릇
  for sx in range(rx0 + 6, rx1 - 4, 14):                                                       # 둥근 의자(카운터 앞, 위쪽)
    shadow(sx + 2, ry0 - 3, sx + 9, ry0 - 1)
    d.ellipse([sx, ry0 - 9, sx + 7, ry0 - 3], fill=C('#5e3c24')); d.ellipse([sx, ry0 - 10, sx + 7, ry0 - 5], fill=C('#c23b2e'))
  for (bx, by, n) in ((11 * T + 2, 12 * T + 6, 2), (13 * T + 6, 12 * T + 8, 1)):             # 테이프 붙인 상자
    for j in range(n):
      y = by - j * 7
      shadow(bx + 2, y + 9, bx + 13, y + 11)
      box(bx, y, bx + 11, y + 8, '#c49a6a'); box(bx, y, bx + 11, y + 2, '#d8b484'); box(bx + 5, y, bx + 6, y + 8, '#e6dcc4')

  # ---- 1번 동아리실: 냉장고(오른쪽 벽) · 분리수거통(왼쪽 벽) · 정수기
  x0, y0 = 10 * T, 1 * T
  for i in range(2):
    fy = y0 + 2 + i * (T + 12)
    fx0, fx1 = x0 + 4 * T - 1, x0 + 5 * T - 2
    shadow(fx0 + 2, fy + T + 9, fx1 + 1, fy + T + 11)
    box(fx0, fy, fx1, fy + T + 8, '#22262e')
    box(fx0, fy, fx1, fy + 3, '#2d55c8'); box(fx0, fy, fx1, fy, '#5b7fe0')
    box(fx0 + 1, fy + 5, fx1 - 3, fy + T + 5, '#cfe6f2')
    for r in range(3):
      yy = fy + 7 + r * 5
      box(fx0 + 1, yy + 2, fx1 - 3, yy + 2, '#9fb7c4')
      for c in range(3):
        box(fx0 + 2 + c * 3, yy - 1, fx0 + 3 + c * 3, yy + 1, ('#d9473f', '#e2a84a', '#7ccf7a', '#5b8def')[(r + c + i) % 4])
    box(fx0 + 1, fy + 5, fx0 + 1, fy + T + 5, '#eef8fb')
    box(fx0 - 1, fy + 8, fx0, fy + 16, '#9aa3ab')
    box(fx0, fy + T + 6, fx1, fy + T + 8, '#14161c')
  for i, lid in enumerate(('#3d7fd0', '#3fa86a', '#8e959c')):
    by = y0 + 4 + i * 13
    bx0, bx1 = x0 + 3, x0 + T + 4
    shadow(bx0 + 2, by + 10, bx1 + 2, by + 12)
    box(bx0, by, bx1, by + 10, '#a9b1b8'); box(bx0, by + 7, bx1, by + 10, '#8e959c')
    box(bx0, by, bx1, by + 2, lid); box(bx0 + 4, by + 3, bx1 - 4, by + 5, '#3a3f45')
    box(bx0 + 2, by + 8, bx1 - 2, by + 8, lt(lid, 1.0, 20))
  px0, py0 = x0 + 3, y0 + 5 * T + 1
  shadow(px0 + 2, py0 + 13, px0 + 15, py0 + 15)
  box(px0, py0 + 4, px0 + 12, py0 + 13, '#f2f4f5'); box(px0 + 10, py0 + 4, px0 + 12, py0 + 13, '#d4d9dc')
  box(px0 + 2, py0 - 2, px0 + 9, py0 + 4, '#7fb3d6'); box(px0 + 3, py0 - 2, px0 + 4, py0 + 3, '#b4d6ea'); box(px0 + 4, py0 - 3, px0 + 7, py0 - 3, '#4f7fa3')
  box(px0 + 4, py0 + 7, px0 + 5, py0 + 9, '#d23a3a'); box(px0 + 7, py0 + 7, px0 + 8, py0 + 9, '#3d7fd0')
  box(px0 + 3, py0 + 11, px0 + 9, py0 + 11, '#9aa3ab')

  # 방 번호 팻말(문 옆 유리벽 위, 흰 판에 검은 숫자)
  DIG = {'1': ['.#.', '##.', '.#.', '.#.', '###'], '2': ['##.', '..#', '.#.', '#..', '###'], '3': ['##.', '..#', '.#.', '..#', '##.'],
         '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '##.', '..#', '##.'], '6': ['.##', '#..', '##.', '#.#', '.#.'],
         '7': ['###', '..#', '.#.', '.#.', '.#.'], '8': ['.#.', '#.#', '.#.', '#.#', '.#.'], '9': ['.#.', '#.#', '.##', '..#', '##.']}

  def plate(x, y, n):
    box(x, y, x + 8, y + 8, '#f7f7f4'); box(x, y + 8, x + 8, y + 8, '#9aa3ab'); box(x + 8, y, x + 8, y + 8, '#c8ced3')
    for yy, row in enumerate(DIG[n]):
      for xx, ch in enumerate(row):
        if ch == '#':
          dot(x + 3 + xx, y + 1 + yy, '#2a2135')
  for (x0, y0, x1, y1, n) in TOP[:1]:
    plate(x0 * T + 3 * T + 2, (y1 + 1) * T + 4, n)
  for (x0, y0, x1, y1, n) in BOT:
    plate(x0 * T + 3 * T + 2 if n != '9' else (x1 - 2) * T + 2, y0 * T - 13, n)

  # 로비 화분(왼쪽 빈 공간)
  k.plant(1 * T + 4, 15 * T + 3)
  k.plant(8 * T + 3, 15 * T + 3)

  # ---- 9번: 옷 가게(행거·전신 거울·탈의실·접은 옷 진열대)
  X0, Y0 = 25 * T, 11 * T

  def rack(x, y, n):
    shadow(x, y + 22, x + n * 7 + 6, y + 25)
    box(x, y, x + n * 7 + 2, y + 1, '#c8ced3'); box(x, y + 1, x + n * 7 + 2, y + 1, '#7e868d')
    box(x, y, x + 1, y + 22, '#7e868d'); box(x + n * 7 + 1, y, x + n * 7 + 2, y + 22, '#7e868d'); box(x - 2, y + 22, x + n * 7 + 4, y + 23, '#5d646b')
    cols = ['#e85d5d', '#f2c14e', '#5b8def', '#7ccf7a', '#f3f1ea', '#2f2f36', '#c77dd6', '#f28ac0', '#4fc1c9']
    for i in range(n):
      c = cols[(i * 4 + x) % len(cols)]
      hx = x + 3 + i * 7
      box(hx + 1, y + 1, hx + 2, y + 3, '#5d646b'); box(hx - 1, y + 3, hx + 4, y + 15, c); box(hx - 1, y + 3, hx + 4, y + 4, lite(c))
      box(hx + 3, y + 5, hx + 4, y + 15, dk(c, 0.82)); box(hx - 1, y + 15, hx + 4, y + 15, dk(c, 0.7))
  rack(X0 + 8, Y0 + 16, 7); rack(X0 + 8, Y0 + 3 * T + 8, 7)
  box(X0 + 6 * T - 10, Y0 + 9, X0 + 6 * T - 4, Y0 + 3 * T + 1, '#a8873a')                           # 전신 거울(오른쪽 벽)
  box(X0 + 6 * T - 9, Y0 + 10, X0 + 6 * T - 4, Y0 + 3 * T, '#c9a54a'); box(X0 + 6 * T - 8, Y0 + 12, X0 + 6 * T - 5, Y0 + 3 * T - 2, '#cfe6f2')
  dot(X0 + 6 * T - 7, Y0 + 15, '#ffffff'); dot(X0 + 6 * T - 6, Y0 + 14, '#ffffff'); dot(X0 + 6 * T - 7, Y0 + 22, '#ffffff')
  box(X0 + 4 * T + 4, Y0 + 4 * T - 2, X0 + 6 * T - 3, Y0 + 4 * T - 1, '#9aa3ab')                   # 탈의실 커튼(봉 + 주름)
  box(X0 + 4 * T + 4, Y0 + 4 * T, X0 + 6 * T - 3, Y0 + 6 * T - 2, '#7a4a8a')
  for xx in range(X0 + 4 * T + 6, X0 + 6 * T - 4, 4):
    box(xx, Y0 + 4 * T, xx + 1, Y0 + 6 * T - 2, '#5e3670'); dot(xx, Y0 + 4 * T - 2, '#d4d9dc')
  box(X0 + 4 * T + 4, Y0 + 6 * T - 3, X0 + 6 * T - 3, Y0 + 6 * T - 2, '#4e2a5e')
  tx0, tx1, ty0 = X0 + 6, X0 + 3 * T + 10, Y0 + 5 * T + 2                                            # 접은 옷 진열대(아래)
  shadow(tx0 + 3, ty0 + 11, tx1 + 3, ty0 + 13)
  box(tx0, ty0, tx1, ty0 + 7, '#d9c7ad'); box(tx0, ty0, tx1, ty0 + 1, '#efe2cc'); box(tx0, ty0 + 8, tx1, ty0 + 10, '#a08a6c')
  for j, c in enumerate(('#5b8def', '#f3f1ea', '#e85d5d', '#2f2f36', '#7ccf7a', '#f2c14e')):
    sx = tx0 + 3 + j * 8
    box(sx, ty0 + 1, sx + 5, ty0 + 5, c); box(sx, ty0 + 1, sx + 5, ty0 + 1, lite(c)); box(sx, ty0 + 3, sx + 5, ty0 + 3, dk(c, 0.8))

  return im
