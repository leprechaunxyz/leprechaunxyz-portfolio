#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PIN="6082a8408c45aed9a62c97fb599b778bb96b722f"
MODE="all"
if [ "$#" -gt 0 ]; then MODE="$1"; fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
EXPORT="$TMP/tx-exports"
GNO_SOURCE="$TMP/gno"
WORK="$TMP/workspace"
PKG="r/g1youraddress/safeexit"

git init "$EXPORT" >/dev/null
git -C "$EXPORT" remote add origin https://github.com/gnolang/tx-exports.git
git -C "$EXPORT" fetch --depth 1 origin "$PIN"
git -C "$EXPORT" checkout --detach FETCH_HEAD

# The prebuilt gno binary needs the matching source checkout for stdlibs.
# Onyx v1.8.1-rc.1 is code-identical to the v1.8.1 release.
git clone --depth 1 --branch v1.8.1 https://github.com/gnolang/gno.git "$GNO_SOURCE"
export GNOROOT="$GNO_SOURCE"

mkdir -p "$WORK/p" "$WORK/r"
cp -R "$EXPORT/onyx.gno.land/extracted/p/." "$WORK/p/"
cp -R "$EXPORT/onyx.gno.land/extracted/r/." "$WORK/r/"
cp -R "$ROOT/r/." "$WORK/r/"
cp "$ROOT/gnowork.toml" "$WORK/gnowork.toml"

# Give every extracted package a module descriptor so gnowork can resolve
# the exact Onyx export tree locally before attempting remote resolution.
for base in "$WORK/p" "$WORK/r"; do
  find "$base" -type f -name '*.gno' -print0 | while IFS= read -r -d '' file; do
    dir="$(dirname "$file")"
    if [ ! -f "$dir/gnomod.toml" ]; then
      rel="$(printf '%s' "$dir" | sed "s#^$WORK/##")"
      printf 'module = "gno.land/%s"\ngno = "0.9"\n' "$rel" > "$dir/gnomod.toml"
    fi
  done
done

cd "$WORK"
case "$MODE" in
  fmt)
    gno fmt "./$PKG"
    cp "$WORK/$PKG/safeexit.gno" "$ROOT/r/g1youraddress/safeexit/safeexit.gno"
    cp "$WORK/$PKG/safeexit_test.gno" "$ROOT/r/g1youraddress/safeexit/safeexit_test.gno"
    ;;
  lint)
    gno lint "./$PKG"
    ;;
  test)
    gno test "./$PKG"
    ;;
  all)
    gno fmt "./$PKG"
    diff -u "$ROOT/r/g1youraddress/safeexit/safeexit.gno" "$WORK/$PKG/safeexit.gno"
    diff -u "$ROOT/r/g1youraddress/safeexit/safeexit_test.gno" "$WORK/$PKG/safeexit_test.gno"
    gno lint "./$PKG"
    gno test "./$PKG"
    ;;
  *)
    echo "Usage: $0 [fmt|lint|test|all]" >&2
    exit 2
    ;;
esac
