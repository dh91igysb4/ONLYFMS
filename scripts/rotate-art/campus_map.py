"""학교 맵(campus)을 만든다: python3 scripts/rotate-art/campus_map.py [map|art|all]

- map: 지형 자료(campus_terrain.py)와 건물 모델(campus_models.py, 3배)로
  src/games/fishing/maps/campus.ts(생성 파일: 칸 줄·높이 표·건물·나무 자리)와 땅 그림 public/fishing/campus/ground.png를 쓴다.
- art: 건물·소품 모델을 8방향으로 그려(방향마다 한 장) public/fishing/campus/v<방향>.png와 src/games/fishing/campusArt.ts를 쓴다.
  큰 모델은 한 방향에 1~2분 걸리므로 그린 그림을 /tmp/campus-art/에 남겨 두고 다시 돌리면 남은 것만 그린다.

단위: 게임 월드 1픽셀 = 3배 복셀(약 7.3 cm), 게임 칸 16픽셀 = 위성 칸의 1/3. 높이(elev)도 3배 복셀이고 화면에는 × √(1−K²)로 올린다.
칸마다 높이 지도를 평면(기준 높이 + 기울기)으로 맞추고, 평면에서 크게 벗어나는 칸(축대가 칸 가운데를 지나는 칸)은 가운데값으로 평평하게 둔다
(그러면 축대가 칸 변에 놓여 elev.ts가 그 변을 벽으로 만든다). 기울기가 SLOPE_MAX를 넘는 칸(가파른 비탈)과 건물·나무 칸은 못 걷는다.
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import voxlib  # noqa: E402
import campus_models as cm  # noqa: E402
import campus_terrain as ct  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT_PUB = os.path.join(ROOT, 'public', 'fishing', 'campus')
OUT_MAP = os.path.join(ROOT, 'src', 'games', 'fishing', 'maps', 'campus.ts')
OUT_ART = os.path.join(ROOT, 'src', 'games', 'fishing', 'campusArt.ts')
CACHE = '/tmp/campus-art'

TILE = 16
S = ct.SC                                   # 3
MW, MH = ct.W * S, ct.H * S                 # 252 × 210칸
HH = float(np.sqrt(1 - voxlib.K ** 2))
ELEV_STEP = 4
SLOPE_MAX = 10                              # 칸 한 변(16)을 건널 때 이보다 많이 오르면 못 걷는다(약 32°, 계단은 넘는다)
FLAT_RMS = 1.5                              # 평면에서 이만큼(복셀, 제곱평균) 벗어나면 가운데값으로 평평하게

# 그림 이름 → 모델 함수, 그림자 밀기
ART = {
    'main': cm.main_hall, 'dorm2': cm.dorm2, 'research': cm.research, 'study': cm.study, 'dining': cm.dining, 'council': cm.council,
    'dorm1': cm.dorm1, 'areum': cm.areum, 'changjo': cm.changjo, 'greenclub': cm.greenclub, 'library': cm.library,
    'gate': cm.gate, 'pavilion': cm.pavilion, 'lion': cm.lion, 'moongate': cm.moongate,
}
# 자리 이름 → 그림 이름(해태상 둘은 같은 그림)
ART_OF = {k: ('lion' if k.startswith('lion') else k) for k in ct.PLACE}
# 걷기 막음: 이 높이(복셀) 아래의 몸만 본다(None = 전부). 교문은 지붕 띠 아래로 길이 지나고, 달문은 둥근 구멍으로 지나간다
FOOT_Z = {'gate': 40, 'moongate': 30}
SHADOW = (14, 10)
TREE_ART = ['tree'] + [f'tree-{i}' for i in range(1, 6)]


def wx(X):
    return (X - ct.OFF) * ct.T3


def placements():
    """(자리 이름, 그림 이름, 모델 왼쪽 위 월드 x, y, 모델)을 하나씩 만든다(3배 모델은 커서 하나씩 버린다)"""
    for name, (X0, Y0) in ct.PLACE.items():
        art = ART_OF[name]
        m = ART[art]()
        x0 = wx(X0)
        y0 = wx(Y0[1]) - m.Y if isinstance(Y0, tuple) else wx(Y0)
        yield name, art, x0, y0, m


def tile_planes(E):
    """3배 픽셀 높이 지도(복셀) → 칸마다 (기준 높이, gx, gy), 평평하게 바꾼 칸 표시"""
    b = E.reshape(MH, TILE, MW, TILE).transpose(0, 2, 1, 3)           # (ty, tx, iy, ix)
    f = (np.arange(TILE) + 0.5) / TILE
    fx = f[None, None, None, :]
    fy = f[None, None, :, None]
    mean = b.mean(axis=(2, 3))
    vf = ((f - 0.5) ** 2).mean()
    gx = ((b - mean[..., None, None]) * (fx - 0.5)).mean(axis=(2, 3)) / vf
    gy = ((b - mean[..., None, None]) * (fy - 0.5)).mean(axis=(2, 3)) / vf
    fit = mean[..., None, None] + gx[..., None, None] * (fx - 0.5) + gy[..., None, None] * (fy - 0.5)
    rms = np.sqrt(((b - fit) ** 2).mean(axis=(2, 3)))
    flat = rms > FLAT_RMS
    med = np.median(b.reshape(MH, MW, -1), axis=2)
    base = np.where(flat, med, mean - gx / 2 - gy / 2)
    gx = np.where(flat, 0, gx)
    gy = np.where(flat, 0, gy)
    return base, gx, gy, flat


def rle(row):
    out, i = [], 0
    while i < len(row):
        j = i
        while j < len(row) and row[j] == row[i]:
            j += 1
        out.append(f'{row[i]}{j - i}')
        i = j
    return ''.join(out)


def rle_nums(vals):
    toks, i = [], 0
    while i < len(vals):
        j = i
        while j < len(vals) and vals[j] == vals[i]:
            j += 1
        toks.append(f'{vals[i]}' if j - i == 1 else f'{vals[i]}*{j - i}')
        i = j
    return ' '.join(toks)


def elev_walls(base, gx, gy):
    """elev.ts elevWalls와 같은 규칙: 맞닿은 변 가운데 높이 차가 ELEV_STEP 넘으면 막힘. (세로 변 v[ty, tx] = tx 열 왼쪽, 가로 변 h[ty, tx] = ty 줄 위쪽)"""
    v = np.zeros((MH, MW), bool)
    h = np.zeros((MH, MW), bool)
    right = base[:, :-1] + gx[:, :-1] + gy[:, :-1] * 0.5
    left = base[:, 1:] + gy[:, 1:] * 0.5
    v[:, 1:] = np.abs(right - left) > ELEV_STEP
    bot = base[:-1, :] + gx[:-1, :] * 0.5 + gy[:-1, :]
    top = base[1:, :] + gx[1:, :] * 0.5
    h[1:, :] = np.abs(bot - top) > ELEV_STEP
    return v, h


def reach(walk, v, h, start):
    seen = np.zeros_like(walk)
    stack = [start]
    seen[start[1], start[0]] = True
    while stack:
        x, y = stack.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if not (0 <= nx < MW and 0 <= ny < MH) or seen[ny, nx] or not walk[ny, nx]:
                continue
            if dx == 1 and v[y, nx]:
                continue
            if dx == -1 and v[y, x]:
                continue
            if dy == 1 and h[ny, x]:
                continue
            if dy == -1 and h[y, x]:
                continue
            seen[ny, nx] = True
            stack.append((nx, ny))
    return seen


def build_map():
    Hm1 = ct.heights()                                                   # 1배 복셀
    E = ndimage.zoom(Hm1, S, order=1, mode='nearest') * S                # 3배 픽셀·3배 복셀
    E = E[:MH * TILE, :MW * TILE]
    base, gx, gy, flat = tile_planes(E)
    # 저장 값(0.1 단위)으로 맞춘 뒤 벽·걷기를 계산한다(게임이 읽는 값과 같게)
    q = lambda a: np.round(a * 10).astype(int)
    qb, qx, qy = q(base), q(gx), q(gy)
    base, gx, gy = qb / 10, qx / 10, qy / 10
    walk = np.ones((MH, MW), bool)
    steep = np.maximum(np.abs(gx), np.abs(gy)) > SLOPE_MAX
    walk &= ~steep
    # 연못
    yy, xx = np.mgrid[0:MH, 0:MW]
    cxw, cyw = (xx + 0.5) * TILE, (yy + 0.5) * TILE
    p0, p1, p2, p3 = (wx(v) for v in ct.POND)
    pond = (((cxw - (p0 + p2) / 2) / ((p2 - p0) / 2)) ** 2 + ((cyw - (p1 + p3) / 2) / ((p3 - p1) / 2)) ** 2) < 1
    walk &= ~pond
    # 건물·소품
    props = []
    for name, art, x0, y0, m in placements():
        zmax = FOOT_Z.get(art)
        sol = m.solid if zmax is None else m.solid[:, :, :zmax]
        foot = ndimage.binary_fill_holes(sol.any(axis=2))                # (X, Y)
        ys_, xs_ = np.nonzero(foot.T)
        tx0, ty0 = int((x0 + xs_.min()) // TILE), int((y0 + ys_.min()) // TILE)
        tx1, ty1 = int((x0 + xs_.max()) // TILE), int((y0 + ys_.max()) // TILE)
        for ty in range(max(ty0, 0), min(ty1, MH - 1) + 1):
            for tx in range(max(tx0, 0), min(tx1, MW - 1) + 1):
                ax0, ay0 = int(tx * TILE - x0), int(ty * TILE - y0)
                sub = foot[max(ax0, 0):max(ax0 + TILE, 0), max(ay0, 0):max(ay0 + TILE, 0)]
                if sub.size and sub.sum() >= TILE * TILE * 0.3:
                    walk[ty, tx] = False
        cxm, cym = x0 + m.X / 2, y0 + m.Y / 2
        # 바닥 높이: 앞(남쪽) 끝 가운데 땅(드론 겹침 scene5.py와 같은 자리)
        bx = int(min(max((x0 + m.X / 2) / S, 0), ct.PW1 - 1))
        by = int(min(max((y0 + m.Y - 6 * S) / S, 0), ct.PH1 - 1))
        z = float(Hm1[by, bx]) * S
        # 막는 사각형(월드 px): 사람 앞뒤 판정에 쓴다
        fr = (x0 + xs_.min(), y0 + ys_.min(), xs_.max() - xs_.min() + 1, ys_.max() - ys_.min() + 1)
        props.append((name, art, round(cxm, 1), round(cym, 1), round(z, 1), [int(v) for v in fr]))
        print(f'  {name}: 가운데 ({cxm:.0f}, {cym:.0f}) 바닥 {z:.0f}', flush=True)
        del m, sol, foot
    # 나무
    trees = []
    for i, (X, Y, kind) in enumerate(ct.trees()):
        x, y = int(round(wx(X))), int(round(wx(Y)))
        tx, ty = x // TILE, y // TILE
        if not (0 <= tx < MW and 0 <= ty < MH):
            continue
        if not walk[ty, tx] and kind == 'tree':
            continue
        walk[ty, tx] = False
        trees.append((x, y, (i * 7 + tx * 3 + ty) % len(TREE_ART)))
    v, h = elev_walls(base, gx, gy)
    # 출입: 교문 아래 길(맵 아래 끝)
    road = [tx for tx in range(MW) if walk[MH - 1, tx] and abs(tx * TILE - wx(59)) < wx(5.6) - wx(4)]
    assert road, 'no road at the bottom edge'
    ex0, ex1 = min(road), max(road)
    entry = ((ex0 + ex1) // 2, MH - 3)
    seen = reach(walk, v, h, entry)
    lost = walk & ~seen
    # 따로 떨어진 작은 걷는 덩이(건물 틈·축대 위 띠)는 못 걷는 칸으로
    lab, n = ndimage.label(lost)
    sizes = ndimage.sum(lost, lab, range(1, n + 1))
    big = [(int(s), i + 1) for i, s in enumerate(sizes) if s >= 40]
    for s, i in sorted(big, reverse=True)[:12]:
        ys_, xs_ = np.nonzero(lab == i)
        print(f'  따로 떨어진 걷는 덩이 {s}칸 가운데 ({xs_.mean():.0f}, {ys_.mean():.0f})')
    walk &= seen
    print(f'map {MW}×{MH}, walk {walk.sum()} / {MW * MH}, flat-fixed {flat.sum()}, steep {steep.sum()}, walls {v.sum() + h.sum()}, trees {len(trees)}')
    rows = [''.join(',' if walk[y, x] else 'Y' for x in range(MW)) for y in range(MH)]
    lines = [
        '// 생성 파일: python3 scripts/rotate-art/campus_map.py 가 만든다. 직접 고치지 않는다.',
        '// 학교 맵(campus): 사용자 학교 캠퍼스를 위성사진 배치·드론 영상 높이로 만든 높이 있는 맵(설계 docs/superpowers/specs/2026-12-14-campus-elevation-design.md).',
        '// 칸 줄은 글자+개수로 줄였다(, 걷는 땅·Y 못 걷는 칸). 높이 표는 0.1복셀 단위 정수, "값*개수"는 같은 값이 이어진 것.',
        "import { defineMap } from '../map.ts'",
        "import { parseElevRle } from '../elev.ts'",
        '',
        f'export const CAMPUS_W = {MW}',
        f'export const CAMPUS_H = {MH}',
        'const ROWS_RLE: readonly string[] = [',
        *[f"  '{rle(r)}'," for r in rows],
        ']',
        'const unrle = (s: string): string => s.replace(/(\\D)(\\d+)/g, (_m, c: string, n: string) => c.repeat(Number(n)))',
        f"const BASE = '{rle_nums(list(qb.ravel()))}'",
        f"const GX = '{rle_nums(list(qx.ravel()))}'",
        f"const GY = '{rle_nums(list(qy.ravel()))}'",
        '',
        '/** 세운 건물·소품: [자리 이름, 그림 이름(campusArt.ts), 모델 가운데 월드 x, y, 바닥 높이(복셀), 막는 사각형 [x, y, 폭, 높이](월드 px)] */',
        'export const CAMPUS_PROPS: readonly (readonly [string, string, number, number, number, readonly [number, number, number, number]])[] = [',
        *[f"  ['{n}', '{a}', {x:g}, {y:g}, {z:g}, [{', '.join(map(str, r))}]]," for (n, a, x, y, z, r) in props],
        ']',
        '/** 나무: [월드 x, y(밑동), 그림 번호(CAMPUS_TREE_ART)] */',
        f"export const CAMPUS_TREE_ART: readonly string[] = [{', '.join(repr(t) for t in TREE_ART)}]",
        'export const CAMPUS_TREES: readonly (readonly [number, number, number])[] = [',
        *[f'  [{x}, {y}, {k}],' for (x, y, k) in trees],
        ']',
        '',
        f'export const CAMPUS_ENTRY = {{ tx: {entry[0]}, ty: {entry[1]}, facing: \'up\' as const }}',
        "export const CAMPUS = defineMap('campus', ROWS_RLE.map(unrle), {",
        f"  exits: [{{ edge: 's', from: {ex0}, to: {ex1}, target: 'village', entry: {{ tx: 46, ty: 15, facing: 'left' }} }}],",
        f'  elev: parseElevRle({MW}, {MH}, BASE, GX, GY, 10),',
        '  onWorldMap: false,',
        '})',
        '',
    ]
    with open(OUT_MAP, 'w') as f:
        f.write('\n'.join(lines))
    os.makedirs(OUT_PUB, exist_ok=True)
    g = ct.ground()
    g.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(OUT_PUB, 'ground.png'), optimize=False)
    print('wrote', OUT_MAP, os.path.getsize(OUT_MAP) // 1024, 'KB; ground', os.path.getsize(os.path.join(OUT_PUB, 'ground.png')) // 1024, 'KB')


def render_art(job):
    art, view = job
    fn = os.path.join(CACHE, f'{art}-{view}.png')
    if os.path.exists(fn) and os.path.exists(fn + '.json'):
        return art, view
    m = ART[art]()
    r = int(np.ceil(np.hypot(m.X, m.Y) / 2 + np.hypot(*SHADOW))) + 3
    top = -int(np.ceil(m.Z * HH + r * voxlib.K)) - 3
    size = (2 * r + 2, -top + int(np.ceil(r * voxlib.K)) + 4)
    im = voxlib.render(m, view, size=size, top=top, grid=False, shadow=SHADOW, transparent=True, height=HH, ground=False, diag_fix=True, band=True)
    a = np.asarray(im)
    ys, xs = np.nonzero(a[:, :, 3])
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    W_, H_ = size
    if x0 == 0 or y0 == 0 or x1 == W_ or y1 == H_:
        raise SystemExit(f'{art} view {view}: 그림이 잘린다')
    im.crop((x0, y0, x1, y1)).save(fn)
    with open(fn + '.json', 'w') as f:
        json.dump([W_ // 2 - x0, -top - y0], f)
    return art, view


def pack(items, width):
    order = sorted(items, key=lambda it: -it[1].height)
    x = y = shelf = 0
    pos = {}
    for name, im in order:
        w, h = im.size
        if x + w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        pos[name] = (x, y)
        x += w + 1
        shelf = max(shelf, h)
    return pos, y + shelf


def build_art(names, workers=2):
    os.makedirs(CACHE, exist_ok=True)
    jobs = [(a, v) for a in names for v in range(8)]
    # 큰 모델(본관·연구센터)은 메모리가 커서(약 5 GB) 일꾼 둘만
    with ProcessPoolExecutor(workers) as ex:
        for art, view in ex.map(render_art, jobs):
            print('  ', art, view, flush=True)


def write_art():
    os.makedirs(OUT_PUB, exist_ok=True)
    frames = {a: [None] * 8 for a in ART}
    sizes = []
    for v in range(8):
        items = []
        for a in ART:
            fn = os.path.join(CACHE, f'{a}-{v}.png')
            items.append((a, Image.open(fn)))
        pos, height = pack(items, 2048)
        sheet = Image.new('RGBA', (2048, height), (0, 0, 0, 0))
        for a, im in items:
            x, y = pos[a]
            sheet.paste(im, (x, y))
            with open(os.path.join(CACHE, f'{a}-{v}.png.json')) as f:
                ax, ay = json.load(f)
            frames[a][v] = (x, y, im.width, im.height, ax, ay)
        out = os.path.join(OUT_PUB, f'v{v}.png')
        sheet.save(out)
        sizes.append(os.path.getsize(out) // 1024)
    lines = [
        '// 생성 파일: python3 scripts/rotate-art/campus_map.py art 가 만든다. 직접 고치지 않는다.',
        '// 학교 건물·소품 8방향 그림(3배 복셀 모델, campus_models.py). 방향마다 그림 묶음 한 장(/fishing/campus/v<방향>.png)이라 보는 방향 것만 받는다.',
        '// 칸: [x, y, 폭, 높이, 기준 x, 기준 y]. 기준점 = 모델 바닥 가운데.',
        '',
        "export const CAMPUS_SHEETS: readonly string[] = [0, 1, 2, 3, 4, 5, 6, 7].map((v) => `/fishing/campus/v${v}.png`)",
        "export const CAMPUS_GROUND = '/fishing/campus/ground.png'",
        'export const CAMPUS_ART: Readonly<Record<string, readonly (readonly [number, number, number, number, number, number])[]>> = {',
    ]
    for a in ART:
        vs = ', '.join('[' + ', '.join(str(int(t)) for t in f) + ']' for f in frames[a])
        lines.append(f'  {a}: [{vs}],')
    lines += ['}', '']
    with open(OUT_ART, 'w') as f:
        f.write('\n'.join(lines))
    print('sheets KB', sizes)


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what in ('map', 'all'):
        build_map()
    if what in ('art', 'all'):
        names = sys.argv[2:] or list(ART)
        build_art(names)
        if all(os.path.exists(os.path.join(CACHE, f'{a}-{v}.png')) for a in ART for v in range(8)):
            write_art()
