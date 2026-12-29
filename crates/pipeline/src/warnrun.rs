//! Feeds the winters to [`crate::warn`]: what `docs/warnings-protocol.md` asks
//! for, over the 2025 report weeks (calibration) and then over the winters of
//! `docs/more-winters-protocol.md`, each with everything fitted on the choosing
//! weeks of 2025 and nothing fitted again. Rivals are made from SINCA readings:
//! this prints on the bench, and only verdicts may leave it.

use crate::background::{NAMES, with_background_for};
use crate::bench::{NIGHT, Sample, Winter, chooses, samples};
use crate::warn::{
    LEVELS, MIN_BAD_NIGHTS, Outcome, Row, Verdict, bad_nights, compare, counts, left_out,
    missed_everywhere, points, rows_ranked, same_sign,
};
use std::collections::BTreeMap;

/// Index in [`NAMES`] of what the page would show: the model plus the floor.
pub const OURS: usize = 6;
/// The methods it is held against: yesterday, hourly mean, both CAMS forms,
/// last hour, and the model alone.
pub const RIVALS: [usize; 6] = [0, 1, 2, 3, 4, 5];
/// The hourly mean, whose ranking comes from the choosing weeks.
const HOURLY_MEAN: usize = 1;
/// Nights between winters, a multiple of 7, so that no week is shared.
pub const WINTER_SPAN: i64 = 196;
/// The level the page leads with.
pub const HEADLINE: f64 = 80.0;

/// The station-nights of one winter.
pub struct WinterRows {
    pub label: String,
    pub rows: Vec<Row>,
    /// Station-nights with some reading that are not scored: too few hours, or a
    /// method missing in all of them.
    pub left_out: usize,
    /// Nights left out for lack of the CAMS floor.
    pub without_floor: usize,
}

/// Mean measurement of each station and hour of night over the choosing weeks of
/// `calibration`: the same for every night, so that its forecasts tie.
fn choosing_means(calibration: &Winter) -> BTreeMap<(usize, i64), f64> {
    let mut sums: BTreeMap<(usize, i64), (f64, f64)> = BTreeMap::new();
    for s in samples(calibration, calibration)
        .iter()
        .filter(|s| chooses(s.night))
    {
        let e = sums.entry((s.station, s.hour_of_night)).or_default();
        e.0 += s.observed;
        e.1 += 1.0;
    }
    sums.into_iter().map(|(k, (a, n))| (k, a / n)).collect()
}

/// Station-nights of `scored`, every method fitted on `calibration`. With
/// `report_weeks_only`, the choosing weeks are dropped (the winter that was fitted).
/// `index` places the winter among those pooled, so that nights and weeks stay unique.
pub fn winter_rows(
    label: &str,
    calibration: &Winter,
    scored: &Winter,
    index: i64,
    report_weeks_only: bool,
) -> WinterRows {
    let fit = with_background_for(calibration, scored);
    let table = choosing_means(calibration);
    let kept: Vec<Sample> = fit
        .samples
        .iter()
        .filter(|s| !report_weeks_only || !chooses(s.night))
        .map(|s| Sample {
            night: s.night + index * WINTER_SPAN,
            ..s.clone()
        })
        .collect();
    let rank = |s: &Sample| {
        let mut r = s.forecasts.clone();
        if let Some(&mean) = table.get(&(s.station, s.hour_of_night)) {
            r[HOURLY_MEAN] = mean;
        }
        r
    };
    let rows = rows_ranked(&kept, &rank);
    let with_reading = with_reading(scored, report_weeks_only);
    WinterRows {
        label: label.to_string(),
        left_out: with_reading.saturating_sub(rows.len()).max(left_out(&kept)),
        rows,
        without_floor: fit.without_floor,
    }
}

/// Station-nights of the winter with any night-hour reading (report weeks only
/// if asked): what could have been scored.
fn with_reading(w: &Winter, report_weeks_only: bool) -> usize {
    (0..w.observed.len())
        .map(|s| {
            (0..w.nights)
                .filter(|&n| !report_weeks_only || !chooses(n))
                .filter(|&n| {
                    NIGHT
                        .clone()
                        .any(|h| w.observed[s].contains_key(&(w.first + n * 86_400 + h * 3600)))
                })
                .count()
        })
        .sum()
}

