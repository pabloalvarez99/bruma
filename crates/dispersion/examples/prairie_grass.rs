//! Validation against Project Prairie Grass (O'Neill, Nebraska, 1956).
//!
//! `scripts/validate-prairie-grass.sh` downloads the data and writes the report.
//! Compared quantity: the crosswind-integrated concentration 1.5 m above ground
//! on arcs 50 to 800 m downwind, plus the lateral spread of the plume.
#![allow(clippy::disallowed_methods)] // a native analysis program

use bruma_dispersion::{Flow, Options, Plume, Source, Tally, Turbulence, hanna};
use bruma_wind::Stability;
use bruma_wind::met::{VON_KARMAN, psi_m};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

const ARCS: [f32; 5] = [50.0, 100.0, 200.0, 400.0, 800.0];
const Z0: f32 = 0.006;
/// Source position, far enough from the domain edge for upwind eddies.
const ORIGIN: f32 = 1000.0;
const PARTICLES: usize = 4000;

struct Arc {
    release_g_s: f32,
    release_m: f32,
    /// g/m², and the lateral spread in m.
    cy: f64,
    sigma_y: f64,
}

fn numbers(line: &str) -> Vec<f64> {
    line.split([',', ' ', '\t', '\r'])
        .filter_map(|t| t.parse().ok())
        .collect()
}

fn read_arcs(path: &Path) -> BTreeMap<(u32, usize), Arc> {
    let text = fs::read_to_string(path).expect("PGARCS.txt");
    let mut lines = text.lines().skip(1);
    let mut out = BTreeMap::new();
    while let Some(head) = lines.next() {
        if head.trim().is_empty() {
            continue;
        }
        let run: u32 = head.split(',').next().unwrap().trim().parse().expect("run");
        let distance: f64 = numbers(head.rsplit('\'').next().unwrap())[0];
        let info = numbers(lines.next().expect("arc header"));
        let count = info[0] as usize;
        let (first, last) = (info[1] as usize, info[2] as usize);
        let (release_g_s, release_m) = (info[7] as f32, info[8] as f32);
        let points: Vec<(f64, f64)> = (0..count)
            .map(|_| numbers(lines.next().expect("receptor")))
            .enumerate()
            .filter(|(n, _)| (first..=last).contains(&(n + 1)))
            .map(|(_, v)| (v[0], v[3].max(0.0) * 1e-3))
            .collect();
        let peak = points
            .iter()
            .copied()
            .fold((0.0, 0.0), |a, b| if b.1 > a.1 { b } else { a });
        // Angles relative to the peak, so that north does not split the plume.
        let offset = |a: f64| (a - peak.0 + 540.0).rem_euclid(360.0) - 180.0;
        let mut ordered: Vec<(f64, f64)> = points.iter().map(|&(a, c)| (offset(a), c)).collect();
        ordered.sort_by(|a, b| a.0.total_cmp(&b.0));
        let cy: f64 = ordered
            .windows(2)
            .map(|w| 0.5 * (w[0].1 + w[1].1) * (w[1].0 - w[0].0).to_radians() * distance)
            .sum();
        let sum: f64 = ordered.iter().map(|p| p.1).sum();
        let mean: f64 = ordered.iter().map(|p| p.0 * p.1).sum::<f64>() / sum;
        let var: f64 = ordered
            .iter()
            .map(|p| (p.0 - mean).powi(2) * p.1)
            .sum::<f64>()
            / sum;
        let arc = ARCS
            .iter()
            .position(|&a| (f64::from(a) - distance).abs() < 1.0);
        if let Some(arc) = arc.filter(|_| cy > 0.0) {
            let sigma_y = var.sqrt().to_radians() * distance;
            out.insert(
                (run, arc),
                Arc {
                    release_g_s,
                    release_m,
                    cy,
                    sigma_y,
                },
            );
        }
    }
    out
}

