# 게임 개발 스킬 (`.claude/skills/`)

이 폴더의 스킬은 Claude Code가 이 저장소에서 작업할 때(로컬·클라우드 세션 모두) 자동으로 읽는다.

## 출처
- [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) 커밋 `38c4a02`(2026-12-07)에서 `web-engines` 6개와 `disciplines` 15개를 그대로 복사했다. Codex용 `agents/openai.yaml`만 뺐다.
- 라이선스: Apache License 2.0 (`LICENSE-awesome-gamedev-agent-skills`, `NOTICE-awesome-gamedev-agent-skills`).
- 엔진(Godot·Unity·Unreal·Roblox 등)·장르·출시 스킬과 라우터는 넣지 않았다. 스킬 안에서 이름이 나오는 다른 스킬(`godot-tilemap` 등)은 이 폴더에 없다.

## 이 저장소에서 쓸 때
- 스킬은 엔진 공통 원칙이다. 이 저장소 규칙(`CLAUDE.md`, 설계 문서)과 다르면 저장소 규칙이 먼저다. 예: 세이브는 서버 `world_saves`가 쥐고 `logic.version`·`migrate`로 옮긴다(`save-systems`보다 우선), 색은 `theme.css`·팔레트 토큰.
- 스킬 안 예시 명령(`godot --headless`, `npx @gltf-transform/cli` 등)은 이 저장소에서 바로 돌리지 않는다.

## 갱신
원본 저장소에서 같은 폴더를 다시 복사하고 이 파일의 커밋 번호를 고친다.
