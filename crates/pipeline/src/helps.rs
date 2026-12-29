//! The four tests of `docs/where-it-helps-protocol.md`, calibration winter
//! only. Every rival here is made from SINCA readings or fitted on them, so
//! nothing but the verdicts may leave the bench.

use crate::bench::{NIGHT, Sample, Winter, chooses, emission_factor, score};
use crate::mixed::corrected;

/// Night levels of test 3, µg/m³: daily norm, alert, preemergency, emergency.
pub const LEVELS: [f64; 4] = [50.0, 80.0, 110.0, 170.0];
/// Valid hours a night needs, of its 17.
const NIGHT_HOURS: usize = 13;
/// With fewer report nights than this above a level there is no verdict.
pub const FEWEST_NIGHTS: usize = 10;
pub(crate) const DRAWS: usize = 10_000;
pub(crate) const SEED: u64 = 2025;

fn time_of(w: &Winter, night: i64, hour: i64) -> i64 {
    w.first + night * 86_400 + hour * 3600
}

fn seen(w: &Winter, s: usize, t: i64) -> Option<f64> {
    w.observed[s].get(&t).map(|v| f64::from(*v))
}

fn modelled(w: &Winter, s: usize, t: i64) -> Option<f64> {
    w.model.as_ref()?[s].get(&t).map(|v| f64::from(*v))
}

fn cams(w: &Winter, t: i64) -> Option<f64> {
    w.cams.get(&t).map(|v| f64::from(*v))
}

fn sample(night: i64, hour_of_night: i64, observed: f64, forecasts: Vec<f64>) -> Sample {
    Sample {
        station: 0,
        night,
        hour_of_night,
        observed,
        forecasts,
    }
}

/// The one least-squares factor of a forecast over the choosing weeks, at the
/// stations given.
fn factor(w: &Winter, stations: &[usize], of: &dyn Fn(usize, i64) -> Option<f64>) -> f64 {
    let mut pairs = Vec::new();
    for night in (0..w.nights).filter(|n| chooses(*n)) {
        for h in NIGHT {
            let t = time_of(w, night, h);
            for &s in stations {
                if let (Some(o), Some(f)) = (seen(w, s, t), of(s, t)) {
                    pairs.push(sample(night, h, o, vec![f]));
                }
            }
        }
    }
    emission_factor(&pairs, 0, &|_| true)
}

/// Sum and count of `value` at this hour of night over the choosing nights,
/// leaving `night` out.
fn choosing_sum(
    w: &Winter,
    night: i64,
    hour: i64,
    value: &dyn Fn(i64) -> Option<(f64, f64)>,
) -> (f64, f64, u32) {
    (0..w.nights)
        .filter(|n| chooses(*n) && *n != night)
        .filter_map(|n| value(time_of(w, n, hour)))
        .fold((0.0, 0.0, 0), |a, p| (a.0 + p.0, a.1 + p.1, a.2 + 1))
}

/// CAMS times the measured-over-CAMS ratio of this hour of night.
fn cams_by_hour(w: &Winter, night: i64, hour: i64) -> Option<f64> {
    let (mut measured, mut forecast) = (0.0, 0.0);
    for s in 0..w.observed.len() {
        let x = choosing_sum(w, night, hour, &|t| Some((seen(w, s, t)?, cams(w, t)?)));
        measured += x.0;
        forecast += x.1;
    }
    Some(cams(w, time_of(w, night, hour))? * measured / forecast).filter(|v| v.is_finite())
}

fn closest(at: &[(f64, f64)], hidden: usize, others: &[usize]) -> Option<usize> {
    let distance = |s: usize| {
        let east = (at[s].0 - at[hidden].0) * libm::cos(at[hidden].1.to_radians());
        libm::hypot(east, at[s].1 - at[hidden].1)
    };
    others
        .iter()
        .copied()
        .min_by(|a, b| distance(*a).total_cmp(&distance(*b)))
}

