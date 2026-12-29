//! The rule of `docs/background-protocol.md`: the model's wood smoke plus a
//! background. Rivals are made from SINCA readings, so only verdicts and whole
//! winter errors may leave the bench.

use crate::bench::{Sample, Winter, chooses, samples, score};
use crate::helps::{resampled, rmse_margin};
use std::collections::BTreeMap;

/// Valid hours a station-night needs, of its 17.
pub const NIGHT_HOURS: usize = 13;

/// Order of the forecasts of [`with_background`]. The first five are rivals.
pub const NAMES: [&str; 8] = [
    "yesterday",
    "hourly mean",
    "CAMS x hour factor",
    "CAMS x factor",
    "last hour",
    "model",
    "model + floor",
    "model + fitted CAMS",
];
const RIVALS: usize = 5;
const MODEL: usize = 5;
const FLOOR: usize = 6;
const FITTED: usize = 7;
const PARTS: [(&str, std::ops::Range<i64>); 3] =
    [("whole", 18..35), ("night", 18..30), ("morning", 30..35)];

/// The lowest CAMS value of the 24 hours before the noon of this night's day,
/// or nothing when one of them is missing. No evening smoke can be in it.
pub fn floor(w: &Winter, night: i64) -> Option<f64> {
    let noon = w.first + night * 86_400 + 12 * 3600;
    (1..=24)
        .map(|k| w.cams.get(&(noon - k * 3600)).map(|v| f64::from(*v)))
        .try_fold(f64::INFINITY, |low, v| v.map(|v| low.min(v)))
}

/// Non-negative `(a, b)` of least squares for `observed = a x + b y`.
fn two(rows: &[(f64, f64, f64)]) -> (f64, f64) {
    let (mut xx, mut xy, mut yy, mut xo, mut yo) = (0.0, 0.0, 0.0, 0.0, 0.0);
    for &(x, y, o) in rows {
        xx += x * x;
        xy += x * y;
        yy += y * y;
        xo += x * o;
        yo += y * o;
    }
    let det = xx * yy - xy * xy;
    let a = (xo * yy - yo * xy) / det;
    let b = (yo * xx - xo * xy) / det;
    if a >= 0.0 && b >= 0.0 {
        return (a, b);
    }
    // One of them sits on zero: keep the single one that fits better.
    let alone = |top: f64, bottom: f64| (top / bottom).max(0.0);
    let (a, b) = (alone(xo, xx), alone(yo, yy));
    // What each one takes off the sum of squares.
    if a * xo >= b * yo { (a, 0.0) } else { (0.0, b) }
}

pub struct Fit {
    /// Station-hours with every forecast of [`NAMES`], already scaled.
    pub samples: Vec<Sample>,
    /// Nights of the bench left out for lack of the floor.
    pub without_floor: usize,
    /// `(a, b)` with the floor and with CAMS of the hour.
    pub floor: (f64, f64),
    pub fitted: (f64, f64),
}

/// A station-hour with every forecast of [`samples`], the floor of its night,
/// the last hour before the noon issue and CAMS of the hour.
type Base = (Sample, f64, f64, f64);

/// What [`with_background_for`] needs of each station-hour of `w`, and the nights
/// left out for lack of the floor.
fn base_of(w: &Winter, from: Vec<Sample>) -> (Vec<Base>, usize) {
    let mut without = std::collections::BTreeSet::new();
    let mut base = Vec::new();
    for s in from {
        let Some(floor) = floor(w, s.night) else {
            without.insert(s.night);
            continue;
        };
        let day = w.first + s.night * 86_400;
        let last = w.observed[s.station].get(&(day + 11 * 3600));
        let hour = w.cams.get(&(day + s.hour_of_night * 3600));
        let (Some(&last), Some(&hour)) = (last, hour) else {
            continue;
        };
        base.push((s, floor, f64::from(last), f64::from(hour)));
    }
    (base, without.len())
}

/// Everything fitted on the choosing weeks, except what [`samples`] takes from
/// the other nights for the hourly mean and the hourly CAMS rival.
pub fn with_background(w: &Winter) -> Fit {
    with_background_for(w, w)
}

