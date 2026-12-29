//! `bruma-hindcast CACHE_DIR YEAR`: runs the model over a whole winter and
//! writes what it says at the stations to `CACHE_DIR/model/YEAR.csv`.

use bruma_pipeline::episode::unix;
use bruma_pipeline::grid::Local;
use bruma_pipeline::scene::{
    AS_DECLARED, CELL_M, STATIONS, Scene, UTC_OFFSET_S, day_mean_c, load_meteorology,
};
use std::error::Error;
use std::fs;
use std::io::Write;
use std::path::Path;

/// Fewer than the episode uses: the stations are in dense smoke, where the
/// sampling noise stays small.
const PARTICLES: usize = 20_000;

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [cache, year] = args.as_slice() else {
        return Err("usage: bruma-hindcast CACHE_DIR YEAR".into());
    };
    let (cache, year) = (Path::new(cache), year.parse::<i64>()?);
    let scene = Scene::load(cache)?;
    let met = load_meteorology(&cache.join(format!("openmeteo/winter_{year}.json")))?;
    let mut model = scene.model(PARTICLES);

    fs::create_dir_all(cache.join("model"))?;
    let part = cache.join(format!("model/{year}.csv.part"));
    let mut out = fs::File::create(&part)?;
    writeln!(out, "time,{}", STATIONS.map(|s| s.0).join(","))?;
    let first = unix(year, 4, 1, 0) - UTC_OFFSET_S;
    let end = unix(year, 9, 30, 12) - UTC_OFFSET_S;
    for time in (first..end).step_by(3600) {
        // An hour without meteorology stops the run: the air has a memory.
        let now = met.get(&time).ok_or("missing meteorology")?;
        let mean = day_mean_c(&met, time)?;
        let result = model.hour(now, &scene.sources(mean, time, &AS_DECLARED))?;
        let field = Local {
            plane: scene.plane,
            dx: CELL_M,
            nx: scene.nx,
            ny: scene.ny,
            values: &result.concentration,
        };
        let row = STATIONS.map(|s| format!("{:.2}", field.at(s.2, s.3)));
        writeln!(out, "{time},{}", row.join(","))?;
        if (time - first) % (10 * 86_400) == 0 {
            eprintln!("day {}", (time - first) / 86_400);
        }
    }
    fs::rename(part, cache.join(format!("model/{year}.csv")))?;
    Ok(())
}
