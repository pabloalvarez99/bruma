#!/usr/bin/env python3
"""Looks for locations inside a box in the public OpenAQ archive (no API key).

Usage: python3 -I find_openaq.py OUT_DIR FIRST LAST STEP
Saves one daily file (3 July 2025) per location id that has one, and prints
those whose coordinates fall in the Temuco box or, marked "cl", in Chile.
"""
import csv, gzip, pathlib, re, sys, time, urllib.request

ROOT = "https://openaq-data-archive.s3.amazonaws.com"
out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
first, last, step = map(int, sys.argv[2:5])


def get(url):
    for wait in (2, 8, 30, None):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                return response.read()
        except OSError:
            if wait is None:
                raise
            time.sleep(wait)


for ident in range(first, last + 1, step):
    target = out / f"{ident}.csv.gz"
    if not target.exists():
        prefix = f"records/csv.gz/locationid={ident}/year=2025/month=07/location-{ident}-20250703"
        keys = re.findall(rb"<Key>([^<]+)</Key>", get(f"{ROOT}/?list-type=2&max-keys=1&prefix={prefix}"))
        time.sleep(0.05)
        if not keys:
            continue
        target.write_bytes(get(f"{ROOT}/{keys[0].decode()}"))
    rows = gzip.decompress(target.read_bytes()).decode("utf-8", "replace").splitlines()
    if len(rows) < 2:
        continue
    row = next(csv.DictReader(rows))
    name, lat, lon = row["location"], float(row["lat"]), float(row["lon"])
    if -56 < lat < -17 and -76 < lon < -66:
        near = "TEMUCO" if -38.9 < lat < -38.6 and -72.75 < lon < -72.45 else "cl"
        print(near, ident, name, lat, lon, flush=True)
