-- 레이싱 코스 모양 3번(2026-11-30): 도로 위 방호벽 장애물(neon-1·시가지·해안·협곡), 산악 헤어핀 가드레일.
-- 코스 번호(COURSE_REV)를 3으로 올려 옛 모양 기록은 보이지 않게 하고, 하한을 새 자동 주행 기록의 절반으로 바꾼다.
create or replace function public._time_attack_courses(p_game text)
returns table (ord int, course text, course_rev int, floor_ticks int)
language sql immutable set search_path = public as $$
  select * from (values
    (1, 'neon-1', 3, 5334), (2, 'neon-street', 3, 4407), (3, 'coast', 3, 4719), (4, 'canyon', 3, 4059), (5, 'touge', 3, 5685)
  ) as v(ord, course, course_rev, floor_ticks)
  where p_game = 'duel-racer'
$$;
revoke execute on function public._time_attack_courses(text) from public, anon, authenticated;
