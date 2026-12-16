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
