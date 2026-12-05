-- 마을 금고: 기부·조회 RPC (설계 docs/superpowers/specs/2026-12-05-village-vault-design.md, 계획 Task 3)
--   * vault.stage는 0~5 (단계 표가 5개).
--   * vault_view: 금고 상태·순위(직접 기부 + 자동 적립 합계 내림차순, 동률은 마지막 적립이 이른 사람 먼저, 20명)·완성 단계.
--     avatar는 hall_of_fame과 같은 방식(p_avatar_game의 game_records 키 avatar detail). handle은 프로필, 없어졌으면 단계 기록에 저장해 둔 값.
--   * vault_donate: 지갑에서 _gold_move(reason vault, 활동 한도·econ_invest와 무관)로 먼저 빼고 _vault_add로 금고에 넣는다
--     (잠금 순서 지갑 → 금고). 같은 p_ref 재호출은 장부 중복 확인과 vault_log 유일 키가 막아 아무것도 바꾸지 않는다.

alter table public.vault add constraint vault_stage_range check (stage between 0 and 5);

create function public.vault_view(p_avatar_game text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_total  bigint;
  v_stage  int;
  v_stages jsonb := public._economy() -> 'vault_stages';
  v_next   jsonb;
  v_ranks  jsonb;
begin
  perform public._require_approved();
  select v.total, v.stage into v_total, v_stage from public.vault v where v.id;

  if v_stage < jsonb_array_length(v_stages) then
    v_next := jsonb_build_object(
      'stage', v_stage + 1,
      'need', (v_stages -> v_stage ->> 0)::bigint,
      'left', greatest((v_stages -> v_stage ->> 0)::bigint - v_total, 0));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'handle', s.handle, 'gift', s.gift, 'auto', s.auto, 'avatar', s.avatar)
         order by s.gift + s.auto desc, s.last_id), '[]'::jsonb)
    into v_ranks
    from (select * from (
            select g.user_id,
                   coalesce(p.handle::text, (select n ->> 'handle'
                                               from public.vault_stages_done d, jsonb_array_elements(d.names) n
                                              where n ->> 'user_id' = g.user_id::text
                                              order by d.stage desc limit 1)) as handle,
                   g.gift, g.auto, g.last_id, av.detail as avatar
              from (select l.user_id,
                           coalesce(sum(l.amount) filter (where l.kind = 'gift'), 0)::bigint as gift,
                           coalesce(sum(l.amount) filter (where l.kind = 'auto'), 0)::bigint as auto,
                           max(l.id) as last_id
                      from public.vault_log l
                     group by l.user_id) g
              left join public.profiles p on p.id = g.user_id
              left join public.game_records av
                     on av.user_id = g.user_id and av.game_id = p_avatar_game and av.key = 'avatar'
             order by g.gift + g.auto desc, g.last_id
             limit 20) t) s;

  return jsonb_build_object(
    'total', v_total,
    'stage', v_stage,
    'floor', public._vault_floor(),
    'next', v_next,
    'me', jsonb_build_object(
      'gift', coalesce((select sum(l.amount) from public.vault_log l where l.user_id = v_uid and l.kind = 'gift'), 0)::bigint,
      'auto', coalesce((select sum(l.amount) from public.vault_log l where l.user_id = v_uid and l.kind = 'auto'), 0)::bigint),
    'ranks', v_ranks,
    'top', case when jsonb_array_length(v_ranks) > 0 then jsonb_build_object(
             'handle', v_ranks -> 0 -> 'handle',
             'sum', (v_ranks -> 0 ->> 'gift')::bigint + (v_ranks -> 0 ->> 'auto')::bigint,
             'avatar', v_ranks -> 0 -> 'avatar') end,
    'stages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'stage', d.stage, 'done_at', d.done_at,
               'closer', case when d.closer is null then null else
                           coalesce((select p.handle::text from public.profiles p where p.id = d.closer),
                                    (select n ->> 'handle' from jsonb_array_elements(d.names) n where n ->> 'user_id' = d.closer::text)) end,
               'names', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'handle', coalesce(p.handle::text, n ->> 'handle'),
                                  'gift', (n ->> 'gift')::bigint, 'auto', (n ->> 'auto')::bigint) order by o.ord), '[]'::jsonb)
                           from jsonb_array_elements(d.names) with ordinality o(n0, ord)
                           cross join lateral (select o.n0 as n) n
                           left join public.profiles p on p.id = (n ->> 'user_id')::uuid)
             ) order by d.stage)
        from public.vault_stages_done d), '[]'::jsonb));
end
$$;
revoke execute on function public.vault_view(text) from public, anon, authenticated;
grant  execute on function public.vault_view(text) to authenticated;

create function public.vault_donate(p_amount bigint, p_ref text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_bal bigint;
  v_out jsonb;
begin
  perform public._require_approved();
  if p_amount is null or p_amount < 1000 then
    raise exception using errcode = 'P0001', message = 'bad_amount';
  end if;
  if p_ref is null or p_ref !~ '^[0-9a-f-]{36}$' then
    raise exception using errcode = 'P0001', message = 'bad_ref';
  end if;

  -- 지갑 먼저(모자라면 not_enough_gold), 금고는 마지막
  v_bal := public._gold_move(v_uid, -p_amount, 'vault', p_ref);
  perform public._vault_add(v_uid, p_amount, 'gift', 'vault', p_ref);

  v_out := public.vault_view(null);
  return v_out || jsonb_build_object('balance', v_bal);
end
$$;
revoke execute on function public.vault_donate(bigint, text) from public, anon, authenticated;
grant  execute on function public.vault_donate(bigint, text) to authenticated;
