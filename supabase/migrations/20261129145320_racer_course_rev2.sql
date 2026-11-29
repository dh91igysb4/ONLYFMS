-- 레이싱 코스 모양 2번(2026-11-29 사용자 지적 "폭을 넓히랬지 맵 전체를 키우랬냐"): 굽이 반지름은 원래대로, 폭만 4차선,
-- 길이는 같은 굽이 묶음을 한 번 더 이어 붙여 두 배. 코스 번호(COURSE_REV)를 2로 올려 옛 모양 기록은 보이지 않게 하고,
-- 하한은 새 자동 주행 기록(course/drive.test.ts)의 절반으로 바꾼다.
create or replace function public._time_attack_courses(p_game text)
returns table (ord int, course text, course_rev int, floor_ticks int)
language sql immutable set search_path = public as $$
  select * from (values
    (1, 'neon-1', 2, 4932), (2, 'neon-street', 2, 4392), (3, 'coast', 2, 4668), (4, 'canyon', 2, 4008), (5, 'touge', 2, 5727)
  ) as v(ord, course, course_rev, floor_ticks)
  where p_game = 'duel-racer'
$$;
revoke execute on function public._time_attack_courses(text) from public, anon, authenticated;
