#!/bin/bash
# 물섬 운영계(https://mulseom.pages.dev) 소셜 로그인 키 입력 도우미
# - 입력한 값은 화면에 보이지 않고, Cloudflare 운영계 서버(mulseom-realtime)의 보안 비밀값으로만 저장됩니다.
# - 파일이나 GitHub에는 절대 저장되지 않습니다.
# - 아직 준비되지 않은 항목은 그냥 엔터를 누르면 건너뜁니다.
# 사용법:  cd ~/antigravity/게임/server && bash scripts/set-auth-secrets-prod.sh

cd "$(dirname "$0")/.." || exit 1

put_secret() {
  local name="$1"
  local label="$2"
  local value=""
  printf "\n%s\n> " "$label"
  read -r -s value
  echo
  # 붙여넣기 중 섞인 방향키 입력·공백·줄바꿈 제거
  value="$(printf "%s" "$value" | LC_ALL=C sed $'s/\x1b\\[[0-9;]*[A-Za-z]//g' | LC_ALL=C tr -d '[:space:][:cntrl:]')"
  if [ -z "$value" ]; then
    echo "  (건너뜀)"
    return
  fi
  printf "%s" "$value" | npx --yes wrangler@4 secret put "$name" --env production >/dev/null 2>&1 \
    && echo "  ✓ 운영계 저장 완료: $name" \
    || echo "  ✗ 저장 실패: $name (잠시 후 다시 시도해 주세요)"
}

echo "=== 물섬 운영계(mulseom.pages.dev) 소셜 로그인 키 입력 (붙여넣기 후 엔터, 화면에는 보이지 않아요) ==="
put_secret KAKAO_CLIENT_ID      "[카카오] REST API 키"
put_secret KAKAO_CLIENT_SECRET  "[카카오] Client Secret (사용 안 함이면 그냥 엔터)"
put_secret GOOGLE_CLIENT_ID     "[구글] 클라이언트 ID"
put_secret GOOGLE_CLIENT_SECRET "[구글] 클라이언트 보안 비밀번호"
put_secret NAVER_CLIENT_ID      "[네이버] Client ID"
put_secret NAVER_CLIENT_SECRET  "[네이버] Client Secret"
echo
echo "완료! 이제 운영계(https://mulseom.pages.dev)를 새로고침하면 소셜 로그인과 회원 탈퇴가 즉시 활성화됩니다."
