-- FM 스킨 3종(fm23·fm24·fm27)을 팔레트 값으로 받는다 (설계 docs/superpowers/specs/2026-11-29-fm-skins-design.md).
-- 다크 전용은 화면(src/app/appearance.ts effectiveMode)이 정한다. 저장된 appearance는 그대로 두어
-- 일반 팔레트로 돌아가면 원래 모드가 다시 적용된다. 목록 순서는 src/app/palettes.ts PALETTE_IDS와 같다(palettes.test.ts).
alter table public.profiles
  drop constraint profiles_palette_check,
  add constraint profiles_palette_check check (palette in ('classic', 'navy', 'claret', 'stadium', 'graphite', 'indigo', 'slate', 'mono', 'sand', 'ice', 'fm23', 'fm24', 'fm27'));
