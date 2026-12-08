-- fem_trap: 펨트랩(fem-trap, 가칭) 멀티 게임 등록
--   설계 docs/superpowers/specs/2026-12-09-trap-party-design.md
--   * game_modes: 솔로 모드는 모두 끔 (src/games/fem-trap/manifest.ts modes와 같다).
--   * hidden_games: 처음에는 숨김. 관리자 확인 뒤 새 마이그레이션으로 hidden_games 행을 지워 공개한다.
--   src/games/registry.test.ts가 이 시드와 등록부가 같은지 검사한다.

insert into game_modes (game_id, daily, contest, free) values ('fem-trap', false, false, false);
insert into hidden_games (game_id) values ('fem-trap');
