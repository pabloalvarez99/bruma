//! `bruma-eval CACHE_DIR [--unseal-2026 "reason"]`: prints how the model and
//! its rivals did on every winter night. Without the option only the
//! calibration winter (2025) is read. With it, 2026 is scored; that is meant to
//! be done once, at the end, and is written down (`docs/test-winter.md`).
//! `--scores PATH` also writes what the page may show (`scores.rs`): of 2025,
//! only the weeks that chose nothing, marked as calibration and not as a test.
//! It writes that file and computes nothing else. `--model 2025-B` takes that
//! run of 2025 while the chosen one is not yet in place.
//! `--warnings 2021,2022` scores bad nights (`docs/warnings-protocol.md`).
//! Calm-air candidates found in the cache are compared as
//! `docs/bench-protocol.md` says.

use bruma_pipeline::bench::{
    BAD_UGM3, CANDIDATES, NIGHT, Sample, Series, Winter, chooses, emission_factor, names, samples,
    score,
};
use bruma_pipeline::episode::{date, series, unix};
use bruma_pipeline::scene::{STATIONS, UTC_OFFSET_S, era5_meteorology, measurements, read_json};
use bruma_pipeline::scores::scores;
use bruma_pipeline::seal::{Key, unseal};
use bruma_pipeline::{background, helps, mixed, warnrun};
use std::error::Error;
use std::fs;
use std::path::Path;

fn winter(cache: &Path, year: i64, key: Option<&Key>) -> Result<Winter, Box<dyn Error>> {
    winter_with(cache, year, key, &year.to_string())
}

/// A winter with the model run called `model` in `CACHE/model/`.
fn winter_with(
    cache: &Path,
    year: i64,
    key: Option<&Key>,
    model: &str,
) -> Result<Winter, Box<dyn Error>> {
    let cams = read_json(
        &cache.join(format!("openmeteo/cams_winter_{year}.json")),
        key,
    )?;
    let model = hindcast(cache, model)?;
    // Nights from 2 April, which has a day before it, to 29 September.
    let first = unix(year, 4, 2, 0) - UTC_OFFSET_S;
    Ok(Winter {
        first,
        nights: (unix(year, 9, 30, 0) - UTC_OFFSET_S - first) / 86_400,
        observed: measurements(cache, year, key)?,
        cams: series(&cams, "pm2_5"),
        model,
    })
}

fn hindcast(cache: &Path, name: &str) -> Result<Option<Series>, Box<dyn Error>> {
    match fs::read_to_string(cache.join(format!("model/{name}.csv"))) {
        Ok(csv) => Ok(Some(model_series(&csv)?)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.into()),
    }
}

/// Each candidate next to the rivals, on the nights that choose and on the
/// others, all on the same station-hours. "x" is the one factor of that row,
/// fitted on the choosing weeks, rivals included. No factor is printed: with
/// the forecast it would give an average of the readings away.
fn candidates(cache: &Path) -> Result<(), Box<dyn Error>> {
    const MODEL: usize = 4;
    let choosing = |s: &Sample| chooses(s.night);
    let held_out = |s: &Sample| !chooses(s.night);
    let count = |s: &[Sample], keep: &dyn Fn(&Sample) -> bool| {
        let mut nights: Vec<i64> = s.iter().filter(|s| keep(s)).map(|s| s.night).collect();
        let hours = nights.len();
        nights.dedup();
        (nights.len(), hours)
    };
    let row = |name: &str, s: &[Sample], k: usize| {
        let factor = emission_factor(s, k, &choosing);
        let cell = |scale, keep: &dyn Fn(&Sample) -> bool| {
            let x = score(s, k, scale, keep);
            format!("{:.1} ({:.2})", x.rmse, x.csi)
        };
        println!(
            "{name:<20} {:>14} {:>14} {:>14} {:>14}",
            cell(1.0, &choosing),
            cell(factor, &choosing),
            cell(1.0, &held_out),
            cell(factor, &held_out)
        );
    };
    let mut first: Option<usize> = None;
    for name in CANDIDATES.map(|c| c.name) {
        let mut w = winter(cache, 2025, None)?;
        let Some(series) = hindcast(cache, &format!("2025-{name}"))? else {
            continue;
        };
        w.model = Some(series);
        let s = samples(&w, &w);
        let size = (count(&s, &choosing), count(&s, &held_out));
        if first.is_none() {
            let ((a, b), (c, d)) = size;
            println!(
                "\nCalm-air candidates, whole night, RMSE µg/m³ (CSI of bad hours).\nChoosing weeks: {a} nights, {b} station-hours. Other weeks: {c} nights, {d} station-hours.\n{:<20} {:>14} {:>14} {:>14} {:>14}",
                "", "choose, as is", "choose, x", "other, as is", "other, x"
            );
            for (k, rival) in names(false).iter().enumerate() {
                row(rival, &s, k);
            }
        }
        if *first.get_or_insert(s.len()) != s.len() {
            return Err(format!("candidate {name} is scored on other station-hours").into());
        }
        row(&format!("model {name}"), &s, MODEL);
    }
    Ok(())
}

