-- 옛 게시판 DB 지우기 (설계 2026-11-30 board §8)
--
-- 2026-12-01부터 게시판은 저장소 문서(src/platform/board/docs/)만 보여 주고 글쓰기가 없다(§7).
-- 화면이 더 이상 부르지 않는 글 표·RPC·Storage 정책을 지운다. 이미 쓴 글·추천·읽음 기록·사진 연결은 함께 사라진다.
--
-- Storage 버킷 board와 그 안의 파일은 여기서 지우지 않는다. Supabase는 storage 표를 SQL로 직접 지우는 것을 막고,
-- 행만 지우면 실제 파일이 남는다. 정책을 지우면 API 역할은 버킷의 파일을 읽거나 올리거나 지울 수 없게 되고,
-- 버킷은 대시보드 Storage에서 비운 뒤 지운다(docs/deploy-checklist.md "옛 게시판 DB 지우기").

-- ------------------------------------------------------------------ Storage 정책 (board_can_read_path를 쓰므로 함수보다 먼저)
drop policy if exists board_objects_select on storage.objects;
drop policy if exists board_objects_insert on storage.objects;
drop policy if exists board_objects_delete on storage.objects;

-- ------------------------------------------------------------------ 함수 (마지막 정의의 서명)
drop function if exists public.board_list(text, text, int, int);
drop function if exists public.board_get(uuid);
drop function if exists public.board_post(text, text, text, jsonb);
drop function if exists public.board_update(uuid, text, text, text, jsonb);
drop function if exists public.board_delete(uuid);
drop function if exists public.board_like(uuid, boolean);
drop function if exists public.board_pin(uuid, boolean);
drop function if exists public.board_seen();
drop function if exists public.board_has_new();
drop function if exists public.board_can_read_path(text);
drop function if exists public._board_images(uuid, jsonb);
drop function if exists public._board_check(text, text, text);
drop function if exists public._board_body(text);
drop function if exists public._board_title(text);
drop function if exists public._board_categories();

-- ------------------------------------------------------------------ 표 (참조하는 표 먼저, 정책·색인·제약은 함께 지워진다)
drop table if exists public.board_post_images;
drop table if exists public.board_likes;
drop table if exists public.board_reads;
drop table if exists public.board_posts;

-- ------------------------------------------------------------------ 남은 것이 없는지 (서명을 빠뜨렸으면 여기서 실패한다)
do $$
declare
  _left text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into _left
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'board\_%' or p.proname like '\_board\_%');
  if _left is not null then
    raise exception 'board functions left: %', _left;
  end if;

  select string_agg(c.relname, ', ') into _left
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relname like 'board\_%';
  if _left is not null then
    raise exception 'board relations left: %', _left;
  end if;

  select string_agg(policyname, ', ') into _left
  from pg_policies
  where schemaname = 'storage' and policyname like 'board\_%';
  if _left is not null then
    raise exception 'board storage policies left: %', _left;
  end if;
end
$$;