/// The last attempt, `docs/nearest-station-protocol.md`. Forecasts: nearest
/// station, mean of the others, nearest moved by the model's ratio between the
/// two places at that hour. The emission factor cancels in the ratio.
pub fn patterned(w: &Winter, at: &[(f64, f64)]) -> Vec<Sample> {
    let mut out = Vec::new();
    for hidden in 0..w.observed.len() {
        let others: Vec<usize> = (0..w.observed.len()).filter(|s| *s != hidden).collect();
        let Some(nearest) = closest(at, hidden, &others) else {
            continue;
        };
        for night in 0..w.nights {
            for h in NIGHT {
                let t = time_of(w, night, h);
                let forecasts = (|| {
                    let near = seen(w, nearest, t)?;
                    let now: Vec<f64> = others.iter().filter_map(|&s| seen(w, s, t)).collect();
                    let there = modelled(w, nearest, t).filter(|v| *v > 0.0)?;
                    let ratio = (modelled(w, hidden, t)? / there).clamp(1.0 / 3.0, 3.0);
                    Some(vec![
                        near,
                        now.iter().sum::<f64>() / now.len() as f64,
                        near * ratio,
                    ])
                })();
                if let (Some(observed), Some(forecasts)) = (seen(w, hidden, t), forecasts) {
                    out.push(sample(night, h, observed, forecasts));
                }
            }
        }
    }
    out
}

/// The verdict of the last attempt: it wins or loses only if nights and weeks
/// drawn whole both say so.
fn last_attempt(samples: &[Sample]) {
    for (part, hours) in PARTS {
        let keep = |s: &Sample| hours.contains(&s.hour_of_night);
        let weeks = rmse_margin(samples, 2, 0, &keep);
        let mut nights: std::collections::BTreeMap<i64, Vec<&Sample>> = Default::default();
        for s in samples.iter().filter(|s| !chooses(s.night)) {
            nights.entry(s.night).or_default().push(s);
        }
        let nights = resampled(&nights.into_values().collect::<Vec<_>>(), &|drawn| {
            let rmse = |k: usize| {
                let (sum, n) = drawn
                    .iter()
                    .filter(|s| keep(s))
                    .fold((0.0, 0u32), |(sum, n), s| {
                        (sum + (s.forecasts[k] - s.observed).powi(2), n + 1)
                    });
                (sum / f64::from(n)).sqrt()
            };
            rmse(2) - rmse(0)
        });
        let both = (nights.0.min(weeks.0), nights.1.max(weeks.1));
        println!(
            "  {part}: {} (nights {:+.1} to {:+.1}, weeks {:+.1} to {:+.1})",
            verdict(both),
            nights.0,
            nights.1,
            weeks.0,
            weeks.1
        );
    }
}

/// Test 1. Each station hidden in turn; `at` is (lon, lat) per station.
/// Forecasts: nearest station, mean of the others, model, model + others.
pub fn hidden_station(w: &Winter, at: &[(f64, f64)]) -> Vec<Sample> {
    let mut out = Vec::new();
    for hidden in 0..w.observed.len() {
        let others: Vec<usize> = (0..w.observed.len()).filter(|s| *s != hidden).collect();
        let Some(nearest) = closest(at, hidden, &others) else {
            continue;
        };
        let emissions = factor(w, &others, &|s, t| modelled(w, s, t));
        let model = |s, t| Some(emissions * modelled(w, s, t)?);
        for night in 0..w.nights {
            for h in NIGHT {
                let t = time_of(w, night, h);
                let forecasts = (|| {
                    let now: Vec<f64> = others.iter().filter_map(|&s| seen(w, s, t)).collect();
                    let near = seen(w, nearest, t)?;
                    let own = model(hidden, t)?;
                    let (mut past, mut hours) = (Vec::new(), 0);
                    for k in 0..3 {
                        let then = t - k * 3600;
                        let pairs: Vec<(f64, f64)> = others
                            .iter()
                            .filter_map(|&s| Some((seen(w, s, then)?, model(s, then)?)))
                            .collect();
                        hours += usize::from(!pairs.is_empty());
                        past.extend(pairs);
                    }
                    let fixed = if hours < 2 {
                        own
                    } else {
                        corrected(own, &past)
                    };
                    Some(vec![
                        near,
                        now.iter().sum::<f64>() / now.len() as f64,
                        own,
                        fixed,
                    ])
                })();
                if let (Some(observed), Some(forecasts)) = (seen(w, hidden, t), forecasts) {
                    out.push(sample(night, h, observed, forecasts));
                }
            }
        }
    }
    out
}