/// Per run: `(height, temperature, wind speed)` on the micrometeorological mast.
fn read_profiles(path: &Path) -> BTreeMap<u32, Vec<(f32, f32, f32)>> {
    let mut out: BTreeMap<u32, Vec<(f32, f32, f32)>> = BTreeMap::new();
    let mut run = None;
    for line in fs::read_to_string(path).expect("PGrassTTUU.txt").lines() {
        let words: Vec<&str> = line.split_whitespace().collect();
        match words.as_slice() {
            ["Exp", n] => run = n.parse().ok(),
            _ => {
                let v = numbers(line);
                if let (Some(run), [z, t, u]) = (run, v.as_slice())
                    && *t > -900.0
                    && *u > -900.0
                    && *z <= 8.0
                {
                    out.entry(run)
                        .or_default()
                        .push((*z as f32, *t as f32, *u as f32));
                }
            }
        }
    }
    out
}

fn read_mixing_heights(path: &Path) -> BTreeMap<u32, f32> {
    let Ok(text) = fs::read_to_string(path) else {
        eprintln!("no daytime mixing heights; assuming 1000 m");
        return BTreeMap::new();
    };
    text.lines()
        .filter_map(|l| {
            let mut cells = l.split(',');
            let run = cells.next()?.trim().parse().ok()?;
            let h: f32 = cells.next()?.trim().parse().ok()?;
            (h > 0.0).then_some((run, h))
        })
        .collect()
}

fn psi_h(zeta: f32) -> f32 {
    if zeta >= 0.0 {
        -5.0 * zeta.min(1.0)
    } else {
        2.0 * (0.5 * (1.0 + (1.0 - 16.0 * zeta).sqrt())).ln()
    }
}

/// Friction velocity and inverse Obukhov length that agree with the measured
/// wind and temperature profiles (Monin-Obukhov similarity).
fn fit(profile: &[(f32, f32, f32)]) -> (f32, f32) {
    let at = |inv_l: f32| {
        let (mut uf, mut ff) = (0.0, 0.0);
        for &(z, _, u) in profile {
            let f = (z / Z0).ln() - psi_m(z * inv_l) + psi_m(Z0 * inv_l);
            uf += u * f;
            ff += f * f;
        }
        let ustar = (VON_KARMAN * uf / ff).max(0.02);
        let n = profile.len() as f32;
        let g: Vec<f32> = profile
            .iter()
            .map(|&(z, ..)| z.ln() - psi_h(z * inv_l))
            .collect();
        let theta: Vec<f32> = profile
            .iter()
            .map(|&(z, t, _)| t + 273.15 + 0.0098 * z)
            .collect();
        let (mg, mt) = (g.iter().sum::<f32>() / n, theta.iter().sum::<f32>() / n);
        let slope = g
            .iter()
            .zip(&theta)
            .map(|(a, b)| (a - mg) * (b - mt))
            .sum::<f32>()
            / g.iter().map(|a| (a - mg).powi(2)).sum::<f32>();
        let theta_star = VON_KARMAN * slope;
        let implied = VON_KARMAN * 9.81 * theta_star / (ustar * ustar * mt);
        (ustar, implied.clamp(-1.0, 0.5) - inv_l)
    };
    let candidates = (-1000..=500).map(|k| k as f32 * 1e-3);
    let best = candidates
        .min_by(|&a, &b| at(a).1.abs().total_cmp(&at(b).1.abs()))
        .unwrap();
    (at(best).0, best)
}

/// Changes to the model tried on the calibration runs, stable cases only.
#[derive(Clone, Copy)]
struct Variant {
    /// Lateral meander: floor on sigma_v (m/s) and on its time scale (s).
    sigma_m: f32,
    t_m: f32,
    h_factor: f32,
    tw_factor: f32,
    deposition_m_s: f32,
}

const AS_IS: Variant = Variant {
    sigma_m: 0.0,
    t_m: 0.0,
    h_factor: 1.0,
    tw_factor: 1.0,
    deposition_m_s: 0.0,
};

/// Chosen on the odd runs alone: of the lateral meanders tried, the one with the
/// smallest mean squared log ratio of sigma_y (see `docs/validation/stable-nights.md`).
const CALIBRATED: Variant = Variant {
    sigma_m: 0.2,
    t_m: 30.0,
    ..AS_IS
};

/// Horizontally uniform surface layer, wind along x.
struct SurfaceLayer(Stability, Variant);

impl SurfaceLayer {
    const FLOOR: f32 = 10.0 * Z0;

    fn speed(&self, z: f32) -> f32 {
        let s = &self.0;
        let z = z.max(Z0);
        let log = ((z + Z0) / Z0).ln() - psi_m(z * s.inv_l) + psi_m(Z0 * s.inv_l);
        s.ustar / VON_KARMAN * log
    }
}