/// The winters that scored at least one night, and a line for each that did not,
/// with what it left out: it says nothing, so it cannot veto the others, but it
/// is not lost.
fn scored_winters<'a>(all: &[&'a WinterRows]) -> (Vec<&'a WinterRows>, Vec<String>) {
    let silent = all
        .iter()
        .filter(|w| w.rows.is_empty())
        .map(|w| {
            format!(
                "{}: no night scored; listed, and left out of the agreement. Station-nights left out: {}; nights without a floor: {}.",
                w.label, w.left_out, w.without_floor
            )
        })
        .collect();
    (
        all.iter().copied().filter(|w| !w.rows.is_empty()).collect(),
        silent,
    )
}

/// One rival at one level over winters: the verdict as the rules leave it, and
/// whether it would allow advice (a win in missed nights in every winter).
fn judged(
    each: &[&WinterRows],
    rows: &[Row],
    level: f64,
    rival: usize,
) -> (Verdict, Outcome, bool) {
    let v = compare(rows, OURS, rival, level);
    let apart: Vec<(f64, f64)> = each
        .iter()
        .map(|w| points(&w.rows, OURS, rival, level))
        .collect();
    let outcome = same_sign(v.outcome, &v, &apart);
    let advice = outcome == Outcome::Wins && missed_everywhere(&v, &apart);
    (v, outcome, advice)
}

fn word(o: Outcome) -> &'static str {
    match o {
        Outcome::Wins => "wins",
        Outcome::Loses => "loses",
        Outcome::Tie => "tie",
        Outcome::CountsOnly => "counts only",
    }
}

/// What a set of winters says, level by level. `each` holds the winters of
/// `rows` apart, for the rule that they must agree.
fn levels(title: &str, all: &[&WinterRows]) {
    let (each, silent) = scored_winters(all);
    for line in &silent {
        println!("\n{line}");
    }
    let each = &each[..];
    let rows: Vec<Row> = each.iter().flat_map(|w| w.rows.iter().cloned()).collect();
    let mut nights: Vec<i64> = rows.iter().map(|r| r.night).collect();
    nights.dedup();
    println!(
        "\n{title}: {} station-nights over {} nights; left out for too few hours: {}; nights without a floor: {}.",
        rows.len(),
        nights.len(),
        all.iter().map(|w| w.left_out).sum::<usize>(),
        all.iter().map(|w| w.without_floor).sum::<usize>(),
    );
    for w in each {
        let (f, o) = w.rows.iter().fold((0.0, 0.0), |a, r| {
            (a.0 + r.forecasts[OURS], a.1 + r.observed)
        });
        println!(
            "  {}: {} station-nights; {} over measured {:.2} (inventory check 0.6 to 1.1)",
            w.label,
            w.rows.len(),
            NAMES[OURS],
            f / o
        );
    }
    for level in LEVELS {
        let bad = bad_nights(&rows, level);
        let ours = counts(&rows, OURS, level);
        println!(
            "  level {level}{}: {bad} nights with a bad station (under {MIN_BAD_NIGHTS}: counts only); {}: bad {}, warned right {}, missed {}, warnings {}, false alarms {}",
            if level == HEADLINE { " (headline)" } else { "" },
            NAMES[OURS],
            ours.bad,
            ours.right,
            ours.missed,
            ours.warned,
            ours.false_alarms
        );
        for rival in RIVALS {
            let c = counts(&rows, rival, level);
            let (v, outcome, advice) = judged(each, &rows, level, rival);
            let note = if outcome != v.outcome {
                " (the winters do not agree)"
            } else if outcome == Outcome::Wins && !advice {
                " (a win, but not in missed nights in every winter: advice is not allowed)"
            } else if v.depends_on_how_often {
                " (depends on how often it warns)"
            } else {
                ""
            };
            println!(
                "    vs {:<19} {:<11}{note} their bad {} right {} missed {} warnings {} false {}; missed {:+.0} (nights {:+.0} {:+.0}, weeks {:+.0} {:+.0}), false {:+.0} (nights {:+.0} {:+.0}, weeks {:+.0} {:+.0}); equal warnings: ours {:.1} theirs {:.1}",
                NAMES[rival],
                word(outcome),
                c.bad,
                c.right,
                c.missed,
                c.warned,
                c.false_alarms,
                v.missed.point,
                v.missed.nights.0,
                v.missed.nights.1,
                v.missed.weeks.0,
                v.missed.weeks.1,
                v.false_alarms.point,
                v.false_alarms.nights.0,
                v.false_alarms.nights.1,
                v.false_alarms.weeks.0,
                v.false_alarms.weeks.1,
                v.equal.0,
                v.equal.1
            );
        }
    }
}

