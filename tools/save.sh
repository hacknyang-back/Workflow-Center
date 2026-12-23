#!/usr/bin/env bash
# 프로젝트 파일(여러 스레드가 함께 쓰는 폴더)에 저장한다: git 묶음과 바로 열어 볼 수 있는 파일
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=/mnt/project-files/wfc/
mkdir -p "$OUT"
git bundle create -q /tmp/wfc.bundle --all && cp /tmp/wfc.bundle "$OUT/wfc.bundle"
[ -f dist/guide.html ] && cp dist/guide.html "$OUT/HackNyang-WFC.html"; cp README.md "$OUT/README.md"
[ -d dist/examples ] && rm -rf "$OUT/examples" && mkdir -p "$OUT/examples" && cp dist/examples/*.html "$OUT/examples/"
cp dist/HackNyang-*.exe "$OUT/" 2>/dev/null || true
ls -laR "$OUT"
