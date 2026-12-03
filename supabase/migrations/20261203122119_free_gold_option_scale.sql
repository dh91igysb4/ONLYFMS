-- 자유 플레이 옵션 배율 (2026-12-03): 옵션 하나를 기본값이 아닌 값으로 고른 판은 판당 금액(playCap 뒤, 진행 배율 전)에 gold_scale_pct%를 곱한다(내림).
-- manifest gold.optionScale과 같다(registry.test.ts). 후알야는 리그를 고르면(전체가 아니면) 0.4배.
-- free_plays.options에 그 키가 없으면 기본값으로 본다. 그 밖의 지급 규칙은 20261203070107_valley_free_gold.sql과 같다.

alter table public.game_modes add column gold_scale_option text;
alter table public.game_modes add column gold_scale_default text;
alter table public.game_modes add column gold_scale_pct integer not null default 100 check (gold_scale_pct between 0 and 100);

create or replace function public._free_plays_gold() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mode public.game_modes%rowtype;
  v_amt  bigint;
begin
  select * into v_mode from public.game_modes g where g.game_id = new.game_id;
  if not found or not v_mode.free or public._is_hidden_game(new.game_id) then
    return null;
  end if;

  v_amt := least(floor(new.score * v_mode.gold_per_point), v_mode.gold_play_cap)::bigint;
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

  v_amt := (v_amt * public._econ_rate(public._econ_invest(new.user_id))) / public._econ_rate(0);
  if v_amt > 0 then
    perform public._gold_move(new.user_id, v_amt, 'free', new.client_id::text, new.game_id);
  end if;
  return null;
end
$$;
revoke execute on function public._free_plays_gold() from public, anon, authenticated;

update public.game_modes set gold_scale_option = 'league', gold_scale_default = 'all', gold_scale_pct = 40 where game_id = 'who-are-ya';
