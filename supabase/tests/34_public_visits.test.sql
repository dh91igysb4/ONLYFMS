-- 공개 보기 방명록: 로그인 없이 쓰기, 관리자만 읽기
begin;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'user@example.com');
update public.profiles set is_admin = true, status = 'approved' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set status = 'approved' where id = '00000000-0000-0000-0000-0000000000b2';

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select lives_ok($$select public.log_public_visit('campus-3d', '  홍길동  ')$$, 'anon can sign the guestbook');
select throws_ok($$select public.log_public_visit('campus-3d', '   ')$$, 'P0001', 'visit_name_invalid', 'blank name is rejected');
select throws_ok($$select public.log_public_visit('campus-3d', repeat('가', 21))$$, 'P0001', 'visit_name_invalid', 'name over 20 chars is rejected');
select throws_ok($$select public.log_public_visit('Campus 3D', '홍길동')$$, 'P0001', 'unknown_game', 'bad game id is rejected');
select throws_ok($$select * from public.public_visits$$, '42501', null, 'anon cannot read the table');
select throws_ok($$select * from public.admin_public_visits()$$, '42501', null, 'anon cannot call the admin list');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select * from public.admin_public_visits()$$, 'P0001', 'forbidden', 'non-admin cannot read visits');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select name from public.admin_public_visits() limit 1), '홍길동', 'admin sees the trimmed name');
select is((select game_id from public.admin_public_visits() limit 1), 'campus-3d', 'admin sees the game');

select * from finish();
rollback;
