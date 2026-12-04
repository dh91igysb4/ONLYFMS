-- 자유 플레이 지급·my_wallet (밸리 경제 개편 Task 3, 설계 2026-12-03-valley-economy-design.md §4.3·§7·§8.1)
-- R(0) = 8,180, 투자 1,500이면 R = 14,780(곡선 둘째 점). 배율은 R(I)/R(0), 판당 금액은 내림.
begin;
select plan(37);

\set v1 '00000000-0000-0000-0000-0000000000c1'
\set v2 '00000000-0000-0000-0000-0000000000c2'
\set v3 '00000000-0000-0000-0000-0000000000c3'
\set v4 '00000000-0000-0000-0000-0000000000c4'
\set v5 '00000000-0000-0000-0000-0000000000c5'
\set v6 '00000000-0000-0000-0000-0000000000c6'
\set V2 '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}'
\set V5 '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}'

insert into auth.users (id, email) values
  (:'v1', 'vf1@example.com'), (:'v2', 'vf2@example.com'), (:'v3', 'vf3@example.com'),
  (:'v4', 'vf4@example.com'), (:'v5', 'vf5@example.com'), (:'v6', 'vf6@example.com');
update public.profiles set status = 'approved', handle = 'vfone' where id = :'v1';
update public.profiles set status = 'approved', handle = 'vftwo' where id = :'v2';
update public.profiles set status = 'approved' where id in (:'v3', :'v4');
update public.profiles set status = 'approved', handle = 'vffive' where id = :'v5';
update public.profiles set handle = 'vfpend' where id = :'v6';

insert into public.game_modes (game_id, daily, contest, free) values ('g-vf', false, false, true), ('g-vs', false, false, true);
update public.game_modes set gold_per_point = 10, gold_play_cap = 50, gold_daily_cap = 120 where game_id in ('g-vf', 'g-vs');
update public.game_modes set min_play_sec = 30 where game_id = 'g-vs';

-- ---------------------------------------------------------------- 스키마·함수
select has_column('public', 'game_modes', 'min_play_sec', 'game_modes.min_play_sec');
select is((select column_default from information_schema.columns
            where table_schema = 'public' and table_name = 'game_modes' and column_name = 'min_play_sec'), '0', 'min_play_sec 기본 0');
select is((select min_play_sec from public.game_modes where game_id = 'g-vf'), 0, 'g-vf min_play_sec 0');
select ok(not has_function_privilege('anon', 'public.user_econ_rate(text)', 'execute'), 'user_econ_rate: anon 실행 불가');
select ok(has_function_privilege('authenticated', 'public.user_econ_rate(text)', 'execute'), 'user_econ_rate: authenticated 실행 가능');
select is(pg_get_function_result('public.user_econ_rate(text)'::regprocedure), 'numeric', 'user_econ_rate: numeric');

-- ---------------------------------------------------------------- 하루 첫 판은 지급 (직전 판 없음), 투자 0은 배율 1
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('33333333-0000-0000-0000-000000000001', :'v1', 'g-vs', 1, false, 3, 1);
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000001'), 30::bigint,
  '첫 판은 min_play_sec 30 게임이어도 지급 (직전 판 없음, 배율 1)');

-- ---------------------------------------------------------------- 최소 한 판 시간: 게임 무관 직전 판과의 간격
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000011', :'v3', 'g-vf', 1, false, 3, 1, now() - interval '10 seconds');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000012', :'v3', 'g-vs', 1, false, 3, 1, now());
select is((select count(*)::int from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000012'), 0,
  '다른 게임 판 10초 뒤(< 30초)에 들어온 판은 장부 행 없음');
select is((select count(*)::int from public.free_plays where client_id = '33333333-0000-0000-0000-000000000012'), 1,
  '그래도 free_plays 행은 남음');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000011'), 30::bigint, 'v3: 첫 판(g-vf)은 지급');
-- 직전 판(방금 막힌 판 포함)과 40초 뒤면 지급
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000013', :'v3', 'g-vs', 1, false, 3, 1, now() + interval '40 seconds');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000013'), 30::bigint,
  '직전 판과 40초 간격이면 지급');
-- 정확히 30초는 지급 (< 만 막는다)
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000014', :'v3', 'g-vs', 1, false, 3, 1, now() + interval '70 seconds');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000014'), 30::bigint,
  '정확히 30초 간격은 지급');
-- min_play_sec 0 게임은 간격 검사 없음
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000015', :'v3', 'g-vf', 1, false, 3, 1, now() + interval '71 seconds');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000015'), 30::bigint,
  'min_play_sec 0 게임은 1초 간격도 지급');

-- 더 늦은 시각으로 찍힌 다른 판이 있어도 막는다 (동시 요청: 잠금 순서와 played_at 순서가 다를 수 있음)
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000016', :'v3', 'g-vf', 1, false, 3, 1, now() + interval '200 seconds');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000017', :'v3', 'g-vs', 1, false, 3, 1, now() + interval '190 seconds');
select is((select count(*)::int from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000017'), 0,
  '10초 뒤에 찍힌 다른 판이 이미 있으면 (< 30초) 지급 없음');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count, played_at)
