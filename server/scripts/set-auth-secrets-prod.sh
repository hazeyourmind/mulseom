#!/bin/bash
# 물섬 운영계(https://mulseom.pages.dev) 소셜 로그인 키 입력 도우미
# 사용법: bash server/scripts/set-auth-secrets-prod.sh

cd "$(dirname "$0")/.." || exit 1

put_secret() {
  local name="$1"
  local label="$2"
  local value=""
  printf "\n%s\n붙여넣기(Cmd+V) 후 엔터 (이미 등록했거나 건너뛰려면 그냥 엔터) > " "$label"
  read -r value
  # 붙여넣기 중 섞인 방향키 입력·공백·줄바꿈 제거
  value="$(printf "%s" "$value" | LC_ALL=C sed $'s/\x1b\\[[0-9;]*[A-Za-z]//g' | LC_ALL=C tr -d '[:space:][:cntrl:]')"
  if [ -z "$value" ]; then
    echo "  ↪ 건너뜀 (기존 설정 유지)"
    return
  fi
  echo "  ⏳ 운영계 서버에 저장 중..."
  printf "%s" "$value" | npx --yes wrangler@4 secret put "$name" --env production >/dev/null 2>&1 \
    && echo "  ✓ 운영계 저장 완료: $name" \
    || echo "  ✗ 저장 실패: $name (잠시 후 다시 시도해 주세요)"
}

echo "=================================================================="
echo " 🌊 물섬 운영계(https://mulseom.pages.dev) 소셜 로그인 오픈 도우미"
echo "=================================================================="
echo " ※ 현재 운영계 상태: [카카오 로그인 ✓ 등록 완료] / [구글·네이버 미등록]"
echo " ※ 아래에서 구글(2개)과 네이버(2개)만 붙여넣고 엔터를 누르시면 됩니다!"

put_secret GOOGLE_CLIENT_ID     "1️⃣ [구글] 클라이언트 ID (...apps.googleusercontent.com)"
put_secret GOOGLE_CLIENT_SECRET "2️⃣ [구글] 클라이언트 보안 비밀번호 (GOCSPX-...)"
put_secret NAVER_CLIENT_ID      "3️⃣ [네이버] Client ID"
put_secret NAVER_CLIENT_SECRET  "4️⃣ [네이버] Client Secret"
put_secret KAKAO_CLIENT_ID      "5️⃣ [카카오] REST API 키 (이미 등록됨 — 그대로 두려면 그냥 엔터!)"

echo ""
echo "🔍 운영계 로그인 활성화 상태를 확인합니다..."
curl -s "https://mulseom-realtime.hazeyourmind.workers.dev/auth/providers"
echo ""
echo ""
echo "🎉 완료! 이제 운영계(https://mulseom.pages.dev)를 새로고침하면 소셜 로그인이 모두 열립니다."
