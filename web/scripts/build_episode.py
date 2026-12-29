#!/usr/bin/env python3
"""Temporary episode builder, until `pipeline` writes these files.

Reads the shared download cache (SINCA CSV, Copernicus DEM tile, OpenStreetMap
places) and writes manifest.json, terrain.bin, places.json and an *illustrative*
smoke.bin. Run with: python3 -I build_episode.py CACHE_DIR OUT_DIR
"""
import csv, datetime as dt, gzip, json, math, pathlib, sys
import numpy as np
from PIL import Image

cache, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
WEST, SOUTH, EAST, NORTH = -72.72, -38.81, -72.50, -38.67
TNX, TNY, SNX, SNY, MAX = 240, 196, 64, 52, 800.0
OFFSET = dt.timedelta(hours=-4)  # Chile winter time
START = dt.datetime(2025, 7, 3, 12)
HOURS = [START + dt.timedelta(hours=i) for i in range(25)]
STATIONS = [("901", "Las Encinas", -72.619012, -38.748651),
            ("902", "Padre Las Casas II", -72.598796, -38.764768),
            ("905", "Ñielol", -72.580002, -38.727003)]


def series(station):
    values = {}
    with open(cache / "sinca" / f"{station}_pm25_2025w.csv", encoding="utf-8") as f:
        for row in list(csv.reader(f, delimiter=";"))[1:]:
            t = dt.datetime.strptime(row[0], "%y%m%d") + dt.timedelta(hours=int(row[1]) // 100)
            v = next((x for x in row[2:5] if x.strip()), None)  # validated first
            if v is not None:
                values[t] = float(v.replace(",", "."))
    return [values.get(t) for t in HOURS]


Image.MAX_IMAGE_PIXELS = None
dem_im = Image.open(cache / "dem" / "Copernicus_DSM_COG_10_S39_00_W073_00_DEM.tif")
dem = np.array(dem_im, dtype=np.float32)
rows, cols = dem.shape  # tile covers lat -38..-39, lon -73..-72


def area_mean(nx, ny):
    ys = ((-38 - np.linspace(NORTH, SOUTH, ny + 1)) * rows).astype(int)
    xs = ((np.linspace(WEST, EAST, nx + 1) + 73) * cols).astype(int)
    return np.array([[dem[ys[j]:max(ys[j + 1], ys[j] + 1), xs[i]:max(xs[i + 1], xs[i] + 1)].mean()
                      for i in range(nx)] for j in range(ny)])


out.mkdir(parents=True, exist_ok=True)
area_mean(TNX, TNY).round().astype("<i2").tofile(out / "terrain.bin")

osm = json.load(open(cache / "licenses" / "osm_temuco_places.json", encoding="utf-8"))["elements"]
places = [{"name": e["tags"]["name"], "lat": round(e["lat"], 5), "lon": round(e["lon"], 5)}
          for e in osm if e["tags"].get("name")]
json.dump(places, open(out / "places.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

stations = [{"id": i, "name": n, "lon": lo, "lat": la, "pm25": series(i)} for i, n, lo, la in STATIONS]

# Illustration only: station mean, thicker where the ground is low and homes are dense.
h = area_mean(SNX, SNY)
lon = WEST + (np.arange(SNX) + .5) * (EAST - WEST) / SNX
lat = NORTH - (np.arange(SNY) + .5) * (NORTH - SOUTH) / SNY
glon, glat = np.meshgrid(lon, lat)
kx = 111.32 * math.cos(math.radians(38.74))
density = sum(np.exp(-(((glon - p["lon"]) * kx) ** 2 + ((glat - p["lat"]) * 111.2) ** 2) / (2 * .6 ** 2))
              for p in places)
density = np.clip(density / np.percentile(density, 97), 0, 1)
shape = (.15 + .85 * np.sqrt(density)) * np.exp(-np.clip(h - np.percentile(h, 20), 0, None) / 60)
frames = []
for t in range(len(HOURS)):
    seen = [s["pm25"][t] for s in stations if s["pm25"][t] is not None]
    c = shape * (sum(seen) / len(seen) * 1.3 if seen else 0)
    frames.append(np.round(255 * np.log1p(c) / math.log1p(MAX)).clip(0, 255).astype(np.uint8))
q = np.stack(frames) & 0xFC
q[1:] = q[1:] - q[:-1]  # uint8 wraps, as the contract says
(out / "smoke.gz").write_bytes(gzip.compress(q.tobytes(), 9, mtime=0))

manifest = {
    "version": 1, "city": "temuco", "episode": "2025-07-03", "kind": "illustration",
    "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "advice_allowed": False, "utc_offset_minutes": -240,
    "times": [(t - OFFSET).strftime("%Y-%m-%dT%H:%M:%SZ") for t in HOURS],
    "bbox": [WEST, SOUTH, EAST, NORTH],
    "terrain": {"file": "terrain.bin", "nx": TNX, "ny": TNY},
    "smoke": {"file": "smoke.gz", "nx": SNX, "ny": SNY, "max_ugm3": MAX, "encoding": "delta-gzip"},
    "uncertainty": None, "stations": stations, "wind": None,
    "sources": [
        {"name": "SINCA, Ministerio del Medio Ambiente", "url": "https://sinca.mma.gob.cl/",
         "license": "no open licence published; preliminary data", "retrieved": "2026-12-28"},
        {"name": "Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30",
         "url": "https://registry.opendata.aws/copernicus-dem/", "license": "Copernicus DEM licence", "retrieved": "2026-12-28"},
        {"name": "© OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright",
         "license": "ODbL 1.0", "retrieved": "2026-12-28"}]}
json.dump(manifest, open(out / "manifest.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

# Inputs of the "move the wind" exercise: made-up stoves at each neighbourhood and one cold, calm night.
inside = [p for p in places if WEST < p["lon"] < EAST and SOUTH < p["lat"] < NORTH]
night = {"z_top_m": 800, "t2m_c": 3, "t_top_c": 5, "cloud_cover": 0.2, "shortwave_w_m2": 0, "mixing_height_m": 40}
json.dump({"invented": True, "sources": [[p["lon"], p["lat"], 6, round(90 / len(inside), 4), 400] for p in inside],
           "hourly_factor": [1] * len(HOURS), "met": [night] * len(HOURS)},
          open(out / "whatif.json", "w", encoding="utf-8"), separators=(",", ":"))
