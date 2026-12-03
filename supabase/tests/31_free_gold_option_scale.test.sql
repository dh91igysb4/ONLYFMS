-- 자유 플레이 옵션 배율 (2026-12-03): 옵션을 기본값이 아닌 값으로 고른 판은 판당 금액(playCap 뒤)에 gold_scale_pct%, 진행 배율은 그 뒤
begin;
select plan(7);

\set u1 '00000000-0000-0000-0000-0000000000d1'
insert into auth.users (id, email) values (:'u1', 'os1@example.com');
update public.profiles set status = 'approved' where id = :'u1';

insert into public.game_modes (game_id, daily, contest, free) values ('g-os', false, false, true);
update public.game_modes set gold_per_point = 10, gold_play_cap = 50, min_play_sec = 0 where game_id = 'g-os';
update public.game_modes set gold_scale_option = 'league', gold_scale_default = 'all', gold_scale_pct = 40 where game_id = 'g-os';

select is((select gold_scale_pct from public.game_modes where game_id = 'who-are-ya'), 40, '후알야: 리그 배율 40%');
select is((select gold_scale_option || '/' || gold_scale_default from public.game_modes where game_id = 'who-are-ya'), 'league/all', '후알야: league 옵션, 기본 all');

-- 기본값(all) → 그대로 30
insert into public.free_plays (client_id, user_id, game_id, options, logic_version, solved, score, action_count, played_at)
values ('44444444-0000-0000-0000-000000000001', :'u1', 'g-os', '{"league":"all"}', 1, true, 3, 1, now());
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000001'), 30::bigint, '기본값이면 배율 없음');

-- 키가 없으면 기본값으로 본다
insert into public.free_plays (client_id, user_id, game_id, options, logic_version, solved, score, action_count, played_at)
values ('44444444-0000-0000-0000-000000000002', :'u1', 'g-os', '{"tier":"hard"}', 1, true, 3, 1, now() + interval '10 seconds');
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000002'), 30::bigint, '옵션 키가 없으면 기본값');

-- 다른 리그 → 30 × 40% = 12
insert into public.free_plays (client_id, user_id, game_id, options, logic_version, solved, score, action_count, played_at)
values ('44444444-0000-0000-0000-000000000003', :'u1', 'g-os', '{"league":"laliga"}', 1, true, 3, 1, now() + interval '20 seconds');
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000003'), 12::bigint, '리그를 고르면 40%');

-- playCap 뒤에 곱한다: 9점 → min(90, 50) = 50 → 20
insert into public.free_plays (client_id, user_id, game_id, options, logic_version, solved, score, action_count, played_at)
values ('44444444-0000-0000-0000-000000000004', :'u1', 'g-os', '{"league":"laliga"}', 1, true, 9, 1, now() + interval '30 seconds');
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000004'), 20::bigint, 'playCap 뒤에 40%');

-- 배율 없는 게임은 옵션과 무관
update public.game_modes set gold_scale_option = null, gold_scale_default = null, gold_scale_pct = 100 where game_id = 'g-os';
insert into public.free_plays (client_id, user_id, game_id, options, logic_version, solved, score, action_count, played_at)
values ('44444444-0000-0000-0000-000000000005', :'u1', 'g-os', '{"league":"laliga"}', 1, true, 3, 1, now() + interval '40 seconds');
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000005'), 30::bigint, '배율을 지우면 그대로');

select * from finish();
rollback;
