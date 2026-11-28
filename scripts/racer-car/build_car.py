"""레이싱 차 모델 만들기: Sketchfab USDZ → 게임용 GLB.

원본: "Nissan Skyline GTR r33" by Black Snow
      https://sketchfab.com/3d-models/nissan-skyline-gtr-r33-6df98cc48f5a4c3192950e5a91e74b96
      CC-BY-4.0 (게임 화면에 원작자 표기가 필요하다. RacerGame의 CAR_CREDIT)

하는 일
- 실내(대시보드·운전대·시트·문 안쪽)·차 밑 부품(서스펜션·구동축 등)·엠블럼(badges33)을 뺀다.
- 바퀴 4개(타이어 + 휠)는 각자 노드 wheel_FL/FR/RL/RR로, 바퀴 중심이 원점이 되게 둔다(굴리기·조향용).
- 나머지는 재질별로 합쳐 줄인다(폰에서 두 대를 그려도 가볍게). 차체 색 재질 이름은 paint(화면이 고른 색으로 바꾼다).
- 단위 m, 앞 +z, 왼쪽 +x, 바닥 y = 0, 길이를 TARGET_LENGTH로 맞춘다.

실행(원본은 저장소에 두지 않는다):
  pip install usd-core trimesh pymeshlab   (리눅스는 libopengl0도 필요)
  python3 scripts/racer-car/build_car.py ~/Downloads/Nissan_Skyline_GTR_r33.usdz
  → public/racer/car.glb (생성 파일, 직접 고치지 않는다)
"""
import sys
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import pymeshlab
import trimesh
from pxr import Usd, UsdGeom, UsdShade

OUT = Path(__file__).resolve().parents[2] / 'public' / 'racer' / 'car.glb'
# 물리 차 상자 길이(CAR_HALF.z * 2)
TARGET_LENGTH = 4.4
# 큰 조각을 줄이는 목표(바퀴 제외, 작은 조각은 그대로라 실제로는 이보다 많다)와 바퀴 하나 예산
BODY_BUDGET = 26000
WHEEL_BUDGET = 1200

DROP_NODE_PREFIX = (
    'etkc_dash', 'etkc_steer', 'etkc_needle', 'etkc_brakepedal', 'etkc_gaspedal',
    'etkc_diff', 'etkc_driveshaft', 'etkc_halfshaft', 'etkc_lowerarm', 'etkc_upperarm', 'etkc_subframe',
    'etkc_swaybar', 'etkc_spring', 'etkc_shock', 'etkc_strut', 'etkc_fueltank', 'etk_transmission',
    'etk_transfercase', 'etkc_transfercase', 'etkc_hub', 'etkc_tierod', 'etkc_steeringbox', 'etkc_caliper',
    'etkc_exhaust', 'etkc_body_sporttrim',
)
# 실내·엠블럼 재질
DROP_MATERIALS = {'koja33', 'leath33', 'kreslo33', 'cream33', 'stritch33', 'badges33', 'sped33', 'g29m10'}
# 재질 이름 바꾸기(화면이 찾는 이름). 파란 아래 립(sporttrim)은 어두운 trim으로
RENAME = {'body': 'paint', 'etkc_sporttrim': 'trim'}
# 재질 값 덮어쓰기
OVERRIDE = {'trim': {'color': (0.02, 0.02, 0.02), 'metallic': 0.3, 'roughness': 0.6, 'opacity': 1.0}}


def material_params(mat):
    out = {'color': (0.5, 0.5, 0.5), 'metallic': 0.0, 'roughness': 0.5, 'opacity': 1.0}
    if not mat:
        return out
    for sp in Usd.PrimRange(mat.GetPrim()):
        if not sp.IsA(UsdShade.Shader):
            continue
        for i in UsdShade.Shader(sp).GetInputs():
            v = i.Get()
            if v is None:
                continue
            n = i.GetBaseName()
            if n == 'diffuseColor':
                out['color'] = tuple(float(c) for c in v)
            elif n in ('metallic', 'roughness', 'opacity'):
                out[n] = float(v)
    return out


def read_meshes(stage):
    """(노드 이름, 재질 이름, 재질 값, 월드 꼭짓점, 삼각형) 목록"""
    rows = []
    for p in stage.Traverse():
        if not p.IsA(UsdGeom.Mesh):
            continue
        mesh = UsdGeom.Mesh(p)
        pts = mesh.GetPointsAttr().Get()
        counts = mesh.GetFaceVertexCountsAttr().Get()
        idx = mesh.GetFaceVertexIndicesAttr().Get()
        if not pts or not counts:
            continue
        xf = np.array(UsdGeom.Xformable(p).ComputeLocalToWorldTransform(Usd.TimeCode.Default()), dtype=float)
        v = np.asarray(pts, dtype=float)
        v = np.c_[v, np.ones(len(v))] @ xf
        v = v[:, :3]
        tris = []
        k = 0
        for n in counts:
            for j in range(1, n - 1):
                tris.append((idx[k], idx[k + j], idx[k + j + 1]))
            k += n
        node = str(p.GetPath()).split('/RootNode/')[1].split('/')[0]
        mat = UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0]
        mname = mat.GetPrim().GetName() if mat else 'none'
        rows.append((node, mname, material_params(mat), v, np.asarray(tris, dtype=np.int64)))
    return rows


