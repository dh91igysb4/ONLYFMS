-- 게시판 사진: board_post_images·RPC 사진 인자·Storage 버킷 board (설계 2026-11-30 board §3.1)
begin;
select plan(70);

\set A '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}'
\set B '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}'
\set E '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}'
\set F '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}'
\set ua '00000000-0000-0000-0000-0000000000c1'
\set ub '00000000-0000-0000-0000-0000000000c2'
-- A 폴더의 사진 경로
\set a1 '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000001.png'
\set a2 '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000002.jpg'
\set a3 '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000003.png'
\set a4 '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000004.png'
\set a9 '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000009.png'
\set b1 '00000000-0000-0000-0000-0000000000c2/bbbbbbbb-0000-4000-8000-000000000001.png'

-- ---------------------------------------------------------------- fixture (superuser)
-- A·B 승인, E 승인 관리자, F 미승인
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'pa@example.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'pb@example.com'),
  ('00000000-0000-0000-0000-0000000000c5', 'pe@example.com'),
  ('00000000-0000-0000-0000-0000000000c6', 'pf@example.com');
update public.profiles set status = 'approved', handle = 'photoa' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set status = 'approved', handle = 'photob' where id = '00000000-0000-0000-0000-0000000000c2';
update public.profiles set status = 'approved', handle = 'photoe', is_admin = true where id = '00000000-0000-0000-0000-0000000000c5';
update public.profiles set handle = 'photof' where id = '00000000-0000-0000-0000-0000000000c6';

-- ---------------------------------------------------------------- schema
select has_table('public', 'board_post_images', 'board_post_images exists');
select results_eq($$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'board'$$,
  $$values (false, 2097152::bigint, array['image/jpeg', 'image/png'])$$, 'bucket: private, 2MB, JPEG·PNG');

-- ---------------------------------------------------------------- post with images
set local role authenticated;
set local request.jwt.claims = :'A';
select public.board_post('info', '사진 글', E'[[사진:1]]\n설명\n[[사진:2]]',
  jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a1'), jsonb_build_object('n', 2, 'path', :'a2'))) as p1 \gset
select results_eq(format('select num, path from public.board_post_images where post_id = %L order by num', :'p1'),
  format('values (1, %L), (2, %L)', :'a1', :'a2'), 'post: images linked with their numbers');
select public.board_post('chat', '옛 화면', '사진 없음') as p_old \gset
select is((select count(*)::int from public.board_post_images where post_id = :'p_old'), 0,
  'post: three-argument call (old screen) still works, no images');
select lives_ok($$select public.board_post('chat', 'null 사진', '본문', null)$$, 'post: null images ok');
select lives_ok($$select public.board_post('chat', '빈 사진', '본문', '[]'::jsonb)$$, 'post: empty images ok');

-- 잘못된 사진 값
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'b1'))),
  'P0001', 'invalid_images', 'post: someone else''s folder invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', replace(:'a9', '.png', '.gif')))),
  'P0001', 'invalid_images', 'post: gif extension invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'ua' || '/1730000000000.png'))),
  'P0001', 'invalid_images', 'post: non-uuid file name invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'ua' || '/x/aaaaaaaa-0000-4000-8000-000000000001.png'))),
  'P0001', 'invalid_images', 'post: nested folder invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 0, 'path', :'a9'))),
  'P0001', 'invalid_images', 'post: number 0 invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1000, 'path', :'a9'))),
  'P0001', 'invalid_images', 'post: number 1000 invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1.5, 'path', :'a9'))),
  'P0001', 'invalid_images', 'post: fractional number invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', '1', 'path', :'a9'))),
  'P0001', 'invalid_images', 'post: number as text invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a9'), jsonb_build_object('n', 1, 'path', :'a4'))),
  'P0001', 'invalid_images', 'post: duplicate number invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a9'), jsonb_build_object('n', 2, 'path', :'a9'))),
  'P0001', 'invalid_images', 'post: duplicate path invalid_images');
select throws_ok($$select public.board_post('chat', '제목', '본문', '{"n": 1}'::jsonb)$$,
  'P0001', 'invalid_images', 'post: object instead of array invalid_images');
select throws_ok($$select public.board_post('chat', '제목', '본문', '[1, "x"]'::jsonb)$$,
  'P0001', 'invalid_images', 'post: scalar elements invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a1'))),
  'P0001', 'invalid_images', 'post: image already in another post invalid_images');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문',
    (select jsonb_agg(jsonb_build_object('n', i, 'path',
        format('%s/cccccccc-0000-4000-8000-%s.png', :'ua', lpad(i::text, 12, '0')))) from generate_series(1, 51) i)),
  'P0001', 'too_many_images', 'post: 51 images too_many_images');
