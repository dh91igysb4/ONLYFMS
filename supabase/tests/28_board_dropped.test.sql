-- 옛 게시판 DB가 지워졌는지 (설계 2026-11-30 board §8, 마이그레이션 drop_board)
begin;
select plan(7);

select hasnt_table('public', 'board_posts', 'board_posts is dropped');
select hasnt_table('public', 'board_likes', 'board_likes is dropped');
select hasnt_table('public', 'board_reads', 'board_reads is dropped');
select hasnt_table('public', 'board_post_images', 'board_post_images is dropped');

select is(
  (select count(*)::int from pg_proc
   where pronamespace = 'public'::regnamespace and (proname like 'board\_%' or proname like '\_board\_%')),
  0, 'no board_* / _board_* functions left');

select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and policyname like 'board\_%'),
  0, 'no board storage policies left');

-- 버킷은 대시보드에서 비우고 지운다. 정책이 없으니 API 역할은 board 버킷 파일을 볼 수 없다
insert into storage.objects (bucket_id, name)
values ('board', '00000000-0000-0000-0000-0000000000c1/aaaaaaaa-0000-4000-8000-000000000001.png');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'board'), 0, 'board bucket files are not visible');
reset role;

select * from finish();
rollback;
