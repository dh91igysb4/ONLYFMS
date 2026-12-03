-- 도전과제 보너스 삭제 (밸리 경제 개편 Task 3): _free_bonus_pct·user_free_bonus는 없고, game_records 'free_bonus'는 지급에 영향이 없다.
-- 자유 플레이 지급은 진행 배율(econ_invest)로 곱한다(상세는 29_valley_free_gold). 판당 상한만 남고 게임별 하루 상한은 없다.
begin;
select plan(13);

\set u1 '00000000-0000-0000-0000-0000000000e1'
\set u2 '00000000-0000-0000-0000-0000000000e2'
\set U1 '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}'

insert into auth.users (id, email) values (:'u1', 'fb1@example.com'), (:'u2', 'fb2@example.com');
update public.profiles set status = 'approved', handle = 'fbone' where id = :'u1';
update public.profiles set status = 'approved', handle = 'fbtwo' where id = :'u2';

insert into public.game_modes (game_id, daily, contest, free) values ('g-fb', false, false, true);
update public.game_modes set gold_per_point = 10, gold_play_cap = 50, gold_daily_cap = 120 where game_id = 'g-fb';

-- ---------------------------------------------------------------- 옛 함수·키는 없다
select hasnt_function('public', '_free_bonus_pct', array['uuid'], '_free_bonus_pct 삭제');
select hasnt_function('public', 'user_free_bonus', array['text'], 'user_free_bonus 삭제');
select has_function('public', 'user_econ_rate', array['text'], 'has user_econ_rate');
select ok(position('free_bonus' in pg_get_functiondef('public._free_plays_gold()'::regprocedure)) = 0,
  '트리거에 보너스 없음');
select ok(position('gold_daily_cap' in pg_get_functiondef('public._free_plays_gold()'::regprocedure)) = 0,
  '트리거에 게임별 하루 상한 없음');
select ok(position('free_bonus' in pg_get_functiondef('public._gold_move(uuid,bigint,text,text,text,text)'::regprocedure)) = 0,
  '_gold_move에 보너스 없음');
select ok(not exists (select 1 from pg_proc p where p.proname in ('_contest_payouts', '_contest_enter', 'settle_due')
            and position('free_bonus' in pg_get_functiondef(p.oid)) > 0),
  '데일리 상금·참가비 함수에 보너스 없음');

-- ---------------------------------------------------------------- free_bonus 기록은 지급에 영향이 없다
insert into public.game_records (user_id, game_id, key, value) values (:'u1', 'w-a', 'free_bonus', 400);
set local role authenticated;
set local request.jwt.claims = :'U1';
select throws_ok($$insert into public.game_records (user_id, game_id, key, value) values (auth.uid(), 'w-b', 'free_bonus', 400)$$,
  '42501', null, 'authenticated: game_records insert 거부');
select is((public.my_wallet() ->> 'free_bonus_pct')::int, 0, 'my_wallet.free_bonus_pct는 항상 0 (옛 화면 호환)');
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('22222222-0000-0000-0000-000000000001', :'u1', 'g-fb', 1, false, 3, 3);
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('22222222-0000-0000-0000-000000000002', :'u1', 'g-fb', 1, false, 9, 3);
reset role;
select is((select delta from public.gold_ledger where ref = '22222222-0000-0000-0000-000000000001'), 30::bigint, 'free_bonus 400이어도 30 그대로');
select is((select delta from public.gold_ledger where ref = '22222222-0000-0000-0000-000000000002'), 50::bigint, '판당 상한 50 그대로');

-- 게임별 하루 상한(120)은 없다: 세 번째·네 번째 판도 50
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count) values
  ('22222222-0000-0000-0000-000000000003', :'u1', 'g-fb', 1, false, 9, 3),
  ('22222222-0000-0000-0000-000000000004', :'u1', 'g-fb', 1, false, 9, 3);
select is((select array_agg(delta order by id)::text from public.gold_ledger where user_id = :'u1' and reason = 'free'),
  '{30,50,50,50}', '게임별 하루 상한 120이 없어 50이 이어진다');

-- world 골드는 그대로
select is((select delta from public.gold_ledger where ref = '22222222-0000-0000-0000-000000000004') + public._gold_move(:'u2', 100, 'world', 'fb-w1', 'w-a'),
  150::bigint, 'world +100은 그대로 100');

select * from finish();
rollback;
