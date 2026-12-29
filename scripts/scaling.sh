#!/usr/bin/env bash
# Rewrites docs/performance.md. Times depend on the machine and on its load,
# which the report records.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build --locked --quiet --release -p bruma-dispersion --example scaling
bin="${CARGO_TARGET_DIR:-target}/release/examples/scaling"
mkdir -p docs
{
  echo "# Cost of one simulated hour"
  echo
  echo "Written by \`scripts/scaling.sh\`; do not edit by hand."
  echo
  echo "150 x 120 x 14 cells (30 x 24 km), calm stable night, second hour of a run, so two hours of particles are aloft. Includes the wind solve."
  echo
  echo "$(lscpu | sed -n 's/^Model name: *//p'), $(nproc) logical CPUs, $(date -u +%F), load $(cut -d' ' -f1 /proc/loadavg) before the run."
  echo
  echo "| particles per hour | threads | seconds | peak memory, MB |"
  echo "|---|---|---|---|"
  for n in 1000 10000 100000 1000000; do
    for t in 1 8; do "$bin" "$n" "$t"; done
  done
} > docs/performance.md
cat docs/performance.md