/// The same, with every factor and coefficient fitted on the choosing weeks of
/// `calibration` and used unchanged on `scored` (`more-winters-protocol.md`,
/// rule 1: nothing is fitted again). With the same winter twice, it is
/// [`with_background`].
pub fn with_background_for(calibration: &Winter, scored: &Winter) -> Fit {
    let (base, mut without) = base_of(calibration, samples(calibration, calibration));
    let scoring = if calibration.first == scored.first {
        None
    } else {
        let (own, left_out) = base_of(scored, samples(calibration, scored));
        without = left_out;
        Some(own)
    };
    let choosing = || base.iter().filter(|x| chooses(x.0.night));
    // Rivals and the model alone: one factor each.
    let raw = |x: &(Sample, f64, f64, f64)| {
        let f = &x.0.forecasts;
        [f[0], f[1], f[3], f[2], x.2, f[4]]
    };
    let factors: Vec<f64> = (0..=MODEL)
        .map(|k| {
            let (top, bottom) = choosing().fold((0.0, 0.0), |a, x| {
                let f = raw(x)[k];
                (a.0 + f * x.0.observed, a.1 + f * f)
            });
            top / bottom
        })
        .collect();
    let floor = two(&choosing()
        .map(|x| (x.0.forecasts[4], x.1, x.0.observed))
        .collect::<Vec<_>>());
    let fitted = two(&choosing()
        .map(|x| (x.0.forecasts[4], x.3, x.0.observed))
        .collect::<Vec<_>>());
    let samples = scoring
        .as_ref()
        .unwrap_or(&base)
        .iter()
        .map(|x| {
            let mut forecasts: Vec<f64> = raw(x).iter().zip(&factors).map(|(f, k)| f * k).collect();
            let model = x.0.forecasts[4];
            forecasts.push(floor.0 * model + floor.1 * x.1);
            forecasts.push(fitted.0 * model + fitted.1 * x.3);
            Sample {
                forecasts,
                ..x.0.clone()
            }
        })
        .collect();
    Fit {
        samples,
        without_floor: without,
        floor,
        fitted,
    }
}

/// RMSE of `a` minus that of `b` on the report weeks, drawing whole nights.
fn by_nights(samples: &[Sample], a: usize, b: usize, keep: &dyn Fn(&Sample) -> bool) -> (f64, f64) {
    let mut nights: BTreeMap<i64, Vec<&Sample>> = BTreeMap::new();
    for s in samples.iter().filter(|s| !chooses(s.night) && keep(s)) {
        nights.entry(s.night).or_default().push(s);
    }
    resampled(&nights.into_values().collect::<Vec<_>>(), &|drawn| {
        let rmse = |k: usize| {
            let sum: f64 = drawn
                .iter()
                .map(|s| (s.forecasts[k] - s.observed).powi(2))
                .sum();
            (sum / drawn.len() as f64).sqrt()
        };
        rmse(a) - rmse(b)
    })
}

/// A loss is judged on nights; a win needs nights and weeks.
fn verdict(nights: (f64, f64), weeks: (f64, f64)) -> &'static str {
    if nights.1 < 0.0 && weeks.1 < 0.0 {
        "wins"
    } else if nights.0 > 0.0 {
        "loses"
    } else {
        "tie"
    }
}

fn against(fit: &Fit, ours: usize, rival: usize) {
    print!("  {:<20} vs {:<20}", NAMES[ours], NAMES[rival]);
    for (part, hours) in PARTS {
        let keep = |s: &Sample| hours.contains(&s.hour_of_night);
        let nights = by_nights(&fit.samples, ours, rival, &keep);
        let weeks = rmse_margin(&fit.samples, ours, rival, &keep);
        print!(
            " {part} {:<5} (nights {:+.1} {:+.1}, weeks {:+.1} {:+.1})",
            verdict(nights, weeks),
            nights.0,
            nights.1,
            weeks.0,
            weeks.1
        );
    }
    println!();
}