impl Flow for SurfaceLayer {
    fn wind(&self, _: f32, _: f32, z: f32) -> (f32, f32, f32) {
        (self.speed(z), 0.0, 0.0)
    }
    fn turbulence(&self, _: f32, _: f32, z: f32) -> Turbulence {
        let mut t = hanna(z.max(Self::FLOOR), &self.0);
        if z < Self::FLOOR {
            t.dsigma_w_dz = 0.0;
        }
        if self.0.inv_l > 0.0 {
            t.sigma_v = t.sigma_v.max(self.1.sigma_m);
            t.tl_v = t.tl_v.max(self.1.t_m);
            t.tl_w *= self.1.tw_factor;
        }
        t
    }
    fn mixing_height(&self, _: f32, _: f32) -> f32 {
        self.0.mixing_height
    }
    fn extent(&self) -> (f32, f32) {
        (ORIGIN + 900.0, 2.0 * ORIGIN)
    }
}

/// Residence of mass in thin rings around the source, 1 to 2 m above ground.
#[derive(Clone, Default)]
struct Rings {
    /// Per arc: mass·time and its first two lateral moments.
    sums: [[f64; 3]; 5],
}

impl Tally for Rings {
    fn add(&mut self, x: f32, y: f32, z: f32, mass_time: f64) {
        if !(1.0..2.0).contains(&z) || x < ORIGIN {
            return;
        }
        let (dx, dy) = (x - ORIGIN, y - ORIGIN);
        let r = (dx * dx + dy * dy).sqrt();
        for (arc, sums) in ARCS.iter().zip(&mut self.sums) {
            if (r - arc).abs() < 0.04 * arc {
                let dy = f64::from(dy);
                sums[0] += mass_time;
                sums[1] += mass_time * dy;
                sums[2] += mass_time * dy * dy;
            }
        }
    }
}

/// `(Cy, sigma_y)` per arc from the particle model, for a steady release.
fn particles(
    mut stability: Stability,
    release_g_s: f32,
    release_m: f32,
    seed: u64,
    variant: Variant,
) -> [(f64, f64); 5] {
    if stability.inv_l > 0.0 {
        stability.mixing_height *= variant.h_factor;
    }
    let flow = SurfaceLayer(stability, variant);
    let options = Options {
        seed,
        dt_fraction: 0.1,
        dt_min: 0.02,
        dt_max: 2.0,
        deposition_m_s: variant.deposition_m_s,
        deposition_depth_m: 2.0,
        ..Options::default()
    };
    let mut plume = Plume::new(options);
    let source = Source {
        x_m: ORIGIN,
        y_m: ORIGIN,
        z_m: release_m,
        rate_g_s: release_g_s,
        release_spread_m: 0.0,
    };
    // One second of emission, followed until it has left the last arc.
    plume.release(&[source], PARTICLES, 1.0);
    let batches = plume.advance(&flow, 1800.0, &Rings::default(), 5);
    std::array::from_fn(|k| {
        let sum: [f64; 3] = std::array::from_fn(|m| batches.iter().map(|b| b.sums[k][m]).sum());
        let width = 0.08 * f64::from(ARCS[k]);
        let cy = sum[0] / (width * 1.0);
        let mean = sum[1] / sum[0].max(1e-30);
        (
            cy,
            (sum[2] / sum[0].max(1e-30) - mean * mean).max(0.0).sqrt(),
        )
    })
}

/// The simple rival: a Gaussian plume with the open-country widths of Briggs
/// (1973) and the wind at 2 m.
fn gaussian(stability: &Stability, release_g_s: f32, release_m: f32) -> [(f64, f64); 5] {
    gaussian_at(stability, release_g_s, release_m, 2.0)
}