/// The model corrected with the station's last hours, and the two ranges:
/// calibration winter only (`docs/mixed-forecast.md`, `docs/range-protocol.md`).
fn with_station(w: &Winter, samples: &[Sample]) {
    const MODEL: usize = 4;
    let factor = emission_factor(samples, MODEL, &|s| chooses(s.night));
    let hours = mixed::hours(w, factor);
    println!("\nCorrected with the station, whole night. Model factor {factor:.2}.");
    for (title, choosing) in [("other weeks", false), ("choosing weeks", true)] {
        println!(
            "\n{title:<20} {:>6} {:>6} {:>7} {:>13}",
            "RMSE", "hits", "misses", "false alarms"
        );
        for (k, name) in mixed::NAMES.iter().enumerate() {
            let x = mixed::alerts(&hours, k, choosing);
            println!(
                "{name:<20} {:>6.1} {:>6} {:>7} {:>13}",
                x.rmse, x.hits, x.misses, x.false_alarms
            );
        }
    }
    println!("\nRange of 10th to 90th percentile, other weeks: share inside (median upper/lower).");
    let stations = (0..STATIONS.len()).map(|s| (STATIONS[s].0, Some(s)));
    for (name, station) in stations.chain([("all", None)]) {
        let (model, data) = mixed::ranges(&hours, station);
        println!(
            "{name:<8} model {:>3.0}% ({:.1})   readings alone {:>3.0}% ({:.1})   {} station-hours",
            100.0 * model.inside,
            model.width,
            100.0 * data.inside,
            data.width,
            model.n
        );
    }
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

/// How much of a winter is there, hour by hour: presence only, no value and no
/// error (`docs/more-winters-protocol.md`, rule 2). Never the sealed winter.
fn coverage(cache: &Path, year: i64) -> Result<(), Box<dyn Error>> {
    let w = winter(cache, year, None)?;
    let weather = era5_meteorology(cache, year, None)?;
    let nights = w.nights;
    let time = |night: i64, h: i64| w.first + night * 86_400 + h * 3600;
    let hours = (nights * NIGHT.count() as i64) as f64;
    let missing = |seen: usize| 100.0 * (1.0 - seen as f64 / hours);
    println!(
        "Winter {year}: {nights} nights of {} hours (18:00 to 10:59).",
        NIGHT.count()
    );
    let enough = |s: usize, night: i64| {
        NIGHT
            .filter(|&h| w.observed[s].contains_key(&time(night, h)))
            .count()
            >= background::NIGHT_HOURS
    };
    // The minimum of `docs/more-winters-protocol.md`, amendment point 3.
    let mut meets = true;
    for (s, station) in STATIONS.iter().enumerate() {
        let seen = (0..nights)
            .flat_map(|n| NIGHT.map(move |h| (n, h)))
            .filter(|&(n, h)| w.observed[s].contains_key(&time(n, h)))
            .count();
        meets &= missing(seen) <= 20.0;
        println!(
            "  station {}: {:.1} % of night hours missing; {} nights with {}+ hours.",
            station.0,
            missing(seen),
            (0..nights).filter(|&n| enough(s, n)).count(),
            background::NIGHT_HOURS
        );
    }
    let without = missing(
        (0..nights)
            .flat_map(|n| NIGHT.map(move |h| (n, h)))
            .filter(|&(n, h)| weather.contains_key(&time(n, h)))
            .count(),
    );
    meets &= without <= 20.0;
    let count = |f: &dyn Fn(i64) -> bool| (0..nights).filter(|&n| f(n)).count();
    let all = |n: i64| (0..w.observed.len()).all(|s| enough(s, n));
    let floors = |n: i64| background::floor(&w, n).is_some();
    println!("  Weather with ERA5 mixing height: {without:.1} % of night hours missing.");
    println!(
        "  Nights with enough hours at all three stations: {}; with the CAMS floor too: {}.",
        count(&all),
        count(&|n| all(n) && floors(n))
    );
    println!("  Meets the minimum: {}.", if meets { "yes" } else { "no" });
    Ok(())
}

/// `--warnings YEARS`: bad nights (`docs/warnings-protocol.md`) on the report
/// weeks of 2025 and on the given winters, all with the ERA5 runs of setting F
/// that `scripts/bad-nights-run.sh` leaves, fitted on the choosing weeks of 2025.
fn warnings(cache: &Path, years: &str) -> Result<(), Box<dyn Error>> {
    let run = |year: i64| winter_with(cache, year, None, &format!("{year}-F-era5"));
    let calibration = run(2025)?;
    if calibration.model.is_none() {
        return Err("no ERA5 run of 2025 in the cache (scripts/bad-nights-run.sh)".into());
    }
    let first = warnrun::winter_rows("2025 report weeks", &calibration, &calibration, 0, true);
    let mut others = Vec::new();
    for year in years.split(',') {
        let year: i64 = year.trim().parse()?;
        if year >= 2025 {
            return Err("only winters before 2025 are given here; 2025 is the calibration, 2026 stays closed".into());
        }
        let scored = run(year)?;
        if scored.model.is_none() {
            // A winter that was asked for and has no run is a fault, not a
            // smaller table: the script lists the winters it did not run.
            return Err(format!("no ERA5 run of {year} in the cache; it was asked for").into());
        }
        let index = i64::try_from(others.len())? + 1;
        others.push(warnrun::winter_rows(
            &year.to_string(),
            &calibration,
            &scored,
            index,
            false,
        ));
    }
    warnrun::report(&first, &others);
    Ok(())
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    let usage = "usage: bruma-eval CACHE_DIR [--scores PATH] [--model RUN] [--coverage YEAR] [--warnings YEARS] [--unseal-2026 REASON]";
    let mut option = |name: &str| match args.iter().position(|a| a == name) {
        Some(i) if i + 1 < args.len() => Ok(args.drain(i..i + 2).nth(1)),
        Some(_) => Err(usage),
        None => Ok(None),
    };
    let out = option("--scores")?;
    if let Some(year) = option("--coverage")? {
        let [cache] = args.as_slice() else {
            return Err(usage.into());
        };
        let year: i64 = year.parse()?;
        if year >= 2026 {
            return Err("the test winter is not counted here".into());
        }
        return coverage(Path::new(cache), year);
    }
    if let Some(years) = option("--warnings")? {
        let [cache] = args.as_slice() else {
            return Err(usage.into());
        };
        return warnings(Path::new(cache), &years);
    }
    // A run of the 2025 winter by name, such as 2025-B, instead of the chosen one.
    let run = option("--model")?;
    let (cache, reason) = match args.as_slice() {
        [cache] => (cache, None),
        [cache, flag, reason] if flag == "--unseal-2026" => (cache, Some(reason)),
        _ => return Err(usage.into()),
    };
    let test = reason.is_some();
    let key = reason.map(|r| unseal(r)).transpose()?;
    let cache = Path::new(cache);
    let mut calibration = winter(cache, 2025, None)?;
    if let Some(run) = &run {
        let series = hindcast(cache, run)?.ok_or("no such model run in the cache")?;
        calibration.model = Some(series);
    }
    let mut scored = if test {
        winter(cache, 2026, key.as_ref())?
    } else {
        winter(cache, 2025, None)?
    };
    if let (Some(run), false) = (&run, test) {
        scored.model = hindcast(cache, run)?;
    }
    let s = samples(&calibration, &scored);
    let with_model = calibration.model.is_some() && scored.model.is_some();
    if let Some(path) = out {
        if !with_model {
            return Err("scores need the model".into());
        }
        const MODEL: usize = 4;
        let fit = samples(&calibration, &calibration);
        let factors: Vec<f64> = (0..names(true).len())
            .map(|k| emission_factor(&fit, k, &|s| chooses(s.night)))
            .collect();
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)?;
        let today = date(i64::try_from(now.as_secs())?);
        let winter = if test { 2026 } else { 2025 };
        let file = scores(&s, &factors, test, winter, &today)?;
        fs::write(path, format!("{file}\n"))?;
        println!(
            "Scores written. Model emission factor {:.2}.\n{file}",
            factors[MODEL]
        );
        return Ok(());
    }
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
    type Keep = fn(&Sample) -> bool;
    let mut parts: Vec<(&str, Keep)> = vec![
        ("whole night", |_| true),
        ("18:00-23:00", |s| s.hour_of_night < 24),
        ("00:00-05:00", |s| (24..30).contains(&s.hour_of_night)),
        ("06:00-10:00", |s| s.hour_of_night >= 30),
    ];
    if test {
        // 18 May 2026, counted from 2 April (`docs/test-winter.md`).
        parts.push(("without 18 May", |s| s.night != 46));
    }
    for (title, keep) in parts {
        println!(
            "\n{title:<20} {:>6} {:>6} {:>6} {:>8} {:>8} {:>6}",
            "RMSE", "MAE", "bias", "caught", "false", "CSI"
        );
        for (k, name) in names(with_model).iter().enumerate() {
            let x = score(&s, k, 1.0, &keep);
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
    if !test {
        if with_model {
            with_station(&calibration, &s);
            let at: Vec<(f64, f64)> = STATIONS.iter().map(|s| (s.2, s.3)).collect();
            helps::report(&calibration, &at);
            background::report(&calibration);
        }
        candidates(cache)?;
    }
    Ok(())
}
