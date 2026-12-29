#!/usr/bin/env bash
# The heavy part of the bad-nights measure on 2021 to 2024 (and 2025 again, with
# ERA5), written down before it is run. Rules: docs/warnings-protocol.md and
# the amendment of docs/more-winters-protocol.md.
#
#   scripts/bad-nights-run.sh                 prints the plan and does nothing
#   scripts/bad-nights-run.sh --run 1         stage 1: 2025 with ERA5, alone (one thread)
#   scripts/bad-nights-run.sh --run 2         stage 2: 2021 to 2024, then scores
#
# --run needs two variables, with no default:
#   BRUMA_CACHE=<data cache directory> BRUMA_LOCK=<lock file shared by heavy jobs>
#
# Stage 2 must not start before `datos` has written in git that stage 1 kept the
# tie (more-winters-protocol.md, amendment, point 1) and the nights needed
# (point 7). Each stage waits for the other heavy job before it starts.
#
# One heavy job at a time across bruma and cauce: this one starts only when no
# `cauce-run` process exists and it holds the lock BRUMA_LOCK (cauce
# may take the same lock). 4 threads, nice 15. 2026 is never named here.
set -euo pipefail
CACHE="${BRUMA_CACHE:-}"
BIN="${BRUMA_BIN:-$(dirname "$0")/../target/release}"
YEARS="2025 2021 2022 2023 2024"   # stage 1 is 2025 alone; stage 2 the others
CANDIDATE=F                         # chosen by docs/bench-protocol.md
THREADS=4
LOCK="${BRUMA_LOCK:-}"

plan() {
  echo "cache: ${CACHE:-(set BRUMA_CACHE)}   lock: ${LOCK:-(set BRUMA_LOCK)}"
  echo "1. build:   cargo build --release --locked -p bruma-pipeline --bin bruma-hindcast --bin bruma-eval  (nice 15, 4 jobs)"
  echo "2. count:   bruma-eval CACHE --coverage YEAR for 2021..2024 (cheap; already done by datos; repeated here so the log holds it)"
  for y in $YEARS; do echo "3. hindcast: bruma-hindcast CACHE $y $CANDIDATE --era5  -> model/$y-$CANDIDATE-era5.csv"; done
  echo "   stage 1: 2025 alone (one thread). stage 2: the others, up to $THREADS at once, each about 94 min on one thread"
  echo "4. score:   bad nights per docs/warnings-protocol.md over the winters that meet the minimum"
  echo "   bruma-eval CACHE --warnings YEARS  (2025 report weeks, then the winters that ran, pooled)"
}
[ "${1:-}" = "--run" ] && case "${2:-}" in 1|2) STAGE="$2" ;; *) echo "say which stage: --run 1 or --run 2" >&2; exit 1 ;; esac || { plan; exit 0; }

for y in $YEARS; do case "$y" in 2026*) echo "2026 stays closed" >&2; exit 1 ;; esac; done
: "${CACHE:?set BRUMA_CACHE to the data cache directory}" "${LOCK:?set BRUMA_LOCK to the lock file shared by heavy jobs}"
exec 9>"$LOCK"
until flock -n 9 && ! pgrep -x cauce-run >/dev/null; do
  flock -u 9 || true
  echo "$(date +%T) another heavy job is running (cauce-run or the lock); waiting" >&2
  sleep 120
done
export CARGO_BUILD_JOBS=$THREADS
nice -n 15 cargo build --release --locked -p bruma-pipeline --bin bruma-hindcast --bin bruma-eval
if [ "$STAGE" = 1 ]; then
  nice -n 15 "$BIN/bruma-hindcast" "$CACHE" 2025 "$CANDIDATE" --era5 > "$CACHE/out/hindcast-2025-era5.log" 2>&1
  echo "stage 1 done: 2025 with ERA5. Fit it on the choosing weeks and read the report weeks before stage 2."
  exit 0
fi
[ -e "$CACHE/model/2025-$CANDIDATE-era5.csv" ] || { echo "stage 1 has not run" >&2; exit 1; }
# A winter that does not meet the written minimum is listed and not run; every
# one that does is run, and none is taken out afterwards.
RUN=""
SCORED=""
for y in 2021 2022 2023 2024; do
  nice -n 15 "$BIN/bruma-eval" "$CACHE" --coverage "$y" | tee "$CACHE/out/coverage-$y.log"
  grep -q "Meets the minimum: yes" "$CACHE/out/coverage-$y.log" && { RUN="$y $RUN"; SCORED="$SCORED${SCORED:+,}$y"; } || echo "$y does not meet the minimum: not run"
done
printf '%s\n' $RUN | nice -n 15 xargs -P "$THREADS" -I{} sh -c \
  '"$0/bruma-hindcast" "$1" {} "$2" --era5 > "$1/out/hindcast-{}-era5.log" 2>&1' "$BIN" "$CACHE" "$CANDIDATE"
echo "hindcasts done: $(ls "$CACHE"/model/*-"$CANDIDATE"-era5.csv | wc -l) files"
# Step 4: reads the files above, computes nothing heavy, writes only to out/.
nice -n 15 "$BIN/bruma-eval" "$CACHE" --warnings "$SCORED" | tee "$CACHE/out/warnings.log"