/// The same with the wind taken at height `wind_z` m.
fn gaussian_at(
    stability: &Stability,
    release_g_s: f32,
    release_m: f32,
    wind_z: f32,
) -> [(f64, f64); 5] {
    // Nearest Pasquill class by Golder's inverse Obukhov length at this roughness.
    let golder = [-0.160, -0.101, -0.042, 0.0, 0.044, 0.115];
    let inv_l = f64::from(stability.inv_l);
    let class = (0..6)
        .min_by(|&a, &b| {
            (golder[a] - inv_l)
                .abs()
                .total_cmp(&(golder[b] - inv_l).abs())
        })
        .unwrap();
    let u = f64::from(SurfaceLayer(*stability, AS_IS).speed(wind_z));
    let (q, h) = (f64::from(release_g_s), f64::from(release_m));
    std::array::from_fn(|k| {
        let x = f64::from(ARCS[k]);
        let sy = [0.22, 0.16, 0.11, 0.08, 0.06, 0.04][class] * x / (1.0 + 1e-4 * x).sqrt();
        let sz = match class {
            0 => 0.20 * x,
            1 => 0.12 * x,
            2 => 0.08 * x / (1.0 + 2e-4 * x).sqrt(),
            3 => 0.06 * x / (1.0 + 1.5e-3 * x).sqrt(),
            4 => 0.03 * x / (1.0 + 3e-4 * x),
            _ => 0.016 * x / (1.0 + 3e-4 * x),
        };
        let image = |d: f64| (-0.5 * (d / sz).powi(2)).exp();
        let cy = q / (u * (std::f64::consts::TAU).sqrt() * sz) * (image(1.5 - h) + image(1.5 + h));
        (cy, sy)
    })
}

/// Standard scores for observed/predicted pairs.
fn scores(pairs: &[(f64, f64)]) -> String {
    let n = pairs.len() as f64;
    let fac2 = pairs
        .iter()
        .filter(|(o, p)| *p >= 0.5 * o && *p <= 2.0 * o)
        .count() as f64
        / n;
    let o: f64 = pairs.iter().map(|p| p.0).sum::<f64>() / n;
    let p: f64 = pairs.iter().map(|p| p.1).sum::<f64>() / n;
    let mse = pairs.iter().map(|(a, b)| (a - b).powi(2)).sum::<f64>() / n;
    format!(
        "{} | {fac2:.2} | {:+.2} | {:.2}",
        pairs.len(),
        (o - p) / (0.5 * (o + p)),
        mse / (o * p)
    )
}

/// One run ready to be simulated.
struct Case {
    run: u32,
    stability: Stability,
    release_g_s: f32,
    release_m: f32,
    /// Observed `(Cy, sigma_y)` per arc.
    arcs: [Option<(f64, f64)>; 5],
}

fn load(dir: &Path) -> Vec<Case> {
    let arcs = read_arcs(&dir.join("PGARCS.txt"));
    let profiles = read_profiles(&dir.join("PGrassTTUU.txt"));
    let heights = read_mixing_heights(&dir.join("csv/PGrassDaytimeZi.csv"));
    let mut runs: Vec<u32> = arcs.keys().map(|k| k.0).collect();
    runs.dedup();
    let mut cases = Vec::new();
    for run in runs {
        let Some(profile) = profiles.get(&run).filter(|p| p.len() >= 4) else {
            continue;
        };
        let Some((_, first)) = arcs.range((run, 0)..(run, 5)).next() else {
            continue;
        };
        let (ustar, inv_l) = fit(profile);
        let mixing_height = if inv_l > 0.0 {
            (0.4 * (ustar / inv_l / 1e-4).sqrt()).max(20.0)
        } else {
            heights.get(&run).copied().unwrap_or(1000.0)
        };
        let wstar = if inv_l < 0.0 {
            ustar * (-mixing_height * inv_l / VON_KARMAN).cbrt()
        } else {
            0.0
        };
        cases.push(Case {
            run,
            stability: Stability {
                ustar,
                inv_l,
                wstar,
                mixing_height,
                z0: Z0,
            },
            release_g_s: first.release_g_s,
            release_m: first.release_m,
            arcs: std::array::from_fn(|k| arcs.get(&(run, k)).map(|a| (a.cy, a.sigma_y))),
        });
    }
    cases
}

/// `(arc, stable?, observed, particles, gaussian)`.
type Row = (usize, bool, (f64, f64), (f64, f64), (f64, f64));

fn evaluate(cases: &[&Case], variant: Variant) -> Vec<Row> {
    let mut rows = Vec::new();
    for c in cases {
        let ours = particles(
            c.stability,
            c.release_g_s,
            c.release_m,
            u64::from(c.run),
            variant,
        );
        let simple = gaussian(&c.stability, c.release_g_s, c.release_m);
        for k in 0..5 {
            if let Some(observed) = c.arcs[k] {
                rows.push((k, c.stability.inv_l > 0.0, observed, ours[k], simple[k]));
            }
        }
    }
    rows
}

