-- 대전의 판돈과 분리된 자유 플레이 점수·지갑 지급
begin;
select plan(12);

select is((select count(*)::int from public.game_modes where game_id = 'yacht'
  and not (daily or contest or free) and gold_per_point = 0 and gold_score_midpoint is null), 1,
  '기존 대전에는 자유 플레이 보상을 추가하지 않는다');
select is((select count(*)::int from public.game_modes where gold_score_midpoint is not null), 1,
  '기존 점수 게임에는 보상 곡선을 적용하지 않는다');

insert into auth.users(id, email)
select ('11111111-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, 'yacht' || i || '@example.com'
from generate_series(1, 4) i;
update public.profiles set status = 'approved', handle = 'yacht' || right(id::text, 1)
where id::text like '11111111-0000-0000-0000-%';

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-0000-0000-0000-000000000001","role":"authenticated"}';
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('11111111-aaaa-0000-0000-000000000001', auth.uid(), 'yacht-solo', 1, true, 200, 36);
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values ('11111111-aaaa-0000-0000-000000000001', auth.uid(), 'yacht-solo', 1, true, 200, 36)
on conflict (client_id) do nothing;
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values (gen_random_uuid(), auth.uid(), 'yacht-solo', 1, true, 300, 39);
select is((select best_score from public.lb_free('yacht-solo') where handle = 'yacht1'), 300::numeric,
  '제출 간격이 짧아도 순위표는 원점수 최고 기록을 유지한다');
select throws_ok($$insert into public.free_plays (client_id,user_id,game_id,logic_version,solved,score,action_count)
  values (gen_random_uuid(),auth.uid(),'yacht-solo',1,true,1576,39)$$, '23514', null, '이론상 최고점 초과 거부');
select throws_ok($$insert into public.free_plays (client_id,user_id,game_id,logic_version,solved,score,action_count)
  values (gen_random_uuid(),auth.uid(),'yacht-solo',1,true,125.5,13)$$, '23514', null, '소수점 점수 거부');
select throws_ok($$insert into public.free_plays (client_id,user_id,game_id,logic_version,solved,score,action_count)
  values (gen_random_uuid(),auth.uid(),'yacht-solo',1,true,80,12)$$, '23514', null, '미완주 기록 거부');
select throws_ok($$insert into public.free_plays (client_id,user_id,game_id,logic_version,solved,score,action_count)
  values (gen_random_uuid(),auth.uid(),'yacht-solo',1,true,80,40)$$, '23514', null, '굴림 횟수 초과 거부');

set local request.jwt.claims = '{"sub":"11111111-0000-0000-0000-000000000002","role":"authenticated"}';
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values (gen_random_uuid(), auth.uid(), 'yacht-solo', 1, true, 100, 13);
set local request.jwt.claims = '{"sub":"11111111-0000-0000-0000-000000000003","role":"authenticated"}';
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values (gen_random_uuid(), auth.uid(), 'yacht-solo', 1, true, 1575, 39);
set local request.jwt.claims = '{"sub":"11111111-0000-0000-0000-000000000004","role":"authenticated"}';
insert into public.free_plays (client_id, user_id, game_id, logic_version, solved, score, action_count)
values (gen_random_uuid(), auth.uid(), 'yacht-solo', 1, false, 0, 0);
reset role;

select is((select count(*)::int from public.gold_ledger where game_id = 'yacht-solo' and reason = 'free'), 3,
  '재전송·겹친 판·기권은 추가 지급이 없다');
select is((select delta from public.gold_ledger where game_id = 'yacht-solo' and ref = '11111111-aaaa-0000-0000-000000000001'),
  224::bigint, '기준 200점은 224 JWD');
select is((select delta from public.gold_ledger where game_id = 'yacht-solo' and user_id = '11111111-0000-0000-0000-000000000002'),
  49::bigint, '100점은 49 JWD');
select is((select delta from public.gold_ledger where game_id = 'yacht-solo' and user_id = '11111111-0000-0000-0000-000000000003'),
  447::bigint, '1575점은 447 JWD');
select is((select max(score) from public.free_plays where game_id = 'yacht-solo'), 1575::numeric,
  '보상 정규화 이후에도 원점수가 보존된다');
select * from finish();
rollback;
