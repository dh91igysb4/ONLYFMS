-- 나무 베기(tree-chop) 공개 + 자유 플레이 골드 0.75배(2026-12-14 사용자 결정, src/games/tree-chop/manifest.ts gold와 같아야 한다)
delete from hidden_games where game_id = 'tree-chop';
update public.game_modes set gold_per_point = 0.3848, gold_play_cap = 600, min_play_sec = 3 where game_id = 'tree-chop';
