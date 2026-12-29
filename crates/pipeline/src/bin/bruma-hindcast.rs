//! `bruma-hindcast CACHE_DIR YEAR CANDIDATES`: runs the model over a whole
//! winter, once per calm-air candidate (`bench::CANDIDATES`, for example
//! `ABCDE`), and writes what each says at the stations to
//! `CACHE_DIR/model/YEAR-X.csv`. One thread per candidate. The test winter also
//! needs `--unseal-2026 "reason"` (`docs/test-winter.md`). With `--era5` the
//! mixing height is ERA5's and the files are `YEAR-X-era5.csv`
//! (`docs/more-winters-protocol.md`).

use bruma_dispersion::Config;
use bruma_pipeline::bench::{CANDIDATES, Candidate};
use bruma_pipeline::episode::unix;
use bruma_pipeline::grid::Local;
use bruma_pipeline::scene::{
    AS_DECLARED, CELL_M, Meteorology, STATIONS, Scene, UTC_OFFSET_S, day_mean_c, era5_meteorology,
    load_meteorology,
};
use bruma_pipeline::seal::unseal;
use std::error::Error;
use std::fs;
use std::io::Write;
use std::path::Path;

/// Fewer than the episode uses: the stations are in dense smoke, where the
/// sampling noise stays small.
const PARTICLES: usize = 5_000;

type Failure = Box<dyn Error + Send + Sync>;

fn main() -> Result<(), Failure> {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    let era5 = args.iter().any(|a| a == "--era5");
    args.retain(|a| a != "--era5");
    let (cache, year, names, reason) = match args.as_slice() {
        [cache, year, names] => (cache, year, names, None),
        [cache, year, names, flag, reason] if flag == "--unseal-2026" => {
            (cache, year, names, Some(reason))
        }
        _ => return Err("usage: bruma-hindcast CACHE_DIR YEAR CANDIDATES".into()),
    };
    let key = reason
        .map(|r| unseal(r).map_err(|e| e.to_string()))
        .transpose()?;
    let (cache, year) = (Path::new(cache), year.parse::<i64>()?);
    let scene = Scene::load(cache).map_err(|e| e.to_string())?;
    let met = if era5 {
        era5_meteorology(cache, year, key.as_ref())
    } else {
        load_meteorology(
            &cache.join(format!("openmeteo/winter_{year}.json")),
            key.as_ref(),
        )
    }
    .map_err(|e| e.to_string())?;
    fs::create_dir_all(cache.join("model"))?;
    let chosen = names
        .chars()
        .map(|c| {
            CANDIDATES
                .iter()
                .find(|x| x.name == c)
                .ok_or("unknown candidate")
        })
        .collect::<Result<Vec<_>, _>>()?;

    std::thread::scope(|scope| {
        let runs: Vec<_> = chosen
            .into_iter()
            .map(|c| scope.spawn(|| run(&scene, &met, cache, year, *c, era5)))
            .collect();
        runs.into_iter()
            .try_for_each(|r| r.join().map_err(|_| "a run panicked")?)
    })
}

fn run(
    scene: &Scene,
    met: &Meteorology,
    cache: &Path,
    year: i64,
    candidate: Candidate,
    era5: bool,
) -> Result<(), Failure> {
    let mut model = scene.model_with(Config {
        threads: 1,
        particles_per_hour: PARTICLES,
        min_ustar: candidate.min_ustar,
        min_mixing_m: candidate.min_mixing_m,
        max_inv_l: candidate.max_inv_l,
        min_tl_h: candidate.min_tl_h,
        stable_tw_factor: candidate.stable_tw_factor,
        ..Config::default()
    });
    let name = format!("{}{}", candidate.name, if era5 { "-era5" } else { "" });
    let part = cache.join(format!("model/{year}-{name}.csv.part"));
    let mut out = fs::File::create(&part)?;
    writeln!(out, "time,{}", STATIONS.map(|s| s.0).join(","))?;
    let first = unix(year, 4, 1, 0) - UTC_OFFSET_S;
    // The meteorology ends on 30 September GMT, so that local day has no mean:
    // the run stops at its midnight and the last night has no hours after it.
    let end = unix(year, 9, 30, 0) - UTC_OFFSET_S;
    for time in (first..end).step_by(3600) {
        // An hour without meteorology stops the run: the air has a memory.
        let now = met.get(&time).ok_or("missing meteorology")?;
        let mean = day_mean_c(met, time).map_err(|e| e.to_string())?;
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
            eprintln!("{name}: day {}", (time - first) / 86_400);
        }
    }
    fs::rename(part, cache.join(format!("model/{year}-{name}.csv")))?;
    Ok(())
}
