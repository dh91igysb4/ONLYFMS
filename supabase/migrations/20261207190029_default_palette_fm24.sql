-- 기본 팔레트를 FM24 스킨으로(설계 2026-12-08-fm24-default).
-- 새로 가입하는 사람의 기본값을 바꾸고, 지금 'classic'(옛 기본값)인 사람도 FM24로 옮긴다(사용자 결정 2026-12-08).
-- 화면 모드(appearance)는 그대로 둔다: 스킨은 다크 전용이고, 다른 팔레트로 돌아가면 저장된 모드가 다시 적용된다.
alter table public.profiles alter column palette set default 'fm24';
update public.profiles set palette = 'fm24' where palette = 'classic';
