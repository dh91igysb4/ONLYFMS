-- 1대1 대전 관전(2026-12-13): duel_list에 진행 중 공개 대국 목록 live를 더한다.
-- 관전 화면 자체는 duel 함수 view가 준다(참가자가 아니면 viewer = null 화면, 조작은 모두 403).
-- 초대 대국은 목록에 올리지 않고 대국 링크(id)를 아는 사람만 관전한다.
create or replace function public.duel_list() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_lobby jsonb;
  v_mine  jsonb;
  v_recent jsonb;
  v_due   jsonb;
  v_live  jsonb;
  v_stale record;
begin
  perform public._require_approved();
  v_admin := public.is_admin();

  for v_stale in
    select m.id from public.duel_matches m
     where m.status = 'waiting' and m.created_at < now() - interval '10 minutes'
     order by m.created_by, m.id
       for update skip locked
  loop
    update public.duel_matches
       set status = 'void', end_reason = 'void', ended_at = now()
     where id = v_stale.id and status = 'waiting';
  end loop;

  select coalesce(jsonb_agg(public._duel_item(m) order by m.created_at desc, m.id), '[]'::jsonb)
    into v_lobby
    from public.duel_matches m
   where m.status = 'waiting' and m.visibility = 'public'
     and m.created_by is not null and m.created_by <> v_uid
     and (v_admin or not public._is_hidden_game(m.game_id));

  select coalesce(jsonb_agg(public._duel_item(m) order by m.created_at desc, m.id), '[]'::jsonb)
    into v_mine
    from public.duel_matches m
   where m.status in ('waiting', 'active')
     and (m.players @> array[v_uid] or m.created_by = v_uid)
     and (v_admin or not public._is_hidden_game(m.game_id));

  select coalesce(jsonb_agg(public._duel_item(m) order by m.ended_at desc nulls last, m.id), '[]'::jsonb)
    into v_recent
    from public.duel_matches m
   where m.id in (
     select x.id from public.duel_matches x
      where x.status in ('finished', 'void')
        and x.players @> array[v_uid]
        and (v_admin or not public._is_hidden_game(x.game_id))
      order by x.ended_at desc nulls last, x.id
      limit 10);

  select coalesce(jsonb_agg(m.id order by m.turn_deadline, m.id), '[]'::jsonb)
    into v_due
    from public.duel_matches m
   where m.status = 'active'
     and m.players @> array[v_uid]
     and m.turn_deadline < now()
     and (v_admin or not public._is_hidden_game(m.game_id));

  -- 관전할 수 있는 진행 중 공개 대국(내가 두는 대국은 mine에 있다). 시작이 늦은 것부터 20개
  select coalesce(jsonb_agg(public._duel_item(m) order by m.started_at desc nulls last, m.id), '[]'::jsonb)
    into v_live
    from public.duel_matches m
   where m.id in (
     select x.id from public.duel_matches x
      where x.status = 'active' and x.visibility = 'public'
        and not (x.players @> array[v_uid])
        and (v_admin or not public._is_hidden_game(x.game_id))
      order by x.started_at desc nulls last, x.id
      limit 20);

  return jsonb_build_object('lobby', v_lobby, 'mine', v_mine, 'recent', v_recent, 'due', v_due, 'live', v_live);
end
$$;
