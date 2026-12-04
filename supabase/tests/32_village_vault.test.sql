-- 마을 금고: 테이블·자동 적립·충전량 바닥 (설계 2026-12-05-village-vault-design.md §4, 계획 Task 2)
-- 단계 문턱 600,000 / 1,800,000 / 3,800,000 / 7,000,000 / 12,000,000 → 바닥 15,000 / 25,000 / 35,000 / 45,000 / 55,000.
-- R(0) = 8,180, 투자 1,420,300이면 R = 94,200(곡선 점). 금고는 한 줄이라 이 파일 안에서 순서대로 쌓인다. fixture는 superuser.
begin;
select plan(80);

\set u1 '00000000-0000-0000-0000-0000000000e1'
\set u2 '00000000-0000-0000-0000-0000000000e2'
\set u3 '00000000-0000-0000-0000-0000000000e3'
\set u4 '00000000-0000-0000-0000-0000000000e4'
\set u5 '00000000-0000-0000-0000-0000000000e5'
\set U4 '{"sub":"00000000-0000-0000-0000-0000000000e4","role":"authenticated"}'

insert into auth.users (id, email) values
  (:'u1', 've1@example.com'), (:'u2', 've2@example.com'), (:'u3', 've3@example.com'),
  (:'u4', 've4@example.com'), (:'u5', 've5@example.com');
update public.profiles set status = 'approved', handle = 'vvone' where id = :'u1';
update public.profiles set status = 'approved', handle = 'vvtwo' where id = :'u2';
update public.profiles set status = 'approved', handle = 'vvthree' where id = :'u3';
update public.profiles set status = 'approved', handle = 'vvfour' where id = :'u4';
update public.profiles set status = 'approved' where id = :'u5';

insert into public.game_modes (game_id, daily, contest, free) values ('g-vv', false, false, true);
update public.game_modes set gold_per_point = 10, gold_play_cap = 50, gold_daily_cap = 120 where game_id = 'g-vv';

-- ---------------------------------------------------------------- 스키마·권한·처음 상태
select has_table('public', 'vault', 'vault 테이블');
select has_table('public', 'vault_log', 'vault_log 테이블');
select has_table('public', 'vault_stages_done', 'vault_stages_done 테이블');
select is((select count(*)::int from public.vault), 1, 'vault는 한 줄');
select is((select total from public.vault), 0::bigint, '처음 total 0');
select is((select stage from public.vault), 0, '처음 stage 0');
select throws_ok($$insert into public.vault (id) values (false)$$, '23514', null, 'vault: 두 번째 줄(id false)은 넣을 수 없다');
select ok((select relrowsecurity from pg_class where oid = 'public.vault'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.vault_log'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.vault_stages_done'::regclass), '세 테이블 RLS 켜짐');
select ok(not has_function_privilege('authenticated', 'public._vault_add(uuid, bigint, text, text, text)', 'execute'), '_vault_add: authenticated 실행 불가');
select ok(not has_function_privilege('anon', 'public._vault_add(uuid, bigint, text, text, text)', 'execute'), '_vault_add: anon 실행 불가');
select ok(not has_function_privilege('authenticated', 'public._vault_floor()', 'execute'), '_vault_floor: authenticated 실행 불가');
select ok(not has_function_privilege('authenticated', 'public._econ_rate_of(uuid)', 'execute'), '_econ_rate_of: authenticated 실행 불가');
select ok(not has_function_privilege('authenticated', 'public._vault_given(uuid)', 'execute'), '_vault_given: authenticated 실행 불가');
select is(public._vault_floor(), 0::bigint, '0단계 바닥 0');
select is(public._econ_rate_of(:'u4'), 8180::bigint, '0단계: 투자 0의 _econ_rate_of = _econ_rate(0)');

