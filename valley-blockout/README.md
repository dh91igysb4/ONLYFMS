# 펨타듀 밸리 3D

게임은 프로젝트 루트에서 `npm run dev`로 실행하고 `/world/fishing`에서 연다. 게임 규칙과 저장은 `src/games/fishing`을 공유한다. 저장 v55에는 얼굴 설정과 계절 도감이 함께 들어간다. 클라이언트와 world 함수를 함께 배포해야 얼굴 설정 저장까지 사용할 수 있다.

![신규 희귀 어종 6종](audit/previews/season.png)

[계절 도감 모바일 예시](audit/previews/year-mobile.png)

## 로컬 검증

Node 22.18 이상에서 프로젝트 의존성을 설치하고 루트에서 실행한다.

```sh
npm run typecheck
npm run build
npm test -- src/games/fishing
node --test valley-blockout/*.test.mjs valley-blockout/audit/*.test.mjs
node valley-blockout/audit/build-hud.mjs
node valley-blockout/audit/build-fishing.mjs
node valley-blockout/audit/build-items.mjs
```

생성된 `valley-blockout/proof/remaster/season.html`에서 새 어종 6종의 방향과 단색 조형을 비교한다. 물고기를 선택하면 `fishing.html`에서 회전하고 확대할 수 있다. `year.html`은 예시 기록으로 계절별 보상을 보여 준다. `hud.html`은 계정 저장 없이 조작을 확인하는 체험판이다.

[검토 기록](audit/README.md)의 과거 비교 스크린샷과 대용량 원본 모델, 생성된 HTML은 로컬 산출물로 관리한다. 게임이 사용하는 썸네일 시트는 `audit`에 포함돼 있다.
