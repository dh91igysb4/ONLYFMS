-- 멀티 방 고르기 단계 (차 고르기 설계 docs/superpowers/specs/2026-12-08-multi-car-select-design.md)
--
-- 방장이 시작하면 방은 'select'로 가고, 그때 있던 멤버(selecting = true)가 각자 값(레이싱은 차, pick)을 고르고 준비(ready)한다.
-- 모두 준비하면 multi 함수가 판을 연다. pick_deadline이 지나면 준비한 사람만 출발한다(2명 미만이면 대기실로).
-- 쓰기는 지금처럼 multi 함수만 한다. 읽기 RLS는 바꾸지 않는다(열이 늘 뿐).

alter table public.multi_rooms drop constraint multi_rooms_status_check;
alter table public.multi_rooms add constraint multi_rooms_status_check
  check (status in ('lobby', 'select', 'racing', 'closed'));
alter table public.multi_rooms add column pick_deadline timestamptz;

alter table public.multi_members add column selecting boolean not null default false;
alter table public.multi_members add column pick text check (pick is null or pick ~ '^[a-z0-9_-]{1,32}$');

-- 고르기 마감 정리(목록을 열 때마다 몇 개씩)
create index multi_rooms_select on public.multi_rooms (pick_deadline) where status = 'select';

-- 대기실 준비는 없어졌다(준비는 고르기 단계에서만). 배포 때 남은 대기실 준비 표시를 지운다
update public.multi_members m set ready = false from public.multi_rooms r where r.id = m.room_id and r.status = 'lobby';
