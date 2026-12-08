#!/usr/bin/env python3
"""네온 라이더 차 그림 생성기.

scripts/neon-cars/reference.png(직접 그린 차 옆모습 14대)에서 차마다 색 면의 윤곽을 따
src/games/neon-rider/carArt.ts(생성 파일, 직접 고치지 않는다)를 만든다.

    pip install opencv-python-headless numpy
    python3 scripts/build-neon-cars.py            # carArt.ts 다시 만들기
    python3 scripts/build-neon-cars.py --sheet out.png   # 원본과 나란히 놓은 확인 그림도 저장

좌표는 차 좌표(mm): a = 뒷바퀴 중심에서 앞바퀴 쪽, b = 축선에서 위. 축척은 두 바퀴 중심 거리를 1400 mm(WHEELBASE)로 맞춘다.
바퀴는 게임이 따로 그리므로(반지름 220 mm) 그림에서 뺀다. 바퀴 둘레는 바로 바깥 색을 안쪽으로 늘려 메운다.
"""
import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / 'scripts' / 'neon-cars' / 'reference.png'
OUT = ROOT / 'src' / 'games' / 'neon-rider' / 'carArt.ts'

WHEELBASE = 1400
UP = 8  # 윤곽을 따기 전에 키우는 배율
BG_T = 60  # 배경과의 색 차이(절댓값 합)가 이보다 크면 차

# 차 id → 원본의 세로 범위(y0, y1)와 바퀴(뒤 x, 앞 x, 중심 y, 반지름) px, 바퀴 모양.
# solid = 흰 원, ring = 흰 테 + 안쪽 색. behind = 바퀴를 차체 뒤에 그린다.
CARS = {
    'rocket': dict(y=(31, 83), wheels=(40.5, 121.0, 66.5, 12.5), wheel='ring'),
    'spitfire': dict(y=(157, 209), wheels=(43.0, 125.0, 193.0, 13.0), wheel='solid'),
    'spoily': dict(y=(273, 317), wheels=(41.5, 122.0, 302.0, 12.0), wheel='ring'),
    'batt': dict(y=(390, 433), wheels=(42.5, 123.5, 419.5, 11.5), wheel='ring'),
    'shell': dict(y=(508, 551), wheels=(37.5, 126.0, 534.5, 14.0), wheel='ring'),
    'hawk': dict(y=(618, 671), wheels=(41.0, 123.0, 655.0, 13.0), wheel='solid'),
    'muscle': dict(y=(730, 777), wheels=(41.0, 124.5, 766.0, 10.0), wheel='ring'),
    'robin': dict(y=(801, 852), wheels=(39.5, 127.5, 837.5, 11.5), wheel='solid'),
    'decall': dict(y=(924, 969), wheels=(47.5, 124.5, 957.5, 9.5), wheel='ring'),
    'blitz': dict(y=(1030, 1077), wheels=(41.5, 123.5, 1064.0, 11.0), wheel='ring'),
    'bullet': dict(y=(1142, 1189), wheels=(37.0, 126.0, 1176.0, 11.0), wheel='ring', behind=True),
    'drift': dict(y=(1257, 1303), wheels=(39.5, 124.0, 1289.0, 11.0), wheel='ring'),
    'skate': dict(y=(1377, 1414), wheels=(39.7, 123.0, 1399.0, 11.5), wheel='solid'),
    'suv': dict(y=(1491, 1551), wheels=(37.0, 124.0, 1535.0, 13.0), wheel='solid'),
}
# 게임 차 id → 그림. 옛 6대는 id·판정을 그대로 두고 그림만 바꾼다(지붕 판정 높이가 그림 높이에 가까운 것끼리 짝지었다).
IDS = {
    'coupe': 'muscle', 'pickup': 'suv', 'buggy': 'robin', 'sports': 'spoily', 'f1': 'rocket', 'skate': 'skate',
    'spitfire': 'spitfire', 'batt': 'batt', 'shell': 'shell', 'hawk': 'hawk', 'decall': 'decall', 'blitz': 'blitz', 'bullet': 'bullet', 'drift': 'drift',
}
PAD = 4
GLOW = 3.0  # 바퀴 빛 번짐 두께(px). 이 안쪽은 바로 바깥 색으로 메운다


def hexc(bgr):
    b, g, r = [int(round(v)) for v in bgr]
    return f'#{r:02x}{g:02x}{b:02x}'


