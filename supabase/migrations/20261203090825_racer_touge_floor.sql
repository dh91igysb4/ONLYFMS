-- 산악 헤어핀 기록 하한을 고친다(2026-12-03 사용자 제보 "산악 헤어핀은 순위표가 작동을 안 해").
-- 하한을 "자동 주행 기록의 절반"으로 잡았는데, 자동 주행이 헤어핀 가드레일에 막혀 사람보다 훨씬 느려서
-- 하한(5685틱, 94.75초)이 사람 기록보다 높아졌다. 그래서 모든 완주가 too_fast로 거부됐다.
-- 다른 맵의 하한은 평균 73~90 m/s에 해당하므로, 헤어핀(길이 약 4,052 m)도 평균 약 81 m/s인 3000틱(50초)으로 둔다.
-- 코스 번호는 그대로 4(코스 모양은 바뀌지 않았다).
create or replace function public._time_attack_courses(p_game text)
returns table (ord int, course text, course_rev int, floor_ticks int)
language sql immutable set search_path = public as $$
  select * from (values
    (1, 'neon-1', 4, 5061), (2, 'neon-street', 4, 4419), (3, 'coast', 4, 4836), (4, 'canyon', 4, 4014), (5, 'touge', 4, 3000)
  ) as v(ord, course, course_rev, floor_ticks)
  where p_game = 'duel-racer'
$$;
revoke execute on function public._time_attack_courses(text) from public, anon, authenticated;
