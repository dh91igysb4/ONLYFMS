-- 게시판 본문 상한을 5,000자에서 20,000자로 늘린다 (설계 2026-11-30 board).
-- 화면 상수 BODY_MAX(src/platform/board/api.ts)와 같아야 한다(limits.test.ts).

alter table public.board_posts
  drop constraint board_posts_body_len,
  add constraint board_posts_body_len check (body is null or char_length(body) between 1 and 20000);

-- 정리한 값을 검사한다. 본문 상한만 바뀌고, 실행 권한(authenticated에서 뺀 것)은 create or replace가 그대로 둔다.
create or replace function public._board_check(p_category text, p_title text, p_body text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_category is null or not (p_category = any (public._board_categories())) then
    raise exception using errcode = 'P0001', message = 'invalid_category';
  end if;
  if p_title is null or char_length(p_title) > 60 then
    raise exception using errcode = 'P0001', message = 'invalid_title';
  end if;
  if p_body is null or char_length(p_body) > 20000 then
    raise exception using errcode = 'P0001', message = 'invalid_body';
  end if;
end
$$;
