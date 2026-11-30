-- 게시판 사진: 글 본문 안에 사진을 놓는다 (설계 2026-11-30 board §3.1)
--
-- 원칙
--   * 사진 파일은 비공개 Storage 버킷 board, 경로 <올린 사람 id>/<무작위 uuid>.(jpg|png). 한 장 2MB, JPEG·PNG만.
--     화면이 먼저 올리고(글이 아직 없으므로 경로에 글 id가 없다) 글을 저장할 때 경로를 함께 보낸다.
--   * 글과 사진을 잇는 표 board_post_images(post_id, num, path)는 RLS로 읽고(승인 사용자, 지우지 않은 글),
--     쓰기는 board_post·board_update·board_delete RPC로만. num은 본문 줄 [[사진:num]]이 가리키는 번호로,
--     글 안에서 바뀌지 않는다(사진을 빼도 다른 사진 번호는 그대로). 글 하나에 50장까지.
--   * 파일은 승인 사용자가 "지우지 않은 글에 이어진 것"만 읽는다. 아직 잇지 않았거나 글에서 뺀 파일은
--     올린 사람(과 관리자)만 본다 → 지운 글·뺀 사진은 남이 못 본다.
--   * 고치기·지우기에서 글에서 떨어진 경로를 돌려준다 → 화면이 Storage 파일을 지운다(올린 사람·관리자만 지울 수 있다).
--   * board_post·board_update에 p_images를 더하면서 옛 함수를 지운다(같은 이름 두 벌이면 인자 이름 호출이 모호해진다).
--     p_images는 기본값이 있어 옛 화면(배포 사이)의 호출도 그대로 된다. board_update의 null은 "사진 그대로"다.
--   * 오류는 raise exception using errcode = 'P0001', message = '<code>'.

