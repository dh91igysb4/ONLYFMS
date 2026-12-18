# 경기과학고 캠퍼스 웹 모델

공개 둘러보기와 게임 내 캠퍼스 뷰어가 같은 자산을 읽는다. 골키퍼는 별도 골대와 운동장을 사용한다. 상세 모델이 없어도 기본 지면이 남도록 GLB 검증 후에만 지면을 비운다. 보행과 충돌은 기존 격자, 계단, 건물 외곽을 사용한다.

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
