//! Two questions asked of the calibration winter only, each with its protocol
//! written by `motor` before any score: does correcting the model with the
//! station's last hours beat simply repeating the last reading
//! (`docs/mixed-forecast.md`), and does a range built on the model hold what is
//! measured better than one built on past readings (`docs/range-protocol.md`).
//! Rivals made from readings stay on the bench: they are never published.

use crate::bench::{BAD_UGM3, NIGHT, Winter, chooses};
use std::collections::BTreeMap;

/// Names of the forecasts in [`Hour::forecasts`].
pub const NAMES: [&str; 6] = [
    "yesterday",
    "hourly mean",
    "CAMS x hour factor",
    "last hour",
    "model",
    "model + station",
];

/// One station and hour with everything each method said about it.
pub struct Hour {
    pub night: i64,
    pub hour_of_night: i64,
    pub station: usize,
    pub observed: f64,
    pub forecasts: [f64; 6],
}

/// `model` times how far off it was in the three hours before, within 1/3 to 3.
/// `past` holds (measured, model) of those hours; fewer than two leave it alone.
pub fn corrected(model: f64, past: &[(f64, f64)]) -> f64 {
    let (measured, modelled) = past.iter().fold((0.0, 0.0), |a, p| (a.0 + p.0, a.1 + p.1));
    if past.len() < 2 || modelled <= 0.0 {
        return model;
    }
    model * (measured / modelled).clamp(1.0 / 3.0, 3.0)
}

fn time_of(w: &Winter, night: i64, hour: i64) -> i64 {
    w.first + night * 86_400 + hour * 3600
}

/// Night, reading and CAMS of the choosing nights, by hour of night and station.
type Past = BTreeMap<(i64, usize), Vec<(i64, f64, Option<f64>)>>;

fn choosing(w: &Winter) -> Past {
    let mut out = Past::new();
    for night in (0..w.nights).filter(|n| chooses(*n)) {
        for h in NIGHT {
            let time = time_of(w, night, h);
            for (s, series) in w.observed.iter().enumerate() {
                if let Some(&seen) = series.get(&time) {
                    let cams = w.cams.get(&time).map(|v| f64::from(*v));
                    out.entry((h, s))
                        .or_default()
                        .push((night, f64::from(seen), cams));
                }
            }
        }
    }
    out
}

/// Every station-hour of the winter that all six methods can forecast.
/// `factor` is the model's one emission factor.
pub fn hours(w: &Winter, factor: f64) -> Vec<Hour> {
    let Some(model) = &w.model else {
        return Vec::new();
    };
    let past = choosing(w);
    let mut out = Vec::new();
    for night in 0..w.nights {
        for h in NIGHT {
            let time = time_of(w, night, h);
            // CAMS against the readings at this hour, all stations, own night left out.
            let (measured, forecast) = (0..w.observed.len())
                .filter_map(|s| past.get(&(h, s)))
                .flatten()
                .filter(|(n, ..)| *n != night)
                .filter_map(|(_, seen, cams)| Some((*seen, (*cams)?)))
                .fold((0.0, 0.0), |a, p| (a.0 + p.0, a.1 + p.1));
            for (s, series) in w.observed.iter().enumerate() {
                let seen = |t: i64| series.get(&t).map(|v| f64::from(*v));
                let modelled = |t: i64| model[s].get(&t).map(|v| factor * f64::from(*v));
                let hour = (|| {
                    let others: Vec<f64> = past
                        .get(&(h, s))?
                        .iter()
                        .filter(|(n, ..)| *n != night)
                        .map(|p| p.1)
                        .collect();
                    if others.is_empty() || forecast <= 0.0 {
                        return None;
                    }
                    let before: Vec<(f64, f64)> = (1..=3)
                        .filter_map(|k| Some((seen(time - k * 3600)?, modelled(time - k * 3600)?)))
                        .collect();
                    let now = modelled(time)?;
                    Some(Hour {
                        night,
                        hour_of_night: h,
                        station: s,
                        observed: seen(time)?,
                        forecasts: [
                            seen(time - 86_400)?,
                            others.iter().sum::<f64>() / others.len() as f64,
                            f64::from(*w.cams.get(&time)?) * measured / forecast,
                            seen(time - 3600)?,
                            now,
                            corrected(now, &before),
                        ],
                    })
                })();
                out.extend(hour);
            }
        }
    }
    out
}

/// Error and bad-hour alerts of one method.
#[derive(Debug, PartialEq)]
pub struct Alerts {
    pub rmse: f64,
    pub hits: u32,
    pub misses: u32,
    pub false_alarms: u32,
}

/// How method `k` did on the nights that choose (`true`) or on the others.
pub fn alerts(hours: &[Hour], k: usize, on_choosing: bool) -> Alerts {
    let mut out = Alerts {
        rmse: 0.0,
        hits: 0,
        misses: 0,
        false_alarms: 0,
    };
    let mut n = 0.0;
    for h in hours.iter().filter(|h| chooses(h.night) == on_choosing) {
        let forecast = h.forecasts[k];
        out.rmse += (forecast - h.observed).powi(2);
        n += 1.0;
        match (h.observed >= BAD_UGM3, forecast >= BAD_UGM3) {
            (true, true) => out.hits += 1,
            (true, false) => out.misses += 1,
            (false, true) => out.false_alarms += 1,
            (false, false) => {}
        }
    }
    out.rmse = (out.rmse / n).sqrt();
    out
}