-- ------------------------------------------------------------------ table
create table public.board_post_images (
  post_id    uuid not null references public.board_posts (id) on delete cascade,
  num        int not null,
  path       text primary key,
  created_at timestamptz not null default now(),
  constraint board_post_images_num check (num between 1 and 999),
  constraint board_post_images_path check (
    path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$'),
  constraint board_post_images_post_num unique (post_id, num)
);

alter table public.board_post_images enable row level security;

create policy board_post_images_select on public.board_post_images
  for select to authenticated
  using (public.is_approved()
         and exists (select 1 from public.board_posts b where b.id = post_id and b.deleted_at is null));
-- insert/update/delete 정책 없음 = 브라우저 직접 쓰기 불가

-- ------------------------------------------------------------------ helpers (RPC 안에서만)
-- p_images(jsonb 배열 [{ "n": 1, "path": "<p_uid>/<uuid>.png" }, …])를 검사해 행으로 돌려준다. null이면 빈 결과.
-- 경로는 p_uid 폴더만, 번호·경로는 겹치지 않게, 50장까지.
create function public._board_images(p_uid uuid, p_images jsonb)
returns table (img_num int, img_path text)
language plpgsql immutable set search_path = public as $$
declare
  v_re text := '^' || p_uid::text
    || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$';
begin
  if p_images is null or jsonb_typeof(p_images) = 'null' then
    return;
  end if;
  if jsonb_typeof(p_images) <> 'array' then
    raise exception using errcode = 'P0001', message = 'invalid_images';
  end if;
  if jsonb_array_length(p_images) > 50 then
    raise exception using errcode = 'P0001', message = 'too_many_images';
  end if;
  -- 형 변환 없이 검사한다(잘못된 값에서 변환 오류가 먼저 나지 않게)
  if exists (
    select 1 from jsonb_array_elements(p_images) e
     where not coalesce(
             jsonb_typeof(e) = 'object'
             and jsonb_typeof(e -> 'n') = 'number'
             and (e ->> 'n') ~ '^[1-9][0-9]{0,2}$'
             and jsonb_typeof(e -> 'path') = 'string'
             and (e ->> 'path') ~ v_re,
             false))
  then
    raise exception using errcode = 'P0001', message = 'invalid_images';
  end if;
  if (select count(distinct e ->> 'n') <> count(*) or count(distinct e ->> 'path') <> count(*)
        from jsonb_array_elements(p_images) e) then
    raise exception using errcode = 'P0001', message = 'invalid_images';
  end if;
  return query
    select (e ->> 'n')::int, e ->> 'path' from jsonb_array_elements(p_images) e;
end
$$;

-- Storage 읽기 정책용: 승인 사용자 + (내 폴더 또는 관리자 또는 지우지 않은 글에 이어진 사진)
create function public.board_can_read_path(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_approved() and (
    (storage.foldername(p_name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.board_post_images i
                 join public.board_posts b on b.id = i.post_id
                where i.path = p_name and b.deleted_at is null))
$$;

-- ------------------------------------------------------------------ RPC: 쓰기 (사진을 더한 판)
drop function public.board_post(text, text, text);
drop function public.board_update(uuid, text, text, text);
drop function public.board_delete(uuid);

create function public.board_post(p_category text, p_title text, p_body text, p_images jsonb default '[]'::jsonb)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_title text := public._board_title(p_title);
  v_body  text := public._board_body(p_body);
  v_id    uuid;
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  perform public._board_check(p_category, v_title, v_body);
  perform public._board_images(v_uid, p_images);

  -- 같은 사용자의 동시 요청이 개수 검사를 함께 통과하지 않게 사용자별로 줄 세운다. 지운 글도 센다.
  perform pg_advisory_xact_lock(hashtextextended('board:' || v_uid::text, 0));
  if (select count(*) from public.board_posts b
       where b.user_id = v_uid and b.created_at > now() - interval '24 hours') >= 20 then
    raise exception using errcode = 'P0001', message = 'too_many';
  end if;
  -- 이미 다른 글에 이어진 사진은 쓸 수 없다(위 잠금이 같은 사람의 동시 요청을 줄 세운다)
  if exists (select 1 from public._board_images(v_uid, p_images) n
               join public.board_post_images i on i.path = n.img_path) then
    raise exception using errcode = 'P0001', message = 'invalid_images';
  end if;

  insert into public.board_posts (user_id, category, title, body)
  values (v_uid, p_category, v_title, v_body)
  returning board_posts.id into v_id;
  insert into public.board_post_images (post_id, num, path)
  select v_id, n.img_num, n.img_path from public._board_images(v_uid, p_images) n;
  return v_id;
end
$$;

-- 본인만 고친다(관리자도 남의 글은 못 고친다). p_images는 고친 뒤의 사진 전부, null이면 사진은 그대로.
-- 글에서 떨어진 사진 경로를 돌려준다(화면이 파일을 지운다).
create function public.board_update(
  p_id uuid, p_category text, p_title text, p_body text, p_images jsonb default null)
returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_row     public.board_posts%rowtype;
  v_title   text := public._board_title(p_title);
  v_body    text := public._board_body(p_body);
  v_removed text[];
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  select * into v_row from public.board_posts where id = p_id for update;
  if not found or v_row.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_row.user_id is distinct from v_uid then
    raise exception using errcode = 'P0001', message = 'not_author';
  end if;
  perform public._board_check(p_category, v_title, v_body);
  perform public._board_images(v_uid, p_images);

  if p_images is not null and jsonb_typeof(p_images) <> 'null' then
    perform pg_advisory_xact_lock(hashtextextended('board:' || v_uid::text, 0));
    if exists (select 1 from public._board_images(v_uid, p_images) n
                 join public.board_post_images i on i.path = n.img_path
                where i.post_id <> p_id) then
      raise exception using errcode = 'P0001', message = 'invalid_images';
    end if;
    with gone as (
      delete from public.board_post_images i
       where i.post_id = p_id
         and not exists (select 1 from public._board_images(v_uid, p_images) n where n.img_path = i.path)
      returning i.path)
    select coalesce(array_agg(gone.path order by gone.path), '{}') into v_removed from gone;
    -- 남은 사진은 번호만 맞추고, 새 사진은 더한다. 번호 겹침은 잠깐 피하려고 먼저 지우고 다시 넣는다.
    delete from public.board_post_images i where i.post_id = p_id;
    insert into public.board_post_images (post_id, num, path)
    select p_id, n.img_num, n.img_path from public._board_images(v_uid, p_images) n;
  end if;

  update public.board_posts
     set category = p_category, title = v_title, body = v_body, edited_at = now()
   where id = p_id;
  return coalesce(v_removed, '{}');
end
$$;

-- 본인 또는 관리자. 이미 지운 글은 조용히 성공한다(빈 배열).
-- 사진 연결도 지우고 그 경로를 돌려준다(화면이 파일을 지운다).
create function public.board_delete(p_id uuid) returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_row     public.board_posts%rowtype;
  v_removed text[];
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  select * into v_row from public.board_posts where id = p_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if v_row.user_id is distinct from v_uid and not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'not_author';
  end if;
  if v_row.deleted_at is not null then
    return '{}';
  end if;
  with gone as (
    delete from public.board_post_images i where i.post_id = p_id returning i.path)
  select coalesce(array_agg(gone.path order by gone.path), '{}') into v_removed from gone;
  update public.board_posts
     set deleted_at = now(), title = null, body = null, pinned_at = null
   where id = p_id;
  return v_removed;
end
$$;

-- ------------------------------------------------------------------ table grants
revoke all on table public.board_post_images from public, anon, authenticated;
grant select on table public.board_post_images to authenticated;

-- ------------------------------------------------------------------ execute grants
revoke execute on function
  public._board_images(uuid, jsonb),
  public.board_can_read_path(text),
  public.board_post(text, text, text, jsonb),
  public.board_update(uuid, text, text, text, jsonb),
  public.board_delete(uuid)
from public, anon, authenticated;

-- board_can_read_path는 Storage 정책이 invoker 권한으로 부르므로 authenticated에 연다(auth.uid()로 스스로 거른다).
grant execute on function
  public.board_can_read_path(text),
  public.board_post(text, text, text, jsonb),
  public.board_update(uuid, text, text, text, jsonb),
  public.board_delete(uuid)
to authenticated;

-- ------------------------------------------------------------------ Storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board', 'board', false, 2097152, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy board_objects_select on storage.objects
  for select to authenticated
  using (bucket_id = 'board' and public.board_can_read_path(name));

create policy board_objects_insert on storage.objects
  for insert to authenticated
  -- 이름은 <내 id>/<uuid>.(jpg|png) 하나만(하위 폴더·다른 이름 금지)
  with check (bucket_id = 'board'
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_approved());

create policy board_objects_delete on storage.objects
  for delete to authenticated
  -- Storage API의 삭제는 select 정책도 통과해야 한다(관리자는 select에서도 보인다)
  using (bucket_id = 'board'
         and public.is_approved()
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
