//! The rule of `docs/warnings-protocol.md`: which bad nights a method warns,
//! which it misses, and how many times it warns for nothing. Rivals are made
//! from SINCA readings, so only verdicts may leave the bench.

use crate::bench::Sample;
use crate::helps::{DRAWS, SEED, middle_95, split_mix};
use std::collections::BTreeMap;

/// Valid hours a station-night needs, out of 17.
pub const MIN_HOURS: usize = 13;
/// Fewer bad nights than this at a level: counts, no verdict.
pub const MIN_BAD_NIGHTS: usize = 10;
/// The official levels, µg/m³.
pub const LEVELS: [f64; 4] = [50.0, 80.0, 110.0, 170.0];

/// One station and night: the mean of what was measured and the mean of what
/// each method said, over the same valid hours.
#[derive(Clone, Debug)]
pub struct Row {
    /// Unique across the winters scored together.
    pub night: i64,
    /// A block of 7 nights, unique across the winters scored together.
    pub week: i64,
    pub station: usize,
    pub observed: f64,
    pub forecasts: Vec<f64>,
    /// What orders the nights when every method is given the same number of
    /// warnings. Normally the forecast itself.
    pub ranking: Vec<f64>,
}

/// Station-nights of the hours of `samples`. A station-night with fewer than
/// [`MIN_HOURS`] hours is left out for every method, since a sample exists only
/// where every forecast does.
pub fn rows(samples: &[Sample]) -> Vec<Row> {
    rows_ranked(samples, &|s| s.forecasts.clone())
}

/// As [`rows`], with `rank` giving, for each hour, what orders the methods in the
/// equal-warnings check (averaged over the same hours as the forecasts).
pub fn rows_ranked(samples: &[Sample], rank: &dyn Fn(&Sample) -> Vec<f64>) -> Vec<Row> {
    type Sums = (usize, f64, Vec<f64>, Vec<f64>);
    let mut sums: BTreeMap<(i64, usize), Sums> = BTreeMap::new();
    for s in samples {
        let e = sums.entry((s.night, s.station)).or_insert_with(|| {
            (
                0,
                0.0,
                vec![0.0; s.forecasts.len()],
                vec![0.0; s.forecasts.len()],
            )
        });
        e.0 += 1;
        e.1 += s.observed;
        for (t, f) in e.2.iter_mut().zip(&s.forecasts) {
            *t += f;
        }
        for (t, f) in e.3.iter_mut().zip(rank(s)) {
            *t += f;
        }
    }
    sums.into_iter()
        .filter(|(_, (n, ..))| *n >= MIN_HOURS)
        .map(|((night, station), (n, observed, forecasts, ranking))| {
            let n = n as f64;
            Row {
                night,
                week: night.div_euclid(7),
                station,
                observed: observed / n,
                forecasts: forecasts.iter().map(|f| f / n).collect(),
                ranking: ranking.iter().map(|f| f / n).collect(),
            }
        })
        .collect()
}

/// Station-nights that have some hours but fewer than [`MIN_HOURS`]: out for
/// every method, and said.
pub fn left_out(samples: &[Sample]) -> usize {
    let mut hours: BTreeMap<(i64, usize), usize> = BTreeMap::new();
    for s in samples {
        *hours.entry((s.night, s.station)).or_default() += 1;
    }
    hours.values().filter(|&&n| n < MIN_HOURS).count()
}

/// Missed and false alarms of `ours` minus those of `rival`, no interval.
pub fn points(rows: &[Row], ours: usize, rival: usize, level: f64) -> (f64, f64) {
    let (a, b) = (counts(rows, ours, level), counts(rows, rival, level));
    (
        a.missed as f64 - b.missed as f64,
        a.false_alarms as f64 - b.false_alarms as f64,
    )
}

