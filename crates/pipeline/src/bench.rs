//! The evaluation bench: every winter night, hour by hour and station by
//! station, against rivals that need no model of ours.
//!
//! A forecast is taken to be issued at local noon for the night that follows,
//! 18:00 to 10:00. Nothing fitted here ever sees the night it is scored on, and
//! the test winter is never used to fit anything.

use std::collections::BTreeMap;

/// Hourly values keyed by UTC seconds, one map per station.
pub type Series = Vec<BTreeMap<i64, f32>>;

/// Local hours of a night, counted from the midnight that opens its first day.
pub const NIGHT: std::ops::RangeInclusive<i64> = 18..=34;
/// An hour at or above this is a bad hour, µg/m³. Our own choice: the level at
/// which Chile's daily norm declares an alert, applied to a single hour.
pub const BAD_UGM3: f64 = 80.0;

/// One run of `docs/bench-protocol.md`: the settings of the model that change.
#[derive(Clone, Copy)]
pub struct Candidate {
    pub name: char,
    /// Least friction velocity, m/s.
    pub min_ustar: f32,
    /// Least mixing height, m.
    pub min_mixing_m: f32,
    /// Largest inverse Obukhov length, 1/m.
    pub max_inv_l: f32,
    /// Least Lagrangian time scale in stable air, s.
    pub min_tl_h: f32,
    pub stable_tw_factor: f32,
}

const fn calm(name: char, min_ustar: f32, min_mixing_m: f32, max_inv_l: f32) -> Candidate {
    Candidate {
        name,
        min_ustar,
        min_mixing_m,
        max_inv_l,
        min_tl_h: 0.0,
        stable_tw_factor: 1.0,
    }
}

/// A to E are the settings for calm air that `motor` fixed before any was scored
/// here (A is the model as it was). B had the lowest error on the choosing weeks;
/// F adds the 30 s floor to it and G the vertical factor as well.
pub const CANDIDATES: [Candidate; 7] = [
    calm('A', 0.05, 0.0, f32::INFINITY),
    calm('B', 0.05, 100.0, f32::INFINITY),
    calm('C', 0.10, 100.0, 0.033),
    calm('D', 0.15, 100.0, 0.01),
    calm('E', 0.20, 150.0, 0.01),
    Candidate {
        min_tl_h: 30.0,
        ..calm('F', 0.05, 100.0, f32::INFINITY)
    },
    Candidate {
        min_tl_h: 30.0,
        stable_tw_factor: 1.5,
        ..calm('G', 0.05, 100.0, f32::INFINITY)
    },
];

/// Whether a night is one that choices are made on: every other week, so that
/// neighbouring nights, which look alike, mostly fall on the same side.
pub fn chooses(night: i64) -> bool {
    (night / 7) % 2 == 0
}

/// Everything known about one winter.
pub struct Winter {
    /// UTC of local midnight of the first evening.
    pub first: i64,
    pub nights: i64,
    pub observed: Series,
    /// CAMS total PM2.5 near the city, the same for every station.
    pub cams: BTreeMap<i64, f32>,
    /// Our model at each station, when it has been run.
    pub model: Option<Series>,
}

/// One station and hour with the measurement and what each forecast said.
#[derive(Clone)]
pub struct Sample {
    /// Nights since the first one of the winter.
    pub night: i64,
    pub hour_of_night: i64,
    /// Index into [`Winter::observed`].
    pub station: usize,
    pub observed: f64,
    pub forecasts: Vec<f64>,
}

/// Sum of measurements and of one forecast, and how many pairs.
#[derive(Clone, Copy, Default)]
struct Totals {
    observed: f64,
    forecast: f64,
    n: u32,
}

impl Totals {
    fn add(&mut self, observed: f64, forecast: f64) {
        self.observed += observed;
        self.forecast += forecast;
        self.n += 1;
    }
    fn without(mut self, part: Totals) -> Totals {
        self.observed -= part.observed;
        self.forecast -= part.forecast;
        self.n -= part.n;
        self
    }
}

/// Measurements of one hour of one night, with a forecast to compare.
fn pairs(
    winter: &Winter,
    time: i64,
    forecast: &dyn Fn(usize, i64) -> Option<f64>,
) -> Vec<(usize, f64, f64)> {
    (0..winter.observed.len())
        .filter_map(|s| {
            let observed = f64::from(*winter.observed[s].get(&time)?);
            Some((s, observed, forecast(s, time)?))
        })
        .collect()
}

/// Totals by hour of night and station over a whole winter.
fn fit(
    winter: &Winter,
    forecast: &dyn Fn(usize, i64) -> Option<f64>,
) -> BTreeMap<(i64, usize), Totals> {
    let mut out: BTreeMap<(i64, usize), Totals> = BTreeMap::new();
    for night in 0..winter.nights {
        for h in NIGHT {
            let time = winter.first + night * 86_400 + h * 3600;
            for (s, observed, value) in pairs(winter, time, forecast) {
                out.entry((h, s)).or_default().add(observed, value);
            }
        }
    }
    out
}