/// Issue hours of test 2, as hours of the night.
const ISSUES: [i64; 6] = [18, 20, 22, 24, 26, 28];

/// Test 2 at one lead, `hour_of_night` being the hour forecast. Forecasts: as
/// now, as now with the hourly shape, model, CAMS x hour factor, model +
/// station.
pub fn ahead(w: &Winter, lead: i64) -> Vec<Sample> {
    let stations: Vec<usize> = (0..w.observed.len()).collect();
    let emissions = factor(w, &stations, &|s, t| modelled(w, s, t));
    let mut out = Vec::new();
    for night in 0..w.nights {
        for issue in ISSUES {
            let (t0, h) = (time_of(w, night, issue), issue + lead);
            let t = time_of(w, night, h);
            for &s in &stations {
                let model = |t| Some(emissions * modelled(w, s, t)?);
                let forecasts = (|| {
                    let now = seen(w, s, t0)?;
                    let mean = |hour| {
                        let x = choosing_sum(w, night, hour, &|t| Some((seen(w, s, t)?, 0.0)));
                        (x.2 > 0).then(|| x.0 / f64::from(x.2))
                    };
                    let shape = now * mean(h)? / mean(issue)?;
                    let past: Vec<(f64, f64)> = (0..3)
                        .filter_map(|k| Some((seen(w, s, t0 - k * 3600)?, model(t0 - k * 3600)?)))
                        .collect();
                    let own = model(t)?;
                    Some(vec![
                        now,
                        shape,
                        own,
                        cams_by_hour(w, night, h)?,
                        corrected(own, &past),
                    ])
                })();
                if let (Some(observed), Some(forecasts)) = (seen(w, s, t), forecasts) {
                    out.push(sample(night, h, observed, forecasts));
                }
            }
        }
    }
    out
}

/// Test 3: one sample per station and night, means over the hours all methods
/// have. Forecasts: yesterday, mean of the choosing nights, CAMS x factor, CAMS
/// x hour factor, model x factor.
pub fn night_means(w: &Winter) -> Vec<Sample> {
    let stations: Vec<usize> = (0..w.observed.len()).collect();
    let emissions = factor(w, &stations, &|s, t| modelled(w, s, t));
    let cams_factor = factor(w, &stations, &|_, t| cams(w, t));
    let mean_of = |s: usize, night: i64| {
        let values: Vec<f64> = NIGHT
            .filter_map(|h| seen(w, s, time_of(w, night, h)))
            .collect();
        (values.len() >= NIGHT_HOURS).then(|| values.iter().sum::<f64>() / values.len() as f64)
    };
    let mut out = Vec::new();
    for night in 0..w.nights {
        for &s in &stations {
            let hours: Vec<(f64, [f64; 3])> = NIGHT
                .filter_map(|h| {
                    let t = time_of(w, night, h);
                    Some((
                        seen(w, s, t)?,
                        [
                            cams_factor * cams(w, t)?,
                            cams_by_hour(w, night, h)?,
                            emissions * modelled(w, s, t)?,
                        ],
                    ))
                })
                .collect();
            if hours.len() < NIGHT_HOURS {
                continue;
            }
            let n = hours.len() as f64;
            let average = |k: usize| hours.iter().map(|x| x.1[k]).sum::<f64>() / n;
            let others: Vec<f64> = (0..w.nights)
                .filter(|m| chooses(*m) && *m != night)
                .filter_map(|m| mean_of(s, m))
                .collect();
            let (Some(yesterday), false) = (mean_of(s, night - 1), others.is_empty()) else {
                continue;
            };
            let forecasts = vec![
                yesterday,
                others.iter().sum::<f64>() / others.len() as f64,
                average(0),
                average(1),
                average(2),
            ];
            let observed = hours.iter().map(|x| x.0).sum::<f64>() / n;
            out.push(sample(night, *NIGHT.start(), observed, forecasts));
        }
    }
    out
}

