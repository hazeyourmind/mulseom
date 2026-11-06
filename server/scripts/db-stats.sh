#!/usr/bin/env bash
# 물섬(MULSEOM) 운영계/개발계 DB 현황 및 일별 방문자·가입자 통계 조회 스크립트
# 사용법:
#   bash server/scripts/db-stats.sh          # 운영계(mulseom-users) 통계 조회
#   bash server/scripts/db-stats.sh dev      # 개발계(mulseom-users-dev) 통계 조회

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."

TARGET="${1:-prod}"
if [ "$TARGET" = "dev" ]; then
  DB_NAME="mulseom-users-dev"
  LABEL="개발계 (dev.mulseom.pages.dev)"
else
  DB_NAME="mulseom-users"
  LABEL="운영계 (mulseom.pages.dev)"
fi

echo "============================================================"
echo " 📊 물섬(MULSEOM) DB 통계 리포트 — $LABEL"
echo "============================================================"

echo ""
echo "1️⃣ [현재 총 회원 수 및 소셜 로그인별 분포]"
npx wrangler d1 execute "$DB_NAME" --remote --command "
SELECT
  COALESCE(provider, '전체') AS 소셜종류,
  COUNT(*) AS 회원수
FROM users
GROUP BY provider
UNION ALL
SELECT '합계(총 회원수)', COUNT(*) FROM users;
"

echo ""
echo "2️⃣ [일별 순방문자 수 (최근 14일, KST 기준)]"
npx wrangler d1 execute "$DB_NAME" --remote --command "
SELECT
  date_key AS 날짜_KST,
  COUNT(*) AS 일일_순방문자수
FROM daily_visitors
GROUP BY date_key
ORDER BY date_key DESC
LIMIT 14;
"

echo ""
echo "3️⃣ [일별 신규 소셜 가입자 수 (최근 14일, KST 기준)]"
npx wrangler d1 execute "$DB_NAME" --remote --command "
SELECT
  strftime('%Y-%m-%d', (created_at + 32400000) / 1000, 'unixepoch') AS 날짜_KST,
  COUNT(*) AS 신규가입_전체,
  SUM(CASE WHEN provider = 'kakao' THEN 1 ELSE 0 END) AS 카카오,
  SUM(CASE WHEN provider = 'naver' THEN 1 ELSE 0 END) AS 네이버,
  SUM(CASE WHEN provider = 'google' THEN 1 ELSE 0 END) AS 구글
FROM users
GROUP BY 날짜_KST
ORDER BY 날짜_KST DESC
LIMIT 14;
"

echo ""
echo "4️⃣ [최근 가입·접속 회원 목록 (최신 15명)]"
npx wrangler d1 execute "$DB_NAME" --remote --command "
SELECT
  CASE WHEN nickname = '' OR nickname IS NULL THEN '(별명 미설정)' ELSE nickname END AS 별명,
  provider AS 소셜,
  strftime('%Y-%m-%d %H:%M', (created_at + 32400000) / 1000, 'unixepoch') AS 가입일시_KST,
  strftime('%Y-%m-%d %H:%M', (last_login_at + 32400000) / 1000, 'unixepoch') AS 최근접속_KST
FROM users
ORDER BY created_at DESC
LIMIT 15;
"
