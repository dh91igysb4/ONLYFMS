"""학교 캠퍼스 3D(three.js, 게임 campus-3d)용 자료를 만든다. 사용자 결정(2026-12-14): 밸리 맵 대신 three.js 3D 캠퍼스.

python3 scripts/rotate-art/campus3d.py [건물 이름 ...]   → public/campus3d/
  b-<이름>.bin.gz : 건물 메시(복셀 겉면을 색이 같은 사각형으로 합친 것, 실제 높이 모델 = 1복셀 약 0.219 m)
  terrain.bin.gz  : 땅 높이(1복셀 격자 → STEP 복셀 간격, Int16 = 복셀 × 4)
  ground.jpg      : 땅 그림(campus_terrain.ground, 풀 바둑무늬 없이 3배 크기 그대로)
  scene.json      : 건물 자리·바닥 높이, 나무 자리, 드론 카메라
좌표: x 동, y 남, z 위(복셀). 원점 = 지형 격자 왼쪽 위(위성 칸 OFF), 운동장 높이 z 0.
"""
import gzip
import json
import math
import os
import struct
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import campus_models as cm      # noqa: E402
import campus_terrain as ct     # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'campus3d')
VOX_M = 3.5 / 16                 # 1복셀(위성 1칸 = 16복셀 = 3.5 m)
STEP = 2                         # 땅 높이 격자 간격(복셀)

ART = {
    'main': cm.main_hall, 'dorm2': cm.dorm2, 'research': cm.research, 'study': cm.study, 'dining': cm.dining, 'council': cm.council,
    'dorm1': cm.dorm1, 'areum': cm.areum, 'changjo': cm.changjo, 'greenclub': cm.greenclub, 'library': cm.library,
    'gate': cm.gate, 'pavilion': cm.pavilion, 'lion': cm.lion, 'moongate': cm.moongate, 'mstair': cm.main_stair, 'astair': cm.areum_stair,
    'podium': cm.podium, 'field': cm.field_gear,
}
ART_OF = {k: ('lion' if k.startswith('lion') else k) for k in ct.PLACE}


def real_model(art):
    """3배로 키우기 전, 실제 높이로 줄인 모델(1복셀 = VOX_M)"""
    return cm._real_height(ART[art].__wrapped__())


DIRS = [  # (축, 부호, 법선 번호): 0 +x 1 -x 2 +y 3 -y 4 +z 5 -z
    (0, 1, 0), (0, -1, 1), (1, 1, 2), (1, -1, 3), (2, 1, 4), (2, -1, 5)]


# 재질(2026-12-14 본관 시안 → 사용자 "이 방식으로 ㄱㄱ": 모든 건물). 우정2관은 회관 팔레트라 따로 묶는다
import hall_model as hm     # noqa: E402
HALL_MAT = {**{c: 1 for c in 'RrQ'}, **{c: 2 for c in 'GgiJjnq'}, **{c: 4 for c in 'mMlNFA'}, **{c: 5 for c in 'xXyY'}, **{c: 6 for c in 'vVe'}}
HALL_BASE = {'r': 'R', 'Q': 'R', 'i': 'G', 'j': 'G', 'J': 'G'}
MAT_OF = {'dorm2': (hm.PAL, HALL_MAT, HALL_BASE)}


def materials(m, art=''):
    """칸마다 재질 번호(cm.MAT)를 정하고, 같은 재질 안에서 칠한 줄눈·비침 색은 바탕색으로 합친다(재질이 대신 그린다)"""
    pal, MAT, BASE = MAT_OF.get(art, (cm.PAL, cm.MAT, cm.MAT_BASE))
    rgb2c = {}
    for c, h in pal.items():
        rgb2c.setdefault(tuple(int(v) for v in cm.hexc(h)), c)
    col = m.col.copy()
    mat = np.zeros(m.solid.shape, np.uint8)
    flat = col.reshape(-1, 3)
    keys = (flat[:, 0].astype(np.int32) << 16) | (flat[:, 1].astype(np.int32) << 8) | flat[:, 2].astype(np.int32)
    sol = m.solid.reshape(-1)
    mflat = mat.reshape(-1)
    for k in np.unique(keys[sol]):
        c = rgb2c.get(((k >> 16) & 255, (k >> 8) & 255, k & 255))
        if c is None:
            continue
        sel = sol & (keys == k)
        mflat[sel] = MAT.get(c, 0)
        if c in BASE:
            flat[sel] = cm.hexc(pal[BASE[c]])
    return col, mat


