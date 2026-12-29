#!/usr/bin/env bash
# Downloads the inputs of the Temuco episode into a cache; keeps what is there.
# Usage: scripts/fetch-data.sh [CACHE_DIR]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${1:-${XDG_CACHE_HOME:-$HOME/.cache}/bruma}
get() { # url file
  [ -s "$2" ] && return
  mkdir -p "$(dirname "$2")"
  curl --fail --silent --show-error --location --max-time 600 -o "$2.part" "$1"
  mv "$2.part" "$2"
}
python3 -I "$here/fetch_census.py" "$cache/census"
dem=Copernicus_DSM_COG_10_S39_00_W073_00_DEM
get "https://copernicus-dem-30m.s3.amazonaws.com/$dem/$dem.tif" "$cache/dem/$dem.tif"
hourly=temperature_2m,wind_speed_10m,wind_direction_10m,boundary_layer_height,temperature_925hPa,wind_speed_925hPa,wind_direction_925hPa,geopotential_height_925hPa,cloud_cover,shortwave_radiation
get "https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=-38.74&longitude=-72.60&start_date=2025-07-02&end_date=2025-07-05&hourly=$hourly&wind_speed_unit=ms&timezone=GMT" \
  "$cache/openmeteo/episode_2025-07-03.json"
get "https://archive-api.open-meteo.com/v1/archive?latitude=-38.74&longitude=-72.60&start_date=2020-01-01&end_date=2020-12-31&daily=temperature_2m_mean&timezone=GMT" \
  "$cache/openmeteo/daily_2020.json"

# Whole winters for the evaluation bench. CAMS global, as served by Open-Meteo.
for year in 2021 2022 2023 2024 2025 2026; do
  span="start_date=$year-04-01&end_date=$year-09-30&timezone=GMT"
  get "https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=-38.74&longitude=-72.60&$span&hourly=$hourly&wind_speed_unit=ms" \
    "$cache/openmeteo/winter_$year.json"
  get "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-38.74&longitude=-72.60&$span&hourly=pm2_5&domains=cams_global" \
    "$cache/openmeteo/cams_winter_$year.json"
  for station in 901 902 905; do
    yy=${year#20}
    get "https://sinca.mma.gob.cl/cgi-bin/APUB-MMA/apub.tsindico2.cgi?outtype=xcl&macro=./RIX/$station/Cal/PM25//PM25.horario.horario.ic&from=${yy}0401&to=${yy}0930&path=/usr/airviro/data/CONAMA/&lang=esp&rsrc=&macropath=" \
      "$cache/sinca/${station}_pm25_${year}w.csv"
  done
done

# ERA5 mixing height at the grid point nearest Temuco, NSF NCAR copy (CC BY 4.0,
# no account). The server allows few connections at once, hence the retries.
era5=https://tds.gdex.ucar.edu/thredds/ncss/grid/files/g/d633000/e5.oper.an.sfc
for year in 2021 2022 2023 2024 2025; do
  for month in 04:30 05:31 06:30 07:31 08:31 09:30; do
    m=$year${month%:*} last=${month#*:}
    out="$cache/era5/blh_$m.csv"
    [ -s "$out" ] && continue
    url="$era5/$m/e5.oper.an.sfc.128_159_blh.ll025sc.${m}0100_${m}${last}23.nc?var=BLH&latitude=-38.75&longitude=287.5"
    url="$url&time_start=$year-${month%:*}-01T00:00:00Z&time_end=$year-${month%:*}-${last}T23:00:00Z&accept=csv"
    for attempt in 1 2 3 4 5 6; do
      get "$url" "$out" && break
      sleep $((attempt * 20))
    done
    [ -s "$out" ]
  done
done
