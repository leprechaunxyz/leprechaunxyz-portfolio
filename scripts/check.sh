#!/usr/bin/env bash
set -euo pipefail

GNO_VERSION="${GNO_VERSION:-v1.8.0}"
TX_EXPORTS_SHA="1455bd0cbea4b6c0da65365b0a61c50e12be6953"
WORKDIR="${TMPDIR:-/tmp}/exitmap-gno-check"
GNO_ROOT="$WORKDIR/gno"
TX_ROOT="$WORKDIR/tx-exports"
GNO_BIN="${GNO_BIN:-gno}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

mkdir -p "$WORKDIR"
if [ ! -d "$GNO_ROOT/.git" ]; then
  git clone --depth 1 --branch "$GNO_VERSION" https://github.com/gnolang/gno.git "$GNO_ROOT"
fi
if [ ! -d "$TX_ROOT/.git" ]; then
  git clone --filter=blob:none --no-checkout https://github.com/gnolang/tx-exports.git "$TX_ROOT"
fi
git -C "$TX_ROOT" fetch --depth 1 origin "$TX_EXPORTS_SHA"
git -C "$TX_ROOT" checkout --detach "$TX_EXPORTS_SHA"

if ! command -v "$GNO_BIN" >/dev/null 2>&1; then
  go install "github.com/gnolang/gno/gnovm/cmd/gno@$GNO_VERSION"
  export PATH="$(go env GOPATH)/bin:$PATH"
fi

prepare_exports() {
  local network="$1"
  rm -rf "$GNO_ROOT/examples/gno.land/r/gnoswap" "$GNO_ROOT/examples/gno.land/p/gnoswap"
  mkdir -p "$GNO_ROOT/examples/gno.land"
  cp -a "$TX_ROOT/$network.gno.land/extracted/." "$GNO_ROOT/examples/gno.land/"
}

check_package() {
  local directory="$1"
  local network="$2"
  echo "==> Checking $network package in $directory"
  prepare_exports "$network"
  (
    cd "$directory"
    "$GNO_BIN" fmt -w .
    "$GNO_BIN" lint -root-dir "$GNO_ROOT" .
    "$GNO_BIN" test -root-dir "$GNO_ROOT" .
  )
}

check_package "$REPO_ROOT" "test13"
check_package "$REPO_ROOT/mainnet" "mainnet"