def greedy(m, mats=False, art=''):
    """겉면을 색·재질이 같은 큰 사각형으로 합친다. 돌려주는 것: 사각형 목록 (법선, 축 위치, u0, v0, u1, v1, 재질<<24 | rgb)"""
    sol = m.solid
    col, mat = materials(m, art) if mats else (m.col, np.zeros(sol.shape, np.uint8))
    key = (mat.astype(np.int64) << 24) | (col[..., 0].astype(np.int64) << 16) | (col[..., 1].astype(np.int64) << 8) | col[..., 2].astype(np.int64)
    key = np.where(sol, key + 1, 0)
    quads = []
    for axis, sgn, nid in DIRS:
        k = np.moveaxis(key, axis, 0)                    # (d, u, v)
        s = k > 0
        nb = np.zeros_like(s)
        if sgn > 0:
            nb[:-1] = s[1:]
        else:
            nb[1:] = s[:-1]
        face = np.where(s & ~nb, k, 0)
        for d in range(face.shape[0]):
            sl = face[d]
            if not sl.any():
                continue
            open_ = {}                                    # (v0, v1, key) → u0
            for u in range(sl.shape[0] + 1):
                runs = set()
                if u < sl.shape[0]:
                    row = sl[u]
                    nz = np.nonzero(row)[0]
                    if len(nz):
                        br = np.nonzero((np.diff(nz) != 1) | (np.diff(row[nz]) != 0))[0]
                        starts = np.r_[nz[0], nz[br + 1]]
                        ends = np.r_[nz[br], nz[-1]] + 1
                        for a, b in zip(starts, ends):
                            runs.add((int(a), int(b), int(row[a])))
                for r in list(open_):
                    if r not in runs:
                        quads.append((nid, d, open_.pop(r), r[0], u, r[1], r[2] - 1))
                for r in runs:
                    if r not in open_:
                        open_[r] = u
    return quads


