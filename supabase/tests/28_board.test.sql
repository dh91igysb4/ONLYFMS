-- 게시판: 테이블·RLS·RPC (설계 2026-11-30 board)
-- 한 트랜잭션 안에서 now()는 고정이다. 정렬·하루 제한·새 글 표시는 소유자 권한으로 시각을 과거로 밀어 확인한다.
begin;
select plan(99);

\set A '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}'
\set B '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}'
\set C '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}'
\set E '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}'
\set F '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}'
\set ua '00000000-0000-0000-0000-0000000000b1'
\set ub '00000000-0000-0000-0000-0000000000b2'
\set uc '00000000-0000-0000-0000-0000000000b3'
\set ue '00000000-0000-0000-0000-0000000000b5'
-- 목록 시험용 글 (소유자 권한으로 직접 넣는다)
\set q1 'b0a00000-0000-0000-0000-000000000001'
\set q2 'b0a00000-0000-0000-0000-000000000002'
\set q3 'b0a00000-0000-0000-0000-000000000003'
\set q4 'b0a00000-0000-0000-0000-000000000004'
\set q5 'b0a00000-0000-0000-0000-000000000005'

-- ---------------------------------------------------------------- fixture (superuser)
-- A·B·C 승인, E 승인 관리자, F 미승인
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'ba@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'bb@example.com'),
  ('00000000-0000-0000-0000-0000000000b3', 'bc@example.com'),
  ('00000000-0000-0000-0000-0000000000b5', 'be@example.com'),
  ('00000000-0000-0000-0000-0000000000b6', 'bf@example.com');
update public.profiles set status = 'approved', handle = 'boarda' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set status = 'approved', handle = 'boardb' where id = '00000000-0000-0000-0000-0000000000b2';
update public.profiles set status = 'approved', handle = 'boardc' where id = '00000000-0000-0000-0000-0000000000b3';
update public.profiles set status = 'approved', handle = 'boarde', is_admin = true where id = '00000000-0000-0000-0000-0000000000b5';
update public.profiles set handle = 'boardf' where id = '00000000-0000-0000-0000-0000000000b6';

-- ---------------------------------------------------------------- schema
select has_table('public', 'board_posts', 'board_posts exists');
select has_table('public', 'board_likes', 'board_likes exists');
select has_table('public', 'board_reads', 'board_reads exists');

-- ---------------------------------------------------------------- post
set local role authenticated;
set local request.jwt.claims = :'A';
select public.board_post('chat', '첫 글', '안녕하세요') as p_a1 \gset
select isnt(:'p_a1'::uuid, null, 'post: A writes a post');
select public.board_post('question', E'  두 줄\n  제목  ', E'  본문\n\n둘째 줄  ') as p_a2 \gset
select is((select title from public.board_posts where id = :'p_a2'), '두 줄 제목',
  'post: title whitespace collapsed and trimmed');
select is((select body from public.board_posts where id = :'p_a2'), E'본문\n\n둘째 줄',
  'post: body trimmed, inner newlines kept');
select throws_ok($$select public.board_post('nope', '제목', '본문')$$,
  'P0001', 'invalid_category', 'post: unknown category invalid_category');
select throws_ok($$select public.board_post(null, '제목', '본문')$$,
  'P0001', 'invalid_category', 'post: null category invalid_category');
select throws_ok($$select public.board_post('chat', E' \n ', '본문')$$,
  'P0001', 'invalid_title', 'post: blank title invalid_title');
select throws_ok($$select public.board_post('chat', repeat('가', 61), '본문')$$,
  'P0001', 'invalid_title', 'post: 61-char title invalid_title');
select lives_ok($$select public.board_post('chat', repeat('가', 60), '본문')$$, 'post: 60-char title ok');
select throws_ok($$select public.board_post('chat', '제목', '   ')$$,
  'P0001', 'invalid_body', 'post: blank body invalid_body');
select throws_ok($$select public.board_post('chat', '제목', repeat('x', 20001))$$,
  'P0001', 'invalid_body', 'post: 20001-char body invalid_body');
select lives_ok($$select public.board_post('chat', '제목', repeat('x', 20000))$$, 'post: 20000-char body ok');
select public.board_post('info', '<b>굵게</b>', E'<script>x</script>\n😀') as p_a3 \gset
select results_eq(format('select title, body from public.board_posts where id = %L', :'p_a3'),
  $$values ('<b>굵게</b>'::text, E'<script>x</script>\n😀'::text)$$, 'post: markup and emoji stored verbatim');

set local request.jwt.claims = :'F';
select throws_ok($$select public.board_post('chat', '제목', '본문')$$, 'P0001', 'forbidden', 'post: unapproved forbidden');
select throws_ok($$select public.board_post('nope', '', '')$$,
  'P0001', 'forbidden', 'post: unapproved is forbidden before input checks');
