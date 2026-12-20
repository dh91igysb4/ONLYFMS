"""마을회관 실내 그림 공용 도구(1층 interior.py, 2층 gallery.py). 집 안 그림(houseArt.ts)과 같은 입체 3/4 시점:
위 벽은 윗면(캡) · 벽면 · 굽도리 판(웨인스코트) · 걸레받이 네 띠, 가구는 밝은 윗면 + 어두운 앞면 + 오른쪽 아래 그늘."""
from PIL import ImageDraw

T = 16


def C(h):
  return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def gallery_medallion(k):
  # 가운데 받침대를 감싸는 금실 팔각 테두리. 좌우 카펫 통로는 한 칸씩 비운다.
  x, y = 17 * T + 8, 7 * T + 8
  for r, color in [(12, '#7a2327'), (11, '#c9a54a'), (10, '#7a2327')]:
    a = r // 2
    k.d.polygon([(x + dx, y + dy) for dx, dy in (
      (-a, -r), (a, -r), (r, -a), (r, a), (a, r), (-a, r), (-r, a), (-r, -a),
    )], fill=C(color))


def hexs(rgb):
  return '#%02x%02x%02x' % tuple(max(0, min(255, int(v))) for v in rgb)


def dk(h, f=0.8):
  return hexs(tuple(c * f for c in C(h)))


def lt(h, f=1.12, add=8):
  return hexs(tuple(c * f + add for c in C(h)))


def mix(a, b, t):
  ca, cb = C(a), C(b)
  return hexs(tuple(ca[i] + (cb[i] - ca[i]) * t for i in range(3)))


# 벽 띠 색(1·2층 공용)
CAP = '#efe9df'      # 벽 윗면
CAPE = '#c9bfb0'     # 윗면 앞 모서리
FACE = '#e4dbcd'     # 벽면
FACED = '#d3c8b8'    # 윗면 아래 그늘 줄
RAIL = '#b48a5e'     # 의자 띠(웨인스코트 위 몰딩)
WAIN = '#9a7550'     # 굽도리 판
WAINS = '#85633f'    # 판 이음
BASE = '#5e4636'     # 걸레받이
BASEL = '#71584a'


class Kit:
  def __init__(self, im):
    self.im = im
    self.d = ImageDraw.Draw(im)
    self.px = im.load()
    self.W, self.H = im.size

  def box(self, x0, y0, x1, y1, c):
    if x1 < x0 or y1 < y0:
      return
    self.d.rectangle([x0, y0, x1, y1], fill=C(c))

  def dot(self, x, y, c):
    self.box(x, y, x, y, c)

  def shade(self, x0, y0, x1, y1, f=0.8):
    """이미 칠한 픽셀을 f배로 어둡게(그늘). 바닥 색이 몇 개뿐이라 팔레트가 크게 늘지 않는다"""
    for y in range(max(0, y0), min(self.H, y1 + 1)):
      for x in range(max(0, x0), min(self.W, x1 + 1)):
        r, g, b = self.px[x, y]
        self.px[x, y] = (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)))

  def shadow(self, x0, y0, x1, y1):
    """가구 그늘: 오른쪽 아래로 진하게 한 겹 + 가장자리 옅게 한 겹"""
    self.shade(x0, y0, x1, y1, 0.86)
    self.shade(x0 + 1, y0 + 1, x1 - 1, y1 - 1, 0.9)

  def tiles(self, x0, y0, x1, y1, a, b, grout=0.9):
    """칸 바닥: 체크 + 줄눈(오른쪽·아래 1px 어둡게) + 윗변 1px 광택"""
    for ty in range(y0, y1 + 1):
      for tx in range(x0, x1 + 1):
        c = a if (tx + ty) % 2 else b
        X, Y = tx * T, ty * T
        self.box(X, Y, X + T - 1, Y + T - 1, c)
        self.box(X, Y + T - 1, X + T - 1, Y + T - 1, dk(c, grout))
        self.box(X + T - 1, Y, X + T - 1, Y + T - 1, dk(c, grout))
        self.box(X, Y, X + T - 2, Y, lt(c, 1.03, 3))

  def top_wall(self, x0, x1):
    """위 벽 한 줄(16px): 윗면 → 모서리 → 벽면 → 의자 띠 → 굽도리 판 → 걸레받이"""
    b = self.box
    b(x0, 0, x1, 2, CAP)
    b(x0, 3, x1, 3, CAPE)
    b(x0, 4, x1, 10, FACE)
    b(x0, 4, x1, 4, FACED)
    b(x0, 11, x1, 11, RAIL)
    b(x0, 12, x1, 13, WAIN)
    for x in range(x0 + 5, x1, 12):
      b(x, 12, x, 13, WAINS)
    b(x0, 14, x1, 14, BASEL)
    b(x0, 15, x1, 15, BASE)

  def window(self, x, w, view=('#d4ecf5', '#9fc4d6'), frame='#bfb5a6', panes=2):
    """위 벽 창(벽면 y4~10): 틀 + 하늘 그러데이션 유리 + 창살 + 반사 + 창턱(y11)"""
    b = self.box
    b(x, 4, x + w, 10, frame)
    b(x + 1, 5, x + w - 1, 10, view[1])
    b(x + 1, 5, x + w - 1, 6, view[0])
    for k in range(1, panes):
      mx = x + w * k // panes
      b(mx, 5, mx, 10, frame)
    for k in range(panes):
      rx = x + 2 + w * k // panes
      b(rx, 8, rx, 8, '#eef8fb')
      b(rx + 1, 7, rx + 1, 7, '#eef8fb')
    b(x - 1, 11, x + w + 1, 11, '#f4f0e8')
    b(x - 1, 12, x + w + 1, 12, dk(WAIN, 0.85))

  def floor_contact(self, x0, x1, y=16):
    """위 벽 바로 아래 바닥 그늘 두 줄"""
    self.shade(x0, y, x1, y, 0.8)
    self.shade(x0, y + 1, x1, y + 1, 0.9)

  def plant(self, x, y, big=False):
    """화분: (x, y)는 화분 왼쪽 위. 테라코타 화분(윗테 밝게) + 세 겹 잎 + 오른쪽 아래 그늘"""
    b = self.box
    s = 10 if big else 8
    self.shadow(x + 2, y + s - 1, x + s + 3, y + s + 2)
    b(x, y + 1, x + s, y + s, '#a0603c')
    b(x + s - 2, y + 1, x + s, y + s, '#7f4a2e')
    b(x - 1, y, x + s + 1, y + 1, '#c27a4e')
    b(x + 1, y + s, x + s - 1, y + s, '#6a3d26')
    cx = x + s // 2
    self.d.ellipse([cx - 7, y - 11, cx + 7, y + 2], fill=C('#3f6b30'))
    self.d.ellipse([cx - 6, y - 12, cx + 5, y], fill=C('#4f7d3a'))
    self.d.ellipse([cx - 5, y - 12, cx + 1, y - 5], fill=C('#6a9a4a'))
    for (dx, dy) in ((-4, -8), (2, -10), (4, -4), (-2, -3)):
      b(cx + dx, y + dy, cx + dx, y + dy, '#86b85c')