-- 바닥이 미니게임·한도에 반영되기 전 기준값 (투자 0, 30일 쉼 → 3C = 24,540, 판당 30 × 8180/8180)
insert into public.wallets (user_id, allowance, allowance_at) values (:'u4', 0, now() - interval '30 days');
select is(public._allowance_now(:'u4', now()), 24540::bigint, '0단계: _allowance_now = 3 × 8,180');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('44444444-0000-0000-0000-000000000001', :'u4', 'g-vv', 1, false, 3, 1);
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000001'), 30::bigint,
  '0단계: 판당 30 × 8180 / 8180 = 30');

-- ---------------------------------------------------------------- 1. world 초과: 넘은 2,000 중 지급되지 않는 50% = 1,000
insert into public.wallets (user_id, allowance, allowance_at) values (:'u1', 1000, now());
select public._gold_move(:'u1', 3000, 'world', 'r1');
select is((select balance from public.wallets where user_id = :'u1'), 2000::bigint, 'world 3,000 (한도 1,000) → 잔액 +2,000');
select is((select total from public.vault), 1000::bigint, 'world 초과: 금고 1,000');
select is((select count(*)::int from public.vault_log), 1, 'vault_log 한 줄');
select ok(exists (select 1 from public.vault_log where user_id = :'u1' and amount = 1000 and kind = 'auto'
                   and reason = 'world' and ref = 'r1'), 'vault_log (u1, 1000, auto, world, r1)');
select is((select delta from public.gold_ledger where user_id = :'u1' and ref = 'r1'), 2000::bigint, '받는 사람 장부는 지금과 같다 (2,000)');

-- ---------------------------------------------------------------- 2. free 일부 초과: 넘은 몫 전부
update public.wallets set allowance = 1000, allowance_at = now() where user_id = :'u1';
select public._gold_move(:'u1', 3000, 'free', 'r2');
select is((select balance from public.wallets where user_id = :'u1'), 3000::bigint, 'free 3,000 (한도 1,000) → 잔액 +1,000');
select is((select total from public.vault), 3000::bigint, 'free 초과: 금고 +2,000');
select ok(exists (select 1 from public.vault_log where user_id = :'u1' and amount = 2000 and kind = 'auto'
                   and reason = 'free' and ref = 'r2'), 'vault_log (u1, 2000, auto, free, r2)');

-- ---------------------------------------------------------------- 3. free 전부 초과(지급 0, 장부 없음)를 두 번
select public._gold_move(:'u1', 500, 'free', 'r3');
select public._gold_move(:'u1', 500, 'free', 'r3');
select is((select total from public.vault), 3500::bigint, '같은 (free, r3) 두 번: 금고 +500 한 번만');
select is((select count(*)::int from public.vault_log where ref = 'r3'), 1, 'r3 금고 기록 한 줄');
select is((select count(*)::int from public.gold_ledger where ref = 'r3'), 0, 'r3 장부 행 없음 (지급 0)');
select is((select balance from public.wallets where user_id = :'u1'), 3000::bigint, '지급 0이면 잔액 그대로');

-- ---------------------------------------------------------------- 4. 한도 안 지급·지출·farm·reward는 금고와 무관
insert into public.wallets (user_id, allowance, allowance_at) values (:'u5', 10000, now());
select public._gold_move(:'u5', 1000, 'world', 'i1');
select public._gold_move(:'u5', 1000, 'free', 'i2');
select public._gold_move(:'u5', -500, 'shop', 'i3');
select public._gold_move(:'u5', 50000, 'farm', 'i4');
select public._gold_move(:'u5', 50000, 'reward', 'i5');
select public._gold_move(:'u5', 8000, 'world', 'i6');  -- 남은 한도 8,000에 꼭 맞음
select is((select count(*)::int from public.vault_log where user_id = :'u5'), 0, '한도 안·지출·farm·reward: 금고 기록 없음');
select is((select total from public.vault), 3500::bigint, '금고 그대로');
select is((select balance from public.wallets where user_id = :'u5'), 109500::bigint, 'u5 잔액 1000+1000−500+50000+50000+8000');

