//! `bruma-pipeline CACHE_DIR OUT_DIR`: reconstructs the Temuco night of
//! 3 July 2025 and writes the page files. Run `scripts/fetch-data.sh` first.

use bruma_dispersion::{Config, Model, Source, Terrain};
use bruma_emissions::{Block, annual_grams, heating_degrees, inventory, rate_g_s};
use bruma_pipeline::episode::{meteorology, station_series, unix};
use bruma_pipeline::grid::{Local, smoke_byte};
use bruma_pipeline::pack::{delta_in_time, gzip};
use serde_json::{Value, json};
use std::error::Error;
use std::fs;
use std::path::Path;
use terreno_cog::{Cog, FileSource};
use terreno_height::{Grid, LocalPlane};

/// Area shown by the page: west, south, east, north.
const BBOX: [f64; 4] = [-72.72, -38.81, -72.50, -38.67];
const MARGIN_M: f64 = 3000.0;
const CELL_M: f64 = 200.0;
const UTC_OFFSET_S: i64 = -4 * 3600;
const SPIN_UP_H: i64 = 8;
const HOURS: i64 = 25;
const SMOKE: (usize, usize) = (64, 52);
const TERRAIN: (usize, usize) = (240, 196);
const MAX_UGM3: f32 = 500.0;
/// Side of the aggregated source cells of `whatif.json`, in model cells.
const WHATIF_BLOCK: usize = 2;
/// Chimney top plus a small rise, m. Assumption.
const RELEASE_M: f32 = 7.0;
const PARTICLES: usize = 100_000;
const STATIONS: [(&str, &str, f64, f64); 3] = [
    ("901", "Las Encinas", -72.619012, -38.748651),
    ("902", "Padre Las Casas II", -72.598796, -38.764768),
    ("905", "Ñielol", -72.580002, -38.727003),
];

fn read_json(path: &Path) -> Result<Value, Box<dyn Error>> {
    let text = fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(serde_json::from_str(&text)?)
}

/// Area-weighted centroid of a ring of `[lon, lat]`; the mean if it is flat.
fn centroid(ring: &[Value]) -> Option<(f64, f64)> {
    let p: Vec<(f64, f64)> = ring
        .iter()
        .filter_map(|v| Some((v[0].as_f64()?, v[1].as_f64()?)))
        .collect();
    let (x0, y0) = *p.first()?;
    let (mut a, mut cx, mut cy) = (0.0, 0.0, 0.0);
    for w in p.windows(2) {
        let (ax, ay, bx, by) = (w[0].0 - x0, w[0].1 - y0, w[1].0 - x0, w[1].1 - y0);
        let cross = ax * by - bx * ay;
        a += cross;
        cx += (ax + bx) * cross;
        cy += (ay + by) * cross;
    }
    if a.abs() < 1e-14 {
        let n = p.len() as f64;
        return Some((
            p.iter().map(|v| v.0).sum::<f64>() / n,
            p.iter().map(|v| v.1).sum::<f64>() / n,
        ));
    }
    Some((x0 + cx / (3.0 * a), y0 + cy / (3.0 * a)))
}

/// A block and its longitude and latitude.
type Placed = (Block, f64, f64);