/// Prints the rule's tables and checks.
pub fn report(w: &Winter) {
    if w.model.is_none() {
        return;
    }
    let fit = with_background(w);
    let count = |choosing: bool| {
        let mut nights: Vec<i64> = fit
            .samples
            .iter()
            .filter(|s| chooses(s.night) == choosing)
            .map(|s| s.night)
            .collect();
        let hours = nights.len();
        nights.dedup();
        (nights.len(), hours)
    };
    println!(
        "\nModel plus background (report weeks were already seen: calibration, not a test).\nChoosing: {:?} (nights, station-hours); report: {:?}; nights without a floor: {}.",
        count(true),
        count(false),
        fit.without_floor
    );
    println!(
        "a, b with the floor: {:.2}, {:.2}; with CAMS of the hour: {:.2}, {:.2}.",
        fit.floor.0, fit.floor.1, fit.fitted.0, fit.fitted.1
    );
    println!("RMSE µg/m³, report weeks: whole, night, morning.");
    for (k, name) in NAMES.iter().enumerate() {
        print!("  {name:<20}");
        for (_, hours) in PARTS {
            let x = score(&fit.samples, k, 1.0, &|s| {
                !chooses(s.night) && hours.contains(&s.hour_of_night)
            });
            print!(" {:>6.1}", x.rmse);
        }
        println!();
    }
    for ours in [FLOOR, MODEL, FITTED] {
        for rival in 0..RIVALS {
            against(&fit, ours, rival);
        }
    }
    against(&fit, FLOOR, MODEL);

    println!("Double counting:");
    println!("  (i) b of fitted CAMS under 0.5: {}", fit.fitted.1 < 0.5);
    for k in [FLOOR, FITTED] {
        let (ours, seen) = fit
            .samples
            .iter()
            .filter(|s| chooses(s.night) && s.hour_of_night < 30)
            .fold((0.0, 0.0), |a, s| (a.0 + s.forecasts[k], a.1 + s.observed));
        println!(
            "  (ii) {}: night mean over measured {:.2} (limit 1.10)",
            NAMES[k],
            ours / seen
        );
    }
    for choosing in [false, true] {
        let evening = |k| {
            score(&fit.samples, k, 1.0, &|s| {
                chooses(s.night) == choosing && s.hour_of_night < 24
            })
            .rmse
        };
        println!(
            "  (iii) evening RMSE, {} weeks: floor {:.1}, fitted CAMS {:.1}",
            if choosing { "choosing" } else { "report" },
            evening(FLOOR),
            evening(FITTED)
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bench::NIGHT;

    #[test]
    fn the_floor_ends_before_noon_and_needs_every_hour() {
        let noon = 12 * 3600;
        let mut cams: BTreeMap<i64, f32> = (1..=24)
            .map(|k| (noon - k * 3600, 9.0 + k as f32))
            .collect();
        cams.insert(noon, 1.0);
        cams.insert(noon - 25 * 3600, 1.0);
        let mut w = Winter {
            first: 0,
            nights: 1,
            observed: Vec::new(),
            cams,
            model: None,
        };
        assert_eq!(floor(&w, 0), Some(10.0));
        w.cams.remove(&(noon - 7 * 3600));
        assert_eq!(floor(&w, 0), None);
    }

    #[test]
    fn two_factors_are_found_and_never_negative() {
        let rows = |a: f64, b: f64| {
            NIGHT
                .map(|h| {
                    let (x, y) = (h as f64, (h % 3) as f64 + 1.0);
                    (x, y, a * x + b * y)
                })
                .collect::<Vec<_>>()
        };
        let (a, b) = two(&rows(2.0, 5.0));
        assert!((a - 2.0).abs() < 1e-9 && (b - 5.0).abs() < 1e-9);
        let (a, b) = two(&rows(2.0, -0.5));
        assert!(a > 0.0 && b == 0.0);
    }

    #[test]
    fn what_is_fitted_never_sees_the_report_weeks() {
        let winter = |report_scale: f32| {
            let hours = -48..28 * 24;
            let series = |of: &dyn Fn(i64) -> f32| -> BTreeMap<i64, f32> {
                hours.clone().map(|h| (h * 3600, of(h))).collect()
            };
            // Readings of a report night are the only thing that changes.
            let observed = series(&|h| {
                let night = (h - 18).div_euclid(24);
                let inside = NIGHT.contains(&(h - night * 24));
                let scale = if inside && !chooses(night) {
                    report_scale
                } else {
                    1.0
                };
                scale * (20 + h.rem_euclid(17)) as f32
            });
            Winter {
                first: 0,
                nights: 27,
                observed: vec![observed],
                cams: series(&|h| (5 + h.rem_euclid(11)) as f32),
                model: Some(vec![series(&|h| (1 + h.rem_euclid(7)) as f32)]),
            }
        };
        let (a, b) = (with_background(&winter(1.0)), with_background(&winter(3.0)));
        assert_eq!(a.floor, b.floor);
        assert_eq!(a.fitted, b.fitted);
        // CAMS, last hour, model and both forms of the background.
        let fitted = |fit: &Fit| -> Vec<Vec<f64>> {
            fit.samples
                .iter()
                .filter(|s| chooses(s.night))
                .map(|s| s.forecasts[3..].to_vec())
                .collect()
        };
        assert!(!a.samples.is_empty());
        assert_eq!(fitted(&a), fitted(&b));
    }

    #[test]
    fn a_win_needs_nights_and_weeks() {
        assert_eq!(verdict((-2.0, -1.0), (-3.0, -0.5)), "wins");
        assert_eq!(verdict((-2.0, -1.0), (-3.0, 0.5)), "tie");
        assert_eq!(verdict((1.0, 2.0), (-1.0, 3.0)), "loses");
        assert_eq!(verdict((-1.0, 1.0), (-2.0, -1.0)), "tie");
    }
}
