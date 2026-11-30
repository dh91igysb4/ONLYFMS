-- 게시판: 승인 사용자의 자유게시판 — 말머리·추천·공지 고정·작성자 수정·새 글 표시 (설계 2026-11-30 board)
--
-- 원칙
--   * 브라우저는 표를 select만 한다(RLS). 쓰기는 모두 RPC로만.
--   * 지우면 title·body를 null로 바꾸고 공지도 풀고 행은 남긴다(soft delete). 지운 글도 하루 20개 제한에는 센다.
--   * 말머리 목록은 화면 src/platform/board/categories.ts와 같아야 한다(categories.test.ts가 이 파일을 읽어 비교한다).
--   * 오류는 raise exception using errcode = 'P0001', message = '<code>'.

-- ------------------------------------------------------------------ tables
create table public.board_posts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles (id) on delete set null,
  category   text not null,
  title      text,
  body       text,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  pinned_at  timestamptz,
  deleted_at timestamptz,
  constraint board_posts_category check (category in ('chat', 'question', 'brag', 'info')),
  constraint board_posts_content check (deleted_at is not null or (title is not null and body is not null)),
  constraint board_posts_title_len check (title is null or char_length(title) between 1 and 60),
  constraint board_posts_body_len check (body is null or char_length(body) between 1 and 5000),
  constraint board_posts_deleted_unpinned check (deleted_at is null or pinned_at is null)
);

create index board_posts_created_idx on public.board_posts (created_at desc);
create index board_posts_category_created_idx on public.board_posts (category, created_at desc);
-- 하루 20개 제한 검사용
create index board_posts_user_created_idx on public.board_posts (user_id, created_at);

create table public.board_likes (
  post_id    uuid not null references public.board_posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 마지막으로 목록을 본 시각(탭의 새 글 표시)
create table public.board_reads (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now()
);

alter table public.board_posts enable row level security;
alter table public.board_likes enable row level security;
alter table public.board_reads enable row level security;

-- ------------------------------------------------------------------ policies
create policy board_posts_select on public.board_posts
  for select to authenticated using (public.is_approved());
create policy board_likes_select on public.board_likes
  for select to authenticated using (public.is_approved());
create policy board_reads_select on public.board_reads
  for select to authenticated using (user_id = auth.uid());
-- insert/update/delete 정책 없음 = 브라우저 직접 쓰기 불가

-- ------------------------------------------------------------------ helpers (RPC 안에서만)
create function public._board_categories() returns text[]
language sql immutable set search_path = public as $$
  select array['chat', 'question', 'brag', 'info']
$$;

-- 제목: 줄바꿈·연속 공백을 공백 하나로, 앞뒤 공백 제거. 비면 null
create function public._board_title(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), '')
$$;