/// Census blocks (urban) and entities (rural) with their position.
fn census(dir: &Path) -> Result<Vec<Placed>, Box<dyn Error>> {
    let mut out = Vec::new();
    for (layer, urban) in [(0, true), (1, false)] {
        let json = read_json(&dir.join(format!("temuco_layer{layer}.geojson")))?;
        for f in json["features"].as_array().ok_or("census: no features")? {
            let p = &f["properties"];
            let g = &f["geometry"];
            let ring = if g["type"] == "MultiPolygon" {
                &g["coordinates"][0][0]
            } else {
                &g["coordinates"][0]
            };
            let commune = p["CUT"].as_u64().ok_or("census: no commune")? as u32;
            let id = p["MANZENT"].as_u64().ok_or("census: no block id")?;
            // CUT (4 digits) then district (2), then seven more digits.
            let district = urban.then_some((id / 10_000_000) as u32);
            let block = Block {
                commune,
                district,
                wood_households: p["n_comb_calefaccion_lena"].as_u64().unwrap_or(0) as u32,
            };
            let (lon, lat) = ring
                .as_array()
                .and_then(|r| centroid(r))
                .ok_or("census: no geometry")?;
            out.push((block, lon, lat));
        }
    }
    Ok(out)
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [cache, out] = args.as_slice() else {
        return Err("usage: bruma-pipeline CACHE_DIR OUT_DIR".into());
    };
    let (cache, out) = (Path::new(cache), Path::new(out));
    fs::create_dir_all(out)?;

    // Domain: the page area plus a margin, origin at its south-west corner.
    let page = LocalPlane::new(BBOX[0], BBOX[1]);
    let (width, height) = page.forward(BBOX[2], BBOX[3]);
    let (lon0, lat0) = page.inverse(-MARGIN_M, -MARGIN_M);
    let plane = LocalPlane::new(lon0, lat0);
    let nx = ((width + 2.0 * MARGIN_M) / CELL_M).ceil() as usize;
    let ny = ((height + 2.0 * MARGIN_M) / CELL_M).ceil() as usize;
    let dem = [Cog::open(FileSource(
        cache.join("dem/Copernicus_DSM_COG_10_S39_00_W073_00_DEM.tif"),
    ))?];
    let area = |dx: f64, nx, ny| {
        Grid {
            plane,
            x0: 0.0,
            y0: 0.0,
            dx,
            nx,
            ny,
        }
        .average(&dem)
    };
    let ground = area(CELL_M, nx, ny)?;
    if ground.iter().any(|h| !h.is_finite()) {
        return Err("terrain has gaps".into());
    }

    // Sources: blocks added up into model cells.
    let blocks = census(&cache.join("census"))?;
    let grams = annual_grams(
        &blocks.iter().map(|b| b.0).collect::<Vec<_>>(),
        &inventory::TEMUCO_2020,
    );
    let mut cells = vec![0.0f64; nx * ny];
    let mut outside = 0.0;
    for ((_, lon, lat), g) in blocks.iter().zip(&grams) {
        let (x, y) = plane.forward(*lon, *lat);
        let (i, j) = ((x / CELL_M).floor(), (y / CELL_M).floor());
        if i >= 0.0 && j >= 0.0 && (i as usize) < nx && (j as usize) < ny {
            cells[j as usize * nx + i as usize] += g;
        } else {
            outside += g;
        }
    }
    let inside: f64 = cells.iter().sum();
    eprintln!(
        "domain {nx}x{ny} at {CELL_M} m; {:.0} t/year inside, {:.0} t/year outside",
        inside / 1e6,
        outside / 1e6
    );

    let year = read_json(&cache.join("openmeteo/daily_2020.json"))?;
    let degrees: f64 = year["daily"]["temperature_2m_mean"]
        .as_array()
        .ok_or("no daily temperatures")?
        .iter()
        .map(|t| t.as_f64().map(heating_degrees).ok_or("gap in 2020"))
        .sum::<Result<_, _>>()?;

    let met = meteorology(&read_json(
        &cache.join("openmeteo/episode_2025-07-03.json"),
    )?);
    let day_mean = |time: i64| -> Result<f64, Box<dyn Error>> {
        let day = (time + UTC_OFFSET_S).div_euclid(86_400);
        let start = day * 86_400 - UTC_OFFSET_S;
        let temps: Vec<f64> = met
            .range(start..start + 86_400)
            .map(|(_, m)| f64::from(m.t2m_c))
            .collect();
        if temps.len() != 24 {
            return Err("incomplete day of meteorology".into());
        }
        Ok(temps.iter().sum::<f64>() / 24.0)
    };

    let first = unix(2025, 7, 3, 12) - UTC_OFFSET_S;
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get().min(3));
    let heights: Vec<i32> = ground.iter().map(|h| h.round() as i32).collect();
    let mut model = Model::new(
        Terrain::new(nx, ny, CELL_M as f32, ground),
        Config {
            threads,
            particles_per_hour: PARTICLES,
            ..Config::default()
        },
    );

    let series: Vec<_> = STATIONS
        .iter()
        .map(|s| {
            let path = cache.join(format!("sinca/{}_pm25_2025w.csv", s.0));
            fs::read_to_string(path).map(|csv| station_series(&csv, UTC_OFFSET_S))
        })
        .collect::<Result<_, _>>()?;

    let (mut smoke, mut times, mut wind) = (Vec::new(), Vec::new(), Vec::new());
    let (mut factors, mut forcing) = (Vec::new(), Vec::new());
    println!("local  | measured / modelled wood smoke at 901, 902, 905 (µg/m³)");
    for k in -SPIN_UP_H..HOURS {
        let time = first + k * 3600;
        let now = met.get(&time).ok_or("missing meteorology")?;
        let local = time + UTC_OFFSET_S;
        let hour = (local.rem_euclid(86_400) / 3600) as usize;
        let mean = day_mean(time)?;
        let sources: Vec<Source> = cells
            .iter()
            .enumerate()
            .filter(|(_, g)| **g > 0.0)
            .map(|(c, g)| Source {
                x_m: ((c % nx) as f32 + 0.5) * CELL_M as f32,
                y_m: ((c / nx) as f32 + 0.5) * CELL_M as f32,
                z_m: RELEASE_M,
                rate_g_s: rate_g_s(*g, mean, degrees, hour) as f32,
                release_spread_m: CELL_M as f32 / 2.0,
            })
            .collect();
        let result = model.hour(now, &sources)?;
        if k < 0 {
            continue;
        }
        let field = Local {
            plane,
            dx: CELL_M,
            nx,
            ny,
            values: &result.concentration,
        };
        let row: Vec<String> = STATIONS
            .iter()
            .zip(&series)
            .map(|(s, obs)| {
                let seen = obs.get(&time).map_or("-".into(), |v| format!("{v:.0}"));
                format!("{seen:>4} /{:>4.0}", field.at(s.2, s.3))
            })
            .collect();
        // Sampling noise where there is enough smoke to matter.
        let (noise, smoky) = result
            .concentration
            .iter()
            .zip(&result.sampling_error)
            .filter(|(c, _)| **c > 20.0)
            .fold((0.0, 0u32), |(sum, n), (c, e)| {
                (sum + f64::from(e / c), n + 1)
            });
        println!(
            "{hour:02}:00  | {}  | noise {:.0}%",
            row.join("  |  "),
            100.0 * noise / f64::from(smoky.max(1))
        );
        smoke.extend(
            field
                .to_page(BBOX, SMOKE.0, SMOKE.1)
                .iter()
                .map(|&c| smoke_byte(c, MAX_UGM3)),
        );
        times.push(iso(time));
        factors.push(rate_g_s(1.0, mean, degrees, hour));
        forcing.push(json!({
            "time": now.time, "u10": now.u10, "v10": now.v10,
            "u_top": now.u_top, "v_top": now.v_top, "z_top_m": now.z_top_m,
            "t2m_c": now.t2m_c, "t_top_c": now.t_top_c, "cloud_cover": now.cloud_cover,
            "shortwave_w_m2": now.shortwave_w_m2, "mixing_height_m": now.mixing_height_m,
        }));
        wind.push(json!({"u": now.u10, "v": now.v10, "mixing_height_m": now.mixing_height_m}));
    }

    let fine = 80.0;
    let (fx, fy) = (
        ((width + 2.0 * MARGIN_M) / fine).ceil() as usize,
        ((height + 2.0 * MARGIN_M) / fine).ceil() as usize,
    );
    let fine_ground = area(fine, fx, fy)?;
    let terrain: Vec<u8> = Local {
        plane,
        dx: fine,
        nx: fx,
        ny: fy,
        values: &fine_ground,
    }
    .to_page(BBOX, TERRAIN.0, TERRAIN.1)
    .iter()
    .flat_map(|h| (h.round() as i16).to_le_bytes())
    .collect();

    let stations: Vec<Value> = STATIONS
        .iter()
        .zip(&series)
        .map(|(s, obs)| {
            let pm25: Vec<Option<f32>> = (0..HOURS)
                .map(|k| obs.get(&(first + k * 3600)).copied())
                .collect();
            json!({"id": s.0, "name": s.1, "lon": s.2, "lat": s.3, "pm25": pm25})
        })
        .collect();
    let manifest = json!({
        "version": 1,
        "city": "temuco",
        "episode": "2025-07-03",
        "kind": "reconstruction",
        "generated_at": iso(std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?.as_secs() as i64),
        "advice_allowed": false,
        "utc_offset_minutes": UTC_OFFSET_S / 60,
        "times": times,
        "bbox": BBOX,
        "terrain": {"file": "terrain.bin", "nx": TERRAIN.0, "ny": TERRAIN.1},
        "smoke": {"file": "smoke.gz", "nx": SMOKE.0, "ny": SMOKE.1, "max_ugm3": MAX_UGM3,
                  "encoding": "delta-gzip"},
        "whatif": {"file": "whatif.json"},
        "uncertainty": null,
        "stations": stations,
        "wind": wind,
        "sources": sources(),
    });
    fs::write(out.join("manifest.json"), serde_json::to_vec(&manifest)?)?;
    fs::write(out.join("terrain.bin"), terrain)?;
    let packed = gzip(&delta_in_time(&smoke, SMOKE.0 * SMOKE.1))?;
    fs::write(out.join("smoke.gz"), packed)?;

    // Sources at the rate of the first hour; `hourly_factor` scales them.
    let first_factor = factors[0];
    let mut points = Vec::new();
    for bj in (0..ny).step_by(WHATIF_BLOCK) {
        for bi in (0..nx).step_by(WHATIF_BLOCK) {
            let (mut g, mut x, mut y) = (0.0, 0.0, 0.0);
            for j in bj..(bj + WHATIF_BLOCK).min(ny) {
                for i in bi..(bi + WHATIF_BLOCK).min(nx) {
                    let w = cells[j * nx + i];
                    g += w;
                    x += w * (i as f64 + 0.5) * CELL_M;
                    y += w * (j as f64 + 0.5) * CELL_M;
                }
            }
            if g > 0.0 {
                let (lon, lat) = plane.inverse(x / g, y / g);
                let rate = g * first_factor;
                points.push(json!([
                    round(lon, 5),
                    round(lat, 5),
                    RELEASE_M,
                    round(rate, 4),
                    CELL_M * WHATIF_BLOCK as f64 / 2.0
                ]));
            }
        }
    }
    let whatif = json!({
        "invented": false,
        "domain": {"lon0": lon0, "lat0": lat0, "nx": nx, "ny": ny, "dx_m": CELL_M,
                   "height_m": heights},
        "sources": points,
        "hourly_factor": factors.iter().map(|f| round(f / first_factor, 5)).collect::<Vec<_>>(),
        "met": forcing,
    });
    fs::write(out.join("whatif.json"), serde_json::to_vec(&whatif)?)?;
    Ok(())
}

