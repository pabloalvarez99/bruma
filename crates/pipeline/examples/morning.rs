//! Why is the model so high on the morning of 4 July 2025? Runs the episode as
//! it is and with one cause removed at a time. A diagnosis, not a tuning.
//!
//! `cargo run --release --example morning -- CACHE_DIR`

use bruma_pipeline::episode::unix;
use bruma_pipeline::grid::Local;
use bruma_pipeline::scene::{
    AS_DECLARED, CELL_M, STATIONS, Scene, UTC_OFFSET_S, day_mean_c, load_meteorology, local_hour,
    measurements,
};
use std::error::Error;
use std::path::Path;

fn main() -> Result<(), Box<dyn Error>> {
    let cache = std::env::args().nth(1).ok_or("usage: morning CACHE_DIR")?;
    let cache = Path::new(&cache);
    let scene = Scene::load(cache)?;
    let met = load_meteorology(&cache.join("openmeteo/episode_2025-07-03.json"), None)?;
    let seen = measurements(cache, 2025, None)?;

    // Stoves from 05:00 to 10:59 kept at their night minimum (weight 0.5).
    let mut quiet = AS_DECLARED;
    let declared = bruma_emissions::HOURLY_WEIGHT;
    for h in 5..11 {
        quiet[h] = 0.5 / declared[h];
    }

    let mut base = scene.model(20_000);
    let mut fresh = scene.model(20_000);
    let mut calm = scene.model(20_000);
    let first = unix(2025, 7, 3, 12) - UTC_OFFSET_S;
    let reset = unix(2025, 7, 4, 6) - UTC_OFFSET_S;
    println!("local mix_m cloud | at 901: measured, as is, clean air at 06, quiet morning stoves");
    for k in -8..23 {
        let time = first + k * 3600;
        let now = met.get(&time).ok_or("missing meteorology")?;
        let mean = day_mean_c(&met, time)?;
        if time == reset {
            fresh = scene.model(20_000);
        }
        let at_station = |model: &mut bruma_dispersion::Model, shape| {
            let result = model.hour(now, &scene.sources(mean, time, shape))?;
            let field = Local {
                plane: scene.plane,
                dx: CELL_M,
                nx: scene.nx,
                ny: scene.ny,
                values: &result.concentration,
            };
            Ok::<f32, Box<dyn Error>>(field.at(STATIONS[0].2, STATIONS[0].3))
        };
        let a = at_station(&mut base, &AS_DECLARED)?;
        let b = at_station(&mut fresh, &AS_DECLARED)?;
        let c = at_station(&mut calm, &quiet)?;
        if k >= 8 {
            let measured = seen[0].get(&time).map_or("-".into(), |v| format!("{v:.0}"));
            let b = if time >= reset {
                format!("{b:.0}")
            } else {
                "-".into()
            };
            println!(
                "{:02}:00 {:>5.0} {:>5.1} | {measured:>5} {a:>5.0} {b:>5} {c:>5.0}",
                local_hour(time),
                now.mixing_height_m,
                now.cloud_cover
            );
        }
    }
    Ok(())
}
