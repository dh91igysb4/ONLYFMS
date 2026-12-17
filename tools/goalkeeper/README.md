# Goalkeeper 장갑과 소매

게임은 저장소에 포함된 `src/games/goalkeeper/keeper.glb`를 읽는다. 모델을 편집할 때만 Angelo가 필요하다. 아래 명령은 Angelo 2.5.0에서 확인했으며 저장소 루트에서 실행한다. `ANGELO_BIN`은 설치한 실행 파일 경로로 지정한다.

## 원본 생성

장갑과 소매를 새로 만들고 편집용 원본과 게임용 GLB를 함께 저장한다. 이미 편집한 원본이 있으면 아래의 다시 내보내기 명령을 사용한다.

```sh
export ANGELO_BIN="/Applications/Angelo.app/Contents/MacOS/Angelo"
MODEL="$HOME/goalkeeper.blend"
test ! -e "$MODEL" && "$ANGELO_BIN" --background --factory-startup --disable-autoexec \
  --python-exit-code 1 --python tools/goalkeeper/export.py -- "$MODEL"
```

## 편집 후 다시 내보내기

Angelo에서 원본을 편집하고 저장한 뒤 다음 명령을 실행한다. 편집된 원본은 그대로 두고 게임 파일만 교체한다.

```sh
"$ANGELO_BIN" --background --factory-startup --disable-autoexec "$MODEL" \
  --python-exit-code 1 --python tools/goalkeeper/export.py
node_modules/.bin/vitest run src/games/goalkeeper/gear.test.ts src/games/goalkeeper/stadium.test.ts
```

- 오른팔 하나를 제작하면 게임에서 반대편을 대칭으로 배치한다. 단위는 미터다. `Sleeve`의 원점은 팔꿈치이며 `Glove`의 원점은 손바닥 중심이다. 두 원점의 간격은 0.365m다.
- 장갑의 `Grip` 셰이프 키는 공을 잡을 때 손가락을 굽힌다. 두 메시의 이름과 원점, 셰이프 키 이름을 유지한다.
- 소재별로 정점을 분리한다. 내보낼 때 소재의 기본 색과 접촉 음영은 정점 색으로, 거칠기는 UV의 U 값으로 저장된다.

## 경기용 전신 모델

3인칭 경기, 리플레이와 시작 화면은 `src/games/goalkeeper/athlete.glb`를 사용한다. 이 모델은 Blender에서 내보낸 LOD1이며 미터 단위, Y축 위, 뼈 58개로 구성된다. 몸, 얼굴, 머리카락, 유니폼, 축구화, 장갑이 같은 골격을 사용한다. 1인칭 장갑과 소매는 기존 `keeper.glb`를 사용한다. 전신 파일을 읽지 못하면 기존 절차적 선수로 계속 플레이할 수 있다.

- `anatomy.ts`가 경기 입력과 공의 예상 위치로 관절 위치를 계산한다. `handling.ts`는 손목 방향과 장갑 굽힘을 구하고, 공을 잡은 뒤에는 두 장갑의 간격과 기울기로 공 중심을 결정한다.
- `match.ts`는 60Hz로 경기를 진행하고 공을 240Hz로 계산한다. 실시간 화면과 다시보기는 `keeperFrame`을 통해 같은 접촉 순간을 사용한다. 골키퍼의 행동과 판정을 바꾸면 서버 재생과 게임 로직 버전도 함께 확인한다.
- `fieldRig.ts`가 매 프레임 계산된 자세를 골격에 적용한다. 모델을 교체할 때는 뼈 이름과 기준 자세, `Gloves_LOD`로 시작하는 장갑 그룹, 손 뼈 가중치를 유지한다. 장갑의 손가락 방향은 손목과 중지 끝으로, 손바닥 방향은 엄지 위치로 정한다. 좌우 손의 굽힘은 로딩 시 장갑에 생성하는 모프 타깃으로 표현한다.
- 동작은 실제 슛에 따라 달라진다. 선수 모션 캡처나 미리 녹화한 클립을 재생하지 않는다. 손목 가동 범위와 접촉 허용 거리, 마찰 및 반발 계수는 게임용 근삿값이다.

인체와 골격의 기반은 MakeHuman Community의 [MPFB2 인체 데이터](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data)다. [데이터 라이선스](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/LICENSE.md)를 참조한다. 동작 설계에는 [다이빙 발구름 연구](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2020.00013/full)와 FIFA의 [로우](https://www.fifatrainingcentre.com/en/environment/fifa-goalkeeper-training/goalkeeping-fundamentals/learning-to-dive-low.php), [미들](https://www.fifatrainingcentre.com/en/environment/fifa-goalkeeper-training/goalkeeping-fundamentals/learning-to-dive-at-mid-height.php), [하이 다이빙 훈련 자료](https://www.fifatrainingcentre.com/en/environment/fifa-goalkeeper-training/goalkeeping-fundamentals/learning-to-dive-high.php)를 참고했다.

## 마우스 1인칭과 선방

- 마우스로 몸과 시선을 돌린다. WASD나 방향키는 골키퍼의 현재 정면을 기준으로 움직인다. Space를 누른 순간의 방향으로 다이빙하며 공중에서 시선을 돌려도 궤적은 유지된다. R로 공을 잠시 볼 수 있다.
- 마우스와 키보드를 함께 쓸 때 통합 다이빙은 Space, 슬라이딩 태클은 E다. 높이 선택 모드에서는 Space가 낮은 공, Shift + Space가 높은 공이다. 세부 모드에서는 보조 키를 누른 채 Space로 동작을 실행한다. 보조 키를 생략하면 미들이다.
- 정면 땅볼에는 상체를 숙이고, 한 걸음 안쪽 슛은 옆으로 디딘 뒤 몸 앞에서 잡는다. 먼 슛은 팔을 뻗는 시점 전후로 발구름의 세기를 조절한다. 장갑으로 쳐낼 때는 공의 높이와 골대까지의 거리에 따라 가까운 포스트 바깥이나 크로스바 위로 쳐낸다. 공의 속력은 접촉 전보다 줄어들고 중력과 항력은 계속 작용한다. 몸에 맞고 나온 공은 상대 선수가 다시 찰 수 있다.
- 경기 로직 13의 입력 묶음은 반복 횟수, 두 이동 축, 동작, 좌우 방향, 이동 상태, 몸의 수평 각도 순서다. 각도는 밀리라디안 단위 정수로 기록한다. `clearance.test.ts`에서 좌우로 회전한 캐칭과 양쪽 288개 슛의 결과를 검사한다.
- 공에 닿은 공격은 리플레이에서 접촉 순간 버튼을 누르면 처음 닿은 위치에서 멈춘다. 60Hz 화면 사이의 접촉은 경기와 같은 240Hz 판정 시점을 사용한다.

## 확인 방법

`node_modules/.bin/vitest run src/games/goalkeeper`로 골격과 장갑 방향, 접촉, 캐칭과 쳐내기, 카메라 전환과 서버 재생을 검사한다. 게임에서 통합 다이빙을 선택하고 WASD와 Space로 방향을 바꿔 가며 선방한다. 1인칭과 3인칭을 전환하고 리플레이에서 낮은 공은 위 손으로 덮는지, 먼 상단 슛은 한 손으로 쳐내는지 확인한다.
