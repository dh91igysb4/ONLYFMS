-- 마을 금고 기부·조회 RPC (설계 2026-12-05-village-vault-design.md, 계획 Task 3)
-- vault_donate(p_amount, p_ref): 1,000 JWD 이상, 지갑에서 _gold_move로 한 번 빠지고 금고에 한 번 든다(같은 p_ref 재호출은 무변화).
-- vault_view(p_avatar_game): 합계 순위·단계·내 기여. 금고는 한 줄이라 이 파일 안에서 순서대로 쌓인다. fixture는 superuser.
begin;
select plan(86);

\set f1 '00000000-0000-0000-0000-0000000000f1'
\set f2 '00000000-0000-0000-0000-0000000000f2'
\set f3 '00000000-0000-0000-0000-0000000000f3'
\set f4 '00000000-0000-0000-0000-0000000000f4'
\set f5 '00000000-0000-0000-0000-0000000000f5'
\set F1 '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}'
\set F2 '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}'
\set F3 '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated"}'
\set F4 '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated"}'
\set F5 '{"sub":"00000000-0000-0000-0000-0000000000f5","role":"authenticated"}'

insert into auth.users (id, email) values
  (:'f1', 'vf1@example.com'), (:'f2', 'vf2@example.com'), (:'f3', 'vf3@example.com'),
  (:'f4', 'vf4@example.com'), (:'f5', 'vf5@example.com');
update public.profiles set status = 'approved', handle = 'fone' where id = :'f1';
update public.profiles set status = 'approved', handle = 'ftwo' where id = :'f2';
update public.profiles set status = 'approved', handle = 'fthree' where id = :'f3';
update public.profiles set status = 'approved', handle = 'ffive' where id = :'f5';
-- f4는 승인되지 않은 사용자(status 기본값)

insert into public.wallets (user_id, balance, allowance, allowance_at) values
  (:'f4', 90000, 0, now()),
  (:'f5', 5000, 777, now() - interval '1 hour');

-- ---------------------------------------------------------------- 권한
select ok(has_function_privilege('authenticated', 'public.vault_donate(bigint, text)', 'execute'), 'vault_donate: authenticated 실행 가능');
select ok(not has_function_privilege('anon', 'public.vault_donate(bigint, text)', 'execute'), 'vault_donate: anon 실행 불가');
select ok(has_function_privilege('authenticated', 'public.vault_view(text)', 'execute'), 'vault_view: authenticated 실행 가능');
select ok(not has_function_privilege('anon', 'public.vault_view(text)', 'execute'), 'vault_view: anon 실행 불가');
set local role anon;
select throws_ok($$select public.vault_donate(2000, 'aaaaaaaa-0000-4000-8000-0000000000ff')$$, '42501', null, 'anon: vault_donate 권한 오류');
select throws_ok($$select public.vault_view(null)$$, '42501', null, 'anon: vault_view 권한 오류');
reset role;
select throws_ok($$update public.vault set stage = 6$$, '23514', null, 'vault.stage는 5를 넘길 수 없다');
select throws_ok($$update public.vault set stage = -1$$, '23514', null, 'vault.stage는 음수일 수 없다');

-- ---------------------------------------------------------------- 1. 정상 기부
set local role authenticated;
set local request.jwt.claims = :'F5';
create temp table d1 on commit drop as select public.vault_donate(2000, 'aaaaaaaa-0000-4000-8000-000000000001') as j;
reset role;
select is((select balance from public.wallets where user_id = :'f5'), 3000::bigint, '기부 2,000: 잔액 5,000 → 3,000');
select is((select count(*)::int from public.gold_ledger where user_id = :'f5' and reason = 'vault'
            and ref = 'aaaaaaaa-0000-4000-8000-000000000001' and delta = -2000 and balance_after = 3000), 1, '장부 (-2000, vault, ref) 한 줄');