-- 본문: 앞뒤 공백만 제거(줄바꿈은 그대로). 비면 null
create function public._board_body(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(regexp_replace(coalesce(p, ''), '^\s+|\s+$', '', 'g'), '')
$$;

-- 정리한 값을 검사한다
create function public._board_check(p_category text, p_title text, p_body text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_category is null or not (p_category = any (public._board_categories())) then
    raise exception using errcode = 'P0001', message = 'invalid_category';
  end if;
  if p_title is null or char_length(p_title) > 60 then
    raise exception using errcode = 'P0001', message = 'invalid_title';
  end if;
  if p_body is null or char_length(p_body) > 5000 then
    raise exception using errcode = 'P0001', message = 'invalid_body';
  end if;
end
$$;

-- ------------------------------------------------------------------ RPC: 읽기
-- 공지를 먼저(고정한 순서 최신부터), 그다음 정렬. 말머리를 골라도 공지는 함께 온다. 본문은 주지 않는다.
create function public.board_list(
  p_category text default null, p_sort text default 'new', p_offset int default 0, p_limit int default 30)
returns table (id uuid, category text, title text, handle text, created_at timestamptz, edited_at timestamptz,
               pinned boolean, likes int, liked boolean, mine boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_sort   text := coalesce(p_sort, 'new');
  v_limit  int := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
begin
  if not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  if p_category is not null and not (p_category = any (public._board_categories())) then
    raise exception using errcode = 'P0001', message = 'invalid_category';
  end if;
  if v_sort not in ('new', 'likes') then
    raise exception using errcode = 'P0001', message = 'invalid_sort';
  end if;
  return query
    select b.id, b.category, b.title, p.handle::text, b.created_at, b.edited_at,
           b.pinned_at is not null,
           coalesce(l.n, 0)::int,
           exists (select 1 from public.board_likes v where v.post_id = b.id and v.user_id = v_uid),
           b.user_id is not distinct from v_uid
      from public.board_posts b
      left join public.profiles p on p.id = b.user_id
      left join (select x.post_id, count(*) as n from public.board_likes x group by x.post_id) l
             on l.post_id = b.id
     where b.deleted_at is null
       and (p_category is null or b.category = p_category or b.pinned_at is not null)
     order by (b.pinned_at is not null) desc, b.pinned_at desc nulls last,
              case when v_sort = 'likes' then coalesce(l.n, 0) end desc nulls last,
              b.created_at desc, b.id desc
    offset v_offset limit v_limit;
end
$$;

create function public.board_get(p_id uuid)
returns table (id uuid, category text, title text, body text, handle text, created_at timestamptz,
               edited_at timestamptz, pinned boolean, likes int, liked boolean, mine boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  return query
    select b.id, b.category, b.title, b.body, p.handle::text, b.created_at, b.edited_at,
           b.pinned_at is not null,
           (select count(*)::int from public.board_likes v where v.post_id = b.id),
           exists (select 1 from public.board_likes v where v.post_id = b.id and v.user_id = v_uid),
           b.user_id is not distinct from v_uid
      from public.board_posts b
      left join public.profiles p on p.id = b.user_id
     where b.id = p_id and b.deleted_at is null;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
end
$$;

-- ------------------------------------------------------------------ RPC: 쓰기
create function public.board_post(p_category text, p_title text, p_body text) returns uuid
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

  -- 같은 사용자의 동시 요청이 개수 검사를 함께 통과하지 않게 사용자별로 줄 세운다. 지운 글도 센다.
  perform pg_advisory_xact_lock(hashtextextended('board:' || v_uid::text, 0));
  if (select count(*) from public.board_posts b
       where b.user_id = v_uid and b.created_at > now() - interval '24 hours') >= 20 then
    raise exception using errcode = 'P0001', message = 'too_many';
  end if;

  insert into public.board_posts (user_id, category, title, body)
  values (v_uid, p_category, v_title, v_body)
  returning board_posts.id into v_id;
  return v_id;
end
$$;

-- 본인만 고친다(관리자도 남의 글은 못 고친다)
create function public.board_update(p_id uuid, p_category text, p_title text, p_body text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_row   public.board_posts%rowtype;
  v_title text := public._board_title(p_title);
  v_body  text := public._board_body(p_body);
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
  update public.board_posts
     set category = p_category, title = v_title, body = v_body, edited_at = now()
   where id = p_id;
end
$$;

-- 본인 또는 관리자. 이미 지운 글은 조용히 성공한다.
create function public.board_delete(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.board_posts%rowtype;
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
    return;
  end if;
  update public.board_posts
     set deleted_at = now(), title = null, body = null, pinned_at = null
   where id = p_id;
end
$$;

-- 새 추천 수를 돌려준다. 멱등.
create function public.board_like(p_id uuid, p_on boolean) returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  -- 없음·삭제됨은 not_found. 추천하는 동안 지워지지 않게 잠근다.
  perform 1 from public.board_posts b where b.id = p_id and b.deleted_at is null for share;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  if coalesce(p_on, false) then
    insert into public.board_likes (post_id, user_id) values (p_id, v_uid)
    on conflict do nothing;
  else
    delete from public.board_likes where post_id = p_id and user_id = v_uid;
  end if;
  return (select count(*)::int from public.board_likes v where v.post_id = p_id);
end
$$;

-- 관리자만. 이미 고정된 글을 다시 고정해도 고정 시각은 그대로다.
create function public.board_pin(p_id uuid, p_on boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  perform 1 from public.board_posts b where b.id = p_id and b.deleted_at is null for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'not_found';
  end if;
  update public.board_posts
     set pinned_at = case when coalesce(p_on, false) then coalesce(pinned_at, now()) end
   where id = p_id;
end
$$;

-- ------------------------------------------------------------------ RPC: 새 글 표시
-- 지난 seen_at(처음이면 null)을 돌려주고 지금 시각으로 바꾼다. 목록 화면이 부른다.
create function public.board_seen() returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_prev timestamptz;
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  select r.seen_at into v_prev from public.board_reads r where r.user_id = v_uid for update;
  insert into public.board_reads (user_id, seen_at) values (v_uid, now())
  on conflict (user_id) do update set seen_at = excluded.seen_at;
  return v_prev;
end
$$;

-- 지난 seen_at 뒤에 남이 쓴(지우지 않은) 글이 있으면 true. 목록을 한 번도 안 봤으면 남의 글이 하나라도 있을 때 true.
create function public.board_has_new() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_approved() then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  return exists (
    select 1 from public.board_posts b
     where b.deleted_at is null
       and b.user_id is distinct from v_uid
       and b.created_at > coalesce((select r.seen_at from public.board_reads r where r.user_id = v_uid),
                                   '-infinity'::timestamptz));
end
$$;

-- ------------------------------------------------------------------ table grants
revoke all on table public.board_posts, public.board_likes, public.board_reads
  from public, anon, authenticated;
grant select on table public.board_posts, public.board_likes, public.board_reads to authenticated;

-- ------------------------------------------------------------------ execute grants
revoke execute on function
  public._board_categories(),
  public._board_title(text),
  public._board_body(text),
  public._board_check(text, text, text),
  public.board_list(text, text, int, int),
  public.board_get(uuid),
  public.board_post(text, text, text),
  public.board_update(uuid, text, text, text),
  public.board_delete(uuid),
  public.board_like(uuid, boolean),
  public.board_pin(uuid, boolean),
  public.board_seen(),
  public.board_has_new()
from public, anon, authenticated;

grant execute on function
  public.board_list(text, text, int, int),
  public.board_get(uuid),
  public.board_post(text, text, text),
  public.board_update(uuid, text, text, text),
  public.board_delete(uuid),
  public.board_like(uuid, boolean),
  public.board_pin(uuid, boolean),
  public.board_seen(),
  public.board_has_new()
to authenticated;