def mesh_bytes(m, mats=False, art=''):
    """메시: [u32 사각형 수] 그리고 사각형마다 Int16 x0,y0,z0,x1,y1,z1(복셀 경계) + u8 (법선 | 재질 << 3) + u8 r,g,b (16바이트)"""
    quads = greedy(m, mats, art)
    buf = bytearray(struct.pack('<I', len(quads)))
    for nid, d, u0, v0, u1, v1, rgb in quads:
        axis = DIRS[nid][0]
        p = d + (1 if DIRS[nid][1] > 0 else 0)
        others = [a for a in range(3) if a != axis]
        lo, hi = [0, 0, 0], [0, 0, 0]
        lo[axis] = hi[axis] = p
        lo[others[0]], hi[others[0]] = u0, u1
        lo[others[1]], hi[others[1]] = v0, v1
        buf += struct.pack('<6h4B', *lo, *hi, nid | ((rgb >> 24) << 3), (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255)
    return bytes(buf), len(quads)


def det_json(m, art=''):
    """진짜 도형(cm.Det, 그리는 단위)을 실제 높이(남긴 층 m.keep)로 바꾼 목록. 색은 0xRRGGBB"""
    keep = np.asarray(m.keep)
    zs = np.arange(int(keep.max()) + 2)
    cum = np.searchsorted(keep, zs).astype(float)          # 그리는 z 경계 → 실제 z 경계

    def zr(z):
        return round(float(np.interp(z, zs, cum)), 3)

    pal, MAT, _ = MAT_OF.get(art, (cm.PAL, None, None))   # 우정2관은 회관 팔레트·재질

    def rgb(c):
        r, g, b = cm.hexc(pal[c])
        return (int(r) << 16) | (int(g) << 8) | int(b)
    out = []
    for it in m.det.items:
        p = list(it['p'])
        if it['t'] == 'box' and not it.get('real'):
            cx, cy, cz, sx, sy, sz, rz, tilt = p
            z0, z1 = zr(cz - sz / 2), zr(cz + sz / 2)
            if tilt:
                sc = (zr(cz + 4) - zr(cz - 4)) / 8.0
                t2 = math.atan(math.tan(math.radians(tilt)) * sc)
                p = [cx, cy, zr(cz), sx, sy / math.cos(t2), sz, rz, round(math.degrees(t2), 3)]
            else:
                p = [cx, cy, (z0 + z1) / 2, sx, sy, z1 - z0, rz, 0]
        elif it['t'] == 'cyl':
            p[2], p[3] = zr(p[2]), zr(p[3])
        elif it['t'] == 'bar':
            p[2], p[5] = zr(p[2]), zr(p[5])
        elif it['t'] in ('sph', 'vault'):
            if it['t'] == 'sph':                          # 돔·접시는 둥근 모양 그대로(높이를 줄이지 않고 밑 자리만 옮김)
                d = p[3] - p[2]; p[2] = zr(p[2]); p[3] = p[2] + d
            else:
                p[2], p[3] = zr(p[2]), zr(p[3])
        elif it['t'] == 'ring':
            p[2] = zr(p[2])
        elif it['t'] == 'roof':
            p[4], p[5] = zr(p[4]), zr(p[5])
        elif it['t'] == 'fan' and not it.get('real'):
            p[2], p[3] = zr(p[2]), zr(p[3])
        elif it['t'] == 'img':                            # 그림 판은 가운데만 옮기고 모양(높이)은 실제 비율 그대로
            mid = (p[2] + p[3]) / 2
            sc = (zr(mid + 20) - zr(mid - 20)) / 40.0
            h = (p[3] - p[2]) * sc
            p[2], p[3] = zr(mid) - h / 2, zr(mid) + h / 2
        d = {'t': it['t'], 'p': [round(float(v), 3) for v in p], 'c': rgb(it['c']), 'm': it['m'] if MAT is None else MAT.get(it['c'], 0)}
        for k in ('src', 'sh', 'dp'):
            if k in it:
                d[k] = it[k]
        out.append(d)
    return out


def take_leaves(m, art=''):
    """잎 재질(담쟁이·관목) 칸을 모델에서 빼고, 겉에 드러난 칸마다 잎 판 자리를 돌려준다.
    화면(foliage.ts leafCards)이 칸 자리에 잎 뭉치 판을 붙인다(정육면체 잎 대신). 법선은 빈 이웃 쪽(덩이 바깥)"""
    col, mat = materials(m, art)
    leaf = (mat == 6) & m.solid
    if not leaf.any():
        return None
    s = m.solid
    pad = np.pad(s, 1)
    nrm = np.zeros(s.shape + (3,), np.float32)
    for ax in range(3):
        for d in (-1, 1):
            empty = ~np.roll(pad, -d, axis=ax)[1:-1, 1:-1, 1:-1]      # 이웃(+d 쪽)이 비었다
            nrm[..., ax] += empty * d
    exp = leaf & (np.abs(nrm).sum(-1) > 0)
    xs, ys, zs = np.nonzero(exp)
    n = nrm[xs, ys, zs]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    c = m.col[xs, ys, zs].astype(np.int64)
    m.solid[leaf] = False
    pts = np.column_stack([xs + 0.5, ys + 0.5, zs + 0.5, n]).round(2).reshape(-1)
    return {'t': 'leaf', 'p': [float(v) for v in pts], 'cs': [int(v) for v in (c[:, 0] << 16 | c[:, 1] << 8 | c[:, 2])], 'c': 0, 'm': 6}


def write_gz(name, data):
    with open(os.path.join(OUT, name), 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as f:
        f.write(data)                                     # mtime 0: 같은 모델이면 같은 파일


def main(only):
    os.makedirs(OUT, exist_ok=True)
    Hm = ct.heights()                                     # (PH1, PW1) 1복셀
    scene = {'voxM': VOX_M, 'size': [ct.PW1, ct.PH1], 'step': STEP, 'buildings': [], 'trees': []}
    for name, (X0, Y0) in ct.PLACE.items():
        art = ART_OF[name]
        m = real_model(art)
        x0 = (X0 - ct.OFF) * ct.T1
        y0 = (Y0[1] - ct.OFF) * ct.T1 - m.Y if isinstance(Y0, tuple) else (Y0 - ct.OFF) * ct.T1
        bx = int(min(max(x0 + m.X / 2, 0), ct.PW1 - 1))
        by = int(min(max(y0 + m.Y - 6, 0), ct.PH1 - 1))
        z = float(ct.BASE_Z.get(name, Hm[by, bx]))
        leaves = take_leaves(m, art)
        det = getattr(m, 'det', None) is not None or leaves is not None
        scene['buildings'].append({'id': name, 'art': art, 'x': round(x0, 2), 'y': round(y0, 2), 'z': round(z, 2), 'size': [m.X, m.Y, m.Z],
                                   **({'det': True} if det else {})})
        if (not only or art in only) and not (art == 'lion' and name != 'lion-w'):
            data, n = mesh_bytes(m, True, art)
            write_gz(f'b-{art}.bin.gz', data)
            print(f'{art}: 사각형 {n}, {len(data) // 1024} KB', flush=True)
            if det:
                items = det_json(m, art) if getattr(m, 'det', None) is not None else []
                with open(os.path.join(OUT, f'b-{art}.det.json'), 'w') as f:
                    json.dump(items + ([leaves] if leaves else []), f, separators=(',', ':'))
        del m
    for X, Y, kind in ct.trees():
        x, y = (X - ct.OFF) * ct.T1, (Y - ct.OFF) * ct.T1
        if 0 <= x < ct.PW1 and 0 <= y < ct.PH1:
            scene['trees'].append([round(x, 1), round(y, 1), round(float(Hm[int(y), int(x)]), 1), kind])
    # 드론 카메라(2021-03-15 영상 23초, match/bundle23r.py로 푼 값): opencv rvec·tvec, 좌표 (x, y, -z)
    p = [-0.686515535, -0.247793336, -0.516768814, -885.445856, 14.5767349, 464.810919, 1238.62816]
    scene['drone'] = [{'name': '드론 23초', 'rvec': p[0:3], 'tvec': p[3:6], 'f': p[6], 'w': 1920, 'h': 1080}]
    with open(os.path.join(OUT, 'scene.json'), 'w') as f:
        json.dump(scene, f, ensure_ascii=False, separators=(',', ':'))
    if only:
        return
    hs = Hm[::STEP, ::STEP]
    write_gz('terrain.bin.gz', struct.pack('<2I', hs.shape[1], hs.shape[0]) + np.round(hs * 4).astype('<i2').tobytes())
    g = ct.ground(checker=False)
    im = Image.fromarray(np.asarray(g, np.uint8)) if not isinstance(g, Image.Image) else g
    im = im.convert('RGB')                                # 3배 그림 그대로(약 15 cm/px, 가까이 무늬는 화면이 입힌다)
    im.save(os.path.join(OUT, 'ground.jpg'), quality=85)
    print('땅', hs.shape, im.size)


if __name__ == '__main__':
    main(set(sys.argv[1:]))