select is((select total from public.vault), 2000::bigint, 'vault.total 2,000');
select is((select count(*)::int from public.vault_log where user_id = :'f5' and kind = 'gift' and reason = 'vault' and amount = 2000), 1, 'vault_log gift 2,000 한 줄');
select is((select j -> 'me' ->> 'gift' from d1), '2000', '응답 me.gift 2,000');
select is((select j ->> 'balance' from d1), '3000', '응답 balance 3,000');
select is((select j ->> 'total' from d1), '2000', '응답 total 2,000 (기부 뒤 값)');

-- ---------------------------------------------------------------- 2. 같은 ref 재호출
set local role authenticated;
set local request.jwt.claims = :'F5';
create temp table d2 on commit drop as select public.vault_donate(2000, 'aaaaaaaa-0000-4000-8000-000000000001') as j;
reset role;
select is((select balance from public.wallets where user_id = :'f5'), 3000::bigint, '같은 ref: 잔액 3,000 그대로');
select is((select total from public.vault), 2000::bigint, '같은 ref: 금고 2,000 그대로');
select is((select count(*)::int from public.gold_ledger where user_id = :'f5' and reason = 'vault'), 1, '같은 ref: 장부 한 줄');
select is((select count(*)::int from public.vault_log where user_id = :'f5'), 1, '같은 ref: 금고 기록 한 줄');
select is((select j -> 'me' ->> 'gift' from d2), '2000', '같은 ref: 지금 상태를 돌려준다 (me.gift 2,000)');
select is((select j ->> 'balance' from d2), '3000', '같은 ref: balance 3,000');

