#!/usr/bin/env python3
"""Downloads Census 2024 block counts for Temuco and Padre Las Casas as GeoJSON.

Usage: python3 -I fetch_census.py OUT_DIR
Data: INE, served by Esri Chile, CC BY-SA 4.0.
"""
import json, pathlib, sys, urllib.parse, urllib.request

SERVICE = ("https://services.arcgis.com/r7t1P5pnkoOLRdhr/arcgis/rest/services/"
           "Microdatos_Censo_2024/FeatureServer")
FIELDS = "CUT,MANZENT,n_per,n_vp,n_hog," + ",".join(
    "n_comb_calefaccion_" + k for k in
    ("gas", "parafina", "lena", "pellet", "carbon", "electricidad", "otra", "no_utiliza"))


def fetch(layer, out):
    features, offset = [], 0
    while True:
        query = urllib.parse.urlencode({
            "where": "CUT IN (9101,9112)", "outFields": FIELDS, "outSR": 4326,
            "f": "geojson", "orderByFields": "MANZENT", "resultOffset": offset,
            "resultRecordCount": 1000})
        with urllib.request.urlopen(f"{SERVICE}/{layer}/query?{query}", timeout=120) as response:
            page = json.load(response)
        if "features" not in page:
            sys.exit(f"layer {layer}: {page}")
        if not page["features"]:
            break
        features += page["features"]
        offset += len(page["features"])
    out.write_text(json.dumps({"type": "FeatureCollection", "features": features}))


directory = pathlib.Path(sys.argv[1])
directory.mkdir(parents=True, exist_ok=True)
for layer in (0, 1):
    target = directory / f"temuco_layer{layer}.geojson"
    if not target.exists():
        fetch(layer, target)