/// Nights above a level: warned, missed, and warnings that were not.
#[derive(Debug, Default, Clone, Copy, PartialEq)]
pub struct Warnings {
    pub right: u32,
    pub missed: u32,
    pub false_alarms: u32,
}

/// Forecast `k` warns when it reaches the level itself.
pub fn warnings(
    samples: &[Sample],
    k: usize,
    level: f64,
    keep: &dyn Fn(&Sample) -> bool,
) -> Warnings {
    let mut out = Warnings::default();
    for s in samples.iter().filter(|s| keep(s)) {
        match (s.observed >= level, s.forecasts[k] >= level) {
            (true, true) => out.right += 1,
            (true, false) => out.missed += 1,
            (false, true) => out.false_alarms += 1,
            (false, false) => {}
        }
    }
    out
}

pub(crate) fn split_mix(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    z ^ (z >> 31)
}

/// 95 % interval of a statistic of the report nights, resampling whole weeks.
fn interval(samples: &[Sample], statistic: &dyn Fn(&[&Sample]) -> f64) -> (f64, f64) {
    let mut weeks: std::collections::BTreeMap<i64, Vec<&Sample>> = Default::default();
    for s in samples.iter().filter(|s| !chooses(s.night)) {
        weeks.entry(s.night / 7).or_default().push(s);
    }
    resampled(&weeks.into_values().collect::<Vec<_>>(), statistic)
}

/// 95 % interval of a statistic, drawing whole groups (weeks or nights) with
/// replacement, as many as there are.
pub(crate) fn resampled(
    groups: &[Vec<&Sample>],
    statistic: &dyn Fn(&[&Sample]) -> f64,
) -> (f64, f64) {
    if groups.is_empty() {
        return (f64::NAN, f64::NAN);
    }
    let mut state = SEED;
    let draws: Vec<f64> = (0..DRAWS)
        .map(|_| {
            let mut drawn = Vec::new();
            for _ in 0..groups.len() {
                let pick = split_mix(&mut state) % groups.len() as u64;
                drawn.extend_from_slice(&groups[pick as usize]);
            }
            statistic(&drawn)
        })
        .collect();
    middle_95(draws)
}

/// The values that leave 2.5 % of the draws below and 2.5 % above.
pub(crate) fn middle_95(mut draws: Vec<f64>) -> (f64, f64) {
    draws.sort_by(f64::total_cmp);
    let tail = draws.len() / 40;
    (draws[tail], draws[draws.len() - 1 - tail])
}

/// RMSE of forecast `a` minus that of `b` on the report nights that pass `keep`:
/// the interval. Wholly below zero, `a` wins; wholly above, `b`; else a tie.
pub fn rmse_margin(
    samples: &[Sample],
    a: usize,
    b: usize,
    keep: &dyn Fn(&Sample) -> bool,
) -> (f64, f64) {
    interval(samples, &|drawn| {
        let rmse = |k: usize| {
            let (sum, n) = drawn
                .iter()
                .filter(|s| keep(s))
                .fold((0.0, 0u32), |(sum, n), s| {
                    (sum + (s.forecasts[k] - s.observed).powi(2), n + 1)
                });
            (sum / f64::from(n)).sqrt()
        };
        rmse(a) - rmse(b)
    })
}