/// Which ingredient makes the simple rival win or tie on the concentration
/// integrated across the wind? Swaps one ingredient at a time on the stable runs
/// (all of them: this diagnoses, nothing is chosen from it).
fn decompose(cases: &[&Case]) {
    let stable: Vec<&Case> = cases
        .iter()
        .copied()
        .filter(|c| c.stability.inv_l > 0.0)
        .collect();
    let best = Variant {
        tw_factor: 1.5,
        ..CALIBRATED
    };
    println!(
        "{} stable runs; crosswind-integrated concentration, FAC2 / FB / NMSE.\n",
        stable.len()
    );
    println!(
        "| model | wind taken at | source height | n | FAC2 | FB | NMSE |\n|---|---|---|---|---|---|---|"
    );
    for wind_z in [1.0, 2.0, 4.0] {
        for (label, ground) in [("as released", false), ("at the ground", true)] {
            let pairs: Vec<(f64, f64)> = stable
                .iter()
                .flat_map(|c| {
                    let h = if ground { 0.0 } else { c.release_m };
                    let g = gaussian_at(&c.stability, c.release_g_s, h, wind_z);
                    (0..5).filter_map(move |k| c.arcs[k].map(|o| (o.0, g[k].0)))
                })
                .collect();
            println!("| Gaussian | {wind_z} m | {label} | {} |", scores(&pairs));
        }
    }
    for (label, factor) in [
        ("as released", 1.0),
        ("at the ground", 0.0),
        ("4 x higher", 4.0),
    ] {
        let pairs: Vec<(f64, f64)> = stable
            .iter()
            .flat_map(|c| {
                let ours = particles(
                    c.stability,
                    c.release_g_s,
                    c.release_m * factor,
                    u64::from(c.run),
                    best,
                );
                (0..5).filter_map(move |k| c.arcs[k].map(|o| (o.0, ours[k].0)))
            })
            .collect();
        println!("| particles | profile | {label} | {} |", scores(&pairs));
    }
}

/// Scores of the stable calibration runs under each variant.
fn diagnose(cases: &[&Case]) {
    let stable: Vec<&Case> = cases
        .iter()
        .copied()
        .filter(|c| c.stability.inv_l > 0.0)
        .collect();
    println!("{} stable runs\n", stable.len());
    println!(
        "| variant | Cy n FAC2 FB NMSE | sigma_y | arc max | ln2 sigma_y | Cy ratio 50..800 |"
    );
    println!("|---|---|---|---|---|---|");
    let report = |name: String, v: Variant| {
        let rows = evaluate(&stable, v);
        let of = |pick: fn(&(f64, f64)) -> f64| {
            scores(
                &rows
                    .iter()
                    .map(|r| (pick(&r.2), pick(&r.3)))
                    .collect::<Vec<_>>(),
            )
        };
        let log: f64 = rows
            .iter()
            .map(|r| (r.3.1.max(1e-3) / r.2.1.max(1e-3)).ln().powi(2))
            .sum::<f64>()
            / rows.len() as f64;
        let ratios: Vec<String> = (0..5)
            .map(|k| {
                let mut x: Vec<f64> = rows
                    .iter()
                    .filter(|r| r.0 == k)
                    .map(|r| r.3.0 / r.2.0)
                    .collect();
                x.sort_by(f64::total_cmp);
                format!("{:.2}", x[x.len() / 2])
            })
            .collect();
        println!(
            "| {name} | {} | {} | {} | {log:.3} | {} |",
            of(|v| v.0),
            of(|v| v.1),
            of(|v| v.0 / (v.1.max(1e-9) * 2.5066)),
            ratios.join(" ")
        );
    };
    report("as is".into(), AS_IS);
    for h_factor in [0.5, 2.0, 4.0] {
        report(format!("h x{h_factor}"), Variant { h_factor, ..AS_IS });
    }
    for tw_factor in [0.5, 1.5, 2.0] {
        report(format!("T_w x{tw_factor}"), Variant { tw_factor, ..AS_IS });
    }
    for deposition_m_s in [0.005, 0.01] {
        report(
            format!("v_d {deposition_m_s}"),
            Variant {
                deposition_m_s,
                ..AS_IS
            },
        );
    }
    for sigma_m in [0.2, 0.3, 0.4, 0.5] {
        for t_m in [10.0, 30.0, 60.0, 120.0] {
            report(
                format!("meander {sigma_m} {t_m}"),
                Variant {
                    sigma_m,
                    t_m,
                    ..AS_IS
                },
            );
        }
    }
}

