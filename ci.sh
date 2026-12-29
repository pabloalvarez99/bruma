#!/usr/bin/env bash
# Every check this repository has. `./ci.sh` runs all of it; GitHub Actions runs its parts side by side:
#   ./ci.sh rust | web | check <name>      (the names are in gate-parts.txt)
set -euo pipefail
cd "$(dirname "$0")"
# Never skip: a missing web is a failure, not a shorter run.
[ -f web/package.json ] || { echo "ci: web/package.json is missing" >&2; exit 1; }
# Each part writes how many checks it ran; the gate holds that against gate-minimums.json.
export GATE_REPORT="$PWD/target/gate-report.txt"
mkdir -p target && : > "$GATE_REPORT"

# A check with nothing to count: it notes that it ran and passed.
checked() {
  local part=$1
  shift
  "$@"
  printf '%s\t1\n' "$part" >> "$GATE_REPORT"
}

# node --test, counted: $1 is the part, the rest are test files relative to web/. Each file is
# noted as run, so that the gate sees one that no part takes.
counted() {
  local part=$1 tap="$PWD/target/$1.tap"
  shift
  rm -f "$tap"
  (cd web && node --test --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=tap --test-reporter-destination="$tap" "$@")
  ./scripts/gate.py tap "$part" "$tap"
  printf 'ran:web/%s\t1\n' "$@" >> "$GATE_REPORT"
}

rust() {
  cargo fmt --all --check
  checked licences python3 -I scripts/third_party.py --check
  checked no-real-readings python3 -I scripts/no_real_readings.py
  cargo clippy --locked --workspace --all-targets -- -D warnings
  ./scripts/gate.py unittest
  # Every crate, crates/terreno included (outside the workspace, with its own lock).
  ./scripts/gate.py rust
  checked wasm-build cargo build --locked --workspace --lib --target wasm32-unknown-unknown
  checked determinism scripts/check-wasm-determinism.sh
}

# The web's dependencies and build, once per run.
build() {
  [ -z "${built:-}" ] || return 0
  (cd web && npm ci --no-audit --no-fund && npm run build)
  built=1
}

web() {
  build
  (cd web && npm run lint)
  local files
  files=()
  while IFS= read -r line || [ -n "$line" ]; do files+=("$line"); done < <(cd web && find test -name '*.test.*' | sort)
  counted web "${files[@]}"
}

# One check of the built page in a real browser: web/scripts/$1.mjs.
check() {
  build
  checked "web-check/$1" bash -c 'cd web && node "scripts/$0.mjs"' "$1"
  printf 'ran:web/scripts/%s.mjs\t1\n' "$1" >> "$GATE_REPORT"
}

# gate-parts.txt is the one list of parts: a whole run takes them all, and the gate
# fails unless gate.yml starts exactly those.
# Not `mapfile`: the bash that macOS ships (3.2) does not have it.
parts=()
while IFS= read -r line || [ -n "$line" ]; do parts+=("$line"); done < gate-parts.txt

run() {
  case "$1" in
    rust | web) "$1" ;;
    "check "*) check "${1#check }" ;;
    *)
      echo "ci: unknown part: $1" >&2
      exit 1
      ;;
  esac
}

if [ $# -eq 0 ]; then
  for part in "${parts[@]}"; do run "$part"; done
  ./scripts/gate.py check
else
  # A job of gate.yml may hold several parts, joined by +.
  IFS=+ read -ra asked <<< "$*"
  for part in "${asked[@]}"; do
    read -ra words <<< "$part"
    run "${words[*]}"
  done
fi
