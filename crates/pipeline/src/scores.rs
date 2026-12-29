//! `scores.json`, what the page says about how far to trust the model
//! (contract: the page's reader refuses the same things). SINCA's readings
//! carry no licence to redistribute them, so only whole-winter errors, counts
//! of nights and a few words leave this module. No bias: next to the public CAMS
//! series it would give the measured mean away.
//!
//! Who won is decided here, where the nights are: against each rival the model
//! wins or loses only if the 95 % interval of the difference in RMSE, drawing
//! whole nights, stays on one side of zero. Anything else is a tie.

use crate::bench::{BAD_UGM3, Sample, chooses, names, score};
use crate::helps::resampled;
use serde_json::{Map, Value, json};

/// Methods the page cannot do without.
const REQUIRED: [&str; 4] = ["persistence", "hourly mean", "CAMS", "bruma"];
/// Index of the model, as it ran, in [`Sample::forecasts`].
const MODEL: usize = 4;
/// Fewer nights than this is not a winter, and a short span gives readings away.
const MIN_NIGHTS: usize = 90;

/// Whether a row is a method to beat, not a form of our own model.
fn is_rival(name: &str) -> bool {
    !name.starts_with("bruma")
}

/// The model against forecast `k`, each times its factor: "win", "tie" or
/// "lose", from our side.
fn verdict(samples: &[Sample], factors: &[f64], k: usize) -> &'static str {
    let mut nights: std::collections::BTreeMap<i64, Vec<&Sample>> = Default::default();
    for s in samples {
        nights.entry(s.night).or_default().push(s);
    }
    let nights: Vec<Vec<&Sample>> = nights.into_values().collect();
    let (low, high) = resampled(&nights, &|drawn| {
        let rmse = |j: usize| {
            let sum: f64 = drawn
                .iter()
                .map(|s| (factors[j] * s.forecasts[j] - s.observed).powi(2))
                .sum();
            (sum / drawn.len() as f64).sqrt()
        };
        rmse(MODEL) - rmse(k)
    });
    if high < 0.0 {
        "win"
    } else if low > 0.0 {
        "lose"
    } else {
        "tie"
    }
}

/// Which way the model misses, from the share of station-hours it was above.
fn tendency(samples: &[Sample], factor: f64, keep: &dyn Fn(&Sample) -> bool) -> &'static str {
    let (mut above, mut n) = (0u32, 0u32);
    for s in samples.iter().filter(|s| keep(s)) {
        above += u32::from(factor * s.forecasts[MODEL] > s.observed);
        n += 1;
    }
    match f64::from(above) / f64::from(n) {
        share if share > 0.55 => "over",
        share if share < 0.45 => "under",
        _ => "mixed",
    }
}

/// The file for `samples` of one `winter`. `factors` holds one number per
/// forecast, rivals included, fitted on the choosing weeks of the calibration
/// winter; the model's is its emission factor.
pub fn scores(
    samples: &[Sample],
    factors: &[f64],
    test: bool,
    winter: i64,
    generated_at: &str,
) -> Result<Value, String> {
    // Of a winter that was used to choose, only the weeks that chose nothing
    // are published.
    let samples: Vec<Sample> = samples
        .iter()
        .filter(|s| test || !chooses(s.night))
        .cloned()
        .collect();
    let samples = &samples[..];
    let mut nights: Vec<i64> = samples.iter().map(|s| s.night).collect();
    nights.sort_unstable();
    nights.dedup();
    if nights.len() < MIN_NIGHTS {
        return Err(format!("{} nights are not a winter", nights.len()));
    }
    let share = |v: f64| {
        if v.is_finite() {
            json!(round(v, 3))
        } else {
            Value::Null
        }
    };
    if factors.len() != names(true).len() {
        return Err("one factor per forecast is needed".into());
    }
    let rows: Vec<Value> = names(true)
        .iter()
        .enumerate()
        .map(|(k, name)| {
            let x = score(samples, k, factors[k], &|_| true);
            let mut row = json!({
                "name": name,
                "rmse": round(x.rmse, 1),
                "hit_rate": share(x.hit_rate),
                "false_alarms": share(x.false_alarms),
            });
            if is_rival(name) {
                row["verdict"] = json!(verdict(samples, factors, k));
            }
            row
        })
        .collect();
    let out = json!({
        "version": 1,
        "status": if test { "test" } else { "calibration" },
        "winter": winter,
        "generated_at": generated_at,
        "nights": nights.len(),
        "bad_ugm3": BAD_UGM3 as i64,
        "ours": "bruma",
        "tendency": {
            "night": tendency(samples, factors[MODEL], &|s| s.hour_of_night < 30),
            "morning": tendency(samples, factors[MODEL], &|s| s.hour_of_night >= 30),
        },
        "rows": rows,
    });
    check(&out)?;
    Ok(out)
}