/// Bad nights warned by `a` minus those warned by `b`: the interval.
pub fn hits_margin(samples: &[Sample], a: usize, b: usize, level: f64) -> (f64, f64) {
    interval(samples, &|drawn| {
        drawn
            .iter()
            .filter(|s| s.observed >= level)
            .map(|s| {
                f64::from(u8::from(s.forecasts[a] >= level))
                    - f64::from(u8::from(s.forecasts[b] >= level))
            })
            .sum()
    })
}

fn verdict((low, high): (f64, f64)) -> &'static str {
    if high < 0.0 {
        "wins"
    } else if low > 0.0 {
        "loses"
    } else {
        "tie"
    }
}

const PARTS: [(&str, std::ops::Range<i64>); 3] =
    [("whole", 18..35), ("night", 18..30), ("morning", 30..35)];

fn errors(samples: &[Sample], names: &[&str]) {
    println!(
        "{:<24} {:>30}   {:>30}",
        "", "report weeks", "choosing weeks"
    );
    print!("{:<24}", "RMSE");
    for _ in 0..2 {
        for (part, _) in PARTS {
            print!(" {part:>9}");
        }
        print!("  ");
    }
    println!(" bad hours caught");
    for (k, name) in names.iter().enumerate() {
        print!("{name:<24}");
        for choosing in [false, true] {
            for (_, hours) in PARTS {
                let x = score(samples, k, 1.0, &|s| {
                    chooses(s.night) == choosing && hours.contains(&s.hour_of_night)
                });
                print!(" {:>9.1}", x.rmse);
            }
            print!("  ");
        }
        let x = score(samples, k, 1.0, &|s| !chooses(s.night));
        println!(" {:.0}%", 100.0 * x.hit_rate);
    }
}

/// The best of `rivals` by RMSE on the report weeks.
fn best(samples: &[Sample], rivals: &[usize], keep: &dyn Fn(&Sample) -> bool) -> usize {
    let rmse = |k| score(samples, k, 1.0, &|s| !chooses(s.night) && keep(s)).rmse;
    rivals
        .iter()
        .copied()
        .min_by(|a, b| rmse(*a).total_cmp(&rmse(*b)))
        .unwrap_or(0)
}

fn compare(samples: &[Sample], names: &[&str], ours: usize, rivals: &[usize]) {
    for (part, hours) in PARTS {
        let keep = |s: &Sample| hours.contains(&s.hour_of_night);
        let rival = best(samples, rivals, &keep);
        let margin = rmse_margin(samples, ours, rival, &keep);
        println!(
            "  {part}: {} against {}: {} ({:+.1} to {:+.1})",
            names[ours],
            names[rival],
            verdict(margin),
            margin.0,
            margin.1
        );
    }
}