-- ---------------------------------------------------------------- 5. 직접 기부로 1단계 (3,500 + 600,000)
select is(public._vault_add(:'u2', 600000, 'gift', 'vault', 'g1'), true, '_vault_add 새 기록은 true');
select is((select stage from public.vault), 1, '603,500: 1단계');
select is((select total from public.vault), 603500::bigint, 'total 603,500');
select is(public._vault_floor(), 15000::bigint, '1단계 바닥 15,000');
select is((select closer from public.vault_stages_done where stage = 1), :'u2'::uuid, '1단계 closer = 기부한 사람');
select ok((select done_at is not null from public.vault_stages_done where stage = 1), '1단계 done_at');
select is((select jsonb_array_length(names) from public.vault_stages_done where stage = 1), 2, '1단계 names: 그때까지 기여한 2명');
select is((select names -> 0 from public.vault_stages_done where stage = 1),
  jsonb_build_object('user_id', :'u2'::uuid, 'handle', 'vvtwo', 'gift', 600000, 'auto', 0), 'names[0] = u2 (합계 큰 순)');
select is((select names -> 1 from public.vault_stages_done where stage = 1),
  jsonb_build_object('user_id', :'u1'::uuid, 'handle', 'vvone', 'gift', 0, 'auto', 3500), 'names[1] = u1 (자동 적립 3,500)');
select is(public._vault_add(:'u2', 600000, 'gift', 'vault', 'g1'), false, '같은 (user, kind, reason, ref)는 false');
select is((select total from public.vault), 603500::bigint, '중복 기부는 total 그대로');
select is(public._vault_given(:'u2'), 600000::bigint, '_vault_given(u2) = 600,000');
select is(public._vault_given(:'u1'), 0::bigint, '_vault_given은 자동 적립을 세지 않는다');

-- ---------------------------------------------------------------- 8·9. 1단계 바닥이 충전량을 쓰는 곳에 반영된다 (투자 0 → 15,000)
select is(public._econ_rate_of(:'u4'), 15000::bigint, '1단계: 투자 0의 _econ_rate_of = 15,000');
update public.wallets set allowance = 0, allowance_at = now() - interval '30 days' where user_id = :'u4';  -- 0단계 판이 쓴 한도를 되돌린다
select is(public._allowance_now(:'u4', now()), 45000::bigint, '1단계: _allowance_now = 3 × 15,000');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('44444444-0000-0000-0000-000000000002', :'u4', 'g-vv', 1, false, 3, 1);
select is((select delta from public.gold_ledger where ref = '44444444-0000-0000-0000-000000000002'), 55::bigint,
  '1단계: 판당 floor(30 × 15000 / 8180) = 55');
set local role authenticated;
set local request.jwt.claims = :'U4';
create temp table w4 on commit drop as select public.my_wallet() as j;
create temp table r4 on commit drop as select public.user_econ_rate('vvfour') as r;
reset role;
select is((select j ->> 'daily_charge' from w4), '15000', '1단계: my_wallet.daily_charge = 15,000');
select is((select j ->> 'allowance_max' from w4), '45000', '1단계: my_wallet.allowance_max = 45,000');
select is((select (j -> 'econ_rate')::numeric from w4), 1.83::numeric, '1단계: my_wallet.econ_rate = round(15000 / 8180, 2)');
select is((select j ->> 'econ_invest' from w4), '0', 'my_wallet.econ_invest는 투자액 그대로 (0)');
select is((select r from r4), 1.83::numeric, '1단계: user_econ_rate = 1.83');

-- ---------------------------------------------------------------- 7. 자동 적립으로 2단계 문턱을 넘으면 closer null
-- u1 한도 0: world 2,400,000 → 지급 1,200,000, 금고 1,200,000 → 1,803,500
select public._gold_move(:'u1', 2400000, 'world', 'r7');
select is((select total from public.vault), 1803500::bigint, 'world 큰 초과: 금고 1,803,500');
select is((select stage from public.vault), 2, '2단계');
select is((select closer from public.vault_stages_done where stage = 2), null::uuid, '자동 적립으로 넘긴 단계는 closer null');
select is((select names -> 0 ->> 'user_id' from public.vault_stages_done where stage = 2), :'u1',
  '2단계 names[0] = u1 (자동 1,203,500 > 기부 600,000)');
