# 경기과학고 캠퍼스 웹 모델

공개 둘러보기와 게임 내 캠퍼스 뷰어가 같은 자산을 읽는다. 골키퍼는 별도 골대와 운동장을 사용한다. 상세 모델이 없어도 기본 지면이 남도록 GLB 검증 후에만 지면을 비운다. 지면 높이의 기준은 기존 격자다. 새 구조물의 보행 판정도 같은 모델에 저장한다.

## 현장 사진 반영판

- 사진 002~010의 교문, 미래과학교육원, 일방통행 진입로, 창조관, 그린클럽을 `site_approach.py`, `site_east.py`, `site_east_detail.py`에서 만든다. 정차 차량은 `site_vehicles.py`의 공용 모델을 쓴다.
- 사진 011~017의 우정2관과 구름다리는 `site_north.py`, 운동장과 4레인 트랙은 `site_field.py`가 담당한다. 트랙은 우정1관의 화단 연석을 남기고 배수구 덮개 위를 지난다.
- 사진 018~029의 학습관, 아름관, 식당, 학술정보관은 `site_west.py`, 본관 서편 유리창과 보행로, 연못은 `site_approach.py`에서 조정한다. 건물 배치는 사진 022와 기존 지형을 따랐다. 사진에 가려진 후면, 도로 폭, 경사와 수목 위치는 추정치다.
- 사진 021의 본관 북쪽 유리벽과 벽돌 개구부는 `site_main_rear.py`, 마당과 학습관 처마는 `site_landing.py`에서 만든다. 식당 2층 바닥은 학습관 1층에 맞춰 높이 −5로 잡았다. `lowerDiningShell`과 `siteDetails`가 기존 모델과 부속물을 함께 낮춘다. `fitStudyLanding`은 게임과 Blender의 보행로 높이를 맞춘다. 상세 모델이 없으면 이 변경을 건너뛴다.
- 사진 021의 추정 시점을 재현할 때는 Three.js의 격자 좌표 순서(동쪽, 높이, 남쪽)를 쓴다. 카메라 위치는 (635, 2.45, 518.6), 목표는 (535, 7.95, 533.1)이다. 둘 다 0.21875를 곱해 미터로 바꾼다. 화면비는 4∶3, 수직 화각은 약 77.39°다. 왼쪽 본관과 식당 사이로 빨간 벽의 학술정보관이 보여야 한다.
- 지면을 자르기 전에 `siteDetail.ts`가 `campusSurface = 3`, 필수 메시와 `walkingBoxes`를 확인한다. 상자 하나는 동쪽 최소·최대, 남쪽 최소·최대, 높이 최소·최대 순서로 적은 격자 좌표 여섯 개다. 학습관은 기존 벽체와 충돌면을 함께 교체하고 지붕과 현관 부속은 남긴다. 다른 건물은 기본 충돌면에 새 구조물의 상자를 더한다. 구버전 또는 불완전한 파일을 받으면 기본 모델과 보행 데이터를 유지한다.
- `site.glb.gz`만 갱신할 때는 아래 순서에서 `site_web.py`까지 실행하고 맨 아래 테스트를 돌린다. 정면과 양 측면, 위에서 본 배치, 사선 전경, 눈높이에서 재질을 입힌 모델과 단색 모델을 대조한다. 특히 트랙 번호, 학습관 통로, 학술정보관 계단참과 본관 캐노피의 가림을 확인한다.

## 웹 자산 재생성

저장소 루트에서 실행한다. Blender 5.3, Node, Python 3, NumPy, Pillow, macOS 한글 서체를 사용한다. 원본 사진은 필요하지 않다.

```sh
set -e
work=$(mktemp -d)
art=scripts/rotate-art
dest=public/campus3d
blender=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p "$work/dorm"
python3 "$art/woojung_assets.py" "$work/materials"
python3 "$art/site_assets.py" "$work/materials"
node "$art/site-bake.mjs" "$work"
"$blender" -b --factory-startup -t 7 --python-exit-code 1 -P "$art/site_web.py" -- "$work"

"$blender" -b --factory-startup -t 7 --python-exit-code 1 -P "$art/main-hall.py" -- "$work/main" - --export-only
gzip -cn9 "$work/main/main-facade.glb" > "$dest/main-facade.glb.gz"
cp "$work/main/main-brick.jpg" "$dest/main-brick.jpg"
cp "$work/main/cedar.jpg" "$dest/main-cedar.jpg"

CAMPUS_ORIGIN=dorm1 node "$art/main-shell.mjs" "$work/materials/base.json" dorm2 astair study areum field
"$blender" -b --factory-startup -t 7 --python-exit-code 1 -P "$art/woojung.py" -- "$work/materials" "$work/dorm" final hall
gzip -cn9 "$dest/dorm1.glb" > "$dest/dorm1.glb.gz"
mv "$dest/dorm1.glb" "$work/dorm/dorm1.glb"
npm test -- src/games/campus-3d src/games/goalkeeper
```

지형 높이 또는 계단이 변경되면 지형 모델을 다시 생성한다. 본관을 다시 내보낼 때는 출입문 네 곳을 가로막는 창이 없는지 mainHall.test.ts로 확인한다. 이 검사는 Blender가 각 상자의 삼각형 12개를 연속으로 내보내는 현재 구조를 기준으로 한다.

## 사진별 카메라와 검토용 뷰어

`campus-photos.json`에 002부터 029까지 28개 시점을 기록했다. `eye`와 `target`은 동쪽, 높이, 남쪽 순서의 격자 좌표다. `verticalFov`와 `roll`은 도 단위이며 후자는 카메라의 로컬 +Z 회전이다. 005, 016, 027은 세로 3∶4, 나머지는 가로 4∶3이다. 사진에서 추정한 시점이며 004, 024, 029는 지형상 가리는 부분을 줄이기 위해 눈높이를 높였다. 022, 023은 같은 안내판을 촬영한 사진이어서 두 조감도로 비교했다.

정문과 교육원 계단의 상대 위치를 002, 003에서 추정했다. `site_street.py`에 연수관, 정문 앞 차도와 교차로를 추가했다. 상세 모델이 로드될 때 기존 정문과 그 충돌면을 함께 교체한다. 겨울 수목은 `site_season.py`, 학습관 마당과 통로는 `site_west_yard.py`에서 보완한다.

저장소 루트에서 다음 명령으로 사진이 포함되지 않은 오프라인 3D 뷰어를 만든다. URL 끝에 `#p016`처럼 번호를 붙이면 해당 시점으로 열린다.

```sh
node scripts/rotate-art/campus-review/make.cjs public/campus3d /tmp/campus.html
```

현장 사진 비교용 이미지는 별도 로컬 파일로 관리한다. 021은 최초 보정 전 모델과 대조했고 나머지 27장은 021 보정을 마친 시점의 모델과 대조했다. 실시간 렌더링과 Blender는 같은 카메라 좌표를 쓰지만 조명, 수목과 반사 표현에는 차이가 있다.