select public.board_post('chat', '쉰 장', '본문',
  (select jsonb_agg(jsonb_build_object('n', i, 'path',
     format('%s/cccccccc-0000-4000-8000-%s.png', :'ua', lpad(i::text, 12, '0')))) from generate_series(1, 50) i)) as p50 \gset
select is((select count(*)::int from public.board_post_images where post_id = :'p50'), 50, 'post: 50 images ok');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a9'))),
  'P0001', 'invalid_title', 'post: other checks still run first');
select is((select count(*)::int from public.board_post_images where path = :'a9'), 0,
  'post: failed posts link nothing');

-- ---------------------------------------------------------------- update
select is(public.board_update(:'p1', 'info', '사진 글', '고침',
    jsonb_build_array(jsonb_build_object('n', 2, 'path', :'a2'), jsonb_build_object('n', 3, 'path', :'a3'))),
  array[:'a1'], 'update: returns the paths taken out');
select results_eq(format('select num, path from public.board_post_images where post_id = %L order by num', :'p1'),
  format('values (2, %L), (3, %L)', :'a2', :'a3'), 'update: kept numbers stay, new image added');
select is(public.board_update(:'p1', 'info', '사진 글', '고침', null), '{}'::text[], 'update: null images → nothing taken out');
select lives_ok(format('select public.board_update(%L, %L, %L, %L)', :'p1', 'info', '사진 글', '옛 화면 고침'),
  'update: four-argument call (old screen) still works');
select is((select count(*)::int from public.board_post_images where post_id = :'p1'), 2,
  'update: null / old call keeps images');
select is(public.board_update(:'p1', 'info', '사진 글', '고침',
    jsonb_build_array(jsonb_build_object('n', 3, 'path', :'a2'), jsonb_build_object('n', 2, 'path', :'a3'))),
  '{}'::text[], 'update: swapping numbers works');
select results_eq(format('select num, path from public.board_post_images where post_id = %L order by num', :'p1'),
  format('values (2, %L), (3, %L)', :'a3', :'a2'), 'update: numbers swapped');
select throws_ok(format('select public.board_update(%L, %L, %L, %L, %L::jsonb)', :'p1', 'info', '제목', '본문',
    (select jsonb_agg(jsonb_build_object('n', num, 'path', path)) from public.board_post_images where post_id = :'p50' and num = 1)),
  'P0001', 'invalid_images', 'update: image of another post invalid_images');
select throws_ok(format('select public.board_update(%L, %L, %L, %L, %L::jsonb)', :'p1', 'info', '제목', '본문',
    jsonb_build_array(jsonb_build_object('n', 1, 'path', :'b1'))),
  'P0001', 'invalid_images', 'update: someone else''s folder invalid_images');
select is((select count(*)::int from public.board_post_images where post_id = :'p1'), 2,
  'update: failed update changes nothing');
set local request.jwt.claims = :'B';
select throws_ok(format('select public.board_update(%L, %L, %L, %L, %L::jsonb)', :'p1', 'info', '제목', '본문',
    '[]'), 'P0001', 'not_author', 'update: others post not_author');

-- ---------------------------------------------------------------- table RLS
select is((select count(*)::int from public.board_post_images where post_id = :'p1'), 2,
  'rls: another approved user reads image rows');
select throws_ok(format('insert into public.board_post_images (post_id, num, path) values (%L, 9, %L)', :'p1', :'b1'),
  '42501', null, 'rls: no direct insert');
select throws_ok(format('delete from public.board_post_images where post_id = %L', :'p1'),
  '42501', null, 'rls: no direct delete');
set local request.jwt.claims = :'F';
select is((select count(*)::int from public.board_post_images), 0, 'rls: unapproved sees no rows');
select throws_ok(format('select public.board_post(%L, %L, %L, %L::jsonb)', 'chat', '제목', '본문', '[]'),
  'P0001', 'forbidden', 'post: unapproved forbidden');
reset role;
update public.board_posts set deleted_at = now(), title = null, body = null where id = :'p_old';
insert into public.board_post_images (post_id, num, path) values (:'p_old', 1, :'a9');
set local role authenticated;
set local request.jwt.claims = :'B';
select is((select count(*)::int from public.board_post_images where post_id = :'p_old'), 0,
  'rls: rows of a deleted post are hidden');
reset role;
delete from public.board_post_images where post_id = :'p_old';

