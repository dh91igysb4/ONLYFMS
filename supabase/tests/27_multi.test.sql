-- 멀티 방(레이싱 멀티플레이어 설계 docs/superpowers/specs/2026-11-29-racer-multiplayer-design.md §2.1·§2.4)
-- 분배 _multi_payouts, 판 끝남·무효 정산 트리거, RLS, 타임어택 기록 RPC, 명예의 전당 times.
-- 슈퍼유저(= multi Edge Function 연결)가 방·판을 넣고 _gold_move(…,'multi_stake',…)로 맡기기를 흉내 낸다.
begin;
select plan(50);

\set a '00000000-0000-0000-0000-0000000027a1'
\set b '00000000-0000-0000-0000-0000000027a2'
\set c '00000000-0000-0000-0000-0000000027a3'
\set d '00000000-0000-0000-0000-0000000027a4'
\set x '00000000-0000-0000-0000-0000000027a5'
\set A '{"sub":"00000000-0000-0000-0000-0000000027a1","role":"authenticated"}'
\set B '{"sub":"00000000-0000-0000-0000-0000000027a2","role":"authenticated"}'
\set X '{"sub":"00000000-0000-0000-0000-0000000027a5","role":"authenticated"}'
\set room 'e2700000-0000-0000-0000-000000000001'
\set room2 'e2700000-0000-0000-0000-000000000002'
\set r1 'e2710000-0000-0000-0000-000000000001'
\set r2 'e2710000-0000-0000-0000-000000000002'
\set r3 'e2710000-0000-0000-0000-000000000003'
\set r4 'e2710000-0000-0000-0000-000000000004'

insert into auth.users (id, email) values
  (:'a', 'm27a@example.com'), (:'b', 'm27b@example.com'), (:'c', 'm27c@example.com'), (:'d', 'm27d@example.com'), (:'x', 'm27x@example.com');
update public.profiles set status = 'approved', handle = 'multia' where id = :'a';
update public.profiles set status = 'approved', handle = 'multib' where id = :'b';
update public.profiles set status = 'approved', handle = 'multic' where id = :'c';
update public.profiles set status = 'approved', handle = 'multid' where id = :'d';
update public.profiles set status = 'approved', handle = 'multix' where id = :'x';
insert into public.game_modes (game_id, daily, contest, free) values ('g-multi', false, false, false) on conflict do nothing;
select public._gold_move(:'a', 100000, 'admin', 'seed27a');
select public._gold_move(:'b', 100000, 'admin', 'seed27b');
select public._gold_move(:'c', 100000, 'admin', 'seed27c');
select public._gold_move(:'d', 100000, 'admin', 'seed27d');

-- ---------------------------------------------------------------- 분배 (총액, 출발 인원, 좌석별 기록)
select is(public._multi_payouts(2000, 2, array[600, 700]), array[2000, 0]::bigint[], '2명: 1등 독식');
select is(public._multi_payouts(2000, 2, array[null, 700]::int[]), array[0, 2000]::bigint[], '2명 한 명 미완주: 완주자 독식');
select is(public._multi_payouts(3000, 3, array[900, 700, 800]), array[300, 1800, 900]::bigint[], '3명: 60/30/10');
select is(public._multi_payouts(3000, 3, array[900, null, 800]::int[]), array[900, 0, 2100]::bigint[], '3명 2명 완주: 3등 몫은 1등');
select is(public._multi_payouts(3000, 3, array[null, null, 800]::int[]), array[0, 0, 3000]::bigint[], '3명 1명 완주: 다 1등');
select is(public._multi_payouts(3000, 3, array[null, null, null]::int[]), null::bigint[], '완주 0명: null(환불)');
select is(public._multi_payouts(6000, 6, array[500, 500, 600, 700, 800, 900]), array[2700, 2700, 600, 0, 0, 0]::bigint[], '1등 동률 둘: 60+30을 나눈다');
select is(public._multi_payouts(1000, 3, array[700, 800, 800]), array[600, 200, 200]::bigint[], '2등 동률 둘: 30+10을 나눈다');
select is(public._multi_payouts(1001, 3, array[700, 800, 900]), array[601, 300, 100]::bigint[], '나머지 1원은 1등');
select is(public._multi_payouts(100, 3, array[500, 500, 500]), array[34, 33, 33]::bigint[], '셋 다 동률: 균등, 나머지는 앞 좌석');

-- ---------------------------------------------------------------- 방·판 (함수가 넣는 것 흉내)
insert into public.multi_rooms (id, game_id, code, host, visibility, options, stake, status, round_no)
values (:'room', 'g-multi', 'ROOM27AAAA', :'a', 'invite', '{"course":"coast","car":"free"}', 1000, 'racing', 4),
       (:'room2', 'g-multi', 'ROOM27BBBB', :'d', 'public', '{}', 0, 'lobby', 0);
