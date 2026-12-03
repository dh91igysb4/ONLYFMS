-- 스피드 개인전(타임어택) 고스트와 순위 탭 맵별 기록(사용자 요청 2026-12-03).
-- ghost: 기록을 세운 주행의 자세(화면 src/games/duel-racer/ghost.ts 형식, 서버는 내용을 모르고 길이만 본다).
-- 기록이 갱신될 때만 함께 바뀐다(고스트 없이 갱신하면 옛 고스트는 지운다: 더 느린 주행의 그림이라서).

alter table public.time_attack add column ghost text
  check (ghost is null or length(ghost) <= 200000);

-- 옛 5인자 함수를 지우고 p_ghost(기본 null)를 더한다. 옛 화면이 5인자로 불러도 이 함수로 간다.
drop function public.submit_time(text, text, int, int, int);
create function public.submit_time(p_game text, p_course text, p_course_rev int, p_ticks int, p_version int, p_ghost text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_floor int;
  v_best  int;
  v_old   int;
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    raise exception using errcode = 'P0001', message = 'invalid_game';
  end if;
  select c.floor_ticks into v_floor from public._time_attack_courses(p_game) c
   where c.course = p_course and c.course_rev = p_course_rev;
  if v_floor is null then
    raise exception using errcode = 'P0001', message = 'invalid_course';
  end if;
  if p_ticks is null or p_ticks < v_floor then
    raise exception using errcode = 'P0001', message = 'too_fast';
  end if;
  if p_ghost is not null and length(p_ghost) > 200000 then
    raise exception using errcode = 'P0001', message = 'ghost_too_big';
  end if;
  select t.ticks into v_old from public.time_attack t
   where t.user_id = v_uid and t.game_id = p_game and t.course = p_course and t.course_rev = p_course_rev;
  insert into public.time_attack (user_id, game_id, course, course_rev, ticks, logic_version, ghost)
  values (v_uid, p_game, p_course, p_course_rev, p_ticks, p_version, p_ghost)
  on conflict (user_id, game_id, course, course_rev) do update
    set ticks = excluded.ticks, logic_version = excluded.logic_version, ghost = excluded.ghost, updated_at = now()
    where excluded.ticks < public.time_attack.ticks
  returning ticks into v_best;
  if v_best is null then v_best := v_old; end if;
  return jsonb_build_object('best', v_best, 'improved', v_old is null or p_ticks < v_old);
end
$$;
revoke execute on function public.submit_time(text, text, int, int, int, text) from public, anon, authenticated;
grant execute on function public.submit_time(text, text, int, int, int, text) to authenticated;

-- 코스별(지금 번호) 상위 3과 내 기록. 20261129131806과 같고, 고스트가 있는지(top[].ghost, mine_ghost)를 더한다.
create or replace function public.time_attack_board(p_game text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    return jsonb_build_object('courses', '[]'::jsonb);
  end if;
  return jsonb_build_object('courses', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'course', c.course, 'rev', c.course_rev,
             'top', (select coalesce(jsonb_agg(jsonb_build_object('handle', x.handle, 'ticks', x.ticks, 'ghost', x.has_ghost) order by x.rn), '[]'::jsonb)
                       from (select p.handle::text as handle, t.ticks, t.ghost is not null as has_ghost,
                                    row_number() over (order by t.ticks, t.updated_at, p.handle) as rn
                               from public.time_attack t
                               join public.profiles p on p.id = t.user_id and p.status = 'approved'
                              where t.game_id = p_game and t.course = c.course and t.course_rev = c.course_rev) x
                      where x.rn <= 3),
             'mine', (select t.ticks from public.time_attack t
                       where t.user_id = v_uid and t.game_id = p_game and t.course = c.course and t.course_rev = c.course_rev),
             'mine_ghost', coalesce((select t.ghost is not null from public.time_attack t
                       where t.user_id = v_uid and t.game_id = p_game and t.course = c.course and t.course_rev = c.course_rev), false))
           order by c.ord), '[]'::jsonb)
      from public._time_attack_courses(p_game) c));
end
$$;

-- 고스트 하나: p_who 'top'(지금 번호 1위) 또는 'mine'(내 기록). 없거나 고스트가 없으면 null
create function public.time_attack_ghost(p_game text, p_course text, p_who text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rev int;
  v_out jsonb;
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    return null;
  end if;
  select c.course_rev into v_rev from public._time_attack_courses(p_game) c where c.course = p_course;
  if v_rev is null or p_who not in ('top', 'mine') then
    return null;
  end if;
  select jsonb_build_object('handle', p.handle::text, 'ticks', t.ticks, 'ghost', t.ghost) into v_out
    from public.time_attack t
    join public.profiles p on p.id = t.user_id and p.status = 'approved'
   where t.game_id = p_game and t.course = p_course and t.course_rev = v_rev
     and (p_who = 'top' or t.user_id = v_uid)
   order by t.ticks, t.updated_at, p.handle
   limit 1;
  if v_out is null or v_out->>'ghost' is null then
    return null;
  end if;
  return v_out;
end
$$;
revoke execute on function public.time_attack_ghost(text, text, text) from public, anon, authenticated;
grant execute on function public.time_attack_ghost(text, text, text) to authenticated;

-- 순위 탭: 코스(지금 번호) 하나의 기록 순위, 상위 100
create function public.lb_time_attack(p_game text, p_course text)
returns table (rank bigint, user_id uuid, handle text, ticks int, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_approved();
  if public._is_hidden_game(p_game) and not public.is_admin() then
    return;
  end if;
  return query
    select row_number() over (order by t.ticks, t.updated_at, p.handle) as rank,
           t.user_id, p.handle::text, t.ticks, t.updated_at
      from public.time_attack t
      join public.profiles p on p.id = t.user_id and p.status = 'approved'
      join public._time_attack_courses(p_game) c on c.course = t.course and c.course_rev = t.course_rev
     where t.game_id = p_game and t.course = p_course
     order by 1
     limit 100;
end
$$;
revoke execute on function public.lb_time_attack(text, text) from public, anon, authenticated;
grant execute on function public.lb_time_attack(text, text) to authenticated;
