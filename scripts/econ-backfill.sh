#!/usr/bin/env bash
# 낚시 세이브에서 투자액을 계산해 game_records `econ_invest`에 채운다 (밸리 경제 설계 §5.3). 세이브는 쓰지 않는다.
#   DATABASE_URL='postgres://…' npm run econ:backfill
# 마이그레이션 직후 바로 돌린다(백필 전엔 투자액 0으로 계산돼 덜 받는다). 여러 번 돌려도 값은 줄지 않는다(greatest).
# 원격 DATABASE_URL은 비밀값이다. 커밋하지 않는다. psql이 필요하다.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL이 필요합니다 (Supabase 대시보드 → Connect의 연결 문자열, 로컬은 scripts/db-up.sh의 TEST_DB_URL)" >&2
  exit 2
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "psql이 없습니다. PostgreSQL 클라이언트를 설치하세요" >&2
  exit 2
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 -c \
  "select json_agg(json_build_object('user_id',user_id,'state',state,'logic_version',logic_version)) from world_saves where game_id='fishing'" \
  > "$TMP/saves.json"
node "$ROOT/scripts/econ-backfill.ts" < "$TMP/saves.json" > "$TMP/backfill.sql"
psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -1 -f "$TMP/backfill.sql"
echo "econ 백필 완료"
