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

/// Horizontally uniform surface layer, wind along x.
struct SurfaceLayer(Stability);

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
fn particles(stability: Stability, release_g_s: f32, release_m: f32, seed: u64) -> [(f64, f64); 5] {
    let flow = SurfaceLayer(stability);
    let options = Options {
        seed,
        dt_fraction: 0.1,
        dt_min: 0.02,
        dt_max: 2.0,
        deposition_m_s: 0.0,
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
    let batches = plume.advance(&flow, 1800.0, &Rings::default(), 16);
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
    let u = f64::from(SurfaceLayer(*stability).speed(2.0));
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

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let dir = Path::new(args.get(1).expect("usage: prairie_grass <data dir>"));
    let arcs = read_arcs(&dir.join("PGARCS.txt"));
    let profiles = read_profiles(&dir.join("PGrassTTUU.txt"));
    let heights = read_mixing_heights(&dir.join("csv/PGrassDaytimeZi.csv"));

    // (run, arc) -> stable?, then observed, particles, gaussian.
    let mut rows = Vec::new();
    let mut runs: Vec<u32> = arcs.keys().map(|k| k.0).collect();
    runs.dedup();
    let mut used = 0;
    for &run in &runs {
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
        let stability = Stability {
            ustar,
            inv_l,
            wstar,
            mixing_height,
            z0: Z0,
        };
        let ours = particles(
            stability,
            first.release_g_s,
            first.release_m,
            u64::from(run),
        );
        let simple = gaussian(&stability, first.release_g_s, first.release_m);
        used += 1;
        for k in 0..5 {
            if let Some(a) = arcs.get(&(run, k)) {
                rows.push((k, inv_l > 0.0, (a.cy, a.sigma_y), ours[k], simple[k]));
            }
        }
    }

    println!("# Prairie Grass validation\n");
    println!("Written by `scripts/validate-prairie-grass.sh`; do not edit by hand.\n");
    println!(
        "{used} of {} runs have a usable tracer and wind/temperature profile. Each arc of each \
         run is one pair. FAC2 is the fraction within a factor of two (1 is best), FB the \
         fractional bias (0 is best; positive means the model is low), NMSE the normalised mean \
         square error (0 is best). Nothing is fitted to the tracer.\n",
        runs.len()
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
