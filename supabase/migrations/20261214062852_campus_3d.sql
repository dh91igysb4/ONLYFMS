-- campus_3d: 학교 캠퍼스 3D(campus-3d) 둘러보기 등록. 점수 없음(늘 0), 골드 없음.
--
--   * game_modes: 자유 플레이만 켬. src/games/campus-3d/manifest.ts의 modes와 같아야 한다.
--   * 숨김으로 등록한다(hidden_games 행). 관리자만 본다.

insert into game_modes (game_id, daily, contest, free) values ('campus-3d', false, false, true);
insert into hidden_games (game_id) values ('campus-3d');
