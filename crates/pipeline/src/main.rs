//! `bruma-pipeline CACHE_DIR OUT_DIR`: reconstructs the Temuco night of
//! 3 July 2025 and writes the page files. Run `scripts/fetch-data.sh` first.

use bruma_pipeline::episode::unix;
use bruma_pipeline::grid::{Local, smoke_byte};
use bruma_pipeline::pack::{delta_in_time, gzip};
use bruma_pipeline::scene::{
    AS_DECLARED, BBOX, CELL_M, RELEASE_M, STATIONS, Scene, UTC_OFFSET_S, day_mean_c,
    load_meteorology, local_hour, measurements,
};
use serde_json::{Value, json};
use std::error::Error;
use std::fs;
use std::path::Path;

const SPIN_UP_H: i64 = 8;
const HOURS: i64 = 25;
const SMOKE: (usize, usize) = (64, 52);
const TERRAIN: (usize, usize) = (240, 196);
const MAX_UGM3: f32 = 500.0;
/// Side of the aggregated source cells of `whatif.json`, in model cells.
const WHATIF_BLOCK: usize = 2;
const PARTICLES: usize = 100_000;

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [cache, out] = args.as_slice() else {
        return Err("usage: bruma-pipeline CACHE_DIR OUT_DIR".into());
    };
    let (cache, out) = (Path::new(cache), Path::new(out));
    fs::create_dir_all(out)?;

    let scene = Scene::load(cache)?;
    let Scene {
        plane,
        nx,
        ny,
        width_m,
        height_m,
        ..
    } = scene;
    let cells = &scene.cells;
    eprintln!(
        "domain {nx}x{ny} at {CELL_M} m; {:.0} t/year inside, {:.0} t/year outside",
        cells.iter().sum::<f64>() / 1e6,
        scene.outside_g / 1e6
    );
    let met = load_meteorology(&cache.join("openmeteo/episode_2025-07-03.json"), None)?;

    let first = unix(2025, 7, 3, 12) - UTC_OFFSET_S;
    let heights: Vec<i32> = scene.ground.iter().map(|h| h.round() as i32).collect();
    let mut model = scene.model(PARTICLES);
    let series = measurements(cache, 2025, None)?;

    let (mut smoke, mut times, mut wind) = (Vec::new(), Vec::new(), Vec::new());
    let (mut factors, mut forcing) = (Vec::new(), Vec::new());
    println!("local  | measured / modelled wood smoke at 901, 902, 905 (µg/m³)");
    for k in -SPIN_UP_H..HOURS {
        let time = first + k * 3600;
        let now = met.get(&time).ok_or("missing meteorology")?;
        let hour = local_hour(time);
        let mean = day_mean_c(&met, time)?;
        let result = model.hour(now, &scene.sources(mean, time, &AS_DECLARED))?;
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
        factors.push(scene.rate(1.0, mean, time, &AS_DECLARED));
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
        (width_m / fine).ceil() as usize,
        (height_m / fine).ceil() as usize,
    );
    let fine_ground = scene.terrain(fine, fx, fy)?;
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
    fs::write(
        out.join("LICENSE-smoke.txt"),
        include_str!("../../../data/LICENSE-smoke.txt"),
    )?;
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
    let (lon0, lat0) = plane.inverse(0.0, 0.0);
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