/// Prints the four tests.
pub fn report(w: &Winter, at: &[(f64, f64)]) {
    if w.model.is_none() {
        return;
    }
    println!("\nWhere a model can help (report weeks were already seen: not an intact test).");

    let names = [
        "nearest station",
        "mean of the others",
        "model",
        "model + others",
    ];
    let s = hidden_station(w, at);
    println!(
        "\nTest 1, each of the 3 stations hidden in turn: {} station-hours.",
        s.len()
    );
    errors(&s, &names);
    compare(&s, &names, 2, &[0, 1]);
    compare(&s, &names, 3, &[0, 1]);

    let names = [
        "nearest station",
        "mean of the others",
        "nearest x model ratio",
    ];
    let s = patterned(w, at);
    println!(
        "\nLast attempt, nearest station x model ratio: {} station-hours.",
        s.len()
    );
    errors(&s, &names);
    last_attempt(&s);

    let names = [
        "as now",
        "as now, hourly shape",
        "model",
        "CAMS x hour factor",
        "model + station",
    ];
    for lead in 1..=6 {
        let s = ahead(w, lead);
        println!("\nTest 2, {lead} h ahead: {} station-hours.", s.len());
        errors(&s, &names);
        compare(&s, &names, 4, &[0]);
        compare(&s, &names, 4, &[0, 1, 2, 3]);
    }

    let names = [
        "yesterday",
        "choosing nights",
        "CAMS x factor",
        "CAMS x hour factor",
        "model",
    ];
    let s = night_means(w);
    println!("\nTest 3, station-nights: {}.", s.len());
    for level in LEVELS {
        for choosing in [false, true] {
            let keep = |x: &Sample| chooses(x.night) == choosing;
            let above = s.iter().filter(|x| keep(x) && x.observed >= level).count();
            println!(
                "\n{level} µg/m³, {} weeks: {above} station-nights at or above.\n{:<24} {:>6} {:>7} {:>13} {:>16}",
                if choosing { "choosing" } else { "report" },
                "",
                "warned",
                "missed",
                "false alarms",
                "warnings right"
            );
            for (k, name) in names.iter().enumerate() {
                let x = warnings(&s, k, level, &keep);
                let right = if x.right + x.false_alarms == 0 {
                    "-".to_string()
                } else {
                    format!(
                        "{:.0}%",
                        100.0 * f64::from(x.right) / f64::from(x.right + x.false_alarms)
                    )
                };
                println!(
                    "{name:<24} {:>6} {:>7} {:>13} {right:>16}",
                    x.right, x.missed, x.false_alarms
                );
            }
        }
        let report = |k| warnings(&s, k, level, &|x| !chooses(x.night));
        let above = report(0).right + report(0).missed;
        if (above as usize) < FEWEST_NIGHTS {
            println!("  fewer than {FEWEST_NIGHTS}: counts only, no verdict.");
            continue;
        }
        let ours = 4;
        let rival = (0..ours)
            .max_by_key(|&k| (report(k).right, std::cmp::Reverse(report(k).false_alarms)))
            .unwrap_or(0);
        let margin = hits_margin(&s, ours, rival, level);
        let helps = margin.0 > 0.0 && report(ours).false_alarms <= report(rival).false_alarms;
        println!(
            "  model against {}: {} ({:+.0} to {:+.0} nights warned)",
            names[rival],
            if helps { "adds" } else { "adds nothing shown" },
            margin.0,
            margin.1
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bench::Series;
    use std::collections::BTreeMap;

    const AT: [(f64, f64); 3] = [(0.0, 0.0), (0.1, 0.0), (0.5, 0.0)];

    /// Three stations whose readings are `level(station, hour index)`.
    fn winter(level: impl Fn(usize, i64) -> f32) -> Winter {
        let series = |f: &dyn Fn(i64) -> f32| -> BTreeMap<i64, f32> {
            (-48..24 * 24).map(|i| (i * 3600, f(i))).collect()
        };
        let observed: Series = (0..3).map(|s| series(&|i| level(s, i))).collect();
        Winter {
            first: 0,
            nights: 21,
            observed,
            cams: series(&|_| 10.0),
            model: Some(vec![series(&|_| 10.0); 3]),
        }
    }

    #[test]
    fn the_nearest_station_is_moved_by_the_model_ratio_and_not_by_the_hidden_one() {
        let mut a = winter(|s, i| (20 + s as i64 * 10 + i % 7) as f32);
        let x = patterned(&a, &AT);
        for value in a.observed[0].values_mut() {
            *value *= 2.0;
        }
        let y = patterned(&a, &AT);
        assert!(!x.is_empty() && x.len() == y.len());
        // The first third of the samples is station 0 hidden.
        for (x, y) in x.iter().zip(&y).take(x.len() / 3) {
            assert_eq!(x.forecasts, y.forecasts);
            let ratio = x.forecasts[2] / x.forecasts[0];
            assert!((1.0 / 3.0 - 1e-9..=3.0 + 1e-9).contains(&ratio));
        }
    }

    #[test]
    fn the_model_ratio_stays_between_a_third_and_three() {
        // The model says station 0 has ten times what stations 1 and 2 have.
        let mut a = winter(|s, i| (20 + s as i64 * 10 + i % 7) as f32);
        for value in a.model.as_mut().expect("a model")[0].values_mut() {
            *value *= 10.0;
        }
        let x = patterned(&a, &AT);
        let n = x.len() / 3;
        assert!(n > 0);
        let ratio = |s: &Sample| s.forecasts[2] / s.forecasts[0];
        // Station 0 hidden, moved up from station 1: ten becomes three.
        assert!(x[..n].iter().all(|s| (ratio(s) - 3.0).abs() < 1e-9));
        // Station 1 hidden, moved down from station 0: a tenth becomes a third.
        assert!(
            x[n..2 * n]
                .iter()
                .all(|s| (ratio(s) - 1.0 / 3.0).abs() < 1e-9)
        );
    }

    #[test]
    fn a_hidden_station_does_not_forecast_itself() {
        let a = hidden_station(&winter(|s, i| (20 + s as i64 * 10 + i % 7) as f32), &AT);
        let b = hidden_station(
            &winter(|s, i| {
                if s == 0 {
                    999.0
                } else {
                    (20 + s as i64 * 10 + i % 7) as f32
                }
            }),
            &AT,
        );
        let n = a.len() / 3;
        assert!(n > 0);
        assert!(
            a[..n]
                .iter()
                .zip(&b[..n])
                .all(|(a, b)| a.forecasts == b.forecasts)
        );
        // Station 0's nearest is station 1.
        assert_eq!(a[0].forecasts[0], f64::from(30.0 + (18 % 7) as f32));
    }

    #[test]
    fn a_forecast_ahead_uses_nothing_after_its_issue() {
        // Night 7 is a report night: none of its hours enters any fit.
        let cut = (7 * 24 + 18) * 3600;
        let base = |s: usize, i: i64| (20 + s as i64 * 10 + i % 7) as f32;
        let a = ahead(&winter(base), 3);
        let b = ahead(
            &winter(|s, i| {
                base(s, i)
                    + if i * 3600 > cut && i < 8 * 24 {
                        500.0
                    } else {
                        0.0
                    }
            }),
            3,
        );
        let first = |v: &[Sample]| v.iter().find(|s| s.night == 7).map(|s| s.forecasts.clone());
        assert_eq!(first(&a), first(&b));
    }

    #[test]
    fn warnings_and_nights_match_a_hand_count() {
        let s = night_means(&winter(|_, _| 60.0));
        assert_eq!(s.len(), 63);
        let x = warnings(&s, 0, 50.0, &|_| true);
        assert_eq!((x.right, x.missed, x.false_alarms), (63, 0, 0));
        assert_eq!(warnings(&s, 0, 80.0, &|_| true), Warnings::default());
    }

    #[test]
    fn the_interval_leaves_a_fortieth_on_each_side() {
        // 0 to 999, out of order: 25 values below the low end, 25 above the high.
        let draws = (0..1000).map(|i| f64::from((i * 7) % 1000)).collect();
        assert_eq!(middle_95(draws), (25.0, 974.0));
    }

    #[test]
    fn a_tie_is_not_a_win() {
        let make = |a: f64, b: f64| -> Vec<Sample> {
            (0..56)
                .map(|night| {
                    // Forecast 0 is off by `a`, forecast 1 by `b`, changing sides by week.
                    let (a, b) = if (night / 14) % 2 == 0 {
                        (a, b)
                    } else {
                        (b, a)
                    };
                    sample(night, 20, 0.0, vec![a, b, a.min(b) / 2.0])
                })
                .collect()
        };
        let s = make(10.0, 11.0);
        assert_eq!(verdict(rmse_margin(&s, 0, 1, &|_| true)), "tie");
        assert_eq!(verdict(rmse_margin(&s, 2, 0, &|_| true)), "wins");
        assert_eq!(verdict(rmse_margin(&s, 0, 2, &|_| true)), "loses");
    }
}
