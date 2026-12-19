"""섬·농장 8방향 그림 묶음을 만든다: python3 scripts/rotate-art/build.py

복셀 모델(isle_models·farm_models·coop_model·animal_models·hall_model·island_models)을 8방향(45°씩)으로 그려 그림 묶음
public/fishing/rot/{isle,farm,village,island}.png 와 칸 자리 표 src/games/fishing/rotArt.ts(생성 파일)를 쓴다.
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
import animal_models  # noqa: E402
import village_models  # noqa: E402
import island_models  # noqa: E402
import prop_models  # noqa: E402
import hall_in_models  # noqa: E402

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
    **{f'tree-{i}': isle_models.ALL[f'tree-{i}'] for i in range(1, isle_models.TREE_VARIANTS)},
    **{f'rock-{i}': isle_models.ALL[f'rock-{i}'] for i in range(1, isle_models.ROCK_VARIANTS)},
    'bush': isle_models.ALL['bush'],
    'bush2': isle_models.ALL['bush2'],
    'rowboat': isle_models.ALL['rowboat'],
    **{f'deco-{k}': isle_models.ALL[k] for k in ('fence', 'bench', 'lamp', 'crystalLamp', 'memorialLamp', 'mailbox', 'pot', 'flag', 'statue', 'fountain', 'cherryTree', 'mapleTree', 'parasol', 'snowman')},
}
FARM = {
    **{f'farm-{k}': farm_models.ALL[k] for k in ('stove', 'oven', 'mill', 'dairy', 'smoker', 'storage', 'barn')},
    'farm-pen': farm_models.ALL['pigpen'],
    'farm-coop': (coop_model.coop, (136, 112), -72, (4, 3)),
}
# 가축(+x 쪽을 보는 모델): 게임은 걷는 방향만큼 방향 번호를 더해 고른다(scene.ts drawWorldRot)
for kind, fn in animal_models.ALL.items():
    FARM[f'animal-{kind}'] = (fn, None, None, (2, 1))
for kind in farm_models.CROPS:
    for stage in range(4):
        FARM[f'crop-{kind}-{stage}'] = ((lambda k=kind, s=stage: farm_models.crop(k, s)), (28, 40), -28, (1, 1))

# 마을: 회관(사진의 실제 건물을 모티브로 한 모델, hall_model.py). 마을의 나무·바위는 섬 그림을 같이 쓴다
VILLAGE = {
    **village_models.ALL,
}

# 무인도·난파선: 야자수·부러진 돛대(island_models.py)
ISLAND = {
    **island_models.ALL,
}

# 옛 그림을 세우던 것들(갈대·고사목·눈 소나무·폐광 바위·순간이동기·등대 단계·표지판·동상 받침·집 가구, prop_models.py)
PROPS = {('farm-sign' if k == 'sign' else k): v for k, v in prop_models.ALL.items()}

# 마을회관 1·2층 실내 가구(hall_in_models.py, 놓는 자리 HALL_PLACE)
HALLIN = dict(hall_in_models.ALL)

SHEETS = {'isle': ISLE, 'farm': FARM, 'village': VILLAGE, 'island': ISLAND, 'props': PROPS, 'hallin': HALLIN}
# 대각선 명암 얼룩 고침(voxlib.render diag_fix): 새 그림 묶음만 켠다(섬·농장은 옛 결과 그대로)
DIAG_FIX = {'village', 'island', 'props', 'hallin'}
# 높이 배율(화면 y = y'*K - z*HEIGHT). 땅을 K배로 누르는 정사영 카메라(내려다보는 각 asin K ≈ 38°)라면 높이는 cos = sqrt(1 - K²) ≈ 0.785배다.
# 2026-12-14 사용자: 1배는 "높이가 너무 높다" → 이 값으로 맞춤. 캐릭터·가축(옛 그림)은 그대로라 상대적으로 조금 커 보인다
HEIGHT = float(np.sqrt(1 - voxlib.K ** 2))
# 우리: 마당 가운데(모델 좌표)를 지나 카메라와 수직인 면으로 뒤·앞 두 장을 그린다(가축은 그 사이). 앞 장 이름 <이름>-front
PENS = {'farm-coop': (48, 37.5), 'farm-barn': (48, 37.5), 'farm-pen': (48, 37.5)}
for name in PENS:
    FARM[f'{name}-front'] = FARM[name]
# 걷기 막음(발밑): 바닥에서 FOOT_Z 복셀(약 42 cm) 아래에 있는 복셀의 바깥 사각형(나무는 줄기, 집은 벽).
# 게임은 자리 사각형 가운데를 모델 가운데에 맞춰 이 사각형으로 막는다(shore.ts). 너무 가는 기둥은 FOOT_MIN까지 넓힌다
FOOT_Z = 6
FOOT_MIN = 4


def foot_rect(m):
    xs, ys = np.nonzero(m.solid[:, :, :FOOT_Z].any(axis=2))
    x0, x1, y0, y1 = xs.min() - m.X / 2, xs.max() + 1 - m.X / 2, ys.min() - m.Y / 2, ys.max() + 1 - m.Y / 2
    if x1 - x0 < FOOT_MIN:
        c = (x0 + x1) / 2
        x0, x1 = c - FOOT_MIN / 2, c + FOOT_MIN / 2
    if y1 - y0 < FOOT_MIN:
        c = (y0 + y1) / 2
        y0, y1 = c - FOOT_MIN / 2, c + FOOT_MIN / 2
    return x0, y0, x1, y1


def render_one(job):
    sheet, name, view = job
    fn, _size, _top, shadow = SHEETS[sheet][name]
    m = fn()
    keep = None
    front = name.endswith('-front')
    pen = PENS.get(name[:-6] if front else name)
    if pen:
        th = np.radians(45 * view)
        x = np.arange(m.X)[:, None, None] + 0.5 - m.X / 2
        y = np.arange(m.Y)[None, :, None] + 0.5 - m.Y / 2
        yr = np.sin(th) * x + np.cos(th) * y
        yc = np.sin(th) * (pen[0] - m.X / 2) + np.cos(th) * (pen[1] - m.Y / 2)
        keep = np.broadcast_to((yr > yc) if front else (yr <= yc), m.solid.shape)
    # 그리기 크기는 모델 크기에서 구한다(어느 방향이든 바닥 대각선 반지름 + 그림자 + 높이가 들어간다)
    r = int(np.ceil(np.hypot(m.X, m.Y) / 2 + np.hypot(*shadow))) + 3
    top = -int(np.ceil(m.Z * HEIGHT + r * voxlib.K)) - 3
    size = (2 * r + 2, -top + int(np.ceil(r * voxlib.K)) + 4)
    im = voxlib.render(m, view, size=size, top=top, grid=False, shadow=None if front else shadow, transparent=True,
                       height=HEIGHT, keep=keep, ground=not front, diag_fix=sheet in DIAG_FIX)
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
        'export type RotSheet = ' + ' | '.join(f"'{s}'" for s in SHEETS),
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
    lines += [
        '// 걷기 막음 사각형 [x0, y0, x1, y1]: 모델 가운데 기준 월드 px(0° 방향, 바닥에서 약 42 cm 아래의 바깥 사각형). shore.ts가 쓴다',
        'export const ROT_FOOT: Readonly<Record<string, readonly [number, number, number, number]>> = {',
    ]
    for name in sorted(frames):
        if name.endswith('-front') or name.startswith(('crop-', 'animal-', 'fence-')):
            continue
        fn = SHEETS[frames[name][0]][name][0]
        r = ', '.join(f'{v:g}' for v in foot_rect(fn()))
        key = name if name.replace('_', '').isalnum() else f"'{name}'"
        lines.append(f'  {key}: [{r}],')
    lines.append('}')
    lines += [
        '// 마을회관 실내 가구 자리: [모델, 층(hall·hall2·both), x, y, 폭, 높이(월드 px, 놓인 방향 기준), 앞이 보는 땅 방향(0 남·2 동·4 북·6 서)]',
        "export const HALL_PLACE: readonly (readonly [string, 'hall' | 'hall2' | 'both', number, number, number, number, number])[] = [",
        *[f"  ['{n}', '{lv}', {x:g}, {y:g}, {w:g}, {h:g}, {f}]," for (n, lv, x, y, w, h, f) in hall_in_models.PLACE],
        ']',
    ]
    with open(OUT_TS, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print(f'{len(frames)}개 그림 → {os.path.relpath(OUT_TS, ROOT)}')


if __name__ == '__main__':
    main()