/// Calibration runs (odd) and test runs (even), stable air, three models.
fn split(cases: &[Case]) {
    println!("# Stable nights: calibration and test on Prairie Grass\n");
    println!("Written by `prairie_grass <data> split`; do not edit by hand.\n");
    println!(
        "The lateral meander of `CALIBRATED` was chosen on the odd runs only. Even runs were \
         scored afterwards, once. Not blind: the all-run scores of the unchanged model had \
         been seen, and the Briggs curves of the Gaussian rival descend in part from this \
         experiment, which favours the rival.\n"
    );
    type Pick = fn(&(f64, f64)) -> f64;
    let quantities: [(&str, Pick); 3] = [
        ("Crosswind-integrated concentration", |v| v.0),
        ("Lateral spread sigma_y", |v| v.1),
        ("Arc maximum", |v| v.0 / (v.1.max(1e-9) * 2.5066)),
    ];
    for (title, pick) in quantities {
        println!("## {title}\n");
        println!("| set | model | n | FAC2 | FB | NMSE |\n|---|---|---|---|---|---|");
        for (set, parity) in [("odd (calibration)", 1), ("even (test)", 0)] {
            let stable: Vec<&Case> = cases
                .iter()
                .filter(|c| c.run % 2 == parity && c.stability.inv_l > 0.0)
                .collect();
            let before = evaluate(&stable, AS_IS);
            let after = evaluate(&stable, CALIBRATED);
            let pairs = |rows: &[Row], model: usize| -> Vec<(f64, f64)> {
                rows.iter()
                    .map(|r| (pick(&r.2), pick(if model == 0 { &r.3 } else { &r.4 })))
                    .collect()
            };
            println!(
                "| {set} | particles, before | {} |",
                scores(&pairs(&before, 0))
            );
            println!(
                "| {set} | particles, meander | {} |",
                scores(&pairs(&after, 0))
            );
            println!(
                "| {set} | Gaussian (Briggs) | {} |",
                scores(&pairs(&before, 1))
            );
        }
        println!();
    }
}

