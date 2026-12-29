#!/usr/bin/env bash
# Downloads Prairie Grass into the cache and rewrites the validation report.
set -euo pipefail
cd "$(dirname "$0")/.."
data="$(scripts/fetch-prairie-grass.sh)"
mkdir -p docs/validation
cargo run --quiet --release -p bruma-dispersion --example prairie_grass -- "$data" \
  > docs/validation/prairie-grass.md
cat docs/validation/prairie-grass.md