/// The `p` quantile (0 to 1) of sorted values, interpolating between neighbours.
pub fn quantile(sorted: &[f64], p: f64) -> Option<f64> {
    let at = p * (sorted.len().checked_sub(1)?) as f64;
    let (low, high) = (sorted[at.floor() as usize], sorted[at.ceil() as usize]);
    Some(low + (high - low) * at.fract())
}

/// How often a range held the measurement and how wide it was.
#[derive(Debug, PartialEq)]
pub struct Coverage {
    pub n: usize,
    pub inside: f64,
    /// Median of upper over lower.
    pub width: f64,
}

/// The model's range and the range made from past readings alone, both fitted on
/// the choosing nights and measured on the others, for one station or for all.
pub fn ranges(hours: &[Hour], station: Option<usize>) -> (Coverage, Coverage) {
    const MODEL: usize = 4;
    let mut ratios: BTreeMap<i64, Vec<f64>> = BTreeMap::new();
    let mut readings: BTreeMap<i64, Vec<f64>> = BTreeMap::new();
    for h in hours.iter().filter(|h| chooses(h.night)) {
        readings
            .entry(h.hour_of_night)
            .or_default()
            .push(h.observed);
        if h.forecasts[MODEL] > 5.0 {
            let ratio = h.observed / h.forecasts[MODEL];
            ratios.entry(h.hour_of_night).or_default().push(ratio);
        }
    }
    for values in ratios.values_mut().chain(readings.values_mut()) {
        values.sort_by(f64::total_cmp);
    }
    let measure = |range: &dyn Fn(&Hour) -> Option<(f64, f64)>| {
        let (mut inside, mut widths) = (0usize, Vec::new());
        for h in hours
            .iter()
            .filter(|h| !chooses(h.night) && station.is_none_or(|s| s == h.station))
        {
            if let Some((low, high)) = range(h) {
                inside += usize::from((low..=high).contains(&h.observed));
                widths.push(high / low);
            }
        }
        widths.sort_by(f64::total_cmp);
        Coverage {
            n: widths.len(),
            inside: inside as f64 / widths.len() as f64,
            width: quantile(&widths, 0.5).unwrap_or(f64::NAN),
        }
    };
    let ends = |values: &Vec<f64>| Some((quantile(values, 0.1)?, quantile(values, 0.9)?));
    (
        measure(&|h| {
            let (low, high) = ends(ratios.get(&h.hour_of_night)?)?;
            Some((low * h.forecasts[MODEL], high * h.forecasts[MODEL]))
        }),
        measure(&|h| ends(readings.get(&h.hour_of_night)?)),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bench::Series;

    #[test]
    fn the_correction_needs_two_hours_and_stays_within_its_limits() {
        assert_eq!(corrected(10.0, &[(40.0, 20.0)]), 10.0);
        assert_eq!(corrected(10.0, &[(30.0, 20.0), (30.0, 10.0)]), 20.0);
        assert_eq!(corrected(10.0, &[(900.0, 1.0), (900.0, 1.0)]), 30.0);
        assert_eq!(corrected(30.0, &[(1.0, 90.0), (1.0, 90.0)]), 10.0);
        assert_eq!(corrected(10.0, &[(1.0, 0.0), (1.0, 0.0)]), 10.0);
    }

    #[test]
    fn a_method_only_sees_the_past_of_the_hour_it_forecasts() {
        // 15 nights: 0 to 6 and 14 choose, 7 to 13 do not. Readings equal the hour index.
        let all: Vec<i64> = (-24..16 * 24).collect();
        let series = |f: &dyn Fn(i64) -> f32| -> BTreeMap<i64, f32> {
            all.iter().map(|&i| (i * 3600, f(i))).collect()
        };
        let observed: Series = vec![series(&|i| i as f32 + 100.0)];
        let w = Winter {
            first: 0,
            nights: 15,
            observed,
            cams: series(&|i| (i as f32 + 100.0) / 2.0),
            model: Some(vec![series(&|i| (i as f32 + 100.0) / 4.0)]),
        };
        let out = hours(&w, 2.0);
        assert_eq!(out.len(), 15 * 17);
        let first = &out[0];
        assert_eq!((first.night, first.observed), (0, 118.0));
        assert_eq!(first.forecasts[0], 94.0);
        // CAMS is always half of the reading, so its factor gives it back.
        assert_eq!(first.forecasts[2], 118.0);
        assert_eq!(first.forecasts[3], 117.0);
        // The model is half the reading after its factor; the last hours double it back.
        assert_eq!(first.forecasts[4], 59.0);
        assert_eq!(first.forecasts[5], 118.0);
        assert_eq!(alerts(&out, 5, true).rmse, 0.0);
    }

    #[test]
    fn ranges_are_fitted_on_the_choosing_nights_only() {
        let hour = |night, observed, model| Hour {
            night,
            hour_of_night: 20,
            station: 0,
            observed,
            forecasts: [0.0, 0.0, 0.0, 0.0, model, 0.0],
        };
        // Choosing: measured is 1 to 3 times the model. Held out: 2 times, then 10 times.
        let hours = [
            hour(0, 10.0, 10.0),
            hour(1, 20.0, 10.0),
            hour(2, 30.0, 10.0),
            hour(7, 200.0, 100.0),
            hour(8, 1000.0, 100.0),
        ];
        let (model, data) = ranges(&hours, None);
        assert_eq!((model.n, model.inside), (2, 0.5));
        assert!((model.width - 2.8 / 1.2).abs() < 1e-12);
        assert_eq!(data.inside, 0.0);
        assert_eq!(quantile(&[1.0, 2.0, 4.0], 0.75), Some(3.0));
        assert_eq!(quantile(&[], 0.5), None);
    }
}