def trace(name, im, k_colors=6):
    spec = CARS[name]
    y0, y1 = spec['y']
    xr, xf, yc, wr = spec['wheels']
    crop = im[y0 - PAD:y1 + PAD].astype(np.float32)
    bg = im[2, 2].astype(np.float32)
    h, w = crop.shape[:2]
    big = cv2.resize(crop, (w * UP, h * UP), interpolation=cv2.INTER_CUBIC)
    H, W = big.shape[:2]
    cy = (yc - (y0 - PAD) + 0.5) * UP
    centres = [((xr + 0.5) * UP, cy), ((xf + 0.5) * UP, cy)]
    rex = (wr + GLOW) * UP

    # 바퀴 둘레: 바로 바깥(반지름 rex + 1.5 px) 색을 안쪽으로 늘린다
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    src = big.copy()
    for cx, cyy in centres:
        dx, dy = xx - cx, yy - cyy
        d = np.sqrt(dx * dx + dy * dy)
        inside = d < rex
        if spec.get('behind'):
            # 차체가 바퀴 윗부분을 덮는 차: 같은 줄에서 원 바로 바깥(가까운 쪽) 색을 가져온다
            half = np.sqrt(np.maximum(rex * rex - dy * dy, 0)) + 1.5 * UP
            sx = np.clip(np.where(dx < 0, cx - half, cx + half), 0, W - 1).astype(np.int32)
            sy = yy.astype(np.int32)
        else:
            s = (rex + 1.5 * UP) / np.maximum(d, 1e-3)
            sx = np.clip(cx + dx * s, 0, W - 1).astype(np.int32)
            sy = np.clip(cyy + dy * s, 0, H - 1).astype(np.int32)
        big[inside] = src[sy[inside], sx[inside]]

    car = np.abs(big - bg).sum(axis=2) > BG_T
    car = cv2.morphologyEx(car.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    # 가장 큰 덩어리들만(글자·티끌 제거)
    n, lab, st, _ = cv2.connectedComponentsWithStats(car, 8)
    keep = np.zeros_like(car)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= 6 * UP * UP:
            keep[lab == i] = 1
    car = keep

    # 색 묶기: 원본 해상도 픽셀로 k-means, 가까운 색은 합친다
    small_mask = cv2.resize(car, (w, h), interpolation=cv2.INTER_NEAREST).astype(bool)
    small = cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA)
    px = small[small_mask].reshape(-1, 3)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 0.5)
    cv2.setRNGSeed(7)
    _, lbl, cen = cv2.kmeans(px, k_colors, None, crit, 8, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(lbl.ravel(), minlength=k_colors).astype(float)
    cols = [c for c in cen]
    merged = True
    while merged:
        merged = False
        for i in range(len(cols)):
            for j in range(i + 1, len(cols)):
                if np.abs(cols[i] - cols[j]).sum() < 48:
                    t = counts[i] + counts[j]
                    cols[i] = (cols[i] * counts[i] + cols[j] * counts[j]) / t
                    counts[i] = t
                    del cols[j]
                    counts = np.delete(counts, j)
                    merged = True
                    break
            if merged:
                break
    pal = np.array(cols, dtype=np.float32)
    dist = np.abs(big[:, :, None, :] - pal[None, None, :, :]).sum(axis=3)
    label = dist.argmin(axis=2)
    label[car == 0] = -1
    areas = [(label == i).sum() for i in range(len(pal))]
    main = int(np.argmax(areas))

    k = WHEELBASE / (xf - xr) / UP  # mm / 키운 px

    def to_mm(cnt, eps):
        cnt = cv2.approxPolyDP(cnt, eps, True)
        pts = []
        for (x, y) in cnt[:, 0, :]:
            a = int(round((x - centres[0][0]) * k / 5)) * 5
            b = int(round((cy - y) * k / 5)) * 5
            if not pts or pts[-1] != [a, b]:
                pts.append([a, b])
        return pts if len(pts) >= 3 else None

    def rings(mask, eps, min_area):
        cnts, hier = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        shapes = []
        if hier is None:
            return shapes
        for i, c in enumerate(cnts):
            if hier[0][i][3] != -1 or cv2.contourArea(c) < min_area:
                continue
            outer = to_mm(c, eps)
            if not outer:
                continue
            shape = [outer]
            j = hier[0][i][2]
            while j != -1:
                if cv2.contourArea(cnts[j]) >= min_area:
                    hole = to_mm(cnts[j], eps)
                    if hole:
                        shape.append(hole)
                j = hier[0][j][0]
            shapes.append(shape)
        return shapes

    eps = 0.6 * UP
    layers = [dict(c=hexc(pal[main]), s=rings(car, eps, 6 * UP * UP))]
    order = sorted([i for i in range(len(pal)) if i != main], key=lambda i: -areas[i])
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    for i in order:
        m = cv2.morphologyEx((label == i).astype(np.uint8), cv2.MORPH_OPEN, ker)
        s = rings(m, eps, 2.5 * UP * UP)
        if s:
            layers.append(dict(c=hexc(pal[i]), s=s))

    hub = None
    if spec['wheel'] == 'ring':
        hx, hy = int(round(xr)), int(round(yc - (y0 - PAD)))
        # 바퀴 안쪽 색: 중심에서 반지름의 0.45 둘레 평균(가운데 점·바큇살을 피한다)
        samples = [crop[int(round(hy + 0.45 * wr * math.sin(t))), int(round(hx + 0.45 * wr * math.cos(t)))] for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        hub = hexc(np.median(np.array(samples), axis=0))
    allp = [p for sh in layers[0]['s'] for p in sh[0]]
    cab = [p[1] for p in allp if 400 <= p[0] <= 1000]
    print(f"{name:9s} a {min(p[0] for p in allp):5d}..{max(p[0] for p in allp):5d}  b {min(p[1] for p in allp):5d}..{max(p[1] for p in allp):4d}  가운데 지붕 {max(cab) if cab else 0:4d}  바퀴 {wr * WHEELBASE / (xf - xr):.0f} mm  면 {len(layers)}")
    out = dict(color=hexc(pal[main]), layers=layers)
    if hub:
        out['hub'] = hub
    if spec.get('behind'):
        out['behind'] = True
    return out


def render(art, scale=0.11, size=(340, 170)):
    """확인용: 생성한 그림을 게임과 같은 순서로 그린다."""
    w, h = size
    S = 4
    img = np.zeros((h * S, w * S, 3), np.uint8)
    img[:] = (28, 27, 2)
    ox, oy = 90 * S, 125 * S

    def P(pts):
        return np.array([[ox + a * scale * S, oy - b * scale * S] for a, b in pts], np.int32)

    def wheels():
        for a in (0, WHEELBASE):
            c = (int(ox + a * scale * S), oy)
            cv2.circle(img, c, int(220 * scale * S), (255, 255, 255), -1, cv2.LINE_AA)
            if art.get('hub'):
                hx = art['hub']
                bgr = (int(hx[5:7], 16), int(hx[3:5], 16), int(hx[1:3], 16))
                cv2.circle(img, c, int(220 * 0.72 * scale * S), bgr, -1, cv2.LINE_AA)

    if art.get('behind'):
        wheels()
    for layer in art['layers']:
        hx = layer['c']
        bgr = (int(hx[5:7], 16), int(hx[3:5], 16), int(hx[1:3], 16))
        for shape in layer['s']:
            mask = np.zeros(img.shape[:2], np.uint8)
            cv2.fillPoly(mask, [P(r) for r in shape], 255)  # 겹친 고리는 짝홀 규칙
            img[mask > 0] = bgr
    if not art.get('behind'):
        wheels()
    return cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)


def main():
    im = cv2.imread(str(REF))
    arts = {name: trace(name, im) for name in CARS}
    lines = [
        '// 생성 파일: python3 scripts/build-neon-cars.py (원본 scripts/neon-cars/reference.png). 직접 고치지 않는다.',
        '// 차 좌표(mm): a = 뒷바퀴 중심에서 앞바퀴 쪽, b = 축선에서 위. 고리 여러 개인 도형은 짝홀 규칙으로 채운다(둘째부터 구멍).',
        '// 순수 데이터: 화면 전용(render.ts)이고 판정(cars.ts)과 무관하다.',
        'export type CarRing = readonly (readonly [number, number])[]',
        '/** c: 색, s: 도형들(도형 = 고리들). */',
        'export type CarLayer = { readonly c: string; readonly s: readonly (readonly CarRing[])[] }',
        '/** color: 차 대표 색(꼬리·불꽃), hub: 바퀴 안쪽 색(없으면 흰 원), behind: 바퀴를 차체 뒤에 그린다, layers: 아래부터 칠하는 색 면. */',
        'export type CarShape = { readonly color: string; readonly hub?: string; readonly behind?: true; readonly layers: readonly CarLayer[] }',
        '',
        'export const CAR_SHAPES: Record<string, CarShape> = {',
    ]
    npts = 0
    for cid, name in IDS.items():
        a = arts[name]
        npts += sum(len(r) for l in a['layers'] for s in l['s'] for r in s)
        body = json.dumps(a, separators=(',', ':'), ensure_ascii=False)
        body = body.replace('"color"', 'color').replace('"hub"', 'hub').replace('"behind"', 'behind').replace('"layers"', 'layers').replace('"c"', 'c').replace('"s"', 's').replace('"', "'")
        lines.append(f'  // 원본 이름: {name}')
        lines.append(f'  {cid}: {body},')
    lines.append('}')
    OUT.write_text('\n'.join(lines) + '\n')
    print(f'{OUT.relative_to(ROOT)}: {len(IDS)}대, 꼭짓점 {npts}개, {OUT.stat().st_size // 1024} KB')

    if '--sheet' in sys.argv:
        path = sys.argv[sys.argv.index('--sheet') + 1]
        rows = []
        for name, spec in CARS.items():
            y0, y1 = spec['y']
            ref = im[y0 - PAD:y0 - PAD + 68]
            ref = cv2.resize(ref, (340, int(68 * 340 / 156)), interpolation=cv2.INTER_CUBIC)
            canvas = np.zeros((170, 340, 3), np.uint8)
            canvas[:] = (28, 27, 2)
            hh = min(170, ref.shape[0])
            canvas[:hh] = ref[:hh]
            rows.append(np.hstack([canvas, render(arts[name])]))
        half = (len(rows) + 1) // 2
        col1 = np.vstack(rows[:half])
        col2 = np.vstack(rows[half:] + [np.zeros_like(rows[0])] * (half - len(rows[half:])))
        cv2.imwrite(path, np.hstack([col1, col2]))


if __name__ == '__main__':
    main()
