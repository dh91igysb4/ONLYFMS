-- 이미 공개된 요트 다이스의 1인 플레이를 자유 플레이 점수표에 등록한다.
-- 기존 대전(yacht) 레이팅은 별도로 유지한다. 최고점은 375점 + 추가 요트 12회다.
insert into public.game_modes (game_id, daily, contest, free, score_max)
values ('yacht-solo', false, false, true, 1575);

-- 운의 영향이 큰 게임에서만 선택하는 보상 기준점. 기존 게임은 모두 null로 점수 비례 지급을 유지한다.
alter table public.game_modes add column gold_score_midpoint integer
  check (gold_score_midpoint > 0 and gold_score_midpoint <= score_max);

-- 기준 봇과 시간 가정은 src/games/yacht/gold.test.ts 참조. gold_daily_cap은 구버전 호환용이다.
update public.game_modes set gold_daily_cap = 2050 where game_id = 'yacht-solo';
update public.game_modes set gold_per_point = 1.12, gold_play_cap = 1090, min_play_sec = 3 where game_id = 'yacht-solo';
update public.game_modes set gold_score_midpoint = 200 where game_id = 'yacht-solo';

-- 13칸에 각각 1~3회 굴린 정수 점수만 받는다. 이미 쌓인 다른 게임 기록은 스캔하지 않는다.
alter table public.free_plays add constraint yacht_solo_result check (
  game_id <> 'yacht-solo' or (score = trunc(score) and (score = 0 or action_count between 13 and 39))
) not valid;

-- 20261204183732_village_vault.sql과 같은 잠금·한도·진행 배율을 쓴다.
create or replace function public._free_plays_gold() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mode public.game_modes%rowtype;
  v_amt  bigint;
  v_mid  numeric;
  v_cube numeric;
begin
  select * into v_mode from public.game_modes g where g.game_id = new.game_id;
  if not found or not v_mode.free or public._is_hidden_game(new.game_id) then
    return null;
  end if;

  v_mid := v_mode.gold_score_midpoint;
  if v_mid is null then
    v_amt := least(floor(new.score * v_mode.gold_per_point), v_mode.gold_play_cap)::bigint;
  else
    -- x = 점수 / 기준점. 기준 금액에 2x³ / (1+x³)을 곱하고 정수로 내린다.
    -- 순위표의 실제 점수는 유지한다. numeric으로 계산하고 div로 마지막에만 내린다.
    v_cube := new.score * new.score * new.score;
    v_amt := least(div(2 * v_mid * v_mode.gold_per_point * v_cube,
                       v_cube + v_mid * v_mid * v_mid), v_mode.gold_play_cap)::bigint;
  end if;
  if v_mode.gold_scale_option is not null
     and coalesce(new.options ->> v_mode.gold_scale_option, v_mode.gold_scale_default) is distinct from v_mode.gold_scale_default then
    v_amt := (v_amt * v_mode.gold_scale_pct) / 100;  -- 양수 bigint 나눗셈 = 내림
  end if;
  if v_amt <= 0 then
    return null;
  end if;

  -- 지갑을 먼저 잠근 뒤 다른 판·투자액을 읽는다 (동시에 들어온 두 판이 같은 값을 보지 않게)
  perform public._wallet_lock(new.user_id);

  -- 같은 사람의 다른 판(게임 무관, 이 행 제외) 중 played_at이 (이 판 − min_play_sec)보다 늦은 것이 있으면 지급 없음
  if v_mode.min_play_sec > 0 and exists (
       select 1 from public.free_plays f
        where f.user_id = new.user_id
          and f.client_id <> new.client_id
          and f.played_at > new.played_at - make_interval(secs => v_mode.min_play_sec)) then
    return null;
  end if;

  v_amt := (v_amt * public._econ_rate_of(new.user_id)) / public._econ_rate(0);
  if v_amt > 0 then
    perform public._gold_move(new.user_id, v_amt, 'free', new.client_id::text, new.game_id);
  end if;
  return null;
end
$$;
revoke execute on function public._free_plays_gold() from public, anon, authenticated;
