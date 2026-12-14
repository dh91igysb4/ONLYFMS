"""복셀 모델 → 8방향 픽셀 그림. 비스듬한 평행 투영: screen_x = x', screen_y = y' * K - z * height.
x' y' = 카메라 각도만큼 돌린 땅 좌표(y' 클수록 화면 아래 = 카메라 쪽), z = 높이(눌리지 않음).
"""
import math
import numpy as np
from PIL import Image

K = 0.62
TILE = 16


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Model:
    def __init__(self, X, Y, Z, pal):
        self.X, self.Y, self.Z = X, Y, Z
        self.C = {k: hexc(v) for k, v in pal.items()}
        self.col = np.zeros((X, Y, Z, 3), np.uint8)
        self.solid = np.zeros((X, Y, Z), bool)
        self.rnorm = np.zeros((X, Y, Z, 3), np.float32)
        self.ground = None  # (wx, wy) -> rgb float 배열 또는 None(풀밭)

    def box(self, x0, x1, y0, y1, z0, z1, c, n=None):
        x0, y0, z0 = max(x0, 0), max(y0, 0), max(z0, 0)
        self.solid[x0:x1, y0:y1, z0:z1] = True
        self.col[x0:x1, y0:y1, z0:z1] = self.C[c]
        self.rnorm[x0:x1, y0:y1, z0:z1] = n if n is not None else 0
        return self

    def paint(self, x0, x1, y0, y1, z0, z1, c):
        x0, y0, z0 = max(x0, 0), max(y0, 0), max(z0, 0)
        m = self.solid[x0:x1, y0:y1, z0:z1]
        self.col[x0:x1, y0:y1, z0:z1][m] = self.C[c]
        return self

    def carve(self, x0, x1, y0, y1, z0, z1):
        self.solid[max(x0, 0):x1, max(y0, 0):y1, max(z0, 0):z1] = False
        return self

    def put(self, x, y, z, c, n=None):
        if 0 <= x < self.X and 0 <= y < self.Y and 0 <= z < self.Z:
            self.solid[x, y, z] = True
            self.col[x, y, z] = self.C[c]
            self.rnorm[x, y, z] = n if n is not None else 0


GRASS = (hexc('#7fae54'), hexc('#78a64f'), hexc('#6f9a49'))