insert into public.multi_members (room_id, user_id, seat_order) values
  (:'room', :'a', 1), (:'room', :'b', 2), (:'room', :'c', 3), (:'room2', :'d', 1);
insert into public.multi_rounds (id, room_id, round_no, game_id, logic_version, options, stake, players, start_at, deadline, status) values
  (:'r1', :'room', 1, 'g-multi', 9, '{}', 1000, array[:'a', :'b', :'c']::uuid[], now(), now() + interval '5 minutes', 'active'),
  (:'r2', :'room', 2, 'g-multi', 9, '{}', 1000, array[:'a', :'b', :'c']::uuid[], now(), now() + interval '5 minutes', 'active'),
  (:'r3', :'room', 3, 'g-multi', 9, '{}', 1000, array[:'a', :'b', :'c']::uuid[], now(), now() + interval '5 minutes', 'active'),
  (:'r4', :'room', 4, 'g-multi', 9, '{}', 1000, array[:'a', :'b']::uuid[], now(), now() + interval '5 minutes', 'active');
select public._gold_move(u, -1000, 'multi_stake', :'r1', 'g-multi') from unnest(array[:'a', :'b', :'c']::uuid[]) u;
select public._gold_move(u, -1000, 'multi_stake', :'r2', 'g-multi') from unnest(array[:'a', :'b', :'c']::uuid[]) u;
select public._gold_move(u, -1000, 'multi_stake', :'r3', 'g-multi') from unnest(array[:'a', :'b', :'c']::uuid[]) u;
select public._gold_move(u, -1000, 'multi_stake', :'r4', 'g-multi') from unnest(array[:'a', :'b']::uuid[]) u;

select is((select balance from public.wallets where user_id = :'a'), 96000::bigint, '맡긴 뒤 a 잔액');

-- r1 끝: b 1등, c 2등, a 3등 → 1800/900/300
update public.multi_rounds set status = 'finished', ticks = array[900, 700, 800] where id = :'r1';
select is((select balance from public.wallets where user_id = :'b'), 96000 + 1800::bigint, 'r1 b 60%');
select is((select balance from public.wallets where user_id = :'c'), 97000 + 900::bigint, 'r1 c 30% (c는 r4에 안 맡김)');
select is((select balance from public.wallets where user_id = :'a'), 96000 + 300::bigint, 'r1 a 10%');
select is((select count(*) from public.gold_ledger where ref = :'r1' and reason = 'multi_payout'), 3::bigint, 'r1 지급 3줄');

-- 한 번 끝난 판을 다시 update해도 두 번 주지 않는다
update public.multi_rounds set status = 'finished', ticks = array[700, 900, 800] where id = :'r1';
select is((select count(*) from public.gold_ledger where ref = :'r1' and reason = 'multi_payout'), 3::bigint, '재update 지급 없음');

-- r2 무효 → 전원 환불
update public.multi_rounds set status = 'void' where id = :'r2';
select is((select count(*) from public.gold_ledger where ref = :'r2' and reason = 'multi_refund'), 3::bigint, 'r2 무효 환불 3줄');
select is((select sum(delta) from public.gold_ledger where ref = :'r2'), 0::numeric, 'r2 합 0');

-- r3 끝났지만 완주 0 → 환불
update public.multi_rounds set status = 'finished', ticks = array[null, null, null]::int[] where id = :'r3';
select is((select count(*) from public.gold_ledger where ref = :'r3' and reason = 'multi_refund'), 3::bigint, 'r3 완주 0 환불');

-- r4 2명: a 독식
update public.multi_rounds set status = 'finished', ticks = array[650, 700] where id = :'r4';
select is((select delta from public.gold_ledger where ref = :'r4' and reason = 'multi_payout' and user_id = :'a'), 2000::bigint, 'r4 a 독식');

-- 판돈은 사이트 하루 상한에 세지 않는다(raw_delta = delta)
select ok(not exists (select 1 from public.gold_ledger where reason in ('multi_payout', 'multi_refund') and raw_delta <> delta), '상한 무관');

-- 판돈 범위
select throws_ok(format($q$insert into public.multi_rooms (game_id, code, host, visibility, stake) values ('g-multi', 'BADSTAKE01', %L, 'public', 41001)$q$, :'a'),
  '23514', null, '판돈 상한');

