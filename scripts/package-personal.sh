#!/usr/bin/env bash
# Build the owner's personal package: the normal app plus the two private data
# files. The result must never be committed, uploaded or attached to a release.
#
#   scripts/package-personal.sh OUT_DIR
#
# Needs public/my-cinema.js and public/similar-db.js (see README.md) and
# ares-package on PATH or in ARES_PACKAGE.
set -euo pipefail
cd "$(dirname "$0")/.."

out="${1:?Usage: scripts/package-personal.sh OUT_DIR}"
ares="${ARES_PACKAGE:-ares-package}"

for file in my-cinema.js similar-db.js; do
  if [ ! -s "public/$file" ]; then
    echo "Missing public/$file: this would not be a personal build. See README.md." >&2
    exit 1
  fi
  git check-ignore -q "public/$file" || { echo "public/$file is not gitignored" >&2; exit 1; }
done

npm run build
for file in my-cinema.js similar-db.js; do
  cmp "public/$file" "dist/$file"
done

mkdir -p "$out"
"$ares" dist -o "$out"
version=$(node -p "require('./package.json').version")
mv "$out/com.kpuppy.app_${version}_all.ipk" "$out/com.kpuppy.app_${version}_personal.ipk"
echo "$out/com.kpuppy.app_${version}_personal.ipk (private: give it to the owner only)"