select is(public._vault_floor(), 25000::bigint, '2단계 바닥 25,000');

-- 홀수 초과: 한도 0에서 world 1 → 지급 floor(1 × 50%) = 0, 금고 +1, 장부 행 없음
select is((select balance from public.wallets where user_id = :'u1'), 1203000::bigint, 'u1 잔액 (홀수 초과 전)');
select public._gold_move(:'u1', 1, 'world', 'r8');
select is((select balance from public.wallets where user_id = :'u1'), 1203000::bigint, '홀수 초과: 잔액 그대로');
select is((select total from public.vault), 1803501::bigint, '홀수 초과: 금고 +1');
select is((select count(*)::int from public.gold_ledger where ref = 'r8'), 0, '홀수 초과: 장부 행 없음');

select is((select total from public.vault), (select sum(amount)::bigint from public.vault_log), '(초기화 전) vault.total = vault_log 합, 자동 적립 포함');

-- ---------------------------------------------------------------- 6. 빈 금고에 한 번에 여러 단계 (fixture로 비운다)
delete from public.vault_stages_done;
delete from public.vault_log;
update public.vault set total = 0, stage = 0;
select is(public._vault_add(:'u3', 4000000, 'gift', 'vault', 'g2'), true, '4,000,000 기부');
select is((select stage from public.vault), 3, '4,000,000: 3단계');
select is((select array_agg(stage order by stage)::text from public.vault_stages_done where closer = :'u3'), '{1,2,3}',
  '1·2·3단계 기록 모두 closer = u3');
select is((select count(*)::int from public.vault_stages_done), 3, '단계 기록 3줄');
select is(public._vault_floor(), 35000::bigint, '바닥은 가장 높은 단계 값 35,000');

-- ---------------------------------------------------------------- 8. 5단계: 바닥 55,000, 곡선이 더 높은 사람은 그대로
insert into public.game_records (user_id, game_id, key, value) values (:'u3', 'vv-fish', 'econ_invest', 1420300);
select is(public._vault_add(:'u3', 8000000, 'gift', 'vault', 'g3'), true, '8,000,000 더 기부 → 12,000,000');
select is((select stage from public.vault), 5, '12,000,000: 5단계');
select is(public._vault_floor(), 55000::bigint, '5단계 바닥 55,000');
select is(public._econ_rate_of(:'u4'), 55000::bigint, '5단계: 투자 0 → 55,000');
select is(public._econ_rate_of(:'u3'), 94200::bigint, '5단계: 곡선 94,200인 사람은 그대로');
select public._vault_add(:'u3', 1000000, 'gift', 'vault', 'g4');
select is((select stage from public.vault), 5, '5단계 뒤에도 받지만 단계는 5에서 멈춘다');

-- ---------------------------------------------------------------- 장부 reason 'vault'
select lives_ok($$ insert into public.gold_ledger (user_id, delta, balance_after, reason, ref)
  values ('00000000-0000-0000-0000-0000000000e5', -1, 1, 'vault', 'x') $$, 'gold_ledger: vault reason 허용');

-- ---------------------------------------------------------------- 11. 브라우저는 금고 테이블을 못 읽고 _vault_add를 못 부른다
set local role authenticated;
set local request.jwt.claims = :'U4';
select is((select count(*)::int from public.vault), 0, 'authenticated: vault 0줄 (RLS)');
select is((select count(*)::int from public.vault_log), 0, 'authenticated: vault_log 0줄 (RLS)');
select is((select count(*)::int from public.vault_stages_done), 0, 'authenticated: vault_stages_done 0줄 (RLS)');
select throws_ok($$select public._vault_add('00000000-0000-0000-0000-0000000000e4', 1000, 'gift', 'vault', 'h1')$$,
  '42501', null, 'authenticated: _vault_add 직접 호출은 권한 오류');
reset role;

-- ---------------------------------------------------------------- 10. 맞춤
select is((select total from public.vault), (select sum(amount)::bigint from public.vault_log), 'vault.total = vault_log 합');

select * from finish();
rollback;
