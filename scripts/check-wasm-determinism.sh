#!/usr/bin/env bash
# The model must give the same bits natively and in WebAssembly.
set -euo pipefail
cd "$(dirname "$0")/.."
native="$(cargo test --locked -q -p bruma-dispersion --test determinism -- --nocapture |
  sed -n 's/.*fingerprint=\([0-9]*\).*/\1/p')"
cargo build --locked -q --release -p bruma-dispersion --example fingerprint_wasm \
  --target wasm32-unknown-unknown
wasm="${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/examples/fingerprint_wasm.wasm"
other="$(node -e '
  WebAssembly.instantiate(require("fs").readFileSync(process.argv[1]), {}).then((m) =>
    console.log(BigInt.asUintN(64, m.instance.exports.fingerprint()).toString()));
' "$wasm")"
echo "native=$native wasm=$other"
[ -n "$native" ] && [ "$native" = "$other" ]