/// The report weeks of the calibration winter, then the other winters pooled.
pub fn report(calibration: &WinterRows, others: &[WinterRows]) {
    println!("Bad nights (docs/warnings-protocol.md). Counts of rivals are bench only.");
    levels(
        "Calibration, report weeks of the calibration winter (already seen, not a test)",
        &[calibration],
    );
    if others.is_empty() {
        println!("\nNo other winter given.");
        return;
    }
    levels(
        "Winters not seen, pooled; the winters must agree",
        &others.iter().collect::<Vec<_>>(),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A winter of `nights` nights, one station. Readings, CAMS and model are
    /// functions of the hour; `scale` multiplies the model.
    fn winter(first: i64, nights: i64, observed: f32, scale: f32) -> Winter {
        let series = |of: &dyn Fn(i64) -> f32| -> BTreeMap<i64, f32> {
            (-48..nights * 24 + 48)
                .map(|h| (first + h * 3600, of(h)))
                .collect()
        };
        Winter {
            first,
            nights,
            observed: vec![series(&|h| observed + (h.rem_euclid(5)) as f32)],
            cams: series(&|h| (5 + h.rem_euclid(11)) as f32),
            model: Some(vec![series(&|h| scale * (1 + h.rem_euclid(7)) as f32)]),
        }
    }

    #[test]
    fn the_calibration_stands_and_the_scored_winter_is_not_fitted_again() {
        let cal = winter(0, 28, 40.0, 1.0);
        let same = with_background_for(&cal, &cal);
        let doubled = with_background_for(&cal, &winter(400 * 86_400, 28, 40.0, 2.0));
        // The model alone has one factor fitted on the calibration: its forecast
        // doubles with the model. Fitted again on the scored winter, the factor
        // would halve and the two would agree.
        let (a, b): (Vec<f64>, Vec<f64>) = (
            same.samples.iter().map(|s| s.forecasts[5]).collect(),
            doubled.samples.iter().map(|s| s.forecasts[5]).collect(),
        );
        assert!(!a.is_empty() && a.len() == b.len());
        for (x, y) in a.iter().zip(&b) {
            assert!((2.0 * x - y).abs() < 1e-9, "{x} {y}");
        }
        assert_eq!(same.floor, doubled.floor);
    }

    #[test]
    fn report_weeks_only_keeps_the_weeks_that_chose_nothing() {
        let cal = winter(0, 28, 40.0, 1.0);
        let all = winter_rows("a", &cal, &cal, 0, false);
        let report = winter_rows("a", &cal, &cal, 0, true);
        let weeks = |w: &WinterRows| {
            let mut v: Vec<i64> = w.rows.iter().map(|r| r.week).collect();
            v.dedup();
            v
        };
        assert_eq!(weeks(&all), vec![0, 1, 2, 3]);
        assert_eq!(weeks(&report), vec![1, 3]);
    }

    #[test]
    fn winters_pooled_share_no_night_and_no_week() {
        let cal = winter(0, 28, 40.0, 1.0);
        let a = winter_rows("a", &cal, &cal, 0, false);
        let b = winter_rows("b", &cal, &cal, 1, false);
        let nights = |w: &WinterRows| -> Vec<i64> { w.rows.iter().map(|r| r.night).collect() };
        let weeks = |w: &WinterRows| -> Vec<i64> { w.rows.iter().map(|r| r.week).collect() };
        for (x, y) in [(nights(&a), nights(&b)), (weeks(&a), weeks(&b))] {
            assert!(x.iter().all(|n| !y.contains(n)));
        }
    }

    #[test]
    fn the_hourly_mean_is_ranked_by_the_choosing_weeks_and_ties_within_a_station() {
        let cal = winter(0, 28, 40.0, 1.0);
        let r = winter_rows("a", &cal, &cal, 0, true).rows;
        assert!(r.len() > 3);
        // Same station, same hours: every night ranks the hourly mean the same,
        // while its forecast (leave-one-night-out) differs from night to night.
        assert!(
            r.windows(2)
                .all(|w| w[0].ranking[HOURLY_MEAN] == w[1].ranking[HOURLY_MEAN])
        );
        // Every other method is ranked by its own forecast.
        assert!(r.iter().all(|x| x.ranking[0] == x.forecasts[0]));
    }

    /// A winter of station-nights at 100, from night `first`: ours warns and the
    /// rival does not (`ours_right`), or the other way round.
    fn fixed(label: &str, first: i64, n: i64, ours_right: bool) -> WinterRows {
        let (a, b) = if ours_right {
            (100.0, 0.0)
        } else {
            (0.0, 100.0)
        };
        let rows = (0..n)
            .map(|i| {
                let mut forecasts = vec![b; 7];
                forecasts[OURS] = a;
                Row {
                    night: first + i,
                    week: (first + i).div_euclid(7),
                    station: 0,
                    observed: 100.0,
                    ranking: forecasts.clone(),
                    forecasts,
                }
            })
            .collect();
        WinterRows {
            label: label.into(),
            rows,
            left_out: 0,
            without_floor: 0,
        }
    }

    #[test]
    fn a_winter_that_scored_nothing_cannot_veto_the_others() {
        let a = fixed("a", 0, 60, true);
        let mut none = fixed("none", WINTER_SPAN, 0, true);
        none.left_out = 7;
        let b = fixed("b", 2 * WINTER_SPAN, 60, true);
        let all = [&a, &none, &b];
        let (each, silent) = scored_winters(&all);
        assert_eq!(each.len(), 2);
        assert_eq!(silent.len(), 1);
        assert!(silent[0].starts_with("none:") && silent[0].contains("left out: 7;"));
        let rows: Vec<Row> = each.iter().flat_map(|w| w.rows.iter().cloned()).collect();
        let (_, outcome, advice) = judged(&each, &rows, 80.0, 0);
        assert_eq!(outcome, Outcome::Wins);
        assert!(advice);
        // A win in false alarms in every winter stands, but without advice when
        // one winter has no missed nights to win.
        let quiet = |label: &str, first: i64| {
            let mut w = fixed(label, first, 60, true);
            for r in &mut w.rows {
                r.observed = 0.0;
                r.forecasts[OURS] = 0.0;
                r.forecasts[0] = 100.0;
                r.ranking = r.forecasts.clone();
            }
            w
        };
        let mut first = fixed("first", 0, 60, true);
        first.rows.extend(
            quiet("x", 0)
                .rows
                .into_iter()
                .map(|r| Row { station: 1, ..r }),
        );
        let second = quiet("second", WINTER_SPAN);
        let both = [&first, &second];
        let rows2: Vec<Row> = both.iter().flat_map(|w| w.rows.iter().cloned()).collect();
        let (_, o2, advice2) = judged(&both, &rows2, 80.0, 0);
        assert_eq!(o2, Outcome::Wins);
        assert!(!advice2);
        // With the empty winter among those that must agree it would be a tie.
        let (_, vetoed, _) = judged(&all, &rows, 80.0, 0);
        assert_eq!(vetoed, Outcome::Tie);
    }

    #[test]
    fn a_winter_against_us_turns_a_pooled_win_into_a_tie() {
        let a = fixed("a", 0, 60, true);
        let b = fixed("b", WINTER_SPAN, 6, false);
        let each = [&a, &b];
        let rows: Vec<Row> = each.iter().flat_map(|w| w.rows.iter().cloned()).collect();
        let pooled = compare(&rows, OURS, 0, 80.0);
        assert_eq!(pooled.outcome, Outcome::Wins, "the pooled count wins");
        let (_, outcome, advice) = judged(&each, &rows, 80.0, 0);
        assert_eq!(outcome, Outcome::Tie);
        assert!(!advice);
    }

    #[test]
    fn nights_with_a_reading_but_no_scored_row_are_counted_as_left_out() {
        // CAMS has nothing: no method can be scored, every reading is left out.
        let cal = winter(0, 28, 40.0, 1.0);
        let mut empty = winter(400 * 86_400, 28, 40.0, 1.0);
        empty.cams.clear();
        let w = winter_rows("x", &cal, &empty, 0, false);
        assert!(w.rows.is_empty());
        assert_eq!(w.left_out, 28);
    }
}