fn cams_of(w: &Winter) -> impl Fn(usize, i64) -> Option<f64> + '_ {
    |_, t| w.cams.get(&t).map(|v| f64::from(*v))
}

fn model_of(w: &Winter) -> impl Fn(usize, i64) -> Option<f64> + '_ {
    |s, t| w.model.as_ref()?[s].get(&t).map(|v| f64::from(*v))
}

/// Names of the forecasts, in the order of `Sample::forecasts`.
pub fn names(with_model: bool) -> Vec<&'static str> {
    let mut out = vec!["persistence", "hourly mean", "CAMS", "CAMS x hour factor"];
    if with_model {
        out.extend(["bruma", "bruma x hour factor"]);
    }
    out
}

/// Scores `scored` with everything fitted on `calibration`. When both are the
/// same winter, each night is left out of its own fit. Only hours for which
/// every forecast exists are kept, so that all are scored on the same ones.
pub fn samples(calibration: &Winter, scored: &Winter) -> Vec<Sample> {
    let same = calibration.first == scored.first;
    let with_model = calibration.model.is_some() && scored.model.is_some();
    let hourly = fit(calibration, &|_, _| Some(0.0));
    let cams = fit(calibration, &cams_of(calibration));
    let model = fit(calibration, &model_of(calibration));

    // Sum over stations of the measurements over sum of the forecast.
    let factor = |table: &BTreeMap<(i64, usize), Totals>, h: i64, held: &[(usize, f64, f64)]| {
        let all = table
            .range((h, 0)..(h + 1, 0))
            .fold(Totals::default(), |a, (_, t)| Totals {
                observed: a.observed + t.observed,
                forecast: a.forecast + t.forecast,
                n: a.n + t.n,
            });
        let out = held.iter().fold(Totals::default(), |mut a, &(_, o, f)| {
            a.add(o, f);
            a
        });
        let rest = all.without(out);
        (rest.forecast > 0.0).then_some(rest.observed / rest.forecast)
    };

    let mut out = Vec::new();
    for night in 0..scored.nights {
        for h in NIGHT {
            let time = scored.first + night * 86_400 + h * 3600;
            let held_cams = if same {
                pairs(scored, time, &cams_of(scored))
            } else {
                Vec::new()
            };
            let held_model = if same {
                pairs(scored, time, &model_of(scored))
            } else {
                Vec::new()
            };
            for (s, series) in scored.observed.iter().enumerate() {
                let Some(&observed) = series.get(&time) else {
                    continue;
                };
                let observed = f64::from(observed);
                let forecasts = (|| {
                    let yesterday = f64::from(*series.get(&(time - 86_400))?);
                    let mut mean = *hourly.get(&(h, s))?;
                    if same {
                        let mut own = Totals::default();
                        own.add(observed, 0.0);
                        mean = mean.without(own);
                    }
                    if mean.n == 0 {
                        return None;
                    }
                    let c = cams_of(scored)(s, time)?;
                    let mut all = vec![
                        yesterday,
                        mean.observed / f64::from(mean.n),
                        c,
                        c * factor(&cams, h, &held_cams)?,
                    ];
                    if with_model {
                        let m = model_of(scored)(s, time)?;
                        all.extend([m, m * factor(&model, h, &held_model)?]);
                    }
                    Some(all)
                })();
                if let Some(forecasts) = forecasts {
                    out.push(Sample {
                        night,
                        hour_of_night: h,
                        station: s,
                        observed,
                        forecasts,
                    });
                }
            }
        }
    }
    out
}

/// How one forecast did.
#[derive(Debug, PartialEq)]
pub struct Score {
    pub n: usize,
    pub rmse: f64,
    pub mae: f64,
    /// Forecast minus measured.
    pub bias: f64,
    /// Share of bad hours that were announced.
    pub hit_rate: f64,
    /// Share of announced hours that were not bad.
    pub false_alarms: f64,
    /// Hits over hits, misses and false alarms together.
    pub csi: f64,
}

/// The one number that, multiplying forecast `k`, gives the least squared
/// error over the samples that pass `keep`. The model is proportional to what
/// the stoves emit, so this is also a correction of the emissions.
pub fn emission_factor(samples: &[Sample], k: usize, keep: &dyn Fn(&Sample) -> bool) -> f64 {
    let (top, bottom) = samples
        .iter()
        .filter(|s| keep(s))
        .fold((0.0, 0.0), |(a, b), s| {
            let f = s.forecasts[k];
            (a + f * s.observed, b + f * f)
        });
    top / bottom
}

