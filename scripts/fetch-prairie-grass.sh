#!/usr/bin/env bash
# Project Prairie Grass (1956), from John Irwin's archive. No licence is stated
# there, so the files are downloaded for local validation and never committed.
set -euo pipefail
dir="${BRUMA_PRAIRIE_GRASS:-${XDG_CACHE_HOME:-$HOME/.cache}/bruma/prairie-grass}"
mkdir -p "$dir"
cd "$dir"
for f in PGARCS.txt PGrassTTUU.txt PGVertConc.txt PGrassTABLE_5_4.TXT PGrassTable5_1.xls PGrassDaytimeZi.xls; do
  [ -s "$f" ] || curl -fsSL -m 120 -o "$f" "https://www.harmo.org/jsirwin/$f"
done


# Daytime mixing heights come as a spreadsheet. Optional: without it the
# validation assumes 1000 m on convective runs.
if [ ! -s csv/PGrassDaytimeZi.csv ] && command -v libreoffice >/dev/null; then
  libreoffice --headless --convert-to csv --outdir csv PGrassDaytimeZi.xls >/dev/null
fi
echo "$dir"