/// The grid of the 2026-12-29 addendum to `docs/validation/protocol.md`, odd stable runs.
fn vertical(cases: &[&Case]) {
    let stable: Vec<&Case> = cases
        .iter()
        .copied()
        .filter(|c| c.stability.inv_l > 0.0)
        .collect();
    println!(
        "| T_w x | h x | Cy FAC2 | Cy FB | Cy NMSE | mean ln2 Cy | arc max FAC2 | ratio 50..800 |"
    );
    println!("|---|---|---|---|---|---|---|---|");
    for tw_factor in [1.0, 1.25, 1.5, 2.0] {
        for h_factor in [1.0, 2.0, 4.0] {
            let rows = evaluate(
                &stable,
                Variant {
                    tw_factor,
                    h_factor,
                    ..CALIBRATED
                },
            );
            let cy: Vec<(f64, f64)> = rows.iter().map(|r| (r.2.0, r.3.0)).collect();
            let max: Vec<(f64, f64)> = rows
                .iter()
                .map(|r| {
                    (
                        r.2.0 / (r.2.1.max(1e-9) * 2.5066),
                        r.3.0 / (r.3.1.max(1e-9) * 2.5066),
                    )
                })
                .collect();
            let log = rows
                .iter()
                .map(|r| (r.3.0 / r.2.0).ln().powi(2))
                .sum::<f64>()
                / rows.len() as f64;
            let ratios: Vec<String> = (0..5)
                .map(|k| {
                    let mut x: Vec<f64> = rows
                        .iter()
                        .filter(|r| r.0 == k)
                        .map(|r| r.3.0 / r.2.0)
                        .collect();
                    x.sort_by(f64::total_cmp);
                    format!("{:.2}", x[x.len() / 2])
                })
                .collect();
            let fac2 = |p: &[(f64, f64)]| scores(p).split(" | ").nth(1).unwrap().to_string();
            println!(
                "| {tw_factor} | {h_factor} | {} | {} | {} | {log:.3} | {} | {} |",
                fac2(&cy),
                scores(&cy).split(" | ").nth(2).unwrap(),
                scores(&cy).split(" | ").nth(3).unwrap(),
                fac2(&max),
                ratios.join(" ")
            );
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let dir = Path::new(
        args.get(1)
            .expect("usage: prairie_grass <data dir> [diagnose]"),
    );
    let cases = load(dir);
    if args.get(2).is_some_and(|a| a == "diagnose") {
        let odd: Vec<&Case> = cases.iter().filter(|c| c.run % 2 == 1).collect();
        diagnose(&odd);
        return;
    }
    if args.get(2).is_some_and(|a| a == "vertical") {
        let odd: Vec<&Case> = cases.iter().filter(|c| c.run % 2 == 1).collect();
        vertical(&odd);
        return;
    }
    if args.get(2).is_some_and(|a| a == "decompose") {
        let all: Vec<&Case> = cases.iter().collect();
        decompose(&all);
        return;
    }
    if args.get(2).is_some_and(|a| a == "vertical-even") {
        // Test half: the grid is printed for reference, the row chosen on the odd runs is T_w x1.5, h x1.
        let even: Vec<&Case> = cases.iter().filter(|c| c.run % 2 == 0).collect();
        vertical(&even);
        return;
    }
    if args.get(2).is_some_and(|a| a == "split") {
        split(&cases);
        return;
    }
    let all: Vec<&Case> = cases.iter().collect();
    let rows = evaluate(&all, AS_IS);
    let used = cases.len();

    println!("# Prairie Grass validation\n");
    println!("Written by `scripts/validate-prairie-grass.sh`; do not edit by hand.\n");
    println!(
        "{used} runs have a usable tracer and wind/temperature profile. Each arc of each \
         run is one pair. FAC2 is the fraction within a factor of two (1 is best), FB the \
         fractional bias (0 is best; positive means the model is low), NMSE the normalised mean \
         square error (0 is best). Nothing is fitted to the tracer.\n"
    );
    println!(
        "Read with care. This is not a blind test: after a first comparison the vertical time \
         scale near the ground was changed from Hanna's to the one implied by Monin-Obukhov \
         diffusivity (theory, no constant tuned to these data). The plain Gaussian plume is still \
         as good or better on many scores, above all on stable nights, where the particle plume \
         is too narrow across the wind: real light winds meander in ways this turbulence scheme \
         does not have.\n"
    );
    type Pick = fn(&(f64, f64)) -> f64;
    let quantities: [(&str, Pick); 3] = [
        ("Crosswind-integrated concentration", |v| v.0),
        ("Lateral spread sigma_y", |v| v.1),
        ("Arc maximum (Gaussian across the wind)", |v| {
            v.0 / (v.1.max(1e-9) * 2.5066)
        }),
    ];
    for (title, pick) in quantities {
        println!("## {title}\n");
        println!("| runs | model | n | FAC2 | FB | NMSE |\n|---|---|---|---|---|---|");
        for (group, want) in [
            ("all", None),
            ("stable", Some(true)),
            ("unstable", Some(false)),
        ] {
            let keep = rows.iter().filter(|r| want.is_none_or(|w| r.1 == w));
            let ours: Vec<_> = keep.clone().map(|r| (pick(&r.2), pick(&r.3))).collect();
            let simple: Vec<_> = keep.map(|r| (pick(&r.2), pick(&r.4))).collect();
            println!("| {group} | bruma particles | {} |", scores(&ours));
            println!("| {group} | Gaussian (Briggs) | {} |", scores(&simple));
        }
        println!();
    }
    println!("## Median predicted / observed crosswind-integrated concentration by arc\n");
    println!("| arc | bruma stable | bruma unstable |\n|---|---|---|");
    for (k, arc) in ARCS.iter().enumerate() {
        let median = |stable: bool| {
            let mut v: Vec<f64> = rows
                .iter()
                .filter(|r| r.0 == k && r.1 == stable)
                .map(|r| r.3.0 / r.2.0)
                .collect();
            v.sort_by(f64::total_cmp);
            v[v.len() / 2]
        };
        println!("| {arc} m | {:.2} | {:.2} |", median(true), median(false));
    }
}
