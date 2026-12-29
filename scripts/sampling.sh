#!/usr/bin/env bash
# Rewrites docs/sampling.md: error of one run against the mean of many
# independent runs, and how often the model's own error bar contains it.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build --locked --quiet --release -p bruma-dispersion --example sampling
bin="${CARGO_TARGET_DIR:-target}/release/examples/sampling"
{
  echo "# Sampling error of one run"
  echo
  echo "Written by \`scripts/sampling.sh\`; do not edit by hand."
  echo
  echo "75 x 60 cells of 200 m, calm stable night, second hour. Independent runs differ only in the random seed; their mean is the reference, so the reference itself has an error of about 1/sqrt(runs) of the single-run error (cells above 10 % of the peak only). \`sampling_error\` is the model's one-standard-error bar. This covers only the finite number of particles, not errors in wind or emissions."
  echo
  echo "| particles per hour | runs | cell-runs | median error of one run | inside 80 % bar | inside 95 % bar |"
  echo "|---|---|---|---|---|---|"
  for n in 2000 5000 20000; do nice -n 15 "$bin" "$n" 20; done
} > docs/sampling.md
cat docs/sampling.md