select throws_ok($$select * from public.board_list()$$, 'P0001', 'forbidden', 'list: unapproved forbidden');
select throws_ok(format('select * from public.board_get(%L)', :'p_a1'), 'P0001', 'forbidden', 'get: unapproved forbidden');
select throws_ok($$select public.board_seen()$$, 'P0001', 'forbidden', 'seen: unapproved forbidden');
select throws_ok($$select public.board_has_new()$$, 'P0001', 'forbidden', 'has_new: unapproved forbidden');
select is((select count(*)::int from public.board_posts), 0, 'select rls: unapproved sees no rows in the table');

-- ---------------------------------------------------------------- list fixtures
-- 위 글은 지워 두고(하루 제한에는 남는다) 시각이 정해진 글 다섯 개로 목록을 본다
reset role;
update public.board_posts set deleted_at = now(), title = null, body = null where user_id = :'ua';
insert into public.board_posts (id, user_id, category, title, body, created_at) values
  (:'q1', :'ua', 'chat',     '하나', '하나 본문', now() - interval '5 hours'),
  (:'q2', :'ub', 'question', '둘',   '둘 본문',   now() - interval '4 hours'),
  (:'q3', :'ua', 'brag',     '셋',   '셋 본문',   now() - interval '3 hours'),
  (:'q4', :'ub', 'chat',     '넷',   '넷 본문',   now() - interval '2 hours'),
  (:'q5', :'ue', 'info',     '다섯', '다섯 본문', now() - interval '1 hour');
set local role authenticated;

-- ---------------------------------------------------------------- list · get
set local request.jwt.claims = :'B';
select results_eq($$select id from public.board_list()$$,
  format('values (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid)', :'q5', :'q4', :'q3', :'q2', :'q1'),
  'list: newest first, deleted posts left out');
select results_eq($$select id from public.board_list('chat')$$,
  format('values (%L::uuid), (%L::uuid)', :'q4', :'q1'), 'list: category filter');
select results_eq($$select id from public.board_list(null, 'new', 1, 2)$$,
  format('values (%L::uuid), (%L::uuid)', :'q4', :'q3'), 'list: offset and limit');
select is((select count(*)::int from public.board_list(null, 'new', 0, 0)), 1, 'list: limit below 1 becomes 1');
select is((select count(*)::int from public.board_list(null, null, -5, null)), 5, 'list: null sort/limit, negative offset');
select throws_ok($$select * from public.board_list('nope')$$, 'P0001', 'invalid_category', 'list: bad category');
select throws_ok($$select * from public.board_list(null, 'hot')$$, 'P0001', 'invalid_sort', 'list: bad sort');
select results_eq(
  format('select title, handle, mine, liked, likes, pinned, edited_at is null from public.board_list() where id = %L', :'q2'),
  $$values ('둘'::text, 'boardb'::text, true, false, 0, false, true)$$, 'list: own post row');
select results_eq(
  format('select title, body, category, handle, mine from public.board_get(%L)', :'q1'),
  $$values ('하나'::text, '하나 본문'::text, 'chat'::text, 'boarda'::text, false)$$, 'get: others post with body');
select throws_ok($$select * from public.board_get(gen_random_uuid())$$, 'P0001', 'not_found', 'get: unknown id not_found');
select is((select count(*)::int from public.board_posts where deleted_at is null), 5, 'select rls: approved user reads the table');
select throws_ok($$insert into public.board_posts (user_id, category, title, body) values (auth.uid(), 'chat', 'x', 'y')$$,
  '42501', null, 'no direct writes: insert denied');
select throws_ok(format('update public.board_posts set title = %L where id = %L', '바꿈', :'q2'),
  '42501', null, 'no direct writes: update denied');
select throws_ok(format('insert into public.board_likes (post_id, user_id) values (%L, auth.uid())', :'q2'),
  '42501', null, 'no direct writes: like insert denied');

-- ---------------------------------------------------------------- like
set local request.jwt.claims = :'A';
select is(public.board_like(:'q2', true), 1, 'like: A likes q2');
select is(public.board_like(:'q2', true), 1, 'like: liking again is idempotent');
set local request.jwt.claims = :'C';
select is(public.board_like(:'q2', true), 2, 'like: C likes q2');
select is(public.board_like(:'q4', true), 1, 'like: C likes q4');
select results_eq($$select id from public.board_list(null, 'likes')$$,
  format('values (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid)', :'q2', :'q4', :'q5', :'q3', :'q1'),
  'list: likes sort, ties by newest');
