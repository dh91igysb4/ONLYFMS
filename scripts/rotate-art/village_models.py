"""마을 8방향 모델(회관은 hall_model.py). 팔레트·크기 규칙은 isle_models.py와 같다(1복셀 = 1픽셀 ≈ 7 cm)."""
from voxlib import Model
from isle_models import DPAL
import hall_model

# 이웃 울타리 쪽 비트: 북 1, 동 2, 남 4, 서 8 (+y = 남)
N, E, S, W = 1, 2, 4, 8


def fence(mask):
    """한 칸 울타리: 가운데 기둥 + 이웃 울타리 쪽으로 칸 끝까지 난간 두 줄(섬 꾸미기 울타리와 같은 굵기·높이)"""
    m = Model(16, 16, 18, DPAL)
    m.box(7, 9, 7, 9, 0, 13, 'w'); m.box(7, 9, 7, 9, 13, 14, 'T')
    for z in (4, 9):
        if mask & E:
            m.box(9, 16, 8, 9, z, z + 2, 'T'); m.paint(9, 16, 8, 9, z, z + 1, 'W')
        if mask & W:
            m.box(0, 7, 8, 9, z, z + 2, 'T'); m.paint(0, 7, 8, 9, z, z + 1, 'W')
        if mask & S:
            m.box(8, 9, 9, 16, z, z + 2, 'T'); m.paint(8, 9, 9, 16, z, z + 1, 'W')
        if mask & N:
            m.box(8, 9, 0, 7, z, z + 2, 'T'); m.paint(8, 9, 0, 7, z, z + 1, 'W')
    return m


# 마을 건물 칸은 14×7(tx 4~17, ty 1~7)이고 회관 모델 바닥은 14×5다. 뒤를 2칸(32복셀) 비워 앞 끝(탑·계단)을 칸 아래 끝에 맞춘다:
# 게임은 자리 사각형 가운데를 모델 가운데에 맞추고, 걷기 막음은 사각형 전체(뒤는 윗변까지)라 문 칸(ty 7, 'door')으로만 들어간다
HALL_BACK = 32


def hall_exterior():
    h = hall_model.hall()
    m = Model(h.X, h.Y + HALL_BACK, h.Z, {})
    m.C = h.C
    for a in ('col', 'solid', 'rnorm'):
        getattr(m, a)[:, HALL_BACK:] = getattr(h, a)
    if h.ground is not None:
        m.ground = lambda wx, wy: h.ground(wx, wy - HALL_BACK)
    return m


ALL = {
    'hall-exterior': (hall_exterior, None, None, hall_model.ALL['hall'][3]),
    **{f'fence-{mask}': ((lambda k=mask: fence(k)), None, None, (1, 1)) for mask in range(16)},
}