/// Rule 4 of `more-winters-protocol.md`: a win or a loss over winters pooled
/// stands only if, in every winter, the count that decided it points the same
/// way and the other is not against it. `winters` holds [`points`] per winter.
pub fn same_sign(outcome: Outcome, pooled: &Verdict, winters: &[(f64, f64)]) -> Outcome {
    let by_missed = |w: &(f64, f64), sign: f64| w.0 * sign < 0.0 && w.1 * sign <= 0.0;
    let by_false = |w: &(f64, f64), sign: f64| w.1 * sign < 0.0 && w.0 * sign <= 0.0;
    let (sign, lower) = match outcome {
        Outcome::Wins => (1.0, Margin::lower as fn(&Margin) -> bool),
        Outcome::Loses => (-1.0, Margin::higher as fn(&Margin) -> bool),
        other => return other,
    };
    let missed = lower(&pooled.missed) && winters.iter().all(|w| by_missed(w, sign));
    let false_alarms = lower(&pooled.false_alarms) && winters.iter().all(|w| by_false(w, sign));
    if missed || false_alarms {
        outcome
    } else {
        Outcome::Tie
    }
}

/// Advice needs the win in missed nights, pooled and in every winter, with false
/// alarms not worse in any (`warnings-protocol.md`, amendment).
pub fn missed_everywhere(pooled: &Verdict, winters: &[(f64, f64)]) -> bool {
    pooled.missed.lower() && winters.iter().all(|w| w.0 < 0.0 && w.1 <= 0.0)
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Counts {
    pub bad: usize,
    pub right: usize,
    pub missed: usize,
    pub warned: usize,
    pub false_alarms: usize,
}

/// Method `k` warns when its night mean reaches the level.
pub fn counts(rows: &[Row], k: usize, level: f64) -> Counts {
    let mut c = Counts::default();
    for r in rows {
        let (bad, warns) = (r.observed >= level, r.forecasts[k] >= level);
        c.bad += usize::from(bad);
        c.warned += usize::from(warns);
        match (bad, warns) {
            (true, true) => c.right += 1,
            (true, false) => c.missed += 1,
            (false, true) => c.false_alarms += 1,
            (false, false) => {}
        }
    }
    c
}

/// Nights on which at least one station is bad.
pub fn bad_nights(rows: &[Row], level: f64) -> usize {
    let mut nights: Vec<i64> = rows
        .iter()
        .filter(|r| r.observed >= level)
        .map(|r| r.night)
        .collect();
    nights.dedup_by_key(|n| *n);
    nights.sort_unstable();
    nights.dedup();
    nights.len()
}

/// 95 % interval of a statistic of `rows`, drawing whole groups with replacement.
fn resampled(groups: &[Vec<&Row>], statistic: &dyn Fn(&[&Row]) -> f64) -> (f64, f64) {
    if groups.is_empty() {
        return (f64::NAN, f64::NAN);
    }
    let mut state = SEED;
    let draws = (0..DRAWS)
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

fn grouped<'a>(rows: &'a [Row], by: &dyn Fn(&Row) -> i64) -> Vec<Vec<&'a Row>> {
    let mut groups: BTreeMap<i64, Vec<&Row>> = BTreeMap::new();
    for r in rows {
        groups.entry(by(r)).or_default().push(r);
    }
    groups.into_values().collect()
}

/// Ours minus the rival, in a count: the value, and the interval drawing whole
/// nights and whole weeks.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Margin {
    pub point: f64,
    pub nights: (f64, f64),
    pub weeks: (f64, f64),
}