-- ---------------------------------------------------------------- 3. 잘못된 요청은 아무것도 바꾸지 않는다
set local role authenticated;
set local request.jwt.claims = :'F5';
select throws_ok($$select public.vault_donate(999, 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'P0001', 'bad_amount', '999 → bad_amount');
select throws_ok($$select public.vault_donate(0, 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'P0001', 'bad_amount', '0 → bad_amount');
select throws_ok($$select public.vault_donate(-5, 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'P0001', 'bad_amount', '-5 → bad_amount');
select throws_ok($$select public.vault_donate(null, 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'P0001', 'bad_amount', 'null → bad_amount');
select throws_ok($$select public.vault_donate(3001, 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'P0001', 'not_enough_gold', '잔액 초과 → not_enough_gold');
select throws_ok($$select public.vault_donate(1000, 'not-a-uuid')$$, 'P0001', 'bad_ref', '잘못된 ref → bad_ref');
select throws_ok($$select public.vault_donate(1000, null)$$, 'P0001', 'bad_ref', 'null ref → bad_ref');
select throws_ok($$select public.vault_donate(1000, 'AAAAAAAA-0000-4000-8000-000000000002')$$, 'P0001', 'bad_ref', '대문자 ref → bad_ref');
reset role;
set local role authenticated;
set local request.jwt.claims = :'F4';
select throws_ok($$select public.vault_donate(2000, 'aaaaaaaa-0000-4000-8000-000000000003')$$, 'P0001', 'forbidden', '승인 안 된 사용자: forbidden');
select throws_ok($$select public.vault_view(null)$$, 'P0001', 'forbidden', '승인 안 된 사용자: vault_view forbidden');
reset role;
select is((select balance from public.wallets where user_id = :'f5'), 3000::bigint, '거절 뒤 f5 잔액 그대로');
select is((select balance from public.wallets where user_id = :'f4'), 90000::bigint, '거절 뒤 f4 잔액 그대로');
select is((select total from public.vault), 2000::bigint, '거절 뒤 금고 그대로');
select is((select count(*)::int from public.vault_log), 1, '거절 뒤 금고 기록 그대로');
select is((select count(*)::int from public.gold_ledger where reason = 'vault'), 1, '거절 뒤 장부 그대로');

-- ---------------------------------------------------------------- 4. 활동 한도·투자액은 건드리지 않는다
create temp table before4 on commit drop as
  select w.allowance, w.allowance_at, public._econ_invest(:'f5') as invest from public.wallets w where w.user_id = :'f5';
set local role authenticated;
set local request.jwt.claims = :'F5';
select public.vault_donate(1000, 'aaaaaaaa-0000-4000-8000-000000000004');
reset role;
select is((select balance from public.wallets where user_id = :'f5'), 2000::bigint, '기부 1,000: 잔액 2,000');
select is((select allowance from public.wallets where user_id = :'f5'), (select allowance from before4), '기부는 wallets.allowance를 쓰지 않는다');
select is((select allowance_at from public.wallets where user_id = :'f5'), (select allowance_at from before4), 'allowance_at 그대로');
select is(public._econ_invest(:'f5'), (select invest from before4), '기부액은 _econ_invest에 들어가지 않는다');
select is(public._vault_given(:'f5'), 3000::bigint, '_vault_given(f5) = 3,000');

-- ---------------------------------------------------------------- 5. vault_view: 순위·동률·다음 단계
-- 앞 시험이 남긴 기록을 비우고 시작한다 (fixture)
delete from public.vault_log;
update public.vault set total = 0, stage = 0;
insert into public.wallets (user_id, balance, allowance, allowance_at) values
  (:'f1', 10000, 0, now()), (:'f2', 10000, 0, now()), (:'f3', 700000, 0, now());
insert into public.game_records (user_id, game_id, key, value, detail) values (:'f1', 'vv-av', 'avatar', 0, 'hat-1');

set local role authenticated;
set local request.jwt.claims = :'F1';
select public.vault_donate(3000, 'bbbbbbbb-0000-4000-8000-000000000001');
reset role;
-- f1이 한도 0에서 world 2,000을 받는다: 1,000 지급, 1,000 자동 적립 (이 순간 f1 합계 4,000)
select public._gold_move(:'f1', 2000, 'world', 'w1');
set local role authenticated;
set local request.jwt.claims = :'F2';
select public.vault_donate(4000, 'bbbbbbbb-0000-4000-8000-000000000002');
reset role;
select is((select total from public.vault), 8000::bigint, '금고 8,000 (기부 3,000 + 자동 1,000 + 기부 4,000)');

set local role authenticated;
set local request.jwt.claims = :'F1';
create temp table v1 on commit drop as select public.vault_view('vv-av') as j;
create temp table v1n on commit drop as select public.vault_view(null) as j;
reset role;
select is((select j ->> 'total' from v1), '8000', 'view: total');
select is((select j ->> 'stage' from v1), '0', 'view: stage 0');
select is((select j ->> 'floor' from v1), '0', 'view: floor 0');
select is((select j -> 'next' ->> 'stage' from v1), '1', 'view: next.stage 1');
select is((select j -> 'next' ->> 'need' from v1), '600000', 'view: next.need 600,000');
select is((select j -> 'next' ->> 'left' from v1), '592000', 'view: next.left = 600,000 − total');
select is((select j -> 'me' ->> 'gift' from v1), '3000', 'view: me.gift 3,000 (f1)');
select is((select j -> 'me' ->> 'auto' from v1), '1000', 'view: me.auto 1,000 (f1)');
select is((select jsonb_array_length(j -> 'ranks') from v1), 2, 'view: ranks 2명');
select is((select j -> 'ranks' -> 0 ->> 'handle' from v1), 'fone', 'ranks[0] = f1 (합계 4,000 동률 → 먼저 4,000에 닿은 사람)');
select is((select j -> 'ranks' -> 1 ->> 'handle' from v1), 'ftwo', 'ranks[1] = f2');
select is((select j -> 'ranks' -> 0 ->> 'gift' from v1), '3000', 'ranks[0].gift');
select is((select j -> 'ranks' -> 0 ->> 'auto' from v1), '1000', 'ranks[0].auto');
select is((select j -> 'ranks' -> 1 ->> 'gift' from v1), '4000', 'ranks[1].gift');
select is((select j -> 'ranks' -> 0 ->> 'avatar' from v1), 'hat-1', 'ranks[0].avatar = 아바타 기록 detail');
select is((select jsonb_typeof(j -> 'ranks' -> 1 -> 'avatar') from v1), 'null', '아바타 기록이 없으면 avatar null');
select is((select jsonb_typeof(j -> 'ranks' -> 0 -> 'avatar') from v1n), 'null', 'p_avatar_game null이면 avatar null');
select is((select j -> 'top' ->> 'handle' from v1), 'fone', 'top.handle = ranks[0]');
select is((select j -> 'top' ->> 'sum' from v1), '4000', 'top.sum 4,000');
select is((select j -> 'top' ->> 'avatar' from v1), 'hat-1', 'top.avatar');
select is((select j -> 'stages' from v1), '[]'::jsonb, '완성된 단계 없음');

-- ---------------------------------------------------------------- 단계 완성: f3이 600,000을 넣어 1단계를 넘긴다
set local role authenticated;
set local request.jwt.claims = :'F3';
create temp table d3 on commit drop as select public.vault_donate(600000, 'cccccccc-0000-4000-8000-000000000001') as j;
create temp table v2 on commit drop as select public.vault_view('vv-av') as j;
reset role;
select is((select j ->> 'stage' from d3), '1', '기부 응답 stage 1');
select is((select j ->> 'balance' from d3), '100000', '기부 응답 balance 100,000');
select is((select j ->> 'floor' from v2), '15000', 'view: floor 15,000');
select is((select j -> 'next' ->> 'stage' from v2), '2', 'view: next.stage 2');
select is((select j -> 'next' ->> 'need' from v2), '1800000', 'view: next.need 1,800,000');
select is((select j -> 'next' ->> 'left' from v2), '1192000', 'view: next.left = 1,800,000 − 608,000');
select is((select jsonb_array_length(j -> 'stages') from v2), 1, 'view: 완성 단계 1개');
select is((select j -> 'stages' -> 0 ->> 'stage' from v2), '1', 'stages[0].stage 1');
select is((select j -> 'stages' -> 0 ->> 'closer' from v2), 'fthree', 'stages[0].closer = 넘긴 사람의 handle');
select ok((select j -> 'stages' -> 0 ->> 'done_at' from v2) is not null, 'stages[0].done_at');
select is((select jsonb_array_length(j -> 'stages' -> 0 -> 'names') from v2), 3, 'stages[0].names 3명');
select is((select j -> 'stages' -> 0 -> 'names' -> 0 ->> 'handle' from v2), 'fthree', 'names[0] = f3 (합계 600,000)');
select is((select j -> 'stages' -> 0 -> 'names' -> 1 ->> 'handle' from v2), 'fone', 'names[1] = f1 (4,000, 동률 먼저)');
select is((select j -> 'stages' -> 0 -> 'names' -> 1 ->> 'auto' from v2), '1000', 'names[1].auto 1,000');
select is((select j -> 'stages' -> 0 -> 'names' -> 2 ->> 'handle' from v2), 'ftwo', 'names[2] = f2');
select is((select j -> 'stages' -> 0 -> 'names' -> 0 ? 'user_id' from v2), false, 'names에는 user_id를 내보내지 않는다');
select is((select j -> 'ranks' -> 0 ->> 'handle' from v2), 'fthree', 'ranks[0] = f3');
select is((select j -> 'top' ->> 'handle' from v2), 'fthree', 'top = f3');
select is((select j -> 'me' ->> 'gift' from v2), '600000', 'view(f3): me.gift');
select is((select jsonb_array_length(j -> 'ranks') from v2), 3, 'ranks 3명');

-- 프로필이 없어진 사람은 단계 기록에 저장된 handle로 보인다
delete from public.profiles where id = :'f2';
set local role authenticated;
set local request.jwt.claims = :'F3';
create temp table v3 on commit drop as select public.vault_view(null) as j;
reset role;
select is((select r ->> 'handle' from v3, jsonb_array_elements(j -> 'ranks') r where r ->> 'gift' = '4000'), 'ftwo', '프로필 없는 사람: 저장해 둔 handle');
select is((select n ->> 'handle' from v3, jsonb_array_elements(j -> 'stages' -> 0 -> 'names') n where n ->> 'gift' = '4000'), 'ftwo', '프로필 없는 사람: names handle');

-- ---------------------------------------------------------------- 맞춤
select is((select total from public.vault), (select sum(amount)::bigint from public.vault_log), 'vault.total = vault_log 합');

select * from finish();
rollback;