def simplify(m: trimesh.Trimesh, target: int) -> trimesh.Trimesh:
    """MeshLab 2차 오차 줄이기. 면 방향·경계·위상을 지켜 얇은 판이 뒤집혀 구멍(뒤 검은 부품이 비침)이 나지 않게 한다"""
    m.merge_vertices()
    if len(m.faces) <= target:
        return m
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(m.vertices.astype(np.float64), m.faces.astype(np.int32)))
    ms.meshing_decimation_quadric_edge_collapse(
        targetfacenum=max(4, target), qualitythr=0.5, preserveboundary=True, boundaryweight=2.0,
        preservenormal=True, preservetopology=True, optimalplacement=True, planarquadric=True, autoclean=True,
    )
    out = ms.current_mesh()
    return trimesh.Trimesh(out.vertex_matrix(), out.face_matrix(), process=True)


def pbr(name, params):
    c = params['color']
    alpha = params['opacity']
    return trimesh.visual.material.PBRMaterial(
        name=name,
        baseColorFactor=[c[0], c[1], c[2], alpha],
        metallicFactor=params['metallic'],
        roughnessFactor=max(0.05, params['roughness']),
        alphaMode='BLEND' if alpha < 0.99 else 'OPAQUE',
        doubleSided=True,
    )


def main(src: str) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        zipfile.ZipFile(src).extractall(tmp)
        usdc = next(Path(tmp).glob('*.usdc'))
        stage = Usd.Stage.Open(str(usdc))
        unit = UsdGeom.GetStageMetersPerUnit(stage)
        rows = read_meshes(stage)

    body: dict[str, list] = {}
    params: dict[str, dict] = {}
    wheels: dict[str, list] = {}
    for node, mname, prm, v, f in rows:
        if node.startswith(DROP_NODE_PREFIX) or mname in DROP_MATERIALS:
            continue
        if node.startswith('Object_4') or node.startswith('tire33'):
            c = (v.min(0) + v.max(0)) / 2
            key = ('F' if c[2] > 0 else 'R') + ('L' if c[0] > 0 else 'R')
            wheels.setdefault(key, []).append((mname, prm, v, f))
            continue
        name = RENAME.get(mname, mname)
        body.setdefault(name, []).append((v, f))
        params[name] = OVERRIDE.get(name, prm)

    # 가운데·길이는 몸체로, 바닥은 바퀴 밑으로 잰다
    allv = np.vstack([v for parts in body.values() for v, _ in parts])
    lo, hi = allv.min(0), allv.max(0)
    wheel_bottom = min(v[:, 1].min() for parts in wheels.values() for _, _, v, _ in parts)
    lo = lo.copy()
    lo[1] = min(lo[1], wheel_bottom)
    scale = TARGET_LENGTH / (hi[2] - lo[2])
    shift = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])

    def tf(v):
        return (v + shift) * scale

    scene = trimesh.Scene()
    # 원래 부품마다 따로 줄인 뒤 재질별로 합친다(합친 뒤 줄이면 멀리 떨어진 부품 꼭짓점이 엉겨 가시가 생긴다).
    # 작은 부품은 그대로 둔다
    total = sum(len(f) for parts in body.values() for _, f in parts)
    ratio = min(1.0, BODY_BUDGET / total)
    for name, parts in body.items():
        pieces = []
        for v, f in parts:
            whole = trimesh.Trimesh(tf(v), f, process=False)
            whole.merge_vertices()
            # 한 부품 안에서도 떨어진 조각끼리 꼭짓점이 엉기지 않게 이어진 조각마다 줄인다.
            # 작은 조각은 줄이면 얇은 판이 깨져 가시가 생기므로 그대로 둔다(차체 색 판은 넓어서 작아도 줄인다)
            for m in whole.split(only_watertight=False):
                if len(m.faces) > (60 if name == 'paint' else 300):
                    m = simplify(m, int(len(m.faces) * ratio))
                pieces.append(m)
        m = trimesh.util.concatenate(pieces)
        m.visual = trimesh.visual.TextureVisuals(material=pbr(name, params[name]))
        scene.add_geometry(m, node_name=f'body_{name}', geom_name=f'body_{name}')

    for key, parts in sorted(wheels.items()):
        allw = np.vstack([tf(v) for _, _, v, _ in parts])
        c = (allw.min(0) + allw.max(0)) / 2
        wtotal = sum(len(f) for *_, f in parts)
        # 바퀴 노드: 바퀴 중심에 두고, 타이어·휠 부품은 그 아래 원점 기준으로
        scene.graph.update(frame_from=scene.graph.base_frame, frame_to=f'wheel_{key}',
                           matrix=trimesh.transformations.translation_matrix(c))
        for mname, prm, v, f in parts:
            m = trimesh.Trimesh(tf(v) - c, f, process=False)
            m = simplify(m, max(60, int(WHEEL_BUDGET * len(f) / wtotal)))
            m.visual = trimesh.visual.TextureVisuals(material=pbr(mname, prm))
            scene.add_geometry(m, node_name=f'wheel_{key}_{mname}', geom_name=f'wheel_{key}_{mname}',
                               parent_node_name=f'wheel_{key}')

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(scene.export(file_type='glb'))
    tris = sum(len(g.faces) for g in scene.geometry.values())
    size = (hi - lo) * scale
    print(f'unit {unit} scale {scale:.5f} size(m) {size.round(3)} tris {tris} → {OUT} ({OUT.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main(sys.argv[1])
