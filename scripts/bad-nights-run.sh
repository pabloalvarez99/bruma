#!/usr/bin/env bash
# The heavy part of the bad-nights measure on 2021 to 2024 (and 2025 again, with
# ERA5), written down before it is run. Rules: docs/warnings-protocol.md and
# the amendment of docs/more-winters-protocol.md.
#
#   scripts/bad-nights-run.sh            prints the plan and does nothing
#   scripts/bad-nights-run.sh --run      waits for the other heavy job, then runs
#
# One heavy job at a time across bruma and cauce: this one starts only when no
# `cauce-run` process exists and it holds the lock ~/.cache/pesado.lock (cauce
# may take the same lock). 4 threads, nice 15. 2026 is never named here.
set -euo pipefail
CACHE="${BRUMA_CACHE:-$HOME/.cache/bruma}"
BIN="${BRUMA_BIN:-$(dirname "$0")/../target/release}"
YEARS="2021 2022 2023 2024 2025"   # 2025 again, only to compare like for like
CANDIDATE=F                         # chosen by docs/bench-protocol.md
THREADS=4
LOCK="$HOME/.cache/pesado.lock"

plan() {
  echo "cache: $CACHE"
  echo "1. build:   cargo build --release -p bruma-pipeline --bin bruma-hindcast --bin bruma-eval  (nice 15, 4 jobs)"
  echo "2. count:   bruma-eval CACHE --coverage YEAR for 2021..2024 (cheap; already done by datos; repeated here so the log holds it)"
  for y in $YEARS; do echo "3. hindcast: bruma-hindcast CACHE $y $CANDIDATE --era5  -> model/$y-$CANDIDATE-era5.csv"; done
  echo "   up to $THREADS of these at once (one thread each), nice 15; each took about 94 min on one thread"
  echo "4. score:   bad nights per docs/warnings-protocol.md over the winters that meet the minimum"
  echo "   (needs a `bruma-eval --warnings` that feeds bruma-pipeline::warn; not written yet)"
}
[ "${1:-}" = "--run" ] || { plan; exit 0; }

for y in $YEARS; do case "$y" in 2026*) echo "2026 stays closed" >&2; exit 1 ;; esac; done
exec 9>"$LOCK"
until flock -n 9 && ! pgrep -x cauce-run >/dev/null; do
  flock -u 9 || true
  echo "$(date +%T) another heavy job is running (cauce-run or the lock); waiting" >&2
  sleep 120
done
export CARGO_BUILD_JOBS=$THREADS
nice -n 15 cargo build --release --locked -p bruma-pipeline --bin bruma-hindcast --bin bruma-eval
# A winter that does not meet the written minimum is listed and not run; every
# one that does is run, and none is taken out afterwards.
RUN="2025"
for y in 2021 2022 2023 2024; do
  nice -n 15 "$BIN/bruma-eval" "$CACHE" --coverage "$y" | tee "$CACHE/out/coverage-$y.log"
  grep -q "Meets the minimum: yes" "$CACHE/out/coverage-$y.log" && RUN="$y $RUN" || echo "$y does not meet the minimum: not run"
done
printf '%s\n' $RUN | nice -n 15 xargs -P "$THREADS" -I{} sh -c \
  '"$0/bruma-hindcast" "$1" {} "$2" --era5 > "$1/out/hindcast-{}-era5.log" 2>&1' "$BIN" "$CACHE" "$CANDIDATE"
echo "hindcasts done: $(ls "$CACHE"/model/*-"$CANDIDATE"-era5.csv | wc -l) files"
# Step 4 is a separate, reviewed command: nothing is scored by this script.
