-- 쌓이는 활동 한도 (밸리 경제 개편 Task 2, 설계 2026-12-03-valley-economy-design.md §4)
-- C(투자 0) = 8,180, 3C = 24,540. 투자 1,500이면 C = 14,780(곡선 둘째 점). fixture는 superuser.
begin;
select plan(22);

\set a1 '00000000-0000-0000-0000-0000000000a1'
\set a2 '00000000-0000-0000-0000-0000000000a2'
\set a3 '00000000-0000-0000-0000-0000000000a3'
\set a4 '00000000-0000-0000-0000-0000000000a4'
\set a5 '00000000-0000-0000-0000-0000000000a5'
\set a6 '00000000-0000-0000-0000-0000000000a6'
\set a7 '00000000-0000-0000-0000-0000000000a7'

insert into auth.users (id, email) values
  (:'a1', 'va1@example.com'), (:'a2', 'va2@example.com'), (:'a3', 'va3@example.com'), (:'a4', 'va4@example.com'),
  (:'a5', 'va5@example.com'), (:'a6', 'va6@example.com'), (:'a7', 'va7@example.com');
update public.profiles set status = 'approved' where id in (:'a1', :'a2', :'a3', :'a4', :'a5', :'a6', :'a7');
insert into public.hidden_games (game_id) values ('va-hid');

-- ---------------------------------------------------------------- 함수·권한·_economy
select ok(not has_function_privilege('authenticated', 'public._allowance_now(uuid, timestamptz)', 'execute'), '_allowance_now: authenticated 실행 불가');
select ok(not has_function_privilege('authenticated', 'public._econ_rate(bigint)', 'execute'), '_econ_rate: authenticated 실행 불가');
select is(public._economy() -> 'daily_prizes', '[12300, 10240, 8200, 6140, 4920, 4100]'::jsonb, '_economy daily_prizes 새 표');
select is(public._econ_rate(0), 8180::bigint, '_econ_rate(0) = 8180');
select is(public._econ_rate(750), 11480::bigint, '_econ_rate(750) 선형 보간 내림');
select is(public._econ_rate(99999999), 109560::bigint, '_econ_rate 끝점 위는 마지막 rate');

-- ---------------------------------------------------------------- 30일 전 → 3C까지만
select public._gold_move(:'a1', 1, 'migrate', 'seed'); -- 지갑 행을 만든다
update public.wallets set allowance = 0, allowance_at = now() - interval '30 days' where user_id = :'a1';
select is(public._allowance_now(:'a1', now()), 24540::bigint, '30일 전: 3C로 상한');
select public._gold_move(:'a1', 30000, 'world', 'w1');
select is((select delta from public.gold_ledger where user_id = :'a1' and ref = 'w1'), 24540 + 2730::bigint,
  '30일 전: 3C 전액 + 넘은 5,460의 50% = 2,730');
select is((select raw_delta from public.gold_ledger where user_id = :'a1' and ref = 'w1'), 30000::bigint, 'raw_delta = 줄기 전 금액');
select is((select allowance from public.wallets where user_id = :'a1'), 0::bigint, '한도 소진');

-- ---------------------------------------------------------------- allowance_at null → 첫 지급 C까지 전액
select public._gold_move(:'a2', 8180, 'world', 'n1');
select is((select delta from public.gold_ledger where user_id = :'a2' and ref = 'n1'), 8180::bigint, 'null 지갑: 첫 지급 C까지 전액');
select ok((select raw_delta is null from public.gold_ledger where user_id = :'a2' and ref = 'n1'), '전액이면 raw_delta 없음');

-- ---------------------------------------------------------------- 한도 400: world / free
insert into public.wallets (user_id, allowance, allowance_at) values (:'a3', 400, now());
select public._gold_move(:'a3', 1000, 'world', 'w400');
select is((select delta from public.gold_ledger where user_id = :'a3' and ref = 'w400'), 700::bigint, '한도 400, world 1000 → 700');
select is((select raw_delta from public.gold_ledger where user_id = :'a3' and ref = 'w400'), 1000::bigint, 'world raw_delta 1000');

insert into public.wallets (user_id, allowance, allowance_at) values (:'a4', 400, now());
select public._gold_move(:'a4', 1000, 'free', 'f400');
select is((select delta from public.gold_ledger where user_id = :'a4' and ref = 'f400'), 400::bigint, '한도 400, free 1000 → 400');
select public._gold_move(:'a4', 500, 'free', 'f401');
select is((select count(*) from public.gold_ledger where user_id = :'a4' and ref = 'f401'), 0::bigint, '한도 0이면 free 장부 행 없음');

-- ---------------------------------------------------------------- 한도와 무관한 reason
insert into public.wallets (user_id, allowance, allowance_at) values (:'a5', 0, now());
select public._gold_move(:'a5', 5000, 'daily_prize', 'p1');
select public._gold_move(:'a5', 5000, 'duel_payout', 'p2');
select public._gold_move(:'a5', 5000, 'admin', 'p3');
select public._gold_move(:'a5', 5000, 'farm', 'p4');
select is((select sum(delta)::bigint from public.gold_ledger where user_id = :'a5'), 20000::bigint, 'daily_prize·duel_payout·admin·farm: 한도 0이어도 전액');
select is((select allowance from public.wallets where user_id = :'a5'), 0::bigint, '그 reason들은 allowance를 건드리지 않는다');

-- ---------------------------------------------------------------- 중복
select public._gold_move(:'a3', 1000, 'world', 'w400');
select is((select count(*) from public.gold_ledger where user_id = :'a3' and ref = 'w400'), 1::bigint, '같은 (reason, ref)는 한 번만');

-- ---------------------------------------------------------------- econ_invest → C·3C 커짐 (숨김 게임은 제외)
insert into public.game_records (user_id, game_id, key, value) values
  (:'a6', 'va-fish', 'econ_invest', 1500), (:'a6', 'va-hid', 'econ_invest', 900000), (:'a6', 'va-neg', 'econ_invest', -50);
select is(public._econ_invest(:'a6'), 1500::bigint, '_econ_invest: 숨김 제외, 음수는 0');
select public._gold_move(:'a6', 1, 'migrate', 'seed');
update public.wallets set allowance = 0, allowance_at = now() - interval '30 days' where user_id = :'a6';
select is(public._allowance_now(:'a6', now()), 3 * 14780::bigint, '투자 1,500: 3C = 44,340');

-- ---------------------------------------------------------------- farm 허용, _free_bonus_pct 계속 동작
select lives_ok($$ insert into public.gold_ledger (user_id, delta, balance_after, reason, ref)
  values ('00000000-0000-0000-0000-0000000000a7', 1, 1, 'farm', 'x') $$, 'gold_ledger: farm reason 허용');

select * from finish();
rollback;
