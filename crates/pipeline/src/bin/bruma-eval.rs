//! `bruma-eval CACHE_DIR [--test]`: prints how the model and its rivals did on
//! every winter night. Without `--test` only the calibration winter (2025) is
//! read. `--test` scores 2026 and is meant to be run once, at the end.

use bruma_pipeline::bench::{BAD_UGM3, Series, Winter, names, samples, score};
use bruma_pipeline::episode::{series, unix};
use bruma_pipeline::scene::{STATIONS, UTC_OFFSET_S, measurements, read_json};
use std::error::Error;
use std::fs;
use std::path::Path;

fn winter(cache: &Path, year: i64) -> Result<Winter, Box<dyn Error>> {
    let cams = read_json(&cache.join(format!("openmeteo/cams_winter_{year}.json")))?;
    let model = match fs::read_to_string(cache.join(format!("model/{year}.csv"))) {
        Ok(csv) => Some(model_series(&csv)?),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    // Nights from 2 April, which has a day before it, to 29 September.
    let first = unix(year, 4, 2, 0) - UTC_OFFSET_S;
    Ok(Winter {
        first,
        nights: (unix(year, 9, 30, 0) - UTC_OFFSET_S - first) / 86_400,
        observed: measurements(cache, year)?,
        cams: series(&cams, "pm2_5"),
        model,
    })
}

/// The file `bruma-hindcast` writes: `time,<station>,<station>,<station>`.
fn model_series(csv: &str) -> Result<Series, Box<dyn Error>> {
    let mut out: Series = vec![Default::default(); STATIONS.len()];
    for line in csv.lines().skip(1) {
        let mut cells = line.split(',');
        let time: i64 = cells.next().ok_or("empty model row")?.parse()?;
        for station in &mut out {
            station.insert(time, cells.next().ok_or("short model row")?.parse()?);
        }
    }
    Ok(out)
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (cache, test) = match args.as_slice() {
        [cache] => (cache, false),
        [cache, flag] if flag == "--test" => (cache, true),
        _ => return Err("usage: bruma-eval CACHE_DIR [--test]".into()),
    };
    let cache = Path::new(cache);
    let calibration = winter(cache, 2025)?;
    let scored = if test {
        winter(cache, 2026)?
    } else {
        winter(cache, 2025)?
    };
    let s = samples(&calibration, &scored);
    let with_model = calibration.model.is_some() && scored.model.is_some();
    println!(
        "{}, nights 18:00-10:00, {} station-hours, all forecasts on the same ones.",
        if test {
            "TEST winter 2026"
        } else {
            "Calibration winter 2025 (each night left out of its own fit)"
        },
        s.len()
    );
    println!("Errors in µg/m³. Bad hour: {BAD_UGM3} µg/m³ or more.");
    if !with_model {
        println!("No model hindcast in the cache: rivals only.");
    }
    type Keep = fn(i64) -> bool;
    let parts: [(&str, Keep); 4] = [
        ("whole night", |_| true),
        ("18:00-23:00", |h| h < 24),
        ("00:00-05:00", |h| (24..30).contains(&h)),
        ("06:00-10:00", |h| h >= 30),
    ];
    for (title, keep) in parts {
        println!(
            "\n{title:<20} {:>6} {:>6} {:>6} {:>8} {:>8} {:>6}",
            "RMSE", "MAE", "bias", "caught", "false", "CSI"
        );
        for (k, name) in names(with_model).iter().enumerate() {
            let x = score(&s, k, &keep);
            println!(
                "{name:<20} {:>6.1} {:>6.1} {:>6.1} {:>7.0}% {:>7.0}% {:>6.2}",
                x.rmse,
                x.mae,
                x.bias,
                100.0 * x.hit_rate,
                100.0 * x.false_alarms,
                x.csi
            );
        }
    }
    Ok(())
}
