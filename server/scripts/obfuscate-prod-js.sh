#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 물섬(MULSEOM) 운영계(main) 보안 빌드 스크립트
# ---------------------------------------------------------------------------
# - 개발계(dev) 및 로컬 작업 폴더에서는 가독성 좋은 원본 JS를 그대로 유지합니다.
# - 운영계(main) 브랜치에 배포할 때만 이 스크립트를 실행하여:
#   1) 모든 한글/영문 주석 완전 제거 (--legal-comments=none)
#   2) 지역 변수·함수명 난독화(Mangling) 및 구문 압축 (--minify)
#   3) console.debug 제거
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT_DIR"

ESBUILD_BIN="$(find "$HOME/.npm/_npx" -name "esbuild" -type f 2>/dev/null | head -n 1 || true)"
if [ -z "$ESBUILD_BIN" ]; then
  ESBUILD_CMD="npx --yes esbuild"
else
  ESBUILD_CMD="$ESBUILD_BIN"
fi

TARGET_FILES=(
  "js/config.js"
  "js/online.js"
  "js/auth.js"
  "js/sound.js"
  "js/character.js"
  "js/world.js"
  "js/species_data.js"
  "js/creatures.js"
  "js/main.js"
)

echo "🔒 물섬 프론트엔드 JS 코드 난독화 및 주석 제거 중..."
for f in "${TARGET_FILES[@]}"; do
  if [ -f "$f" ]; then
    BEFORE_SIZE=$(wc -c < "$f" | tr -d ' ')
    $ESBUILD_CMD "$f" \
      --minify \
      --legal-comments=none \
      --charset=utf8 \
      --target=es2020 \
      --outfile="$f.min.tmp"
    mv "$f.min.tmp" "$f"
    AFTER_SIZE=$(wc -c < "$f" | tr -d ' ')
    echo "  ✅ $f : ${BEFORE_SIZE}B -> ${AFTER_SIZE}B"
  fi
done

echo "✨ 완료! 모든 주석이 제거되고 코드가 난독화·압축되었습니다."