/// Scores forecast `k`, times `scale`, over the samples that pass `keep`.
pub fn score(samples: &[Sample], k: usize, scale: f64, keep: &dyn Fn(&Sample) -> bool) -> Score {
    let (mut n, mut square, mut abs, mut bias) = (0usize, 0.0, 0.0, 0.0);
    let (mut hits, mut misses, mut false_alarms) = (0u32, 0u32, 0u32);
    for s in samples.iter().filter(|s| keep(s)) {
        let forecast = scale * s.forecasts[k];
        let error = forecast - s.observed;
        n += 1;
        square += error * error;
        abs += error.abs();
        bias += error;
        match (s.observed >= BAD_UGM3, forecast >= BAD_UGM3) {
            (true, true) => hits += 1,
            (true, false) => misses += 1,
            (false, true) => false_alarms += 1,
            (false, false) => {}
        }
    }
    let share = |a: u32, b: u32| f64::from(a) / f64::from(b);
    let count = n as f64;
    Score {
        n,
        rmse: (square / count).sqrt(),
        mae: abs / count,
        bias: bias / count,
        hit_rate: share(hits, hits + misses),
        false_alarms: share(false_alarms, hits + false_alarms),
        csi: share(hits, hits + misses + false_alarms),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Two stations, `level(night)` everywhere, CAMS at half of it.
    fn winter(first: i64, nights: i64, level: impl Fn(i64) -> f32) -> Winter {
        let mut observed = vec![BTreeMap::new(), BTreeMap::new()];
        let mut cams = BTreeMap::new();
        for night in -1..nights {
            for h in NIGHT {
                let time = first + night * 86_400 + h * 3600;
                for station in &mut observed {
                    station.insert(time, level(night));
                }
                cams.insert(time, level(night) / 2.0);
            }
        }
        Winter {
            first,
            nights,
            observed,
            cams,
            model: None,
        }
    }

    #[test]
    fn weeks_alternate_from_the_first_night() {
        // Night 0 is 2 April (`bruma-eval`), night 7 is 9 April.
        assert!(chooses(0) && chooses(6) && !chooses(7) && !chooses(13) && chooses(14));
    }

    #[test]
    fn a_night_is_left_out_of_its_own_fit() {
        let w = winter(0, 3, |night| {
            [40.0, 100.0, 10.0, 70.0][(night + 1) as usize]
        });
        let s = samples(&w, &w);
        assert_eq!(s.len(), 3 * 17 * 2);
        // First night measures 100: yesterday said 40, the other nights 10 and 70.
        assert_eq!(s[0].observed, 100.0);
        assert_eq!(s[0].forecasts[0], 40.0);
        assert!((s[0].forecasts[1] - 40.0).abs() < 1e-9);
        // CAMS is half of what was measured in every other night, so x2.
        assert!((s[0].forecasts[3] - 100.0).abs() < 1e-9);
    }

    #[test]
    fn the_test_winter_does_not_fit_anything() {
        let calibration = winter(0, 2, |_| 20.0);
        let test = winter(1_000 * 86_400, 2, |_| 200.0);
        let s = samples(&calibration, &test);
        assert!(s.iter().all(|s| s.forecasts[1] == 20.0));
        assert!(s.iter().all(|s| (s.forecasts[3] - 200.0).abs() < 1e-9));
    }

    #[test]
    fn the_emission_factor_uses_only_the_nights_given() {
        let sample = |night, observed, forecast| Sample {
            station: 0,
            night,
            hour_of_night: 20,
            observed,
            forecasts: vec![forecast],
        };
        let s = [sample(0, 30.0, 10.0), sample(7, 500.0, 10.0)];
        assert_eq!(emission_factor(&s, 0, &|s| chooses(s.night)), 3.0);
        assert_eq!(score(&s, 0, 3.0, &|s| chooses(s.night)).rmse, 0.0);
    }

    #[test]
    fn scores_match_a_hand_count() {
        let sample = |observed, forecast| Sample {
            station: 0,
            night: 0,
            hour_of_night: 20,
            observed,
            forecasts: vec![forecast],
        };
        let s = [
            sample(100.0, 90.0),
            sample(100.0, 20.0),
            sample(10.0, 90.0),
            sample(10.0, 10.0),
        ];
        let got = score(&s, 0, 1.0, &|_| true);
        assert_eq!(got.n, 4);
        assert_eq!((got.mae, got.bias), (42.5, -2.5));
        assert!((got.rmse - (12_900.0f64 / 4.0).sqrt()).abs() < 1e-12);
        assert_eq!((got.hit_rate, got.false_alarms), (0.5, 0.5));
        assert!((got.csi - 1.0 / 3.0).abs() < 1e-12);
    }
}