fn round(v: f64, decimals: i32) -> f64 {
    let p = 10f64.powi(decimals);
    (v * p).round() / p
}

/// The keys of an object, which must be exactly `keys`.
fn only<'a>(x: &'a Value, keys: &[&str]) -> Result<&'a Map<String, Value>, String> {
    let object = x.as_object().ok_or("not an object")?;
    match object.keys().find(|k| !keys.contains(&k.as_str())) {
        Some(extra) => Err(format!("scores may not carry: {extra}")),
        None => match keys.iter().find(|k| !object.contains_key(**k)) {
            Some(missing) => Err(format!("scores without {missing}")),
            None => Ok(object),
        },
    }
}

/// Refuses a file that carries anything beyond what may be published.
pub fn check(x: &Value) -> Result<(), String> {
    let require = |ok: bool, what: &str| if ok { Ok(()) } else { Err(what.to_string()) };
    require(x["version"] == 1, "unknown version")?;
    if x["status"] == "pending" {
        return only(x, &["version", "status"]).map(|_| ());
    }
    only(
        x,
        &[
            "version",
            "status",
            "winter",
            "generated_at",
            "nights",
            "bad_ugm3",
            "ours",
            "tendency",
            "rows",
        ],
    )?;
    require(
        x["status"] == "test" || x["status"] == "calibration",
        "unknown status",
    )?;
    require(
        x["winter"].as_u64().is_some_and(|y| y > 2000)
            && x["nights"].as_u64().is_some_and(|n| n >= MIN_NIGHTS as u64)
            && x["bad_ugm3"] == 80
            && x["ours"] == "bruma"
            && x["generated_at"].as_str().is_some_and(is_date),
        "bad context",
    )?;
    let tendency = only(&x["tendency"], &["night", "morning"])?;
    require(
        tendency
            .values()
            .all(|v| ["over", "under", "mixed"].iter().any(|w| v == w)),
        "bad tendency",
    )?;
    let known = names(true);
    let mut seen: Vec<&str> = Vec::new();
    for row in x["rows"].as_array().ok_or("no rows")? {
        let name = row["name"].as_str().ok_or("row without name")?;
        let mut keys = vec!["name", "rmse", "hit_rate", "false_alarms"];
        if is_rival(name) {
            keys.push("verdict");
            require(
                ["win", "tie", "lose"].iter().any(|w| row["verdict"] == *w),
                "bad verdict",
            )?;
        }
        only(row, &keys)?;
        require(
            known.contains(&name) && !seen.contains(&name),
            "bad row name",
        )?;
        seen.push(name);
        let share = |v: &Value| v.is_null() || v.as_f64().is_some_and(|v| (0.0..=1.0).contains(&v));
        require(
            row["rmse"].is_number() && share(&row["hit_rate"]) && share(&row["false_alarms"]),
            "bad row values",
        )?;
    }
    require(
        REQUIRED.iter().all(|r| seen.contains(r)),
        "a method is missing",
    )
}