-- ---------------------------------------------------------------- RLS
set local role authenticated;
set local request.jwt.claims = :'A';
select is((select count(*) from public.multi_rooms where id = :'room'), 1::bigint, '멤버는 초대 방을 본다');
select is((select count(*) from public.multi_members where room_id = :'room'), 3::bigint, '멤버는 방 멤버를 본다');
select is((select count(*) from public.multi_rounds where room_id = :'room'), 4::bigint, '멤버는 판을 본다');
select is((select count(*) from public.multi_rooms where id = :'room2'), 1::bigint, '공개 방은 누구나 본다');
select throws_ok($$update public.multi_rooms set stake = 0$$, '42501', null, '방 직접 수정 불가');
reset role;
set local role authenticated;
set local request.jwt.claims = :'X';
select is((select count(*) from public.multi_rooms where id = :'room'), 0::bigint, '비멤버는 초대 방을 못 본다');
select is((select count(*) from public.multi_rounds where room_id = :'room'), 0::bigint, '비멤버는 판을 못 본다');
select is((select count(*) from public.multi_members where room_id = :'room2'), 1::bigint, '공개 방 멤버는 보인다');
reset role;

-- ---------------------------------------------------------------- 타임어택
insert into public.game_modes (game_id, daily, contest, free) values ('duel-racer', false, false, false) on conflict do nothing;
set local role authenticated;
set local request.jwt.claims = :'A';
select is(public.submit_time('duel-racer', 'coast', 4, 9000, 9)->>'improved', 'true', '첫 기록');
select is(public.submit_time('duel-racer', 'coast', 4, 9500, 9)->>'best', '9000', '느린 기록은 갱신 안 함');
select is(public.submit_time('duel-racer', 'coast', 4, 8800, 9)->>'best', '8800', '빠른 기록은 갱신');
select throws_ok($$select public.submit_time('duel-racer', 'coast', 4, 100, 9)$$, 'P0001', 'too_fast', '하한보다 빠르면 거부');
select throws_ok($$select public.submit_time('duel-racer', 'flat', 4, 9000, 9)$$, 'P0001', 'invalid_course', 'flat은 기록 없음');
select throws_ok($$select public.submit_time('duel-racer', 'coast', 3, 9000, 9)$$, 'P0001', 'invalid_course', '옛 rev 거부');
reset role;
set local role authenticated;
set local request.jwt.claims = :'B';
select public.submit_time('duel-racer', 'coast', 4, 8000, 9);
select is(public.time_attack_board('duel-racer')->'courses'->2->'top'->0->>'handle',
  'multib', '보드 1위는 가장 짧은 기록');
select is((select jsonb_array_length(public.hall_of_fame('none')->'times')), 2, '명전 times: coast 2명');
-- 고스트(2026-12-03): 갱신될 때만 함께 저장, 1위·내 것 내려받기, 순위 탭
select public.submit_time('duel-racer', 'coast', 4, 7900, 9, 'GHOSTB');
select is(public.time_attack_ghost('duel-racer', 'coast', 'mine')->>'ghost', 'GHOSTB', '내 고스트');
select public.submit_time('duel-racer', 'coast', 4, 8500, 9, 'SLOWER');
select is(public.time_attack_ghost('duel-racer', 'coast', 'mine')->>'ghost', 'GHOSTB', '느린 주행 고스트는 저장 안 함');
select is(public.time_attack_board('duel-racer')->'courses'->2->>'mine_ghost', 'true', '보드에 내 고스트 있음 표시');
select throws_ok($$select public.submit_time('duel-racer', 'coast', 4, 7800, 9, repeat('x', 200001))$$, 'P0001', 'ghost_too_big', '고스트 크기 상한');
reset role;
set local role authenticated;
set local request.jwt.claims = :'A';
select is(public.time_attack_ghost('duel-racer', 'coast', 'top')->>'handle', 'multib', '1위 고스트는 1위 것');
select is(public.time_attack_ghost('duel-racer', 'coast', 'mine'), null, '고스트 없는 옛 기록은 null');
select is(public.time_attack_board('duel-racer')->'courses'->2->'top'->0->>'ghost', 'true', '보드 1위 고스트 있음');
select is((select array_agg(handle order by rank) from public.lb_time_attack('duel-racer', 'coast')), array['multib', 'multia'], '순위 탭: 짧은 순');
select is((select count(*) from public.lb_time_attack('duel-racer', 'flat')), 0::bigint, '순위 탭: 기록 없는 맵은 비었다');
-- 산악 헤어핀 하한(2026-12-03): 사람 기록(약 80초)은 받고, 50초 미만은 거부
select is(public.submit_time('duel-racer', 'touge', 4, 4800, 9)->>'best', '4800', '헤어핀 80초 기록은 받는다');
select throws_ok($$select public.submit_time('duel-racer', 'touge', 4, 2999, 9)$$, 'P0001', 'too_fast', '헤어핀 하한 3000틱');
select is(public.hall_of_fame('none')->'times'->0->>'handle', 'multib', '명전 times 짧은 순');
reset role;

select * from finish();
rollback;
