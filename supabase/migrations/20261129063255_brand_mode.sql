-- 계정별 헤더 로고 표시 방식. 화면 모드·팔레트(0010_appearance)처럼 계정에 두어 기기끼리 같게 보인다.
-- all: 로고 그림 + 사이트 이름·전역일 문구를 번갈아 / jaewon: 전역일 문구만 / hidden: '온펨' 글자만
-- 값 목록은 src/platform/layout/brandMode.ts의 BRAND_MODES와 같게 둔다.

alter table public.profiles
  add column brand_mode text not null default 'all';

alter table public.profiles
  add constraint profiles_brand_mode_check check (brand_mode in ('all', 'jaewon', 'hidden'));

-- 직접 쓰기는 막혀 있다(0001). 본인 로고 표시 방식만 이 함수로 바꾼다.
create function public.set_brand_mode(p_mode text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception using errcode = 'P0001', message = 'forbidden';
  end if;
  if p_mode is null then
    raise exception using errcode = 'P0001', message = 'appearance_invalid';
  end if;

  -- 허용 값 목록은 위 check 제약 하나만 둔다. 위반은 appearance_invalid로 바꿔 돌려준다.
  begin
    update public.profiles set brand_mode = p_mode where id = v_uid;
  exception when check_violation then
    raise exception using errcode = 'P0001', message = 'appearance_invalid';
  end;
end
$$;

revoke execute on function public.set_brand_mode(text) from public, anon, authenticated;
grant execute on function public.set_brand_mode(text) to authenticated;