def render(m: Model, view: int, size=(156, 150), top=-104, center=None, grid=True, shadow=(5, 4), outline=(0x3b, 0x2a, 0x1e), transparent=False, height=1.0, keep=None, ground=True, diag_fix=False, band=False):
    """height: 높이 배율(화면 y = y'*K - z*height). keep: 그릴 복셀만 True인 배열(없으면 모두).
    diag_fix: 대각선 시점에서 y면이 x면 명암으로 얼룩지는 것을 고친다(섬·농장 그림은 옛 결과를 지키려고 꺼 둔다)
    band: 걸음마다 모델 높이 안에 드는 화면 줄만 계산한다(결과는 같고 큰 모델에서 빠르다)"""
    X, Y, Z = m.X, m.Y, m.Z
    solid = m.solid if keep is None else (m.solid & keep)
    CX, CY = center if center else (X / 2, Y / 2)
    th = math.radians(45 * view)
    c, s = math.cos(th), math.sin(th)
    pts = np.array([[x, y] for x in (0, X) for y in (0, Y)], float) - (CX, CY)
    yr = s * pts[:, 0] + c * pts[:, 1]
    W, H = size
    sx0, sy0 = -W // 2, top
    GX, GY = np.meshgrid(np.arange(W) + sx0 + 0.5, np.arange(H) + sy0 + 0.5)
    GX, GY = GX.ravel(), GY.ravel()
    n = GX.size
    rowy = np.arange(H) + sy0 + 0.5
    zstep = 0.2 * K / height                    # 한 걸음에 바뀌는 z
    PX = PY = PZ = None
    hit = np.zeros(n, bool)
    out = np.zeros((n, 3), np.float32)
    alpha = np.full(n, 255, np.uint8)
    depth = np.full(n, -1e9)
    nrm = np.zeros((n, 3), np.float32)
    foot = solid.any(axis=2)
    prev = None
    tmax, tmin = yr.max() + 2, min(yr.min() - 2, sy0 / K - 2)
    t = tmax
    while t > tmin:
        if band and prev is not None:
            zr = (t * K - rowy) / height
            rows = np.nonzero((zr < Z + 2 * zstep + 1) & (zr >= -2 * zstep))[0]
            if rows.size == 0:
                t -= 0.2
                continue
            sl = slice(rows[0] * W, (rows[-1] + 1) * W)
        else:
            sl = slice(0, n)
        gx, gy = GX[sl], GY[sl]
        hit_s, out_s, depth_s, nrm_s, alpha_s = hit[sl], out[sl], depth[sl], nrm[sl], alpha[sl]
        if prev is not None:
            prev = (PX[sl], PY[sl], PZ[sl])
        z = (t * K - gy) / height
        wx = c * gx + s * t + CX
        wy = -s * gx + c * t + CY
        ix, iy, iz = np.floor(wx).astype(int), np.floor(wy).astype(int), np.floor(z).astype(int)
        ok = (~hit_s) & (z < Z) & (ix >= 0) & (ix < X) & (iy >= 0) & (iy < Y) & (iz >= 0)
        idx = np.nonzero(ok)[0]
        if idx.size:
            h = idx[solid[ix[idx], iy[idx], iz[idx]]]
            if h.size:
                hit_s[h] = True
                depth_s[h] = t
                out_s[h] = m.col[ix[h], iy[h], iz[h]]
                rn = m.rnorm[ix[h], iy[h], iz[h]]
                fn = np.zeros((h.size, 3), np.float32)
                fn[:, 2] = 1
                if prev is not None:
                    px_, py_, pz_ = prev
                    dz = iz[h] != pz_[h]
                    dxm = (ix[h] != px_[h]) & ~dz
                    dym = (iy[h] != py_[h]) & ~dz & ~dxm
                    if diag_fix:
                        # 대각선 시점에서는 한 걸음에 x·y 칸이 함께 바뀐다. x만 바뀐 칸이 비어 있고 y만 바뀐 칸이 차 있으면 y면으로 들어온 것이다
                        both = np.nonzero(dxm & (iy[h] != py_[h]))[0]
                        if both.size:
                            hb = h[both]
                            def filled(ax, ay):
                                inside = (ax >= 0) & (ax < X) & (ay >= 0) & (ay < Y)
                                r = np.zeros(ax.size, bool)
                                r[inside] = solid[ax[inside], ay[inside], iz[hb][inside]]
                                return r
                            sw = both[~filled(ix[hb], py_[hb]) & filled(px_[hb], iy[hb])]
                            dxm[sw] = False; dym[sw] = True
                    fn[dxm] = 0; fn[dym] = 0
                    fn[dxm, 0] = np.sign(px_[h][dxm] - ix[h][dxm])
                    fn[dym, 1] = np.sign(py_[h][dym] - iy[h][dym])
                use_r = np.abs(rn).sum(1) > 0
                fn[use_r] = rn[use_r]
                nrm_s[h] = fn
        g = (~hit_s) & (z < 0)
        if g.any():
            gi = np.nonzero(g)[0]
            hit_s[gi] = True
            depth_s[gi] = -1e8
            wxg, wyg = wx[gi], wy[gi]
            if transparent:
                # 투명 그림: 땅은 비우고, 모델이 칠한 바닥(마당 짚·흙)만 남긴다
                base = np.zeros((gi.size, 3), np.float32)
                alpha_s[gi] = 0
                if m.ground is not None and ground:
                    gc = m.ground(wxg, wyg)
                    if gc is not None:
                        has = ~np.isnan(gc[:, 0])
                        base[has] = gc[has]
                        alpha_s[gi[has]] = 255
            else:
                tx, ty = np.floor(wxg / TILE).astype(int), np.floor(wyg / TILE).astype(int)
                base = np.where(((tx + ty) % 2)[:, None] == 0, np.array(GRASS[0], np.float32), np.array(GRASS[1], np.float32))
                if m.ground is not None:
                    gc = m.ground(wxg, wyg)
                    if gc is not None:
                        has = ~np.isnan(gc[:, 0])
                        base[has] = gc[has]
                if grid:
                    edge = ((wxg % TILE) < 0.7) | ((wyg % TILE) < 0.7)
                    base[edge] *= 0.93
            if shadow:
                lx, ly = c * shadow[0] - s * shadow[1], s * shadow[0] + c * shadow[1]
                # 카메라 오른쪽 +x', 뒤 -y' 로 민 자리 → 월드: (x',y')=(a,-b) → (c*a + s*(-b)... ) 아래와 같이 계산
                ax, ay = shadow[0], -shadow[1]
                lx, ly = c * ax + s * ay, -s * ax + c * ay
                shx, shy = np.floor(wxg - lx).astype(int), np.floor(wyg - ly).astype(int)
                ins = (shx >= 0) & (shx < X) & (shy >= 0) & (shy < Y)
                sh = np.zeros(gi.size, bool)
                sh[ins] = foot[shx[ins], shy[ins]]
                if transparent:
                    alpha_s[gi[sh & (alpha_s[gi] == 0)]] = 60
                    base[sh & (alpha_s[gi] == 255)] *= 0.8
                else:
                    base[sh] *= 0.8
            out_s[gi] = base
        if PX is None:
            PX, PY, PZ = ix.copy(), iy.copy(), iz.copy()
        else:
            PX[sl], PY[sl], PZ[sl] = ix, iy, iz
        prev = True
        t -= 0.2
    L = np.array([-0.55, 0.55, 0.8]); L /= np.linalg.norm(L)
    ncx = c * nrm[:, 0] - s * nrm[:, 1]
    ncy = s * nrm[:, 0] + c * nrm[:, 1]
    lam = np.clip(ncx * L[0] + ncy * L[1] + nrm[:, 2] * L[2], 0, 1)
    has = np.abs(nrm).sum(1) > 0
    q = np.where(lam > 0.85, 1.04, np.where(lam > 0.55, 0.96, np.where(lam > 0.25, 0.84, 0.72)))
    f = np.where(has, q, 1.0)
    rgb = np.clip(out * f[:, None], 0, 255).astype(np.uint8).reshape(H, W, 3)
    dep = depth.reshape(H, W)
    obj = dep > -1e7
    ol = np.zeros_like(obj)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nd = np.roll(np.roll(dep, dy, 0), dx, 1)
        ol |= obj & (nd < dep - 7)
    rgb[ol] = outline
    if transparent:
        return Image.fromarray(np.dstack([rgb, alpha.reshape(H, W)]), 'RGBA')
    return Image.fromarray(rgb)


def sheet(views, labels, S=3, lab=26, cols=4):
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 20)
    w, h = views[0].size
    rows = (len(views) + cols - 1) // cols
    im = Image.new('RGB', (w * cols * S, (h * S + lab) * rows), (30, 30, 30))
    d = ImageDraw.Draw(im)
    for i, v in enumerate(views):
        r, cc = divmod(i, cols)
        x, y = cc * w * S, r * (h * S + lab)
        im.paste(v.convert('RGB').resize((w * S, h * S), Image.NEAREST), (x, y + lab))
        d.text((x + 8, y + 3), labels[i], fill=(230, 230, 230), font=f)
    return im


def art_image(a):
    def hx(cc):
        cc = cc.lstrip('#')
        return tuple(int(cc[i:i + 2], 16) for i in (0, 2, 4)) + ((int(cc[6:8], 16),) if len(cc) > 6 else (255,))
    im = Image.new('RGBA', (a['w'], a['h']), (0, 0, 0, 0))
    for y, row in enumerate(a['rows']):
        for x, ch in enumerate(row):
            if ch in a['palette']:
                im.putpixel((x, y), hx(a['palette'][ch]))
    return im