impl Margin {
    /// Lower, with both intervals wholly under zero.
    pub fn lower(&self) -> bool {
        self.nights.1 < 0.0 && self.weeks.1 < 0.0
    }
    /// Higher, with both intervals wholly over zero.
    pub fn higher(&self) -> bool {
        self.nights.0 > 0.0 && self.weeks.0 > 0.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Outcome {
    Wins,
    Loses,
    Tie,
    /// Too few bad nights at this level.
    CountsOnly,
}

/// Rule 2: ours wins if one of the two counts is lower on nights and on weeks
/// and the other is not higher in its point estimate; loses by the mirror.
pub fn decide(missed: &Margin, false_alarms: &Margin) -> Outcome {
    let wins = (missed.lower() && false_alarms.point <= 0.0)
        || (false_alarms.lower() && missed.point <= 0.0);
    let loses = (missed.higher() && false_alarms.point >= 0.0)
        || (false_alarms.higher() && missed.point >= 0.0);
    match (wins, loses) {
        (true, false) => Outcome::Wins,
        (false, true) => Outcome::Loses,
        _ => Outcome::Tie,
    }
}

/// Our hits, and the hits the rival gets when it is given as many warnings as we
/// gave, taking its highest `ranking` first. Within a tie the hits are the
/// expected ones of a random choice, never decided by the measurement.
pub fn equal_warnings(rows: &[Row], ours: usize, rival: usize, level: f64) -> (f64, f64) {
    let warned = counts(rows, ours, level);
    let mut order: Vec<&Row> = rows.iter().collect();
    order.sort_by(|a, b| b.ranking[rival].total_cmp(&a.ranking[rival]));
    let mut left = warned.warned as f64;
    let mut hits = 0.0;
    let mut i = 0;
    while i < order.len() && left > 0.0 {
        let value = order[i].ranking[rival];
        let end = order[i..]
            .iter()
            .position(|r| r.ranking[rival] != value)
            .map_or(order.len(), |p| i + p);
        let group = &order[i..end];
        let take = left.min(group.len() as f64);
        let bad = group.iter().filter(|r| r.observed >= level).count() as f64;
        hits += take * bad / group.len() as f64;
        left -= take;
        i = end;
    }
    (warned.right as f64, hits)
}

#[derive(Clone, Copy, Debug)]
pub struct Verdict {
    pub outcome: Outcome,
    pub missed: Margin,
    pub false_alarms: Margin,
    /// Our hits and the rival's at the same number of warnings.
    pub equal: (f64, f64),
    /// The check of equal warnings pointed the other way, and made it a tie.
    pub depends_on_how_often: bool,
}

fn margin(rows: &[Row], ours: usize, rival: usize, level: f64, of: fn(&Counts) -> usize) -> Margin {
    let gap = |drawn: &[&Row]| {
        let one = |k: usize| {
            let mut c = Counts::default();
            for r in drawn {
                let (bad, warns) = (r.observed >= level, r.forecasts[k] >= level);
                c.missed += usize::from(bad && !warns);
                c.false_alarms += usize::from(!bad && warns);
            }
            of(&c) as f64
        };
        one(ours) - one(rival)
    };
    let all: Vec<&Row> = rows.iter().collect();
    Margin {
        point: gap(&all),
        nights: resampled(&grouped(rows, &|r| r.night), &gap),
        weeks: resampled(&grouped(rows, &|r| r.week), &gap),
    }
}

/// Ours against one rival at one level, on the station-nights of `rows`.
pub fn compare(rows: &[Row], ours: usize, rival: usize, level: f64) -> Verdict {
    let missed = margin(rows, ours, rival, level, |c| c.missed);
    let false_alarms = margin(rows, ours, rival, level, |c| c.false_alarms);
    let equal = equal_warnings(rows, ours, rival, level);
    let mut outcome = decide(&missed, &false_alarms);
    let mut depends = false;
    if bad_nights(rows, level) < MIN_BAD_NIGHTS {
        outcome = Outcome::CountsOnly;
    } else if (outcome == Outcome::Wins && equal.1 > equal.0)
        || (outcome == Outcome::Loses && equal.1 < equal.0)
    {
        outcome = Outcome::Tie;
        depends = true;
    }
    Verdict {
        outcome,
        missed,
        false_alarms,
        equal,
        depends_on_how_often: depends,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(night: i64, observed: f64, forecasts: &[f64]) -> Row {
        Row {
            night,
            week: night.div_euclid(7),
            station: 0,
            observed,
            forecasts: forecasts.to_vec(),
            ranking: forecasts.to_vec(),
        }
    }

    /// 84 nights, one station; every third night is bad (100), the rest are 20.
    fn winter(ours: impl Fn(i64, bool) -> f64, rival: impl Fn(i64, bool) -> f64) -> Vec<Row> {
        (0..84)
            .map(|n| {
                let bad = n % 3 == 0;
                row(
                    n,
                    if bad { 100.0 } else { 20.0 },
                    &[ours(n, bad), rival(n, bad)],
                )
            })
            .collect()
    }

    fn sample(night: i64, hour: i64, station: usize, observed: f64, f: &[f64]) -> Sample {
        Sample {
            night,
            hour_of_night: hour,
            station,
            observed,
            forecasts: f.to_vec(),
        }
    }

    #[test]
    fn counts_match_a_hand_count() {
        // observed, forecast: bad & warned, bad & silent, fine & warned, fine & silent, bad & warned
        let r: Vec<Row> = [
            (90.0, 85.0),
            (95.0, 10.0),
            (30.0, 90.0),
            (30.0, 10.0),
            (80.0, 80.0),
        ]
        .iter()
        .enumerate()
        .map(|(i, &(o, f))| row(i as i64, o, &[f]))
        .collect();
        let c = counts(&r, 0, 80.0);
        assert_eq!(
            c,
            Counts {
                bad: 3,
                right: 2,
                missed: 1,
                warned: 3,
                false_alarms: 1
            }
        );
        // The level itself is bad and warns: 80 against 80 is in.
        assert_eq!(counts(&r, 0, 81.0).right, 1);
    }

    #[test]
    fn a_bad_night_counts_once_however_many_stations_are_bad() {
        let mut r = vec![
            row(0, 90.0, &[0.0]),
            row(0, 95.0, &[0.0]),
            row(1, 10.0, &[0.0]),
        ];
        r[1].station = 1;
        assert_eq!(bad_nights(&r, 80.0), 1);
        assert_eq!(bad_nights(&r, 99.0), 0);
    }

    #[test]
    fn hours_become_a_night_only_with_thirteen_of_them_and_over_the_same_hours() {
        let night = |hours: i64, station: usize| -> Vec<Sample> {
            (0..hours)
                .map(|h| sample(0, 18 + h, station, 100.0, &[60.0 + h as f64, 0.0]))
                .collect()
        };
        let mut s = night(12, 0);
        s.extend(night(13, 1));
        let r = rows(&s);
        assert_eq!(r.len(), 1, "12 hours is not a night");
        assert_eq!(r[0].station, 1);
        assert_eq!(r[0].observed, 100.0);
        // mean of 60..=72 is 66
        assert_eq!(r[0].forecasts, vec![66.0, 0.0]);
        assert_eq!(r[0].week, 0);
    }

    #[test]
    fn a_method_that_warns_the_bad_nights_beats_one_that_never_warns() {
        let r = winter(|_, bad| if bad { 100.0 } else { 20.0 }, |_, _| 0.0);
        let v = compare(&r, 0, 1, 80.0);
        assert_eq!(v.outcome, Outcome::Wins);
        assert_eq!(v.missed.point, -28.0);
        assert_eq!(v.false_alarms.point, 0.0);
        assert!(!v.depends_on_how_often);
        // The same, the other way round.
        assert_eq!(compare(&r, 1, 0, 80.0).outcome, Outcome::Loses);
    }

    #[test]
    fn the_same_forecast_is_a_tie_and_so_is_a_gain_that_changes_sign() {
        let same = winter(
            |_, bad| if bad { 100.0 } else { 20.0 },
            |_, bad| if bad { 100.0 } else { 20.0 },
        );
        assert_eq!(compare(&same, 0, 1, 80.0).outcome, Outcome::Tie);
        // Ours misses every bad night of the first half, the rival those of the second.
        let r = winter(
            |n, bad| {
                if bad && n < 42 {
                    0.0
                } else if bad {
                    100.0
                } else {
                    20.0
                }
            },
            |n, bad| {
                if bad && n >= 42 {
                    0.0
                } else if bad {
                    100.0
                } else {
                    20.0
                }
            },
        );
        let v = compare(&r, 0, 1, 80.0);
        assert_eq!(v.missed.point, 0.0);
        assert_eq!(v.outcome, Outcome::Tie);
    }

    #[test]
    fn the_rule_needs_nights_and_weeks_and_the_other_count_not_higher() {
        let m = |point: f64, nights: (f64, f64), weeks: (f64, f64)| Margin {
            point,
            nights,
            weeks,
        };
        let zero = m(0.0, (-1.0, 1.0), (-1.0, 1.0));
        let down = m(-5.0, (-8.0, -2.0), (-9.0, -1.0));
        let down_nights_only = m(-5.0, (-8.0, -2.0), (-9.0, 1.0));
        let up = m(5.0, (2.0, 8.0), (1.0, 9.0));
        assert_eq!(decide(&down, &zero), Outcome::Wins);
        assert_eq!(decide(&zero, &down), Outcome::Wins);
        assert_eq!(
            decide(&down_nights_only, &zero),
            Outcome::Tie,
            "weeks include zero"
        );
        assert_eq!(
            decide(&down, &m(1.0, (-1.0, 3.0), (-1.0, 3.0))),
            Outcome::Tie,
            "the other is higher"
        );
        assert_eq!(
            decide(&down, &up),
            Outcome::Tie,
            "fewer misses, many more false alarms"
        );
        assert_eq!(decide(&up, &zero), Outcome::Loses);
        assert_eq!(
            decide(&up, &m(-1.0, (-3.0, 1.0), (-3.0, 1.0))),
            Outcome::Tie
        );
        assert_eq!(decide(&zero, &zero), Outcome::Tie);
    }

    #[test]
    fn equal_warnings_count_ties_as_a_random_draw() {
        // Ours warns 2 of 4. The rival's four forecasts are all the same; 2 are bad.
        let r: Vec<Row> = [
            (100.0, 90.0, 5.0),
            (100.0, 90.0, 5.0),
            (10.0, 10.0, 5.0),
            (10.0, 10.0, 5.0),
        ]
        .iter()
        .enumerate()
        .map(|(i, &(o, a, b))| row(i as i64, o, &[a, b]))
        .collect();
        assert_eq!(equal_warnings(&r, 0, 1, 80.0), (2.0, 1.0));
        // A rival that ranks the two bad nights first gets both.
        let mut r2 = r.clone();
        r2[0].ranking[1] = 9.0;
        r2[1].ranking[1] = 8.0;
        assert_eq!(equal_warnings(&r2, 0, 1, 80.0), (2.0, 2.0));
        // Ranking is not the measurement: reversing it gives the clean nights first.
        r2[0].ranking[1] = 1.0;
        r2[1].ranking[1] = 1.0;
        r2[2].ranking[1] = 9.0;
        r2[3].ranking[1] = 8.0;
        assert_eq!(equal_warnings(&r2, 0, 1, 80.0), (2.0, 0.0));
    }

    #[test]
    fn a_win_that_only_comes_from_warning_more_is_a_tie() {
        // The rival never reaches the level, so it misses everything; yet ranked by its
        // own numbers it separates bad nights from fine ones perfectly.
        let r = winter(
            |_, bad| if bad { 100.0 } else { 20.0 },
            |_, bad| if bad { 60.0 } else { 20.0 },
        );
        let v = compare(&r, 0, 1, 80.0);
        assert_eq!(v.equal, (28.0, 28.0));
        assert_eq!(
            v.outcome,
            Outcome::Wins,
            "equal hits are not a reason to withdraw it"
        );
        // Now the rival warns on the wrong nights (28 false alarms, every bad night
        // missed) while its ranking, kept apart, is perfect. We warn 20 bad nights
        // and 8 wrong ones: fewer misses and fewer false alarms at the official
        // level, but given as many warnings as we gave, the rival would get 28
        // hits against our 20.
        let mut r = winter(
            |n, bad| {
                if (bad && n < 60) || (n % 3 == 1 && n < 24) {
                    100.0
                } else {
                    20.0
                }
            },
            |n, _| if n % 3 == 1 { 90.0 } else { 20.0 },
        );
        for x in &mut r {
            x.ranking[1] = if x.observed >= 80.0 { 100.0 } else { 20.0 };
        }
        let v = compare(&r, 0, 1, 80.0);
        assert_eq!((v.missed.point, v.false_alarms.point), (-20.0, -20.0));
        assert_eq!(v.equal, (20.0, 28.0));
        assert_eq!(v.outcome, Outcome::Tie);
        assert!(v.depends_on_how_often);
    }

    #[test]
    fn a_level_with_few_bad_nights_gets_counts_and_no_verdict() {
        let r: Vec<Row> = (0..84)
            .map(|n| {
                let bad = n % 12 == 0;
                row(
                    n,
                    if bad { 100.0 } else { 20.0 },
                    &[if bad { 100.0 } else { 20.0 }, 0.0],
                )
            })
            .collect();
        assert_eq!(bad_nights(&r, 80.0), 7);
        assert_eq!(compare(&r, 0, 1, 80.0).outcome, Outcome::CountsOnly);
        assert_eq!(counts(&r, 0, 80.0).right, 7);
    }

    #[test]
    fn the_interval_is_the_same_every_time() {
        let r = winter(
            |n, bad| if bad && n % 2 == 0 { 100.0 } else { 20.0 },
            |n, bad| if bad && n % 5 != 0 { 100.0 } else { 20.0 },
        );
        let (a, b) = (compare(&r, 0, 1, 80.0), compare(&r, 0, 1, 80.0));
        assert_eq!(a.missed, b.missed);
        assert_eq!(a.false_alarms, b.false_alarms);
    }

    #[test]
    fn a_win_over_winters_pooled_needs_every_winter_to_point_the_same_way() {
        // Two winters of 84 nights (ids that do not meet): ours warns the bad
        // nights, the rival never.
        let mut r = winter(|_, bad| if bad { 100.0 } else { 20.0 }, |_, _| 0.0);
        let second: Vec<Row> = r
            .iter()
            .cloned()
            .map(|x| Row {
                night: x.night + 196,
                week: x.week + 28,
                ..x
            })
            .collect();
        r.extend(second);
        let v = compare(&r, 0, 1, 80.0);
        assert_eq!(v.outcome, Outcome::Wins);
        // Each winter on its own: -28 missed, 0 false alarms.
        assert_eq!(
            same_sign(v.outcome, &v, &[(-28.0, 0.0), (-28.0, 0.0)]),
            Outcome::Wins
        );
        // One winter where ours misses more, or warns more for nothing, is a tie.
        assert_eq!(
            same_sign(v.outcome, &v, &[(-56.0, 0.0), (3.0, 0.0)]),
            Outcome::Tie
        );
        assert_eq!(
            same_sign(v.outcome, &v, &[(-56.0, 0.0), (0.0, 0.0)]),
            Outcome::Tie,
            "zero is not the same way"
        );
        assert_eq!(
            same_sign(v.outcome, &v, &[(-30.0, 0.0), (-26.0, 2.0)]),
            Outcome::Tie
        );
        // A loss is held to the same rule, mirrored; ties and counts stay as they are.
        let lost = compare(&r, 1, 0, 80.0);
        assert_eq!(lost.outcome, Outcome::Loses);
        assert_eq!(
            same_sign(lost.outcome, &lost, &[(28.0, 0.0), (28.0, 0.0)]),
            Outcome::Loses
        );
        assert_eq!(
            same_sign(lost.outcome, &lost, &[(28.0, 0.0), (-1.0, 0.0)]),
            Outcome::Tie
        );
        assert_eq!(same_sign(Outcome::Tie, &v, &[(-28.0, 0.0)]), Outcome::Tie);
        assert_eq!(
            same_sign(Outcome::CountsOnly, &v, &[(-28.0, 0.0)]),
            Outcome::CountsOnly
        );
    }

    #[test]
    fn advice_needs_the_missed_win_in_every_winter() {
        let under = Margin {
            point: -5.0,
            nights: (-8.0, -2.0),
            weeks: (-9.0, -1.0),
        };
        let across = Margin {
            point: 0.0,
            nights: (-3.0, 3.0),
            weeks: (-4.0, 4.0),
        };
        let verdict = |missed, false_alarms| Verdict {
            outcome: Outcome::Wins,
            missed,
            false_alarms,
            equal: (1.0, 0.0),
            depends_on_how_often: false,
        };
        let by_missed = verdict(under, across);
        assert!(missed_everywhere(&by_missed, &[(-9.0, -5.0), (-1.0, 0.0)]));
        // One winter where the missed nights do not fall: a win in false alarms
        // may stand, advice may not.
        assert!(!missed_everywhere(&by_missed, &[(-9.0, -5.0), (0.0, -4.0)]));
        assert!(!missed_everywhere(&by_missed, &[(-9.0, 0.0), (-1.0, 2.0)]));
        // Missed nights not clearly lower when pooled: never.
        let by_false = verdict(across, under);
        assert!(!missed_everywhere(&by_false, &[(-9.0, -5.0), (-1.0, 0.0)]));
        // A win only in false alarms stands as a win if every winter agrees, but
        // not if the pooled missed nights are no lower and the winters only
        // seem to point down in them.
        assert_eq!(
            same_sign(Outcome::Wins, &by_false, &[(0.0, -5.0), (0.0, -4.0)]),
            Outcome::Wins
        );
        let neither = verdict(across, across);
        assert_eq!(
            same_sign(Outcome::Wins, &neither, &[(-5.0, 0.0), (-5.0, 0.0)]),
            Outcome::Tie
        );
    }

    #[test]
    fn points_and_left_out_match_a_hand_count() {
        let r = vec![
            row(0, 90.0, &[100.0, 0.0]),
            row(1, 90.0, &[100.0, 100.0]),
            row(2, 10.0, &[100.0, 0.0]),
        ];
        // Ours misses none; the rival misses one bad night and warns for nothing never.
        assert_eq!(points(&r, 0, 1, 80.0), (-1.0, 1.0));
        // Nights with 12 hours and 13 hours, and one with a single hour.
        let hours = |night: i64, n: i64| -> Vec<Sample> {
            (0..n)
                .map(|h| sample(night, 18 + h, 0, 50.0, &[1.0]))
                .collect()
        };
        let mut s = hours(0, 12);
        s.extend(hours(1, 13));
        s.extend(hours(2, 1));
        assert_eq!(left_out(&s), 2);
        assert_eq!(rows(&s).len(), 1);
    }

    #[test]
    fn the_ranking_given_is_used_and_not_the_forecast() {
        let s: Vec<Sample> = (0..13)
            .map(|h| sample(0, 18 + h, 0, 100.0, &[10.0, 20.0]))
            .collect();
        let r = rows_ranked(&s, &|_| vec![1.0, 7.0]);
        assert_eq!(r[0].forecasts, vec![10.0, 20.0]);
        assert_eq!(r[0].ranking, vec![1.0, 7.0]);
    }
}
