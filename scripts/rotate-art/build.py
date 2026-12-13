"""섬·농장 8방향 그림 묶음을 만든다: python3 scripts/rotate-art/build.py

복셀 모델(isle_models·farm_models·coop_model)을 8방향(45°씩)으로 그려 그림 묶음 두 장
public/fishing/rot/{isle,farm}.png 와 칸 자리 표 src/games/fishing/rotArt.ts(생성 파일)를 쓴다.
투영은 voxlib.py 머리말: screen_x = x', screen_y = y' * K - z (x' y' = 카메라 각도만큼 돌린 땅 좌표).
각 그림의 기준점(ax, ay)은 모델 바닥 가운데가 그림 안에서 놓이는 자리다(게임은 자리 사각형 가운데를 여기에 맞춘다).
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import voxlib  # noqa: E402
import isle_models  # noqa: E402
import farm_models  # noqa: E402
import coop_model  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT_PNG = os.path.join(ROOT, 'public', 'fishing', 'rot')
OUT_TS = os.path.join(ROOT, 'src', 'games', 'fishing', 'rotArt.ts')

# 게임 그림 이름 → (모델 함수, 그리기 크기, 위 여백, 그림자 밀기)
ISLE = {
    'hut': isle_models.ALL['hut'],
    'cottage': isle_models.ALL['cottage'],
    'house': isle_models.ALL['house'],
    'manor': isle_models.ALL['manor'],
    'workbench': isle_models.ALL['workbench'],
    'tree': isle_models.ALL['tree'],
    'rock': isle_models.ALL['rock'],
    **{f'deco-{k}': isle_models.ALL[k] for k in ('fence', 'bench', 'lamp', 'crystalLamp', 'memorialLamp', 'mailbox', 'pot', 'flag', 'statue', 'fountain')},
}
FARM = {
    **{f'farm-{k}': farm_models.ALL[k] for k in ('stove', 'oven', 'mill', 'dairy', 'smoker', 'storage', 'barn')},
    'farm-pen': farm_models.ALL['pigpen'],
    'farm-coop': (coop_model.coop, (136, 112), -72, (4, 3)),
}
for kind in farm_models.CROPS:
    for stage in range(4):
        FARM[f'crop-{kind}-{stage}'] = ((lambda k=kind, s=stage: farm_models.crop(k, s)), (28, 40), -28, (1, 1))

SHEETS = {'isle': ISLE, 'farm': FARM}


def render_one(job):
    sheet, name, view = job
    fn, _size, _top, shadow = SHEETS[sheet][name]
    m = fn()
    # 그리기 크기는 모델 크기에서 구한다(어느 방향이든 바닥 대각선 반지름 + 그림자 + 높이가 들어간다)
    r = int(np.ceil(np.hypot(m.X, m.Y) / 2 + np.hypot(*shadow))) + 3
    top = -int(np.ceil(m.Z + r * voxlib.K)) - 3
    size = (2 * r + 2, -top + int(np.ceil(r * voxlib.K)) + 4)
    im = voxlib.render(m, view, size=size, top=top, grid=False, shadow=shadow, transparent=True)
    a = np.asarray(im)
    ys, xs = np.nonzero(a[:, :, 3])
    if xs.size == 0:
        raise SystemExit(f'{name} view {view}: 빈 그림')
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    W, H = size
    if x0 == 0 or y0 == 0 or x1 == W or y1 == H:
        raise SystemExit(f'{name} view {view}: 그림이 그리기 크기({W}×{H}, 위 {top})에 잘린다')
    crop = im.crop((int(x0), int(y0), int(x1), int(y1)))
    ax, ay = W // 2 - int(x0), -top - int(y0)
    return sheet, name, view, crop, ax, ay


def pack(items, width=1024):
    """선반 채우기: 높이 큰 것부터 줄마다 왼쪽에서 오른쪽으로"""
    order = sorted(items, key=lambda it: (-it[3].height, it[1], it[2]))
    x = y = shelf = 0
    pos = {}
    for it in order:
        w, h = it[3].size
        if x + w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        pos[(it[1], it[2])] = (x, y)
        x += w + 1
        shelf = max(shelf, h)
    return pos, y + shelf


def main():
    jobs = [(s, n, v) for s, models in SHEETS.items() for n in models for v in range(8)]
    with ProcessPoolExecutor() as ex:
        done = list(ex.map(render_one, jobs, chunksize=4))
    os.makedirs(OUT_PNG, exist_ok=True)
    frames = {}
    for sheet in SHEETS:
        items = [d for d in done if d[0] == sheet]
        pos, height = pack(items)
        atlas = Image.new('RGBA', (1024, height), (0, 0, 0, 0))
        for _, name, view, crop, ax, ay in items:
            x, y = pos[(name, view)]
            atlas.paste(crop, (x, y))
            frames.setdefault(name, (sheet, [None] * 8))[1][view] = (x, y, crop.width, crop.height, ax, ay)
        atlas.save(os.path.join(OUT_PNG, f'{sheet}.png'))
        print(f'{sheet}.png 1024×{height}')
    lines = [
        '// 생성 파일: python3 scripts/rotate-art/build.py 가 만든다. 직접 고치지 않는다.',
        '// 섬·농장 8방향 그림(복셀 모델을 45°씩 돌려 그린 것)의 그림 묶음 안 자리.',
        '// 칸: [x, y, 폭, 높이, 기준 x, 기준 y]. 기준점 = 모델 바닥 가운데(게임은 자리 사각형 가운데를 여기에 맞춘다).',
        '',
        'export type RotFrame = readonly [number, number, number, number, number, number]',
        "export type RotSheet = 'isle' | 'farm'",
        'export const ROT_SHEETS: Readonly<Record<RotSheet, string>> = {',
        *[f"  {s}: '/fishing/rot/{s}.png'," for s in SHEETS],
        '}',
        'export const ROT_ART: Readonly<Record<string, { sheet: RotSheet; views: readonly RotFrame[] }>> = {',
    ]
    for name in sorted(frames):
        sheet, views = frames[name]
        vs = ', '.join('[' + ', '.join(str(int(v)) for v in f) + ']' for f in views)
        key = name if name.replace('_', '').isalnum() else f"'{name}'"
        lines.append(f"  {key}: {{ sheet: '{sheet}', views: [{vs}] }},")
    lines.append('}')
    with open(OUT_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print(f'{len(frames)}개 그림 → {os.path.relpath(OUT_TS, ROOT)}')


if __name__ == '__main__':
    main()