fn round(v: f64, digits: u32) -> f64 {
    let k = f64::from(10u32.pow(digits));
    (v * k).round() / k
}

/// Unix seconds to `YYYY-MM-DDTHH:MM:SSZ`.
fn iso(t: i64) -> String {
    let (days, secs) = (t.div_euclid(86_400), t.rem_euclid(86_400));
    // Howard Hinnant's civil-from-days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        secs / 3600,
        secs % 3600 / 60,
        secs % 60
    )
}

fn sources() -> Value {
    let s = |name: &str, url: &str, license: &str| json!({"name": name, "url": url, "license": license, "retrieved": "2026-12-28"});
    json!([
        s(
            "SINCA, Ministerio del Medio Ambiente",
            "https://sinca.mma.gob.cl/",
            "no open licence published; preliminary data"
        ),
        s(
            "Inventario de emisiones Temuco y Padre Las Casas, año base 2020 (SICAM para MMA)",
            "https://planesynormas.mma.gob.cl/archivos/2024/proyectos/6fc_Folio_996_al_1173_Informe_Final_Inv._Emisiones_Tco_y_PLC_2020.pdf",
            "public report"
        ),
        s(
            "Censo 2024 por manzana, INE (servicio de Esri Chile)",
            "https://www.ine.gob.cl/",
            "CC BY-SA 4.0"
        ),
        s(
            "Weather data by Open-Meteo.com",
            "https://open-meteo.com/",
            "CC BY 4.0"
        ),
        s(
            "Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30",
            "https://registry.opendata.aws/copernicus-dem/",
            "Copernicus DEM licence"
        ),
    ])
}