fn is_date(s: &str) -> bool {
    s.len() == 10
        && s.bytes().enumerate().all(|(i, b)| {
            if i == 4 || i == 7 {
                b == b'-'
            } else {
                b.is_ascii_digit()
            }
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The `i`-th night of the weeks that chose nothing.
    fn report_night(i: i64) -> i64 {
        i / 7 * 14 + 7 + i % 7
    }

    /// One hour a night and one in the morning; the model is twice the reading
    /// at night and half of it in the morning.
    fn winter(nights: i64) -> Vec<Sample> {
        (0..nights)
            .flat_map(|night| {
                [(20, 200.0), (32, 50.0)].map(|(hour_of_night, model)| Sample {
                    station: 0,
                    night: report_night(night),
                    hour_of_night,
                    observed: 100.0,
                    forecasts: vec![100.0, 90.0, 40.0, 110.0, model, model],
                })
            })
            .collect()
    }

    #[test]
    fn says_which_way_without_a_figure() {
        let x = scores(&winter(90), &[1.0; 6], true, 2026, "2026-12-29").unwrap();
        assert_eq!(x["tendency"], json!({"night": "over", "morning": "under"}));
        assert_eq!(x["nights"], 90);
        assert_eq!(x["rows"].as_array().unwrap().len(), 6);
        assert_eq!(x["rows"][0]["rmse"], 0.0);
        assert!(scores(&winter(89), &[1.0; 6], true, 2026, "2026-12-29").is_err());
    }

    /// 90 nights of a reading of 100. The rivals miss by the model's miss plus
    /// `gap`, and every other night the two trade a swing of 10.
    fn close_call(gap: f64) -> Vec<Sample> {
        (0..90)
            .map(|night| {
                let swing = if night % 2 == 0 { 10.0 } else { -10.0 };
                let (ours, theirs) = (156.7 + swing, 156.7 + gap - swing);
                Sample {
                    station: 0,
                    night: report_night(night),
                    hour_of_night: 20,
                    observed: 100.0,
                    forecasts: vec![theirs, theirs, theirs, theirs, ours, ours],
                }
            })
            .collect()
    }

    #[test]
    fn a_tenth_of_a_microgram_is_a_tie() {
        let said = |gap| {
            let x = scores(&close_call(gap), &[1.0; 6], false, 2025, "2026-12-29").unwrap();
            x["rows"][3]["verdict"].clone()
        };
        assert_eq!(said(0.1), "tie");
        assert_eq!(said(30.0), "win");
        assert_eq!(said(-30.0), "lose");
    }

    #[test]
    fn each_rival_is_judged_with_its_own_factor() {
        let mut samples = close_call(0.1);
        for s in &mut samples {
            s.forecasts[..4].iter_mut().for_each(|f| *f /= 2.0);
        }
        let factors = [2.0, 2.0, 2.0, 2.0, 1.0, 1.0];
        let x = scores(&samples, &factors, false, 2025, "2026-12-29").unwrap();
        assert_eq!(x["rows"][3]["verdict"], "tie");
    }

    #[test]
    fn the_weeks_that_chose_are_left_out_until_the_test_winter() {
        let both: Vec<Sample> = (0..182)
            .map(|night| Sample {
                station: 0,
                night,
                hour_of_night: 20,
                observed: 100.0,
                forecasts: vec![100.0; 6],
            })
            .collect();
        let nights =
            |test| scores(&both, &[1.0; 6], test, 2025, "2026-12-29").unwrap()["nights"].clone();
        assert_eq!(nights(false), 91);
        assert_eq!(nights(true), 182);
    }

    #[test]
    fn anything_else_is_refused() {
        let good = scores(&winter(90), &[1.0; 6], false, 2025, "2026-12-29").unwrap();
        let spoil = |f: fn(&mut Value)| {
            let mut x = good.clone();
            f(&mut x);
            check(&x)
        };
        assert!(check(&good).is_ok());
        assert!(spoil(|x| x["rows"][0]["bias"] = json!(1.0)).is_err());
        assert!(spoil(|x| x["rows"][0]["verdict"] = json!(0.3)).is_err());
        assert!(spoil(|x| x["rows"][4]["verdict"] = json!("win")).is_err());
        assert!(spoil(|x| x["station_hours"] = json!(10)).is_err());
        assert!(spoil(|x| x["tendency"]["share"] = json!(0.7)).is_err());
        assert!(spoil(|x| x["tendency"]["night"] = json!(12.5)).is_err());
        assert!(spoil(|x| x["rows"][1]["name"] = json!("Museo Ferroviario")).is_err());
        assert!(spoil(|x| x["nights"] = json!(3)).is_err());
        assert!(check(&json!({"version": 1, "status": "pending"})).is_ok());
        assert!(check(&json!({"version": 1, "status": "pending", "mean": 30})).is_err());
    }

    #[test]
    fn the_committed_file_carries_nothing_else() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../web/public/data/temuco/scores.json"
        );
        let text = std::fs::read_to_string(path).unwrap();
        check(&serde_json::from_str(&text).unwrap()).unwrap();
    }
}
