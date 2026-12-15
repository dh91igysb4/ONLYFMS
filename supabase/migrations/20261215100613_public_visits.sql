-- 공개 보기(/view/:game) 방명록: 로그인 없이 들어오는 사람이 이름을 적고 들어온다.
-- 쓰기는 RPC log_public_visit(anon 포함)만, 읽기는 관리자 RPC admin_public_visits만. 테이블은 클라이언트가 직접 못 읽는다.
create table public.public_visits (
  id bigint generated always as identity primary key,
  game_id text not null,
  name text not null,
  created_at timestamptz not null default now()
);
create index public_visits_created_idx on public.public_visits (created_at desc);
alter table public.public_visits enable row level security;
revoke all on public.public_visits from anon, authenticated;

create function public.log_public_visit(p_game text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if p_game is null or p_game !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'unknown_game';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 20 or v_name ~ '[[:cntrl:]]' then
    raise exception 'visit_name_invalid';
  end if;
  -- 스크립트로 쏟아붓는 것만 막는다(1분에 전체 60건)
  if (select count(*) from public.public_visits where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'rate_limited';
  end if;
  insert into public.public_visits (game_id, name) values (p_game, v_name);
end $$;
revoke all on function public.log_public_visit(text, text) from public;
grant execute on function public.log_public_visit(text, text) to anon, authenticated;

create function public.admin_public_visits(p_limit int default 200)
returns table (game_id text, name text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  return query
    select v.game_id, v.name, v.created_at from public.public_visits v
    order by v.created_at desc, v.id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end $$;
revoke all on function public.admin_public_visits(int) from public, anon;
grant execute on function public.admin_public_visits(int) to authenticated;