values ('33333333-0000-0000-0000-000000000018', :'v3', 'g-vs', 1, false, 3, 1, now() + interval '100 seconds');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000018'), null::bigint,
  '100초 시점 판: 190·200초 판이 90초 이상 뒤라도 70·71초 판과 29초 간격이면 지급 없음');

-- ---------------------------------------------------------------- 진행 배율 (투자 1,500 → 14780 / 8180)
insert into public.game_records (user_id, game_id, key, value) values
  (:'v2', 'vf-farm', 'econ_invest', 1500), (:'v2', 'va-hid-x', 'econ_invest', 0);
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count) values
  ('33333333-0000-0000-0000-000000000021', :'v2', 'g-vf', 1, false, 3, 1),
  ('33333333-0000-0000-0000-000000000022', :'v2', 'g-vf', 1, false, 9, 1);
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000021'), 54::bigint,
  '투자 1,500: floor(30 × 14780 / 8180) = 54');
select is((select delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000022'), 90::bigint,
  '투자 1,500: 판당 상한 50 먼저 → floor(50 × 14780 / 8180) = 90');
select is((select raw_delta from public.gold_ledger where ref = '33333333-0000-0000-0000-000000000022'), null::bigint,
  '한도 안이면 raw_delta 없음');

-- ---------------------------------------------------------------- 한도를 넘은 판은 0
insert into public.wallets (user_id, allowance, allowance_at) values (:'v4', 100, now());
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count) values
  ('33333333-0000-0000-0000-000000000041', :'v4', 'g-vf', 1, false, 9, 1),
  ('33333333-0000-0000-0000-000000000042', :'v4', 'g-vf', 1, false, 9, 1),
  ('33333333-0000-0000-0000-000000000043', :'v4', 'g-vf', 1, false, 9, 1);
select is((select array_agg(delta order by id)::text from public.gold_ledger where user_id = :'v4'), '{50,50}',
  '한도 100: 50 + 50, 그다음 판은 장부 행 없음');
select is((select count(*)::int from public.free_plays where user_id = :'v4'), 3, '한도를 넘어도 기록은 3행');

-- ---------------------------------------------------------------- 지급 없는 게임 (기존 단언 유지)
insert into public.hidden_games (game_id) values ('g-vh');
insert into public.game_modes (game_id, daily, contest, free) values ('g-vh', false, false, true), ('g-vn', false, false, false);
update public.game_modes set gold_per_point = 10, gold_play_cap = 50, gold_daily_cap = 120 where game_id in ('g-vh', 'g-vn');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count) values
  (gen_random_uuid(), :'v6', 'g-vh', 1, false, 9, 1), (gen_random_uuid(), :'v6', 'g-vn', 1, false, 9, 1);
select is((select count(*)::int from public.gold_ledger where user_id = :'v6'), 0, '숨김 게임·free = false는 지급 없음');

-- ---------------------------------------------------------------- my_wallet 새 키
set local role authenticated;
set local request.jwt.claims = :'V2';
create temp table w2 on commit drop as select public.my_wallet() as j;
set local request.jwt.claims = :'V5';
create temp table w5 on commit drop as select public.my_wallet() as j;
reset role;
select is((select j ->> 'econ_invest' from w2), '1500', 'my_wallet.econ_invest');
select is((select j ->> 'daily_charge' from w2), '44340', 'my_wallet.daily_charge = C');
select is((select j ->> 'allowance_max' from w2), '133020', 'my_wallet.allowance_max = 3C');
select is((select (j -> 'econ_rate')::numeric from w2), 1.81::numeric, 'my_wallet.econ_rate = round(14780 / 8180, 2)');
select is((select (j ->> 'allowance')::bigint from w2), public._allowance_now(:'v2', now()), 'my_wallet.allowance = _allowance_now');
select is((select (j ->> 'last_free_at')::timestamptz from w2),
  (select max(played_at) from public.free_plays where user_id = :'v2'), 'my_wallet.last_free_at = 최근 판 시각');
select is((select (j ->> 'free_bonus_pct')::int from w2), 0, 'my_wallet.free_bonus_pct = 0 유지');
select ok((select j ? 'prizes' and j ? 'today' and j ? 'earned_today' and j ? 'balance' from w2), 'my_wallet: 기존 키 유지');
select is((select j -> 'last_free_at' from w5), 'null'::jsonb, '판이 없으면 last_free_at null');
select is((select j ->> 'daily_charge' from w5), '24540', '투자 0: C = 24540');
select is((select (j -> 'econ_rate')::numeric from w5), 1.00::numeric, '투자 0: econ_rate 1.00');
select is((select j ->> 'allowance_max' from w5), '73620', '투자 0: 3C = 73620');

-- ---------------------------------------------------------------- user_econ_rate
set local role authenticated;
set local request.jwt.claims = :'V5';
select is(public.user_econ_rate('vftwo'), 1.81::numeric, 'user_econ_rate: 다른 사람 1.81');
select is(public.user_econ_rate(' VfFive '), 1.00::numeric, 'user_econ_rate: handle 정규화, 투자 0 → 1.00');
select is(public.user_econ_rate('vfpend'), null::numeric, 'user_econ_rate: 대기 사용자 → null');
select is(public.user_econ_rate('nobody'), null::numeric, 'user_econ_rate: 없는 사람 → null');

select * from finish();
rollback;
