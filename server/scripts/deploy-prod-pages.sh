#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 물섬(MULSEOM) 운영계(main) 보안 배포 스크립트
# ---------------------------------------------------------------------------
# 1. 현재 작업 폴더(dev)의 원본 소스코드는 단 1바이트도 건드리지 않고 그대로 보존합니다.
# 2. 임시 빌드 폴더(TMP_PROD_DIR)를 생성하여 정적 웹 에셋만 복사합니다.
#    (admin.html, js/admin.js, css/admin.css, server/ 등은 제외)
# 3. 임시 빌드 폴더 안의 JS 파일 9개에 대해서만 esbuild 난독화·주석제거·압축을 수행합니다.
# 4. Cloudflare Pages의 운영계(main)로 즉시 업로드(deploy)한 뒤 임시 폴더를 삭제합니다.
# ---------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT_DIR"

TMP_PROD_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_PROD_DIR"' EXIT

echo "📦 1/3. 운영계 배포용 임시 디렉토리 준비 중..."
cp index.html privacy.html terms.html _headers .cfignore "$TMP_PROD_DIR/"
for opt_asset in privacy_en.html terms_en.html privacy_ja.html terms_ja.html upa.html manifest.json sw.js offline.html robots.txt sitemap.xml favicon.svg favicon.ico metamoa-*.html; do
  if [ -f "$opt_asset" ]; then
    cp "$opt_asset" "$TMP_PROD_DIR/"
  fi
done
if [ -d ".well-known" ]; then mkdir -p "$TMP_PROD_DIR/.well-known"; cp -R .well-known/. "$TMP_PROD_DIR/.well-known/"; fi

mkdir -p "$TMP_PROD_DIR/css" "$TMP_PROD_DIR/js" "$TMP_PROD_DIR/js/features" "$TMP_PROD_DIR/js/vendor" "$TMP_PROD_DIR/assets" "$TMP_PROD_DIR/locales" "$TMP_PROD_DIR/functions"
cp css/style.css "$TMP_PROD_DIR/css/"
cp -R js/vendor/* "$TMP_PROD_DIR/js/vendor/" 2>/dev/null || true
cp -R locales/* "$TMP_PROD_DIR/locales/" 2>/dev/null || true
node -e '
  const fs = require("fs");
  const path = require("path");
  const dir = process.argv[1];
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith(".json")) continue;
      const fp = path.join(dir, name);
      const raw = fs.readFileSync(fp, "utf8");
      const min = JSON.stringify(JSON.parse(raw));
      fs.writeFileSync(fp, min, "utf8");
      console.log(`  🌐 locales/${name} : ${Buffer.byteLength(raw)}B -> ${Buffer.byteLength(min)}B`);
    }
  }
' "$TMP_PROD_DIR/locales"
cp -R assets/* "$TMP_PROD_DIR/assets/" 2>/dev/null || true
cp -R functions/* "$TMP_PROD_DIR/functions/" 2>/dev/null || true
if [ -d "updates" ]; then
  mkdir -p "$TMP_PROD_DIR/updates"
  cp -R updates/* "$TMP_PROD_DIR/updates/" 2>/dev/null || true
fi

ESBUILD_BIN="$(find "$HOME/.npm/_npx" -name "esbuild" -type f 2>/dev/null | head -n 1 || true)"
if [ -z "$ESBUILD_BIN" ]; then
  ESBUILD_CMD="npx --yes esbuild"
else
  ESBUILD_CMD="$ESBUILD_BIN"
fi

TARGET_JS=(
  "config.js"
  "i18n.js"
  "online.js"
  "auth.js"
  "sound.js"
  "character.js"
  "world.js"
  "species_data.js"
  "creatures.js"
  "main.js"
)

echo "🔒 2/3. 운영계 JS 파일 주석 완전 제거 및 코드 난독화·압축 중..."
for f in "${TARGET_JS[@]}"; do
  if [ -f "js/$f" ]; then
    BEFORE_SIZE=$(wc -c < "js/$f" | tr -d ' ')
    $ESBUILD_CMD "js/$f" \
      --minify \
      --legal-comments=none \
      --charset=utf8 \
      --target=es2020 \
      --outfile="$TMP_PROD_DIR/js/$f"
    AFTER_SIZE=$(wc -c < "$TMP_PROD_DIR/js/$f" | tr -d ' ')
    echo "  ✅ js/$f : ${BEFORE_SIZE}B -> ${AFTER_SIZE}B"
  fi
done

for feat_path in js/features/*.js; do
  if [ -f "$feat_path" ]; then
    feat_name="$(basename "$feat_path")"
    BEFORE_SIZE=$(wc -c < "$feat_path" | tr -d ' ')
    $ESBUILD_CMD "$feat_path" \
      --minify \
      --legal-comments=none \
      --charset=utf8 \
      --target=es2020 \
      --outfile="$TMP_PROD_DIR/js/features/$feat_name"
    AFTER_SIZE=$(wc -c < "$TMP_PROD_DIR/js/features/$feat_name" | tr -d ' ')
    echo "  ✅ $feat_path : ${BEFORE_SIZE}B -> ${AFTER_SIZE}B"
  fi
done

echo "🚀 3/3. Cloudflare Pages 운영계(main) 배포 중..."
npx wrangler pages deploy "$TMP_PROD_DIR" --project-name=mulseom --branch=main --commit-dirty=true

echo "✨ 운영계 보안 배포 완료! (로컬 원본 코드는 100% 그대로 유지됨)"