-- ---------------------------------------------------------------- storage policies
set local role authenticated;
set local request.jwt.claims = :'A';
select lives_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board', :'a2'),
  'storage: A uploads a jpg to own folder');
select lives_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board', :'a9'),
  'storage: A uploads a png to own folder');
select throws_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board', :'b1'),
  '42501', null, 'storage: A cannot upload to B''s folder');
select throws_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board',
    :'ua' || '/x/aaaaaaaa-0000-4000-8000-000000000005.png'),
  '42501', null, 'storage: nested path rejected');
select throws_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board',
    replace(:'a4', '.png', '.gif')),
  '42501', null, 'storage: other extension rejected');
select throws_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board',
    :'ua' || '/photo.png'),
  '42501', null, 'storage: non-uuid file name rejected');
select is((select count(*)::int from storage.objects where bucket_id = 'board'), 2, 'storage: A sees own linked and unlinked');
set local request.jwt.claims = :'F';
select throws_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board',
    '00000000-0000-0000-0000-0000000000c6/ffffffff-0000-4000-8000-000000000001.png'),
  '42501', null, 'storage: unapproved cannot upload');
select is((select count(*)::int from storage.objects where bucket_id = 'board'), 0, 'storage: unapproved sees nothing');
select is(public.board_can_read_path('not-a-uuid/x.png'), false, 'storage: odd path is false, no error');
set local request.jwt.claims = :'B';
select is((select array_agg(name) from storage.objects where bucket_id = 'board'), array[:'a2'],
  'storage: another user sees only the image linked to a live post');
select lives_ok($$delete from storage.objects where bucket_id = 'board'$$, 'storage: B delete runs');
set local request.jwt.claims = :'E';
select is((select count(*)::int from storage.objects where bucket_id = 'board'), 2, 'storage: admin sees all, B deleted nothing');

-- ---------------------------------------------------------------- delete
set local request.jwt.claims = :'A';
select is(public.board_delete(:'p1'), array[:'a2', :'a3'], 'delete: returns the post''s image paths');
select is(public.board_delete(:'p1'), '{}'::text[], 'delete: deleting again returns nothing');
reset role;
select is((select count(*)::int from public.board_post_images where post_id = :'p1'), 0, 'delete: image rows removed');
set local role authenticated;
set local request.jwt.claims = :'B';
select is((select count(*)::int from storage.objects where bucket_id = 'board'), 0,
  'storage: images of a deleted post are hidden from others');
set local request.jwt.claims = :'A';
select lives_ok(format('delete from storage.objects where bucket_id = %L and name = %L', 'board', :'a2'),
  'storage: A deletes own file');
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'board' and name = :'a2'), 0,
  'storage: own file deleted');

-- 관리자가 남의 글을 지우면 관리자에게 경로가 오고, 관리자가 파일을 지운다
set local role authenticated;
set local request.jwt.claims = :'A';
select public.board_post('brag', '자랑', '[[사진:1]]', jsonb_build_array(jsonb_build_object('n', 1, 'path', :'a4'))) as p2 \gset
select lives_ok(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, auth.uid())', 'board', :'a4'),
  'storage: A uploads the image of the new post');
set local request.jwt.claims = :'B';
select throws_ok(format('select public.board_delete(%L)', :'p2'), 'P0001', 'not_author', 'delete: B cannot delete A''s post');
set local request.jwt.claims = :'E';
select is(public.board_delete(:'p2'), array[:'a4'], 'delete: admin gets the paths');
select lives_ok(format('delete from storage.objects where bucket_id = %L and name = %L', 'board', :'a4'),
  'storage: admin delete runs');
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'board' and name = :'a4'), 0,
  'storage: admin deleted A''s file');

-- ---------------------------------------------------------------- privileges
select ok(has_function_privilege('authenticated', 'public.board_post(text, text, text, jsonb)', 'execute'),
  'authenticated can execute board_post');
select ok(not has_function_privilege('anon', 'public.board_update(uuid, text, text, text, jsonb)', 'execute'),
  'anon cannot execute board_update');
select ok(not has_function_privilege('authenticated', 'public._board_images(uuid, jsonb)', 'execute'),
  'authenticated cannot execute _board_images');
select ok(not exists (select 1 from pg_proc where proname = 'board_post' and pronargs = 3
                        and pronamespace = 'public'::regnamespace),
  'old three-argument board_post is gone');
select ok(not has_table_privilege('authenticated', 'public.board_post_images', 'insert'),
  'authenticated has no insert on board_post_images');
select ok(not has_table_privilege('anon', 'public.board_post_images', 'select'), 'anon has no select on board_post_images');

select * from finish();
rollback;