set local request.jwt.claims = :'A';
select results_eq(format('select likes, liked from public.board_list() where id = %L', :'q2'),
  $$values (2, true)$$, 'list: A sees count and own like');
select is(public.board_like(:'q2', false), 1, 'like: A unlikes');
select is(public.board_like(:'q2', false), 1, 'like: unliking again is idempotent');
select is(public.board_like(:'q1', true), 1, 'like: author may like own post');
select throws_ok($$select public.board_like(gen_random_uuid(), true)$$, 'P0001', 'not_found', 'like: unknown id not_found');
set local request.jwt.claims = :'C';
select results_eq(format('select likes, liked from public.board_get(%L)', :'q2'),
  $$values (1, true)$$, 'get: likes and liked');

-- ---------------------------------------------------------------- update
set local request.jwt.claims = :'A';
select lives_ok(format('select public.board_update(%L, %L, %L, %L)', :'q1', 'info', '  고친 제목 ', E'고친 본문\n '),
  'update: author edits');
select results_eq(format('select category, title, body, edited_at = now() from public.board_posts where id = %L', :'q1'),
  $$values ('info'::text, '고친 제목'::text, '고친 본문'::text, true)$$, 'update: stored normalized with edited_at');
select throws_ok(format('select public.board_update(%L, %L, %L, %L)', :'q1', 'chat', '', '본문'),
  'P0001', 'invalid_title', 'update: blank title invalid_title');
select throws_ok(format('select public.board_update(%L, %L, %L, %L)', :'q1', 'nope', '제목', '본문'),
  'P0001', 'invalid_category', 'update: bad category');
select throws_ok(format('select public.board_update(%L, %L, %L, %L)', :'q2', 'chat', '남의 글', '본문'),
  'P0001', 'not_author', 'update: others post not_author');
select throws_ok($$select public.board_update(gen_random_uuid(), 'chat', '제목', '본문')$$,
  'P0001', 'not_found', 'update: unknown id not_found');
set local request.jwt.claims = :'E';
select throws_ok(format('select public.board_update(%L, %L, %L, %L)', :'q1', 'chat', '관리자', '본문'),
  'P0001', 'not_author', 'update: admin cannot edit others post');

-- ---------------------------------------------------------------- pin
set local request.jwt.claims = :'A';
select throws_ok(format('select public.board_pin(%L, true)', :'q1'), 'P0001', 'forbidden', 'pin: non-admin forbidden');
set local request.jwt.claims = :'E';
select lives_ok(format('select public.board_pin(%L, true)', :'q1'), 'pin: admin pins q1');
select lives_ok(format('select public.board_pin(%L, true)', :'q3'), 'pin: admin pins q3');
reset role;
update public.board_posts set pinned_at = now() - interval '30 minutes' where id = :'q1';
update public.board_posts set pinned_at = now() - interval '1 hour' where id = :'q3';
set local role authenticated;
set local request.jwt.claims = :'B';
select results_eq($$select id from public.board_list()$$,
  format('values (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid)', :'q1', :'q3', :'q5', :'q4', :'q2'),
  'list: pinned first (latest pin first), then newest');
select results_eq($$select id from public.board_list(null, 'likes')$$,
  format('values (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid), (%L::uuid)', :'q1', :'q3', :'q4', :'q2', :'q5'),
  'list: pinned first in likes sort too (q4·q2 tie by newest)');
select results_eq($$select id from public.board_list('question')$$,
  format('values (%L::uuid), (%L::uuid), (%L::uuid)', :'q1', :'q3', :'q2'), 'list: pinned posts shown in every category');
select results_eq(format('select pinned from public.board_get(%L)', :'q1'), $$values (true)$$, 'get: pinned flag');
set local request.jwt.claims = :'E';
select lives_ok(format('select public.board_pin(%L, true)', :'q1'), 'pin: pinning again ok');
select is((select pinned_at from public.board_posts where id = :'q1'), now() - interval '30 minutes',
  'pin: pinning again keeps the pin time');
select lives_ok(format('select public.board_pin(%L, false)', :'q3'), 'pin: admin unpins q3');
select is((select pinned_at from public.board_posts where id = :'q3'), null::timestamptz, 'pin: unpinned');
select throws_ok($$select public.board_pin(gen_random_uuid(), true)$$, 'P0001', 'not_found', 'pin: unknown id not_found');

-- ---------------------------------------------------------------- delete
set local request.jwt.claims = :'B';
select throws_ok(format('select public.board_delete(%L)', :'q1'), 'P0001', 'not_author', 'delete: others post not_author');
set local request.jwt.claims = :'A';
select lives_ok(format('select public.board_delete(%L)', :'q1'), 'delete: author deletes');
select results_eq(
  format('select deleted_at = now(), title, body, pinned_at from public.board_posts where id = %L', :'q1'),
  $$values (true, null::text, null::text, null::timestamptz)$$, 'delete: soft delete clears title, body and pin');
