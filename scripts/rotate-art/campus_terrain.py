"""학교 맵 지형 자료(높이·땅 그림·나무 자리). campus_map.py가 쓴다.

좌표는 위성 칸(X, Y): 위성사진(운동장 축 33° 돌림)에서 1칸 = 위성 10.7픽셀(약 3.5 m). 맵은 X 4~88, Y 4~74(84×70칸).
높이(heights)는 1배 복셀(1칸 = 16복셀, 약 22 cm/복셀) 단위의 운동장 = 0 높이 지도(1344×1120)이고,
3~6단과 Z_ROADS·Z_ZONES·Z_SLOPES는 드론 영상을 COLMAP으로 풀어 잰 값(운동장 둘레 ±2, 먼 곳 약 ±10), 7단(아름관 줄)은 23초 화면 카메라로 잰 값, 우정2관 줄은 운동장과 같은 높이(사용자),
0~2단(진입로 아래·연구센터)은 잰 구간과 화면이 이어지지 않아 한 단 11복셀로 이은 추정이다.
땅 그림(ground)은 3배(1칸 = 48픽셀, 1픽셀 ≈ 7.3 cm)로 그린다. 게임 칸(16픽셀) 하나가 위성 칸의 1/3이다.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OFF = 4
W, H = 84, 70                      # 위성 칸 수
T1 = 16                            # 높이 지도: 1칸 = 16픽셀(1배 복셀)
PW1, PH1 = W * T1, H * T1
SC = 3                             # 땅 그림 배율
T3 = T1 * SC                       # 땅 그림: 1칸 = 48픽셀
PW3, PH3 = W * T3, H * T3
LV = 22                            # 옛 단 높이(지형 시안 단위). heights()가 ZLV로 바꾼다
ZLV = {0: -71.0, 1: -60.0, 2: -49.0, 3: -38.0, 4: -20.0, 5: -13.0, 6: 0.0, 7: 25.0}   # 3~6단은 드론 영상으로 잰 값, 0~2단은 한 단 11로 이은 추정

# 건물 바닥(위성에서 잰 값): 이름 → (X, Y, 폭, 깊이, 단)
B = {
    'main': (41.5 - 11 / 16, 40, 25, 4.7, 4),   # 드론 43초 점 찍기 + 건축물현황도 배치도(2026-12-14: 서쪽 끝 11복셀 서쪽, 긴 동 21복셀 짧게 → 동쪽 끝 2칸 서쪽)
    'research': (13, 54, 12, 18, 0),
    'library': (32, 41.5, 5.5, 8.2, 4),
    'dining': (35, 28.5, 7, 9, 5),
    'study': (42.2, 20, 4.7, 14.5, 5),
    'council': (37, 24.7, 4.8, 2.8, 5),
    'areum': (43, 12.5, 7.7, 6.75, 6),
    'dorm1': (49.9, 15.8, 3.1, 9.2, 6),
    'dorm2': (53, 10, 15.3, 4.5, 6),
    'changjo': (72.5, 7.5, 7.5, 12.25, 6),
    'greenclub': (79.8, 8.3, 9.4, 14.4, 6),
}
FIELD = (55, 16, 10, 18)
PARK = [(25.5, 64.5, 9.5, 7, 0.3), (73, 20, 9, 2.6, 6)]
# 동쪽 길: 회전 교차로 → 운동장 북동 주차장. 자리는 건축물현황도 배치도의 길 선과 위성(둘이 맞는다, 2026-12-14),
# 높이는 드론 값(회전 교차로 −38, 주차장 −13)과 배치도 등고선(1 m 간격: 본관 뒤 길 갈림 → Y 26.5 사이 약 6줄 = 6 m)
EAST_Z = [(61.5, 48.6, -38.0), (64.4, 46.6, -38.5), (66.7, 44.6, -41.0), (67.7, 42.5, -43.0), (68.4, 40.2, -44.0),
          (69.3, 38.4, -44.0), (70.3, 36.5, -40.0), (71.3, 33.6, -34.0), (72.4, 31.2, -29.0), (73.6, 29.2, -24.0),
          (74.6, 27.0, -19.0), (75.0, 24.8, -16.0), (74.7, 23.0, -14.0), (74.2, 21.6, -13.0)]
EAST_ROAD = [(x, y, min(6.0, 6 + z / 11)) for x, y, z in EAST_Z]
# 길: 점(X, Y, 단)들, 폭(칸)
ROADS = [
    ([(58.5, 75, 0.4), (58.5, 66, 1), (58.2, 63.6, 1.4), (57.9, 61.8, 1.6), (58.4, 60.4, 1.75), (59.0, 58.6, 2.0)], 2.0),   # 교문 → 진입로(2026-12-15 고해상 위성: 승하차 구간 남쪽은 폭 약 2칸)
    (EAST_ROAD, 2.2),   # 동쪽 길(배치도·위성 선, 높이는 Z_ROADS)
    ([(57.9, 55.6, 2.5), (57.6, 53.4, 2.75), (56.6, 51.4, 3.0), (55.8, 49.6, 3.3), (54.4, 48.4, 3.6), (52.0, 47.7, 3.9), (49.0, 47.0, 4), (46.9, 47.2, 4)], 2.6),   # 서쪽 길: 빗금 끝 → 화단 서쪽 → 현관 계단 앞 → 본관 앞 주차장(FRONT_L1·L2 사이 가운데, 2026-12-15 사용자 선)
    ([(39.0, 47.6, 4), (38.2, 49.0, 3.95), (36.5, 50.6, 3.9), (34, 51.8, 3.85), (31, 52.5, 3.8), (28, 52.9, 3.8), (26.2, 53.6, 3.75),
      (25.6, 56, 3.0), (25.6, 62.5, 2.2), (26, 64.0, 2.0)], 1.2),   # 본관 서쪽 → 연구센터 보행로(위성: 밝은 포장, 차 길 아님). 연구센터 북쪽 숲속쉼터(EL 84.4)까지는 거의 평평, 그 뒤 비탈(Z_ZONES·Z_SLOPES가 덮는다)
    ([(66.7, 44.6, 3.6), (74, 45, 3.4), (80, 46, 3.4)], 2.2),
    # 2026-12-15 사용자(위 화면에 빨간 선 두 줄 = 길 가장자리): 운동장 동쪽 끝에서 동쪽으로 나가 아치 지붕 건물(창조관) 서쪽 벽 앞에서
    # 남쪽으로 꺾어 앞 주차장 서쪽 끝으로 들어가는 길. 선은 사용자 화면을 주차장 네 모서리·포장 판 세 모서리로 맞춘 사영(잔차 2복셀 안)으로 옮김
    # (북쪽 끝 Y 189, 남쪽 끝 Y 211~221, 남쪽 갈래 X 1067~1102). 위성: 같은 자리에 동서 회색 띠와 주차장으로 내려가는 회색 길(나무에 일부 가림)
    ([(66.125, 16.4375, 6), (68.4375, 16.5625, 6), (70.125, 16.8125, 6), (71.125, 17.4375, 5.7), (71.5625, 18.6875, 5.4),
      (71.8125, 19.75, 5.2), (72.25, 20.75, 5.0), (72.75, 21.5, 5.0)], 1.6),
]
WALK = 3                           # ROADS 가운데 보행로(밝은 포장으로 그린다)
# 진입로 승하차 구간(위성: 서쪽 연석 X 57.0, 동쪽 주차 줄까지 한 아스팔트 판 X 57.0~63.9). 높이는 길처럼 다듬고 그림은 FRONT_ASPH(아래)
DROPOFF = ([(60.45, 49.8, 3), (60.45, 60.9, 1.7)], 6.9)   # 끝이 둥글지 않은 네모 판(_settle_roads square)
# 본관 앞: 아스팔트 주차장(위성 X 37.6~46.9, Y 43.9~48.5)과 탑 앞 돌 광장(남쪽 변이 남동으로 비스듬)
MAIN_LOT = [(37.6, 43.9), (46.9, 43.9), (46.9, 45.0), (47.4, 45.6), (47.4, 48.3), (37.6, 48.5)]
MAIN_PLAZA = [(46.8, 43.3), (60.8, 43.3), (60.8, 47.35), (56.5, 47.3125), (55.5625, 46.75), (54.625, 46.375), (53.5625, 46.25),
              (52.3125, 46.25), (51.1875, 46.25), (50.375, 46.03), (48.2, 46.1), (47.2, 45.5), (46.8, 45.0)]   # 남쪽 끝 X 50~56.5는 사용자 선(FRONT_L1)·위성
# 2026-12-15 사용자(본관 앞을 위에서 본 화면에 빨간 선 = 길 가장자리, 파란 선 = 주차장): 현관 계단 앞 서쪽 길은 둥근 화단 서쪽으로 휘어
# 내려가 화단 밑 노란 빗금 끝에서 진입로와 만나고, 계단 쪽에서 내려오는 동쪽 갈래도 거기서 만난다(화단 북쪽은 길이 아니라 광장).
# 화단과 빗금은 두 갈래 사이 섬, 진입로 동쪽(동쪽 갈래 동쪽 선 밖)은 주차장. 선은 사용자 화면을 땅 그림에 맞춘 사영(SIFT 35쌍, 0.6복셀)으로
# 옮긴 복셀 좌표(아래 _wv). 위성과 대조: 광장 남쪽 끝·화단 서쪽 흰 띠(콘크리트 차로)·동쪽 갈래 가운데 점선(X 약 915)·주차 줄이 선과 맞는다
def _wv(pts):
    return [(x / 16.0 + 4, y / 16.0 + 4) for x, y in pts]
FRONT_L1 = [(742, 672), (755, 676), (773, 676), (793, 676), (810, 678), (825, 684), (837, 692), (847, 703), (852, 718), (856, 735),
            (860, 751), (867, 766), (872, 781), (877, 792)]           # 서쪽 길 북쪽 끝(광장 남쪽 끝) → 섬 서쪽 → 빗금 끝
FRONT_L2 = [(694, 708), (725, 706), (742, 710), (761, 717), (777, 728), (795, 736), (811, 746), (825, 758), (834, 772), (840, 788),
            (844, 806), (847, 825), (847, 846), (845, 867), (844, 884), (845, 925)]   # 서쪽 길 남쪽 끝 → 진입로 서쪽 끝
FRONT_L3 = [(877, 792), (880, 785), (883, 779), (886, 771), (888, 763), (890, 755), (893, 747), (897, 740), (901, 733), (904, 725),
            (907, 718), (912, 711), (917, 704), (922, 697), (927, 692)]   # 섬 동쪽(빗금 끝 → 계단 쪽)
FRONT_L4 = [(945, 718), (940, 728), (936, 741), (932, 755), (927, 768), (921, 781), (914, 793), (907, 805), (897, 816), (886, 826),
            (878, 838), (875, 852), (875, 868), (877, 881), (879, 900), (881, 921)]   # 동쪽 갈래·진입로 동쪽 끝 = 주차장 서쪽 끝
FRONT_PARK_E = [(950, 729), (960, 740), (962, 760), (960, 800), (962, 830), (963, 850), (960, 865), (957, 885), (957, 905), (947, 915),
                (911, 925), (887, 925)]                                 # 주차장 동쪽·남쪽 끝(파란 선)
FRONT_ASPH = _wv([(694, 672)] + FRONT_L1 + FRONT_L3[1:] + [(936, 700)] + FRONT_L4[:1] + FRONT_PARK_E + FRONT_L2[::-1])
FRONT_ISLAND = _wv([(835, 692)] + FRONT_L1[6:] + FRONT_L3[1:] + [(927, 688), (840, 688)])
FRONT_NOSE = _wv(FRONT_L1[10:] + FRONT_L3[1:6])                     # 화단 밑 노란 빗금(위성: 빗금 세모가 두 갈래 사이)
RB = (878.5 / 16 + 4, 727.0 / 16 + 4, 1.6, 1.7)   # 둥근 나무 화단: (가운데 X, Y, 화단 반지름, 평평하게 까는 반지름). 위성 어두운 원(서·북·동 끝 851·699·907)과 사용자 섬 선 사이
# 우정1관 남서쪽 부채꼴 계단(위성: 연회색 동심 줄, 드론 29초). (중심 X, Y, 반지름, 아래 단, 위 단)
FANS = []   # 우정1관 서쪽 둥근 계단은 FAN_STEPS(문 앞 층계참 + 단)로 옮겼다(2026-12-15: 옛 부채꼴은 가운데·높이가 문과 어긋나 문 앞 땅이 4~11 낮았다)
# 계단: (X, Y, 폭, 깊이, 오르는 쪽, 아래 단, 위 단)
STAIRS = [(62.5, 45, 2, 3, 's', 4, 3)]   # 학습관·본관 사이(43.2, 37) 계단은 사용자 확인으로 뺐다(계단 아님)
# 7단(아름관 줄)으로 오르는 계단. 우정2관은 운동장과 같은 높이(2026-12-14 사용자)라 우정2관 쪽 계단은 없앴다
STAIRS_TOP = []
# 2026-12-14 드론 영상(2021-03-15) 21~56초 72장을 COLMAP으로 풀고, 화면 짝마다 픽셀 흐름을 삼각측량해 잰 땅 높이(실제 복셀, 운동장 0).
# 운동장 면을 0으로 맞춘 값이라 운동장에서 멀수록(동쪽 끝·북쪽 줄) 오차가 커진다(운동장 둘레 ±2, 먼 곳 약 ±10 추정).
# 잰 값: 벽돌 마당 +10, 아래 마당 −3, 국기 마당 +2, 본관 뒤 길 −16, 본관 앞 서쪽 −20 · 동쪽(회전 교차로 쪽) −38,
# 학습관·식당 서쪽 −13, 동쪽 길은 운동장 북동 모서리(0)에서 남쪽으로 내려가 본관 동쪽 −54.
# 사용자가 23초 화면에 표시한 계단 5곳(내려가는 쪽 화살표, 가장 작은 계단만 오르는 쪽, "계단 기울기는 다 같아")은 한 기울기 STAIR_K로 둔다.
STAIR_K = 7.0                      # 계단 기울기: 위성 1칸(3.5 m) 갈 때 오르는 복셀(≈ 1.5 m, 약 24°). 잰 계단 3·5의 높이 차 13 ÷ 약 1.9칸
Z_ROADS = [                        # 실제 높이로 다시 까는 길: 점(X, Y, 높이)들, 폭(칸). 둘레 1.6칸에 걸쳐 땅을 길에 맞춘다
    (EAST_Z, 2.2),
    ([(66.7, 44.6, -41.0), (74, 45, -55.0), (80, 46, -55.0)], 2.2),
]
Z_ZONES = [                        # (X0, Y0, X1, Y1, 높이) 나중 것이 앞 것을 덮는다
    (31.0, 13.0, 35.0, 35.0, -13.0),                 # 식당·자치관 서쪽 띠
    (52.8, 16.5, 68.5, 35.6, 0.0),                   # 운동장과 둘레
    (52.8, 16.5, 54.5, 35.6, 2.0),                   # 운동장 서쪽 길
    (42.5, 15.4, 49.9, 20.0, 25.0),                  # 아름관 앞(기숙사 줄)
    (47.4, 20.0, 50.4, 29.6, 10.0), (50.4, 25.2, 52.8, 29.6, 10.0),   # 학습관·우정1관 사이 벽돌 마당
    (46.9, 31.4, 49.4, 34.6, -3.0),                  # 아래 마당
    (50.1, 30.6, 52.8, 35.6, 2.0),                   # 국기 마당
    (72.0, 7.0, 79.6, 20.0, -13.0), (72.6, 19.8, 82.0, 22.8, -13.0), (79.6, 8.0, 89.0, 22.8, -13.0),   # 창조관·그린클럽(23초 화면: 클럽하우스 문 앞이 주차장 높이)과 앞 주차장(사용자: 운동장보다 낮고 주차장과 같은 높이, 23초 화면으로 잰 주차장 −13)
    (42.0, 36.4, 50.1, 37.6, -16.0), (50.1, 36.9, 65.0, 37.6, -16.0),   # 본관 뒤 길
    # 연구센터 둘레(2026-12-14 배치도 ref-siteplan-src.png의 땅 높이 EL. 환산: 학술정보관 옆 EL 85 = −20 → 복셀 = −20 + (EL − 85)/0.21875)
    (11.5, 53.0, 25.5, 74.5, -79.0),                 # 남쪽 광장·서쪽(EL 72.1) = 건물 지하 1층 바닥
    (17.75, 66.6, 24.0, 71.0, -58.6),                # 긴 동·날개·세모 기단 사이 광장(EL 76.7~76.9, 기단 덱보다 살짝 아래)
    (24.0, 62.5, 36.0, 72.4, -58.6),                 # 동쪽 주차 광장(가온누리 광장, EL 76.7)
    (28.0, 55.5, 35.5, 63.0, -47.0),                 # 벽돌 광장(지하주차장 상부, EL 79.1)
    (22.1, 53.0, 24.75, 59.4, -39.5),                # 북동 필로티 땅(EL 80.9쯤)
    (23.75, 59.4, 28.0, 62.5, -41.5),                # 날개 동쪽(EL 80.3)
]
# 비탈·계단: (X0, Y0, X1, Y1, 내려가는 쪽, 위 높이, 아래 높이, 계단이면 True)
Z_SLOPES = [
    (76.5, 22.8, 84.0, 31.0, 's', -13.0, -30.0, False),                   # 동쪽 길 동편 비탈(본관 동쪽 아래 −57까지). 길(배치도 자리) 동쪽부터
    (73.5, 31.0, 84.0, 41.0, 's', -30.0, -57.0, False),
    (54.5, 16.5, 55.0, 35.6, 'e', 2.0, 0.0, False),
    (70.3, 7.0, 72.0, 20.0, 'e', 0.0, -13.0, False),                     # 우정2관 줄 → 창조관 비탈
    (46.9, 29.6, 47.8, 31.4, 's', 10.0, -3.0, False), (49.2, 29.6, 50.1, 31.4, 's', 10.0, -3.0, False),
    (50.1, 29.6, 52.8, 30.6, 's', 10.0, 2.0, False),
    (46.9, 34.6, 47.6, 36.4, 's', -3.0, -16.0, False), (49.0, 34.6, 50.1, 36.4, 's', -3.0, -16.0, False),
    (50.1, 35.6, 64.5, 36.9, 's', 1.0, -16.0, False),                    # 운동장 남쪽 둔덕 → 본관 뒤 길
    (65.0, 36.9, 65.0 + 26 / STAIR_K, 37.7, 'e', -16.0, -42.0, True),     # 본관 뒤 길 동쪽 끝 → 동쪽 길 계단(배치도 계단 기호 X 65.5~66.7, 드론: X 67 −22·X 70.5 −44라 길까지 계단으로 잇는다)
    (51.4, 25.4, 51.4 + 10 / STAIR_K, 27.0, 'e', 10.0, 0.0, True),         # 계단 2: 벽돌 마당 → 운동장 옆 길
    (47.8, 29.6, 49.2, 29.6 + 13 / STAIR_K, 's', 10.0, -3.0, True),        # 계단 3: 벽돌 마당 → 아래 마당
    (49.4, 31.4, 49.4 + 5 / STAIR_K, 32.8, 'w', 2.0, -3.0, True),          # 계단 4: 아래 마당 → 국기 마당(동쪽으로 오름)
    # 계단 5(아래 마당 → 본관 뒤 길)는 길이 −28.3이 된 뒤 맨 아래(아래 Z_SLOPES 끝)로 옮겼다
    (24.75, 53.0, 28.0, 60.5, 's', -23.0, -41.5, False),                  # 연구센터 북동 비탈(배치도 SLOPE: 숲속쉼터 EL 84.4 → 날개 동쪽 80.3)
    (23.75, 62.5, 28.0, 66.0, 's', -41.5, -58.6, False),                  # 날개 동쪽 → 주차 광장
    (24.0, 71.0, 24.0 + 20.4 / STAIR_K, 72.4, 'w', -58.6, -79.0, True),   # 주차 광장 → 남쪽 광장 계단(배치도 세모 기단 남동 변 옆 계단, 자리는 눈대중)
    (24.0 + 20.4 / STAIR_K, 72.4, 36.0, 73.6, 's', -58.6, -68.0, False),  # 주차 광장 남쪽 둔덕 → 도로
    (23.5, 31.0, 32.6, 39.0, 'w', -13.0, -50.0, False, 1.5),             # 식당 서쪽 길 서편 내리막(잰 값: 길 −13, X 28~31 약 −25~−31, X 26 약 −44)
    # 본관 앞 땅: 드론 점구름은 서쪽 −20·동쪽 −30 비탈이었지만 사용자(2026-12-15): "학술정보관이랑 본관이랑 같은 높이, 앞에 주차장은 다 평지"
    # → 학술정보관 옆(X 36)부터 현관 계단 앞 길까지 한 높이로 평평하게. 높이는 현관 계단 맨 아래(마당 −26에서 4단 아래 −28.3, 사진 q3·13).
    # 계단 동쪽(탑 앞)부터는 옛 비탈대로 −30까지 내려간다
    # 학술정보관 둘레: 바닥(= 주차장 높이, 현관은 동쪽 면이고 문턱 계단이 없다: 2026-12-15 사용자 사진)으로 1칸 평평하게 두고 1.5칸에 걸쳐 둘레 땅에 잇는다
    (30.0, 39.5, 39.0, 52.2, 'e', -28.3, -28.3, False, 1.5),
    (36.0, 43.5, 52.0, 48.5, 'e', ((36.0, -28.3), (49.94, -28.3), (52.0, -30.0)), None, False, 0.6),
    # 2026-12-15 사용자(위에서 본 화면에 빨간 선): 본관 뒤 길(긴 동·서쪽 동 뒤, 별동·벽돌 원통 둘레)·학술정보관과 본관 사이·앞 주차장은
    # 모두 같은 높이 → 앞 주차장 높이(−28.3, 현관 둥근 계단 맨 아래)로 고름(사용자 선택). 북쪽 끝(선 밖)은 뒤 길(−16)·식당 쪽(−13)으로 1칸 비탈
    (37.5, 36.9, 40.3, 44.0, 'n', ((36.9, -13.0), (37.45, -13.0), (37.5, -28.3), (44.0, -28.3)), None, False, 0.6),     # 학술정보관·본관 사이
    (39.4, 36.9, 64.0, 41.0, 'n', ((37.6, -16.0), (38.6, -28.3), (41.0, -28.3)), None, False, 0.6),    # 본관 뒤 길
    # 본관 동쪽 끝 밑(2026-12-15 사용자: 파란 곳을 땅으로 채워 본관 동쪽이 뜨지 않게): 긴 동 앞 띠 높이(−26)를 동쪽 끝·알약 계단실 밑까지,
    # 동쪽 길 쪽 끝은 0.5칸 비탈(길 높이는 마지막 길 다듬기가 다시 맞춘다)
    (62.4, 39.6, 66.6, 46.5, 'e', -26.0, -26.0, False, 0.5),
    (49.0, 43.5, 63.25, 45.5625, 'e', -26.0, -26.0, False),                 # 탑 동쪽·긴 동 앞 띠: 현관 마당 높이 그대로(q3: 마당이 탑 오른쪽으로 이어짐. 넓이는 옛 −20 띠 그대로, 탑 동쪽은 사용자 확인 전 추정).
                                                                          # 긴 동·마당 바닥(−26)과 같다. 옛 −20은 긴 동 1층 창 밑까지 묻었다
    # 2026-12-15 사용자(위 화면에 파란 상자): 학습관 남쪽 1층 동 앞 땅은 1층 바닥(= 구름다리 바닥 = 본관 2층, −5) 높이. 서쪽은 식당 앞 길,
    # 남쪽은 본관 뒤 포장 띠(Y 536)까지, 동쪽은 아래 마당 계단(X 697.6) 앞까지. 옆면은 옹벽(학습관 det)
    (600.0 / 16 + 4, 505.0 / 16 + 4, 692.0 / 16 + 4, 536.0 / 16 + 4, 'e', -5.0, -5.0, False),
    # 식당 남쪽 문(바닥 −18) 앞: 뒤 길을 주차장 높이(−28.3)로 내리며 문 앞이 비탈이 됐다 → 문 앞 층계참 + 뒤 길까지 계단(자리·단 수는 추정, 사용자 확인 전)
    # 문(전체 x 528~548) 폭 + 양옆 2만 쓰고, 동쪽(x 552~)은 사용자가 같은 높이라 한 빨간 길(−28.3)로 남긴다. 계단 동쪽 옆벽은 식당 det
    (526.0 / 16 + 4, 534.0 / 16 + 4, 552.0 / 16 + 4, 550.0 / 16 + 4, 's', -18.0, -18.0, False),
    (526.0 / 16 + 4, 550.0 / 16 + 4, 552.0 / 16 + 4, 550.0 / 16 + 4 + 10.3 / STAIR_K, 's', -18.0, -28.3, True),
    (526.0 / 16 + 4, 550.0 / 16 + 4 + 10.3 / STAIR_K, 552.0 / 16 + 4, 596.0 / 16 + 4, 's', -28.3, -28.3, False),   # 계단 밑 → 학술정보관 북쪽 벽
    (552.0 / 16 + 4, 535.5 / 16 + 4, 599.0 / 16 + 4, 556.0 / 16 + 4, 's', -28.3, -28.3, False),
    # 2026-12-16 사용자(드론 비행 화면에 빨간 선: 구름다리 밑 본관 뒤 길 → 학습관 마당 동쪽 끝에서 북쪽 계단 → 벽돌 아래 마당, "계단을 더 길게 만들고
    # 길 폭을 넓혀"): 뒤 길 둔덕(−16 → −28.3, y 537~554)이 다리 밑 평평한 길을 본관 벽 앞 약 1.2 m로 좁혔고 계단 5는 −16에서 끝나 그 아래가
    # 가파른 포장 비탈이었다 → 다리 밑 길을 본관 벽부터 학습관 마당 옹벽(y 536)까지 −28.3으로 펴고(폭 약 5 m), 계단은 같은 위 끝(아래 마당 −3,
    # y 489.6)에서 길 높이까지 다른 계단과 같은 기울기(STAIR_K)로 늘린다(맨 아래 y 547.4). 계단 서쪽 끝은 학습관 마당 동쪽 옹벽(x 692)까지
    (566.0 / 16 + 4, 536.0 / 16 + 4, 720.0 / 16 + 4, 560.0 / 16 + 4, 's', -28.3, -28.3, False),
    (692.0 / 16 + 4, 34.6, 49.0, 34.6 + 25.3 / STAIR_K, 's', -3.0, -28.3, True),   # 계단 5: 아래 마당 → 본관 뒤 길(34단)   # 계단 동쪽 ~ 학습관 옹벽: 식당 남쪽 벽 밑까지 빨간 길 높이(밑단 벽 det)
    # 운동장 동쪽 → 창조관 앞 주차장 길(사용자 선): 창조관 서쪽 현관(바닥 −13, 전체 y 약 206)이 길 꺾이는 곳에 붙어 있어 길은 운동장 끝(0)에서
    # 현관 앞까지 고르게 내려가고(약 17 %) 남쪽 갈래는 주차장 높이로 평평하다
    (66.0, 15.5, 72.75, 18.25, 'e', ((66.0, 0.0), (67.0, 0.0), (71.75, -13.0), (72.75, -13.0)), None, False, 0.8),
    (70.6, 17.6, 73.0, 22.4, 's', -13.0, -13.0, False, 0.8),
]
# 둥근 계단: (가운데 X, Y, 안 반지름, 바깥 반지름, 안 높이, 바깥 높이, 시작 각, 끝 각(도, 0 = 동쪽, 90 = 남쪽), 단 수)
FAN_STEPS = [
    # 우정1관 서쪽 둥근 문(맨 아래 발코니 = 출입문, 2026-12-14 사용자) 앞 둥근 계단: 가운데는 둥근 돌출 가운데(모델 (38, 81) → 전체 (734.4, 266)),
    # 문 바닥(2층 높이 +21) 층계참 반지름 15, 그 밖 12단으로 벽돌 마당(+10)까지 남서쪽 사분원(사용자 사진·드론 29초: 연회색 동심 줄)
    (49.9, 20.625, 0.0, 15.0 / 16, 21.0, 21.0, 90.0, 180.0, 1),
    (49.9, 20.625, 15.0 / 16, 34.0 / 16, 21.0, 10.0, 90.0, 180.0, 12),
    # 2026-12-15 사용자 "이게 건물 입구냐": 옛 마당 −16은 건물 바닥(BASE_Z main −26)보다 10 높아 현관 유리문을 묻었다. 마당 = 현관 문 바닥 −26.
    # 계단 평면은 위성(네이버, 땅 위 ±1복셀): 돌 마당이 길 쪽으로 둥글게 나온 끝 = 맨 아래 단 바깥선. 서쪽 끝은 (692, 658)에서 (716, 673)까지
    # 둥글게 돌고(가운데 (716, 648), 반지름 25), 그 동쪽은 탑 밑 옆벽(X 731)까지 Y 673에서 곧다(사진 13: 동쪽에서 보면 둥근 끝 + 곧은 단,
    # 계단 동쪽은 마당 높이 그대로 길 쪽에 낮은 옆벽). 단은 사진 q3·13에서 3단 + 낮은 받침 = 4단, 깊이 합 약 1.5 m(7복셀)
    (716.0 / 16 + 4, 648.0 / 16 + 4, 0.0, 18.0 / 16, -26.0, -26.0, 0.0, 180.0, 1),            # 마당(문 바닥 높이)
    (716.0 / 16 + 4, 648.0 / 16 + 4, 18.0 / 16, 25.0 / 16, -26.0, -28.3, 90.0, 160.0, 4),    # 둥근 서쪽 끝
]
# 네모 계단·마당: (X0, Y0, X1, Y1, 안(북) 높이, 바깥(남) 높이, 단 수), 남쪽으로 내려간다
RECT_STEPS = [
    (690.0 / 16 + 4, 636.0 / 16 + 4, 760.0 / 16 + 4, 648.0 / 16 + 4, -26.0, -26.0, 1),       # 문 앞 들어간 곳(문 벽 y 639.2까지): 앞 땅 비탈의 둘레 잇기가 여기를 −21로 올려 문 아래를 묻었다
    (716.0 / 16 + 4, 648.0 / 16 + 4, 731.0 / 16 + 4, 666.0 / 16 + 4, -26.0, -26.0, 1),       # 곧은 계단 뒤 마당
    (716.0 / 16 + 4, 666.0 / 16 + 4, 731.0 / 16 + 4, 673.0 / 16 + 4, -26.0, -28.3, 4),       # 곧은 계단(탑 밑 옆벽까지)
    (731.0 / 16 + 4, 648.0 / 16 + 4, 760.0 / 16 + 4, 675.0 / 16 + 4, -26.0, -26.0, 1),       # 계단 동쪽 마당(사진 13, 길 쪽 옆벽까지)
]
# 계단 앞 길(맨 아래 단 높이로 평평하게, fe 칸에 걸쳐 둘레 길·땅에 잇는다): (X0, Y0, X1, Y1, 높이, fe). 사진 q3·13은 계단 양 끝 모두 4단이라
# 길이 계단 앞에서 고르게 마당보다 약 0.5 m 낮다(점구름 비탈만으로는 −27.3). 건널목(X 47) 쪽으로는 fe에 걸쳐 올라간다
APRONS = [(692.0 / 16 + 4, 673.0 / 16 + 4, 735.0 / 16 + 4, 684.0 / 16 + 4, -28.3, 1.0),
          # 창조관 서쪽 현관(바닥 −13) 앞: 운동장 동쪽 길이 길 다듬기로 문 앞에서 −11~−12에 머물러 문턱이 1.5~2.3 솟았다
          (1074.0 / 16 + 4, 192.0 / 16 + 4, 1096.0 / 16 + 4, 222.0 / 16 + 4, -13.0, 1.0)]
STEP_SINK = 1.5 / 16   # 땅 격자(2복셀)가 단 코를 비스듬히 이어 돌 디딤판 위로 솟지 않게, 땅 단은 코보다 이만큼(칸) 안에서 내려간다
FAN_Z = (25.0, 10.0)               # 계단 1: 우정1관 남서 부채꼴 계단, 가운데(아름관 앞) → 바깥(벽돌 마당)
BASE_Z = {'field': 0.0, 'podium': -16.0, 'dorm1': 0.0, 'main': -26.0, 'study': -5.0, 'research': -79.0, 'library': -28.3}   # 학술정보관 = 본관 앞 주차장 높이(2026-12-15 사용자 사진: 동쪽 현관 문이 주차장 바닥에 바로 붙음, 둘레 땅 높이는 사용자 선택)
#   # 본관: 점구름 지붕 +46~47 − 모델 높이 → 바닥 −26(앞 땅 서쪽 −20·동쪽 −30, 서쪽 동 필로티 아래는 땅에 묻힌다)            # 건물 바닥을 땅 대신 정한다: 우정1관은 운동장 쪽 반지하 층이 운동장 높이(벽돌 마당 쪽은 3층)
SHED = ((43.95, 50.6), (50.4, 57.0))   # 정원의 길고 얇은 지붕(2026-12-15 고해상 위성: 두 끝 가운데, 폭 약 1.75칸)
POND = (25.6, 50.4, 28.4, 52.4)    # 생태연못(위성 자리)


def _c(v):
    return v - OFF


def _mgrid1():
    yy, xx = np.mgrid[0:PH1, 0:PW1].astype(np.float32)
    return xx / T1 + OFF, yy / T1 + OFF


def _px1(v):
    return int(round(_c(v) * T1))


def _rect1(x, y, w, h):
    m = np.zeros((PH1, PW1), bool)
    m[max(_px1(y), 0):_px1(y + h), max(_px1(x), 0):_px1(x + w)] = True
    return m


def _feather(mask, r):
    """mask 안 1, 밖으로 r픽셀에 걸쳐 0으로"""
    if not r:
        return mask.astype(np.float32)
    im = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r / 2))
    a = np.asarray(im, np.float32) / 255
    return np.clip((a - 0.5) * 2, 0, 1)


def _levels():
    """옛 단 지도(단 × LV, 1배 픽셀)"""
    x, y = _mgrid1()
    L = np.full((PH1, PW1), 4.0, np.float32)
    L[(y < 39.6)] = 5
    L[(x >= 47) & (y < 35.6)] = 6
    L[(x >= 42.5) & (y < 20)] = 6
    L[y < 9.5] = 6
    # 드론 29초: 학습관·우정1관 사이 붉은 벽돌 마당과 우정1관 남쪽 마당은 운동장보다 한 단 낮다
    L[(x >= 46.9) & (x < 50) & (y >= 20) & (y < 35.6)] = 5
    L[(x >= 46.9) & (x < 52.8) & (y >= 25.3) & (y < 35.6)] = 5
    e = (x >= 66.6) & (y >= 22)
    L[e] = np.clip(6 - (y[e] - 22) * 0.125 - np.clip(x[e] - 70, 0, 30) * 0.12, 2, 6)
    s = y >= 50
    L[s] = np.clip(4 - (y[s] - 50) * 0.27, 0, 4)
    L[(x >= 52.5) & (y >= 45) & (y < 51)] = 3
    d = (x >= 55) & (y >= 51)
    L[d] = np.clip(3 - (y[d] - 51) * 0.13, 0.3, 3)
    L[(x < 26.5) & (y >= 52.5)] = 0
    L[(x >= 25) & (x < 36) & (y >= 63.5)] = 0.3
    L[(x >= 28) & (x < 35.5) & (y >= 55.5) & (y < 63.5)] = 1
    Hm = L * LV
    soft = np.asarray(Image.fromarray(np.clip(Hm * 1.8, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(11)), np.float32) / 1.8
    hard = np.zeros((PH1, PW1), bool)
    for r in ((52.8, 14.8, 13.8, 20.8), (52.5, 44.9, 16, 5.6), (12, 52.5, 14.5, 22), (41.0, 39.5, 28, 5.6), (41.5, 19.6, 11.6, 16)):
        hard |= _rect1(*r)
    Hm = np.where(hard, Hm, soft)

    def stamp(mask, lvl, r):
        nonlocal Hm
        a = _feather(mask, r)
        Hm = Hm * (1 - a) + lvl * LV * a
    for name, (bx, by, bw, bh, lvl) in B.items():
        stamp(_rect1(bx - 0.5, by - 0.5, bw + 1, bh + 1.4), lvl, 0 if name in ('main', 'research') else 6)
    stamp(_rect1(38, 44.7, 14.5, 5), 4, 4)
    fx, fy, fw, fh = FIELD
    stamp(_rect1(fx - 2, fy - 1, fw + 3.2, fh + 2), 6, 0)
    for (a, b, w, h, lvl) in PARK:
        stamp(_rect1(a - 0.3, b - 0.3, w + 0.6, h + 0.6), lvl, 5)
    for pts, w in ROADS:
        best = np.full((PH1, PW1), 1e9, np.float32)
        hz = np.zeros((PH1, PW1), np.float32)
        for (x0, y0, l0), (x1, y1, l1) in zip(pts, pts[1:]):
            dx, dy = x1 - x0, y1 - y0
            n2 = dx * dx + dy * dy
            t = np.clip(((x - x0) * dx + (y - y0) * dy) / n2, 0, 1)
            dd = np.hypot(x - (x0 + t * dx), y - (y0 + t * dy))
            upd = dd < best
            best[upd] = dd[upd]
            hz[upd] = (l0 + (l1 - l0) * t)[upd] * LV
        a = np.clip(1 - (best - w / 2) / 1.6, 0, 1)
        a = a * a * (3 - 2 * a)
        Hm = Hm * (1 - a) + hz * a
    dd = np.hypot(x - RB[0], y - RB[1])
    a = np.clip(1 - (dd - RB[3]) / 1.3, 0, 1)
    Hm = Hm * (1 - a) + 3 * LV * a
    for (a, b, w, h, dr, lo, hi) in STAIRS:
        m = _rect1(a, b, w, h)
        f = {'n': (b + h - y) / h, 's': (y - b) / h, 'e': (x - a) / w, 'w': (a + w - x) / w}[dr]
        st = np.floor(np.clip(f, 0, 0.999) * 10) / 9
        Hm[m] = ((lo + (hi - lo) * st) * LV)[m]
    for (fx_, fy_, r, lo, hi) in FANS:
        dd = np.hypot(x - fx_, y - fy_)
        m = (dd < r) & (x <= fx_) & (y >= fy_)
        st = np.floor(np.clip(dd / r, 0, 0.999) * 7) / 6
        Hm[m] = ((hi - (hi - lo) * st) * LV)[m]
    return Hm


def heights():
    """실제 높이 지도(1배 복셀, 운동장 0). 단 사이는 이어 바꾼다. 7단 = 아름관 줄(우정2관은 운동장 높이)"""
    L = _levels() / LV
    lo = np.clip(np.floor(L).astype(int), 0, 6)
    fr = np.clip(L - lo, 0, 1)
    zt = np.array([ZLV[k] for k in range(8)], np.float32)
    Hm = zt[lo] * (1 - fr) + zt[np.clip(lo + 1, 0, 7)] * fr
    x, y = _mgrid1()
    Hm[(y < 15.4) & (x >= 42.5) & (x < 52.8)] = ZLV[7]          # 아름관 줄. 우정2관(X 53~)은 운동장과 같은 높이
    for (a, b, w, h, dr, lo, hi) in STAIRS_TOP:
        m = _rect1(a, b, w, h)
        f = {'n': (b + h - y) / h, 's': (y - b) / h, 'e': (x - a) / w, 'w': (a + w - x) / w}[dr]
        st = np.floor(np.clip(f, 0, 0.999) * 12) / 11
        Hm[m] = (ZLV[lo] + (ZLV[hi] - ZLV[lo]) * st)[m]
    for pts, w in Z_ROADS:
        best = np.full((PH1, PW1), 1e9, np.float32)
        hz = np.zeros((PH1, PW1), np.float32)
        for (x0, y0, z0), (x1, y1, z1) in zip(pts, pts[1:]):
            dx, dy = x1 - x0, y1 - y0
            t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
            dd = np.hypot(x - (x0 + t * dx), y - (y0 + t * dy))
            upd = dd < best
            best[upd] = dd[upd]
            hz[upd] = (z0 + (z1 - z0) * t)[upd]
        a = np.clip(1 - (best - w / 2) / 1.6, 0, 1)
        a = a * a * (3 - 2 * a)
        Hm = Hm * (1 - a) + hz * a
    for (x0, y0, x1, y1, z) in Z_ZONES:
        Hm[_rect1(x0, y0, x1 - x0, y1 - y0)] = z
    for (x0, y0, x1, y1, dr, zh, zl, stair, *fe) in Z_SLOPES:
        m = _rect1(x0, y0, x1 - x0, y1 - y0)
        f = {'s': (y - y0) / (y1 - y0), 'n': (y1 - y) / (y1 - y0), 'e': (x - x0) / (x1 - x0), 'w': (x1 - x) / (x1 - x0)}[dr]
        f = np.clip(f, 0, 1)
        if isinstance(zh, tuple):                         # 꺾인 줄: (X 또는 Y, 높이) 마디를 잇는다
            q = x if dr in 'ew' else y
            z = np.interp(q, [k[0] for k in zh], [k[1] for k in zh]).astype(np.float32)
        elif stair:                                         # 디딤 높이 약 16 cm(0.75복셀)
            n = max(2, int(round((zh - zl) / 0.75)))
            f = np.floor(np.clip(f, 0, 0.999) * n) / (n - 1)
        if not isinstance(zh, tuple):
            z = zh + (zl - zh) * f
        if fe:                                            # 비탈 네 변을 fe 칸에 걸쳐 둘레 땅에 잇는다
            d = np.minimum(np.minimum(y - y0, y1 - y), np.minimum(x - x0, x1 - x))
            w = np.clip(d / fe[0], 0, 1)
            w = w * w * (3 - 2 * w)
            z = Hm * (1 - w) + z * w
        Hm[m] = z[m]
    for (fx_, fy_, r0, r1, zi, zo, a0, a1, n) in FAN_STEPS:
        dd = np.hypot(x - fx_, y - fy_)
        ang = np.degrees(np.arctan2(y - fy_, x - fx_)) % 360
        m = (dd < r1) & (ang >= a0) & (ang <= a1)
        st = np.ceil(np.clip((dd + STEP_SINK - r0) / (r1 - r0), 0, 1) * n) / n     # 마당(r0 안) 0, 고리 k(1~n)는 k/n: 맨 바깥 고리 = 바깥 높이
        Hm[m] = (zi + (zo - zi) * st)[m]
    for (x0, y0, x1, y1, zi, zo, n) in RECT_STEPS:
        m = (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
        st = np.ceil(np.clip((y + STEP_SINK - y0) / (y1 - y0), 0, 1) * n) / n
        Hm[m] = (zi + (zo - zi) * st)[m]
    for (fx_, fy_, r, _lo, _hi) in FANS:
        dd = np.hypot(x - fx_, y - fy_)
        m = (dd < r) & (x <= fx_) & (y >= fy_)
        st = np.floor(np.clip(dd / r, 0, 0.999) * 14) / 13
        Hm[m] = (FAN_Z[0] + (FAN_Z[1] - FAN_Z[0]) * st)[m]
    Hm = _settle_roads(Hm, x, y)
    keep = _protect(x, y)
    for (x0, y0, x1, y1, z, fe) in APRONS:                # 계단 앞 길: 길 다듬기(긴 가우스)가 펴 버린 높이를 계단 맨 아래에 다시 맞춘다
        d = np.maximum(np.maximum(x0 - x, x - x1), np.maximum(y0 - y, y - y1))
        w = np.clip(1 - d / fe, 0, 1)
        w = w * w * (3 - 2 * w)
        w[keep] = 0
        Hm = Hm * (1 - w) + z * w
    return Hm


def _protect(x, y):
    """길 다듬기가 덮지 않는 곳: 계단(둥근·부채꼴·네모)"""
    m = np.zeros((PH1, PW1), bool)
    for (fx_, fy_, r0, r1, zi, zo, a0, a1, n) in FAN_STEPS:
        m |= np.hypot(x - fx_, y - fy_) < r1
    for (fx_, fy_, r, _lo, _hi) in FANS:
        m |= np.hypot(x - fx_, y - fy_) < r
    for (x0, y0, x1, y1, *_r) in RECT_STEPS:
        m |= (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
    for (a, b, w, h, *_r) in STAIRS:
        m |= _rect1(a, b, w, h)
    for (x0, y0, x1, y1, dr, zh, zl, stair, *fe) in Z_SLOPES:
        if stair:
            m |= _rect1(x0, y0, x1 - x0, y1 - y0)
    return m


def _settle_roads(Hm, x, y, step=0.125, feather=1.4):
    """길을 땅에 맞춘다: 가운데 줄을 따라 지금 땅 높이를 읽어 튀는 곳을 지우고(중앙값) 고르게 편 뒤(가우스),
    길 폭은 가로로 평평하게 그 높이로 깔고 둘레 feather 칸에 걸쳐 땅에 잇는다. 길이 단·비탈에 끊기거나 묻히지 않게 맨 마지막에 한다."""
    keep = _protect(x, y)
    dd = np.hypot(x - RB[0], y - RB[1])                  # 회전 교차로는 평평한 원: 먼저 깔고 길이 그 높이에서 출발하게 한다
    inner = dd < RB[3]
    zr = float(np.median(Hm[inner]))
    rb = np.clip(1 - (dd - RB[3]) / 1.3, 0, 1)
    rb = rb * rb * (3 - 2 * rb)
    rb[keep] = 0
    Hm = Hm * (1 - rb) + zr * rb
    base = Hm.copy()
    paths = [(DROPOFF[0], DROPOFF[1], True)] + [(pts, w, i == 0) for i, (pts, w) in enumerate(ROADS)]   # 승하차 판을 먼저 깔고 진입로가 그 위로 이어진다
    for pi, (pts, w, square) in enumerate(paths):
        P = np.array([(p[0], p[1]) for p in pts], np.float64)
        seg = np.hypot(*(P[1:] - P[:-1]).T)
        cum = np.concatenate([[0], np.cumsum(seg)])
        n = max(2, int(cum[-1] / step) + 1)
        s = np.linspace(0, cum[-1], n)
        cx, cy = np.interp(s, cum, P[:, 0]), np.interp(s, cum, P[:, 1])
        i = np.clip(np.round((cy - OFF) * T1).astype(int), 0, PH1 - 1)
        j = np.clip(np.round((cx - OFF) * T1).astype(int), 0, PW1 - 1)
        z = (Hm if pi == 1 else base)[i, j].astype(np.float64)   # 진입로는 먼저 깐 승하차 판 높이에서 이어 나간다
        k = int(round(0.8 / step))                       # 중앙값 창 ±0.8칸: 계단 턱·벽 한 줄 같은 튐을 지운다
        z = np.array([np.median(z[max(0, q - k):q + k + 1]) for q in range(n)])
        g = int(round(1.5 / step))                       # 가우스 ±1.5칸(σ 0.75칸)
        ker = np.exp(-0.5 * (np.arange(-g, g + 1) / (g / 2)) ** 2)
        zp = np.pad(z, g, mode='edge')
        z = np.convolve(zp, ker / ker.sum(), mode='valid')
        best = np.full((PH1, PW1), 1e9, np.float32)
        sz = np.zeros((PH1, PW1), np.float32)
        for q in range(len(P) - 1):
            (x0, y0), (x1, y1) = P[q], P[q + 1]
            dx, dy = x1 - x0, y1 - y0
            tr = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)
            t = np.clip(tr, 0, 1)
            dd = np.hypot(x - (x0 + t * dx), y - (y0 + t * dy))
            if square:                                   # 네모 끝: 폭 밖으로 넘은 만큼과 끝 밖으로 넘은 만큼의 거리
                perp = np.abs((x - x0) * dy - (y - y0) * dx) / seg[q]
                dd = np.hypot(np.maximum(perp - w / 2, 0), np.maximum(np.maximum(-tr, tr - 1), 0) * seg[q]) + w / 2
            upd = dd < best
            best[upd] = dd[upd]
            sz[upd] = np.interp(cum[q] + t[upd] * seg[q], s, z)
        a = np.clip(1 - (best - w / 2) / feather, 0, 1)
        a = a * a * (3 - 2 * a)
        a[keep] = 0
        Hm = Hm * (1 - a) + sz * a
    Hm[inner & ~keep] = zr
    return Hm


# ---- 땅 그림(3배) ----
GRASS = ((0x7f, 0xae, 0x54), (0x78, 0xa6, 0x4f), (0x6f, 0x9a, 0x49))


def hexc(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def px3(v):
    return int(round(_c(v) * T3))


def ground(seed=5, checker=True):
    """3배 땅 그림(RGB, 4032×3360). 게임 칸(16픽셀)마다 풀 바둑무늬(checker=False면 바둑무늬 없이 한 풀빛, 3D 화면이 결을 입힌다)"""
    rnd = random.Random(seed)
    nr = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:PH3, 0:PW3]
    chk = ((xx // 16 + yy // 16) % 2 == 0) if checker else np.ones((PH3, PW3), bool)
    a = np.where(chk[..., None], np.array(GRASS[0], np.uint8), np.array(GRASS[1], np.uint8)).astype(np.uint8)
    sp = nr.random((PH3, PW3)) < 2 / 256
    a[sp] = GRASS[2]

    def pave(x, y, w, h, cols=('#d9cfbd', '#cbbfae', '#d6c6b2', '#c4bdb2'), bw=6, bh=4):
        y0, y1 = max(px3(y), 0), min(px3(y + h), PH3)
        x0, x1 = max(px3(x), 0), min(px3(x + w), PW3)
        if y1 <= y0 or x1 <= x0:
            return
        sy, sx = yy[y0:y1, x0:x1], xx[y0:y1, x0:x1]
        bx, by = sx // bw, sy // bh
        pal = np.array([hexc(c) for c in cols], np.float32)
        col = pal[(bx * 7 + by * 13 + bx * by) % len(cols)]
        joint = (sy % bh == 0) | (sx % bw == 0)
        col[joint] *= 0.92
        a[y0:y1, x0:x1] = col.astype(np.uint8)
    pink = ('#d4a3a0', '#cc9a97', '#d9aca6', '#c9a09c')
    grey = ('#a9adb2', '#a1a5aa', '#b0b3b7', '#9c9fa5')
    beige = ('#ddd2b8', '#d4c9ae', '#e2d8bf', '#cdc2a8')
    asph = ('#74787d', '#6f7378', '#797d82', '#74787d')
    pave(38, 37.6, 3.4, 7.2, asph, 12, 12)        # 본관 서쪽 동과 학술정보관 사이 아스팔트 길(드론 74·92초)       # 본관 서쪽 동 앞(주차·차 돌리는 마당)
    pave(60.6, 45, 7.9, 1.2)
    pave(34, 37.5, 14, 2.2)
    pave(34, 22, 8.2, 6.5)
    pave(47.3, 34.5, 6, 5)
    pave(46.9, 20, 3.1, 14.6, ('#b9796a', '#b07062', '#c08272', '#a96a5c'))   # 학습관·우정1관 사이 붉은 벽돌 마당
    pave(53, 14.6, 13.3, 20.8, beige)             # 운동장 둘레
    pave(50, 9.2, 3, 6.6)
    pave(68.3, 10, 4.2, 11)
    pave(48, 36, 20, 4, grey)
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    def road(pts, w, col='#74787d', curb='#c9c6bd'):
        for width, cc in ((w * T3 + 8, curb), (w * T3, col)):
            p = [(px3(x), px3(y)) for x, y, _ in pts]
            d.line(p, fill=cc, width=int(width), joint='curve')
            for q in p:
                r = width / 2
                d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=cc)
    for i, (pts, w) in enumerate(ROADS):
        if i == WALK:
            road(pts, w, '#cfc8b8', '#b9b2a2')                                 # 보행로: 밝은 포장
        elif i != 2:                                                           # 서쪽 길은 아래 FRONT_ASPH(사용자 선)로 그린다
            road(pts, w)

    def poly(pts, fill, outline=None, width=0):
        d.polygon([(px3(x), px3(y)) for x, y in pts], fill=fill, outline=outline, width=width)
    cx_, cy_ = px3(RB[0]), px3(RB[1])
    poly(FRONT_ASPH, '#74787d')                                                # 서쪽 길·동쪽 갈래·진입로·주차장 한 판(사용자 선)
    for edge in (FRONT_L1[:7], FRONT_L2, FRONT_PARK_E):                        # 연석(동쪽 갈래 북쪽 끝은 동쪽 길로 이어져 연석 없음)
        d.line([(px3(x), px3(y)) for x, y in _wv(edge)], fill='#c9c6bd', width=4, joint='curve')
    poly(FRONT_ISLAND, '#dcd8ce', '#c9c6bd', 4)                                # 두 갈래 사이 섬(화단 북쪽은 광장 쪽 흰 포장)
    poly(FRONT_NOSE, '#74787d')                                                # 화단 밑 노란 빗금
    nose = Image.new('L', im.size, 0)
    ImageDraw.Draw(nose).polygon([(px3(x), px3(y)) for x, y in FRONT_NOSE], fill=255)
    hat = Image.new('L', im.size, 0)
    hd = ImageDraw.Draw(hat)
    x0n, x1n = px3(min(x for x, _ in FRONT_NOSE)), px3(max(x for x, _ in FRONT_NOSE))
    y0n, y1n = px3(min(y for _, y in FRONT_NOSE)), px3(max(y for _, y in FRONT_NOSE))
    for yk in range(y0n - (x1n - x0n), y1n, 24):
        hd.line([x0n, yk + (x1n - x0n) // 2, x1n, yk], fill=255, width=6)
    im.paste((0xd8, 0xb6, 0x4a), (0, 0), Image.fromarray(np.minimum(np.asarray(hat), np.asarray(nose))))
    d.line([(px3(x), px3(y)) for x, y in FRONT_NOSE] + [(px3(FRONT_NOSE[0][0]), px3(FRONT_NOSE[0][1]))], fill='#d8b64a', width=5)
    for rr, cc in ((RB[2] * T3 + 5, '#c9c6bd'), (RB[2] * T3, '#6d5a45'), (RB[2] * 0.55 * T3 + 3, '#c9c6bd'), (RB[2] * 0.55 * T3, '#5d7a3c')):
        d.ellipse([cx_ - rr, cy_ - rr, cx_ + rr, cy_ + rr], fill=cc)          # 둥근 나무 화단(가을 항공: 테두리 두 겹)

    def dashes(pts, on=0.45, off=0.45, width=3, col='#e9e7df'):               # 꺾인 줄을 따라 점선
        P = np.array(pts, float)
        seg = np.hypot(*(P[1:] - P[:-1]).T)
        cum = np.concatenate([[0], np.cumsum(seg)])
        s0 = 0.0
        while s0 < cum[-1]:
            s1 = min(s0 + on, cum[-1])
            a_ = [np.interp(s0, cum, P[:, k]) for k in (0, 1)]
            b_ = [np.interp(s1, cum, P[:, k]) for k in (0, 1)]
            d.line([px3(a_[0]), px3(a_[1]), px3(b_[0]), px3(b_[1])], fill=col, width=width)
            s0 += on + off
    dashes(_wv(FRONT_L4[1:14]), 0.5, 0.35, 3)                                  # 길·주차장 사이 흰 점선(위성 X 약 880 줄)
    dashes(_wv([(925, 712), (917, 740), (909, 762), (899, 784)]))              # 동쪽 갈래 가운데(위성 X 약 915 점선)
    dashes(_wv([(874, 806), (865, 830), (861, 855), (861, 876)]))              # 만난 뒤 진입로 가운데
    d.line([px3(62.25), px3(50.8), px3(62.25), px3(59.6)], fill='#e9e7df', width=2)   # 동쪽 주차 줄(위성: 차가 X 62.3~63.9에 선다)
    for yk in np.arange(50.8, 59.7, 0.72):
        d.line([px3(62.25), px3(yk), px3(63.9), px3(yk)], fill='#e9e7df', width=2)
    for k in range(6):                                                         # 횡단보도(위성 X 57.1~58.2, Y 60.2~61.4)
        yk = 60.25 + k * 0.22
        d.line([px3(57.15), px3(yk), px3(58.25), px3(yk)], fill='#eeece6', width=5)
    for k in range(5):                                                         # 과속 방지턱(노랑·검정 줄)
        yk = 63.65 + k * 0.18
        d.line([px3(57.55), px3(yk), px3(59.15), px3(yk)], fill='#d8b64a' if k % 2 == 0 else '#3a3c3f', width=8)
    poly(MAIN_LOT, '#74787d', '#c9c6bd', 4)                                    # 본관 앞 주차장
    for k in range(4):                                                         # 주차 칸 4개(동쪽 끝은 장애인 칸)
        xa = 40.2 + k * 0.78
        d.rectangle([px3(xa), px3(44.1), px3(xa + 0.78), px3(45.5)], fill='#3f6fb0' if k == 3 else None, outline='#e9e7df', width=3)
    for k in range(9):                                                         # 과속 방지턱(위성 X 46.4~46.85, Y 45~48)
        yk = 45.0 + k * 0.33
        d.rectangle([px3(46.4), px3(yk), px3(46.85), px3(yk + 0.16)], fill='#d8b64a')
    poly(MAIN_PLAZA, '#d9cfbd', '#b9b2a2', 3)                                  # 탑 앞 돌 광장
    # 현관 계단 앞 길(위성: 계단 맨 아래 단 바로 밖은 아스팔트, 서쪽은 건널목 X 47까지)
    poly([(686 / 16 + 4, 656 / 16 + 4), (692 / 16 + 4, 658 / 16 + 4), (703 / 16 + 4, 669 / 16 + 4), (716 / 16 + 4, 673 / 16 + 4),
          (735 / 16 + 4, 673 / 16 + 4), (740 / 16 + 4, 676 / 16 + 4), (740 / 16 + 4, 690 / 16 + 4), (686 / 16 + 4, 690 / 16 + 4)], '#74787d')
    a = np.asarray(im).copy()
    ys, ye, xs, xe = px3(43.3), px3(47.4), px3(46.8), px3(60.8)                # 광장 돌 줄눈
    sy, sx = yy[ys:ye, xs:xe], xx[ys:ye, xs:xe]
    on = (a[ys:ye, xs:xe] == np.array(hexc('#d9cfbd'), np.uint8)).all(-1)
    pp = np.array([hexc(c) for c in beige], np.float32)
    col = pp[((sx // 6) * 7 + (sy // 4) * 13 + (sx // 6) * (sy // 4)) % 4]
    col[(sy % 4 == 0) | (sx % 6 == 0)] *= 0.92
    a[ys:ye, xs:xe][on] = col.astype(np.uint8)[on]
    pave(24.7, 54.0, 1.9, 9.1, ('#cfc8b8', '#c7c0b0', '#d4cdbe', '#c3bcad'))   # 연구센터 날개와 분홍 마당 사이 포장(위성)
    pave(55.9, 53.9, 0.95, 7.5, ('#dcd8ce', '#d4d0c6', '#e1ddd3', '#cfcbc1'))  # 진입로 서쪽 흰 보도(위성 X 55.9~57.0). 북쪽(Y 53.9 위)은 서쪽 길이 휘어 들어온다(사용자 선)
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    poly([(24.7, 63.1), (36.0, 63.1), (36.0, 64.6), (24.7, 64.6)], '#74787d')   # 연구센터 주차장 북쪽 들어가는 길(위성)
    for (qx, qw) in ((55.4, 1.7), (57.4, 1.6), (59.3, 1.5)):                   # 광장 동쪽 화단 3개(위성: 짙은 초록 네모)
        d.rectangle([px3(qx), px3(44.55), px3(qx + qw), px3(46.35)], fill='#4f7a3a', outline='#b9b2a2', width=4)
    for (fx_, fy_, r, lo, hi) in FANS:            # 부채꼴 계단: 연회색 돌 + 계단 코 줄
        n = 7 * 3
        for k in range(n, 0, -1):
            rr = r * k / n * T3
            d.pieslice([px3(fx_) - rr, px3(fy_) - rr, px3(fx_) + rr, px3(fy_) + rr], 90, 180, fill='#cfcbc2' if k % 3 else '#a9a59b')
    for (fx_, fy_, r0, r1, zi, zo, a0, a1, n) in FAN_STEPS:   # 둥근 계단: 단마다 코 줄, 안쪽은 돌 마당
        for k in range(n, -1, -1):
            rr = (r0 + (r1 - r0) * k / n) * T3
            box = [px3(fx_) - rr, px3(fy_) - rr, px3(fx_) + rr, px3(fy_) + rr]
            d.pieslice(box, a0, a1, fill='#a9a59b')
            rr2 = rr - 4
            if rr2 > 0:
                d.pieslice([px3(fx_) - rr2, px3(fy_) - rr2, px3(fx_) + rr2, px3(fy_) + rr2], a0, a1, fill='#d2cdc2')
    for (x0, y0, x1, y1, zi, zo, n) in RECT_STEPS:            # 네모 계단·마당: 단마다 코 줄
        d.rectangle([px3(x0), px3(y0), px3(x1), px3(y1)], fill='#d2cdc2')
        if n > 1:
            for k in range(1, n + 1):
                ny = px3(y0 + (y1 - y0) * k / n)
                d.rectangle([px3(x0), ny - 4, px3(x1), ny], fill='#a9a59b')

    for (x, y, w, h, lvl) in PARK:
        d.rectangle([px3(x), px3(y), px3(x + w) - 1, px3(y + h) - 1], fill='#7b7f84', outline='#c9c6bd', width=3)
        for xx_ in range(px3(x) + 33, px3(x + w) - 6, 33):
            d.line([xx_, px3(y) + 4, xx_, px3(y) + 60], fill='#e9e7df', width=2)
            if h >= 4:
                d.line([xx_, px3(y + h) - 62, xx_, px3(y + h) - 6], fill='#e9e7df', width=2)
    fx, fy, fw, fh = FIELD
    # 인조잔디: 사용자 사진(2026-12-15, 4층에서 본 운동장·맑은 날 운동장)은 짙은 청록빛 초록. 3D 화면은 풀빛을 한 번 더 누르므로 그만큼 밝게 둔다
    TURF = ('#2f6448', '#356c4e') if not checker else ('#3f8f45', '#4a9c4f')   # 사용자 사진 q4(2026-12-15): 짙은 청록빛 인조잔디
    x0, y0, x1, y1 = px3(fx), px3(fy), px3(fx + fw) - 1, px3(fy + fh) - 1
    for yy_ in range(y0, y1 + 1):
        d.line([x0, yy_, x1, yy_], fill=TURF[((yy_ - y0) // 64) % 2])
    wl = '#eef3ea'
    m = 18
    d.rectangle([x0 + m, y0 + m, x1 - m, y1 - m], outline=wl, width=2)
    my, mx = (y0 + y1) // 2, (x0 + x1) // 2
    d.line([x0 + m, my, x1 - m, my], fill=wl, width=2)
    d.ellipse([mx - 45, my - 45, mx + 45, my + 45], outline=wl, width=2)
    for yy_, sg in ((y0 + m, 1), (y1 - m, -1)):
        d.rectangle([mx - 96, min(yy_, yy_ + sg * 78), mx + 96, max(yy_, yy_ + sg * 78)], outline=wl, width=2)
        d.rectangle([mx - 42, min(yy_, yy_ + sg * 27), mx + 42, max(yy_, yy_ + sg * 27)], outline=wl, width=2)
    a = np.asarray(im).copy()
    for (a_, b_, w_, h_, dr, lo, hi) in STAIRS + STAIRS_TOP:   # 계단: 디딤판 10개(높이 지도와 같은 칸), 코는 짙은 줄
        ys, ye, xs, xe = px3(b_), px3(b_ + h_), px3(a_), px3(a_ + w_)
        sy, sx = yy[ys:ye, xs:xe], xx[ys:ye, xs:xe]
        f = ((sy - ys) / (ye - ys)) if dr in 'ns' else ((sx - xs) / (xe - xs))
        k = f * (12 if hi == 7 else 10)
        nose = (k - np.floor(k)) < 0.12
        col = np.where(nose[..., None], np.array([0x9d, 0x99, 0x8f], np.uint8), np.array([0xd2, 0xcd, 0xc2], np.uint8))
        a[ys:ye, xs:xe] = col
    for (x0, y0, x1, y1, dr, zh, zl, stair, *_fe) in Z_SLOPES:
        if not stair:
            continue
        ys, ye, xs, xe = px3(y0), px3(y1), px3(x0), px3(x1)
        sy, sx = yy[ys:ye, xs:xe], xx[ys:ye, xs:xe]
        f = ((sy - ys) / (ye - ys)) if dr in 'ns' else ((sx - xs) / (xe - xs))
        k = f * max(2, int(round((zh - zl) / 0.75)))
        nose = (k - np.floor(k)) < 0.14
        col = np.where(nose[..., None], np.array([0x9d, 0x99, 0x8f], np.uint8), np.array([0xd2, 0xcd, 0xc2], np.uint8))
        a[ys:ye, xs:xe] = col
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    pal = ('#e3a3ad', '#dc9aa5', '#e8adb5', '#d6939e')
    a = np.asarray(im).copy()
    ys, ye, xs, xe = px3(55.8), px3(63), px3(26.5), px3(34.1)
    sy, sx = yy[ys:ye, xs:xe], xx[ys:ye, xs:xe]
    pp = np.array([hexc(c) for c in pal], np.float32)
    col = pp[((sx // 6) * 7 + (sy // 4) * 13 + (sx // 6) * (sy // 4)) % 4]
    col[(sy % 4 == 0) | (sx % 6 == 0)] *= 0.92
    mk = Image.new('L', (xe - xs, ye - ys), 0)      # 분홍 마당(연구센터 옆, 위성: 남서 모서리가 비스듬)
    ImageDraw.Draw(mk).polygon([(px3(x) - xs, px3(y) - ys) for x, y in ((28.3, 55.8), (34.0, 55.8), (34.0, 62.8), (26.6, 62.9), (28.3, 60.6))], fill=255)
    on = np.asarray(mk) > 0
    a[ys:ye, xs:xe][on] = col.astype(np.uint8)[on]
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    d.rectangle([px3(29.7), px3(57.3), px3(33.8), px3(59.5)], fill='#34466a', outline='#c9c6bd', width=3)   # 태양광 판(위성)
    (ax, ay), (bx_, by_) = SHED
    d.line([px3(ax), px3(ay), px3(bx_), px3(by_)], fill='#3b2a1e', width=90)
    d.line([px3(ax), px3(ay), px3(bx_), px3(by_)], fill='#3f444c', width=82)
    d.line([px3(ax), px3(ay), px3(bx_), px3(by_)], fill='#565c66', width=6)
    q0, q1, q2, q3 = POND                          # 생태연못: 돌 테두리 + 물 + 수풀
    d.ellipse([px3(q0), px3(q1), px3(q2), px3(q3)], fill='#8d8f8a', outline='#5d5f5a', width=3)
    d.ellipse([px3(q0 + 0.3), px3(q1 + 0.2), px3(q2 - 0.3), px3(q3 - 0.2)], fill='#4f8fa8')
    d.ellipse([px3(26.3), px3(50.8), px3(27.6), px3(51.6)], fill='#6fb0c4')
    for (qx, qy) in ((25.8, 51.9), (26.6, 52.3), (28.2, 51.0), (27.7, 50.5), (26.0, 50.7)):
        d.ellipse([px3(qx) - 12, px3(qy) - 9, px3(qx) + 12, px3(qy) + 9], fill='#4f8a3c')
    for (qx, qy, qr, qc) in ((51.4, 58.3, 1.75, '#d8cdb6'), (42.9, 60.2, 1.5, '#d8cdb6')):   # 정원 둥근 마당(위성: 긴 지붕 남동 끝 정자 마당, 남서쪽 마당)
        d.ellipse([px3(qx - qr), px3(qy - qr), px3(qx + qr), px3(qy + qr)], fill=qc, outline='#b9b2a2', width=3)
    d.line([px3(43.0), px3(51.56), px3(49.45), px3(57.96)], fill='#b48a72', width=44)   # 긴 지붕 남서쪽 나란한 갈색 포장 길(위성)
    d.line([px3(37.8), px3(49.0), px3(39.3), px3(51.0), px3(43.0), px3(51.56)], fill='#d8cdb6', width=24, joint='curve')   # 보행로에서 정원으로
    for (ax_, ay_, aw, ah, n_, pal_) in ((36.5, 50, 8, 11, 30, ['#b48ad6', '#f6e27a', '#f2a6c0', '#f4f0ea']),
                                        (66.2, 15, 1.6, 20, 22, ['#e0569f', '#d83a4a', '#f4f0ea'])):
        for _ in range(n_ * 4):                    # 화단: 영산홍·꽃 덤불(지름 약 1 m)
            xx_, yy_ = rnd.uniform(ax_, ax_ + aw), rnd.uniform(ay_, ay_ + ah)
            col = rnd.choice(pal_)
            r = rnd.choice([5, 6, 7, 8])
            cx, cy = px3(xx_), px3(yy_)
            d.ellipse([cx - r, cy - r * 0.8, cx + r, cy + r * 0.8], fill='#4f7a3a')
            d.ellipse([cx - r + 1, cy - r * 0.8, cx + r - 1, cy + r * 0.8 - 2], fill=col)
            d.point((cx - 2, cy - 2), fill='#ffffff')
    return im


def trees(seed=5):
    """나무 자리: (X, Y, 종류). 종류 tree·cherry·pine"""
    rnd = random.Random(seed)
    occ = np.zeros((PH1, PW1), bool)
    for (x, y, w, h, _lvl) in B.values():
        occ |= _rect1(x - 1, y - 1.5, w + 2, h + 3)
    for (a, b, w, h, _) in PARK:
        occ |= _rect1(a - .5, b - .5, w + 1, h + 1)
    for r in ((52.5, 14, 14.5, 22), (37.5, 44, 31, 6.5), (46.5, 19.5, 4, 20), (34, 21.5, 9, 18), (47, 34, 22, 6.5), (28, 55.5, 7.5, 8),
              (49.5, 9, 4, 7), (68, 9.5, 5, 12), (55.8, 46.5, 8.5, 15.5), (49.5, 56, 4, 4), (25, 50, 4, 3), (37.4, 43.5, 10.2, 5.2)):
        occ |= _rect1(*r)
    (ax, ay), (bx_, by_) = SHED

    def near_road(x, y):
        segs = [(pts, w) for pts, w in ROADS] + [([(ax, ay, 0), (bx_, by_, 0)], 2.2)]
        for pts, w in segs:
            for (x0, y0, _), (x1, y1, _) in zip(pts, pts[1:]):
                dx, dy = x1 - x0, y1 - y0
                t = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
                if math.hypot(x - x0 - t * dx, y - y0 - t * dy) < w / 2 + 1.0:
                    return True
        if 56.3 < x < 64.6 and 47 < y < 62.3:        # 진입로 승하차 판
            return True
        return RB[2] < math.hypot(x - RB[0], y - RB[1]) < RB[3] + 0.8
    out = []
    for yy in np.arange(4.3, 73.5, 1.3):
        for xx in np.arange(4.3, 87.7, 1.3):
            if occ[min(_px1(yy), PH1 - 1), min(_px1(xx), PW1 - 1)] or near_road(xx, yy):
                continue
            p = 0.0
            if xx < 32 and yy < 52:
                p = 0.75
            if xx < 12:
                p = 0.75
            if yy < 9.5 and xx < 72:
                p = 0.8
            if xx < 42 and yy < 21:
                p = 0.75
            if xx > 69 and yy > 23:
                p = 0.6
            if xx > 85.6:
                p = 0.8
            if 66.4 < xx < 69 and 23 < yy < 43:
                p = 0.35
            if 64.5 < xx < 69 and yy > 50:
                p = 0.5
            if 36 < xx < 56 and 50 < yy < 64.5:
                p = 0.16
            if rnd.random() < p:
                out.append((xx + rnd.uniform(-.3, .3), yy + rnd.uniform(-.3, .3), 'tree'))
    def road_x(y_):                                 # 진입로 가운데 X(교문 → 회전 교차로 점들 사이를 잇는다)
        pts = ROADS[0][0]
        for (x0, y0, _), (x1, y1, _) in zip(pts, pts[1:]):
            if min(y0, y1) <= y_ <= max(y0, y1):
                return x0 + (x1 - x0) * (y_ - y0) / (y1 - y0)
        return pts[-1][0]
    for i in range(9):                              # 진입로 벚나무 줄: 승하차 구간은 서쪽 보도 밖(X 55.3), 그 남쪽은 길 가장자리 밖 한 칸
        y_ = 52 + i * 2.6
        out.append(((55.3 if y_ < 61 else road_x(y_) - ROADS[0][1] / 2 - 0.9), y_, 'cherry'))
        if y_ + 1 < 61:
            out.append((64.7, y_ + 1, 'cherry'))
    for x_, y_ in ((45, 51.5), (47.5, 50.8), (52, 51.5), (54, 53.5), (53, 56), (55, 59), (41, 55), (46, 58.5), (48, 62), (RB[0], RB[1]),
                   (66, 44), (68, 30), (50.5, 37.5), (55.5, 37.2)):
        out.append((x_, y_, 'pine'))
    return out


# 건물 자리: 이름 → (모델 x=0의 X, 모델 y=0의 Y 또는 ('front', 앞 끝 Y)). 위성 겹침(campus_match)으로 맞춘 자리
PLACE = {
    'main': (39.5 + 13 / 16, 44.7 - 7.25),   # 배치도: 드론으로 옮긴 1.5칸 중 11복셀은 너무 옮긴 것
    'dorm2': (53, 14.2 - 4), 'research': (13, 72 - 18),
    'study': (42.2 - 4 / 16, ('front', 20 + 14.5 + 4 / 16 + 1)), 'dining': (35 - 8 / 16, ('front', 28.5 + 9 + 4 / 16)),
    'council': (37 - 4 / 16, ('front', 24.7 + 2.8 + 4 / 16)), 'dorm1': (49.9 - 38 / 16, ('front', 15.8 + 9.2 + 4 / 16)),
    'areum': (43 - 4 / 16, ('front', 12.5 + 6.75 + 4 / 16)), 'changjo': (72.5 - 4 / 16, ('front', 7.5 + 12.25 + 4 / 16)),
    'greenclub': (79.8 - 2 / 16, ('front', 8.3 + 14.4 + 2 / 16)), 'library': (32 - 4 / 16, ('front', 41.5 + 8.2 + 4 / 16)),
    'gate': (55.6, ('front', 73.6)), 'pavilion': (50.25, ('front', 59.3)), 'lion-w': (55.0, ('front', 57)),
    'lion-e': (64.0, ('front', 57)), 'moongate': (50.5, ('front', 54.6)),   # 해태상: 2026-12-15 진입로 승하차 구간이 X 57~63.9 한 판이라 그 양옆으로(자리는 추정, 위성에 안 보임)
    'astair': (47.05, ('front', 19.3 + 46 / 16)),   # 아름관 앞 바깥 계단(드론 29·33초, 유리 계단실 앞 → 학습관 마당)
    'podium': (57.4, 35.0), 'field': (55, 15.5),     # 구령대·구름다리(네이버 위성), 운동장 골대·북쪽 공 막이 벽
}
