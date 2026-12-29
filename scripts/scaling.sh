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
  echo "Calm stable night, 14 levels, 200 m cells, one source every 500 m in the middle third of the domain on each side, second hour of a run, so two hours of particles are aloft. Includes the wind solve."
  echo
  echo "$(lscpu | sed -n 's/^Model name: *//p'), $(nproc) logical CPUs, $(date -u +%F), load $(cut -d' ' -f1 /proc/loadavg) before the run."
  echo
  head="| cells | km | sources | particles per hour | threads | seconds | peak memory, MB |"
  rule="|---|---|---|---|---|---|---|"
  load=$(cut -d' ' -f1 /proc/loadavg)
  if awk -v l="$load" 'BEGIN{exit !(l >= 5)}'; then
    echo "Load was $load, at or above the 5 threads used, so other jobs were competing: the times are inflated, most of all the single-thread rows. Repeat on a quiet machine before quoting them. Memory does not depend on the load."
  else
    echo "Load was $load, below the 5 threads used: times are usable."
  fi
  echo
  echo "## Particles and threads, 150 x 120 cells"
  echo
  echo "$head"; echo "$rule"
  for n in 1000 10000 100000 1000000; do
    for t in 1 5; do nice -n 15 "$bin" "$n" "$t"; done
  done
  echo
  echo "## Domain size, 20000 particles per hour, 5 threads"
  echo
  echo "$head"; echo "$rule"
  for nx in 75 150 300 450 600; do nice -n 15 "$bin" 20000 5 "$nx"; done
  echo
  echo "## What the table says"
  echo
  echo "Memory grows with the cells and the particles, not with the number of sources. Time per hour grows far more slowly than the area, because most of it goes to the particles, not to the wind solve. A night of 16 hours costs 16 times the seconds of one hour, plus the spin-up hours if run cold. What limits a run is the noise from the number of particles, not the size of the domain: see \`docs/sampling.md\`."
} > docs/performance.md
cat docs/performance.md