select lives_ok(format('select public.board_delete(%L)', :'q1'), 'delete: deleting again is silent');
select is((select count(*)::int from public.board_list() where id = :'q1'), 0, 'delete: gone from the list');
select throws_ok(format('select * from public.board_get(%L)', :'q1'), 'P0001', 'not_found', 'delete: get not_found');
select throws_ok(format('select public.board_like(%L, true)', :'q1'), 'P0001', 'not_found', 'delete: like not_found');
select throws_ok(format('select public.board_update(%L, %L, %L, %L)', :'q1', 'chat', '제목', '본문'),
  'P0001', 'not_found', 'delete: update not_found');
select throws_ok($$select public.board_delete(gen_random_uuid())$$, 'P0001', 'not_found', 'delete: unknown id not_found');
set local request.jwt.claims = :'E';
select throws_ok(format('select public.board_pin(%L, true)', :'q1'), 'P0001', 'not_found', 'delete: pin not_found');
select lives_ok(format('select public.board_delete(%L)', :'q4'), 'delete: admin deletes others post');
select is((select count(*)::int from public.board_list() where id = :'q4'), 0, 'delete: admin-deleted post gone');

-- ---------------------------------------------------------------- seen · has_new
-- 남은 글: q2(B, -4h) q3(A, -3h) q5(E, -1h)
set local request.jwt.claims = :'C';
select ok(public.board_has_new(), 'has_new: never seen and others posts exist');
select is(public.board_seen(), null::timestamptz, 'seen: first call returns null');
select ok(not public.board_has_new(), 'has_new: nothing newer than seen');
select is(public.board_seen(), now(), 'seen: second call returns the previous seen time');
reset role;
update public.board_reads set seen_at = now() - interval '90 minutes' where user_id = :'uc';
insert into public.board_reads (user_id, seen_at) values (:'ue', now() - interval '90 minutes');
set local role authenticated;
select ok(public.board_has_new(), 'has_new: a post newer than seen');
set local request.jwt.claims = :'E';
select ok(not public.board_has_new(), 'has_new: own posts do not count');
select lives_ok(format('select public.board_delete(%L)', :'q5'), 'has_new: admin deletes the newer post');
set local request.jwt.claims = :'C';
select ok(not public.board_has_new(), 'has_new: deleted posts do not count');
select is((select count(*)::int from public.board_reads), 1, 'select rls: board_reads shows only own row');

-- ---------------------------------------------------------------- daily limit
-- C: 20개까지, 지운 글도 세고, 24시간 지나면 다시 쓴다
select lives_ok($q$do $$ begin
  for i in 1..20 loop
    perform public.board_post('chat', '도배 ' || i, '본문 ' || i);
  end loop;
end $$ $q$, 'limit: 20 posts within 24h ok');
select throws_ok($$select public.board_post('chat', '스물한 번째', '본문')$$, 'P0001', 'too_many', 'limit: 21st too_many');
select lives_ok($$select public.board_delete((select id from public.board_posts where user_id = auth.uid() limit 1))$$,
  'limit: delete one');
select throws_ok($$select public.board_post('chat', '지워도 센다', '본문')$$, 'P0001', 'too_many',
  'limit: deleted posts still count');
reset role;
update public.board_posts set created_at = now() - interval '25 hours' where user_id = :'uc';
set local role authenticated;
select lives_ok($$select public.board_post('chat', '하루 지난 뒤', '본문')$$, 'limit: posts older than 24h do not count');

-- ---------------------------------------------------------------- privileges
reset role;
select ok(not has_function_privilege('anon', 'public.board_post(text, text, text, jsonb)', 'execute'), 'anon cannot execute board_post');
select ok(not has_function_privilege('anon', 'public.board_list(text, text, int, int)', 'execute'), 'anon cannot execute board_list');
select ok(has_function_privilege('authenticated', 'public.board_list(text, text, int, int)', 'execute'),
  'authenticated can execute board_list');
select ok(not has_function_privilege('authenticated', 'public._board_check(text, text, text)', 'execute'),
  'authenticated cannot execute _board_check');
select ok(not has_table_privilege('authenticated', 'public.board_posts', 'insert'), 'authenticated has no insert on board_posts');
select ok(not has_table_privilege('authenticated', 'public.board_reads', 'update'), 'authenticated has no update on board_reads');
select ok(not has_table_privilege('anon', 'public.board_posts', 'select'), 'anon has no select on board_posts');

select * from finish();
rollback;
