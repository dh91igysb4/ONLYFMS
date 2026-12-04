-- 밸리 경제 개편 최종 검토 고침 (마이그레이션 20261203101640_valley_review_fixes.sql)
-- C(투자 0) = 8,180, 3C = 24,540. fixture는 superuser.
begin;
select plan(16);

\set b1 '00000000-0000-0000-0000-0000000000b1'
\set b2 '00000000-0000-0000-0000-0000000000b2'
\set b3 '00000000-0000-0000-0000-0000000000b3'
\set b4 '00000000-0000-0000-0000-0000000000b4'
\set b5 '00000000-0000-0000-0000-0000000000b5'

insert into auth.users (id, email) values
  (:'b1', 'vb1@example.com'), (:'b2', 'vb2@example.com'), (:'b3', 'vb3@example.com'), (:'b4', 'vb4@example.com'), (:'b5', 'vb5@example.com');
update public.profiles set status = 'approved' where id in (:'b1', :'b2', :'b3', :'b4', :'b5');

-- ---------------------------------------------------------------- 1) reward: 활동 한도 밖, 전액 (R14)
select lives_ok($$ insert into public.gold_ledger (user_id, delta, balance_after, reason, ref)
  values ('00000000-0000-0000-0000-0000000000b5', 1, 1, 'reward', 'x') $$, 'gold_ledger: reward reason 허용');
insert into public.wallets (user_id, allowance, allowance_at) values (:'b1', 0, now() - interval '1 hour');
select public._gold_move(:'b1', 20000, 'reward', 'r1', 'fishing');
select is((select delta from public.gold_ledger where user_id = :'b1' and ref = 'r1'), 20000::bigint, 'reward: 한도 0이어도 전액');
select ok((select raw_delta is null from public.gold_ledger where user_id = :'b1' and ref = 'r1'), 'reward: raw_delta 없음');
select is((select allowance from public.wallets where user_id = :'b1'), 0::bigint, 'reward: allowance를 건드리지 않는다');
select ok((select allowance_at < now() - interval '59 minutes' from public.wallets where user_id = :'b1'), 'reward: allowance_at도 그대로');
select public._gold_move(:'b1', 20000, 'reward', 'r1', 'fishing');
select is((select count(*) from public.gold_ledger where user_id = :'b1' and reason = 'reward'), 1::bigint, 'reward: 같은 ref는 한 번만');

-- ---------------------------------------------------------------- 2) 기존 지갑 전환 (설계 §4.4)
-- 하네스는 빈 DB에 마이그레이션을 다 적용한 뒤 테스트를 돌리므로 "마이그레이션 전에 있던 지갑"을 만들 수 없다.
-- 그래서 같은 문장(마이그레이션의 update, economy.test.ts가 파일에 그대로 있는지 본다)을 옛 모양 지갑(allowance_at null)에 다시 돌려 결과를 본다.
insert into public.wallets (user_id, balance, allowance, allowance_at) values (:'b2', 777, 0, null);
insert into public.wallets (user_id, allowance, allowance_at) values (:'b3', 123, now() - interval '5 hours');
update public.wallets set allowance = 0, allowance_at = now() - interval '1 day' where allowance_at is null;
select is(public._allowance_now(:'b2', now()), 24540::bigint, '기존 지갑: 배포 직후 하루치 C');
select is((select balance from public.wallets where user_id = :'b2'), 777::bigint, '기존 지갑: 잔액 그대로');
select is((select allowance from public.wallets where user_id = :'b3'), 123::bigint, '이미 한도 시각이 있는 지갑은 그대로');
-- 배포 뒤 이틀 더 쉬면 3일치까지 쌓인다(null로 두면 첫 지급까지 하루치뿐)
update public.wallets set allowance_at = allowance_at - interval '2 days' where user_id = :'b2';
select is(public._allowance_now(:'b2', now()), 73620::bigint, '기존 지갑: 이틀 더 지나면 3C');
update public.wallets set allowance_at = allowance_at - interval '5 days' where user_id = :'b2';
select is(public._allowance_now(:'b2', now()), 73620::bigint, '기존 지갑: 더 지나도 3C 상한');
-- 마이그레이션 뒤에 생긴 지갑은 null 그대로 → 첫 지급이 C로 시작
select public._gold_move(:'b4', 24540, 'world', 'n1');
select is((select delta from public.gold_ledger where user_id = :'b4' and ref = 'n1'), 24540::bigint, '새 지갑: 첫 지급 C까지 전액');

-- ---------------------------------------------------------------- 3) allowance_at은 뒤로 가지 않는다
insert into public.wallets (user_id, allowance, allowance_at) values (:'b5', 400, now() + interval '1 hour');
select public._gold_move(:'b5', 100, 'free', 'f1');
select is((select allowance from public.wallets where user_id = :'b5'), 300::bigint, '미래 시각 지갑: 한도 400 → 100 차감');
select ok((select allowance_at > now() + interval '59 minutes' from public.wallets where user_id = :'b5'), 'allowance_at이 now()로 되돌아가지 않는다');
select ok((select allowance_at = now() from public.wallets where user_id = :'b4'), 'null 지갑은 첫 지급 시각(now())을 쓴다');

-- ---------------------------------------------------------------- 4) free_plays 색인
select has_index('public', 'free_plays', 'free_plays_user_played_idx', array['user_id', 'played_at'], 'free_plays (user_id, played_at) 색인');

select * from finish();
rollback;
