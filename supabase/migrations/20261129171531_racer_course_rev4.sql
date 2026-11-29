-- 레이싱 코스 모양 4번(2026-11-30): 장애물을 맵 분위기 무늬로 바꿨다(네온 기둥·홀로그램, 시가지 고깔·택시·가림막, 해안 상자·기름통·낙석, 협곡 바위·선인장).
-- 코스 번호(COURSE_REV)를 4로 올리고, 하한을 새 자동 주행 기록의 절반으로 바꾼다.
create or replace function public._time_attack_courses(p_game text)
returns table (ord int, course text, course_rev int, floor_ticks int)
language sql immutable set search_path = public as $$
  select * from (values
    (1, 'neon-1', 4, 5061), (2, 'neon-street', 4, 4419), (3, 'coast', 4, 4836), (4, 'canyon', 4, 4014), (5, 'touge', 4, 5685)
  ) as v(ord, course, course_rev, floor_ticks)
  where p_game = 'duel-racer'
$$;
revoke execute on function public._time_attack_courses(text) from public, anon, authenticated;
