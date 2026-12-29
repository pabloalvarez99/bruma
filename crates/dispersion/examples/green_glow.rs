//! Test on an experiment nothing was chosen on: Green Glow (Hanford, 1959).
//!
//! Stable-night releases at 2.5 m, receptors at 1.5 m, roughness 3 cm. The
//! tracer was zinc cadmium sulphide, which deposits; neither model includes
//! that, so both should run high. Friction velocity and Obukhov length are the
//! ones the experiment reports: nothing is fitted.
#![allow(clippy::disallowed_methods)] // a native analysis program

use bruma_dispersion::{Flow, Options, Plume, Source, Tally, Turbulence, hanna};
use bruma_wind::Stability;
use bruma_wind::met::{VON_KARMAN, psi_m};
use std::fs;
use std::path::Path;

const ARCS: [f32; 3] = [200.0, 800.0, 1600.0];
const Z0: f32 = 0.03;
const ORIGIN: f32 = 1000.0;
const PARTICLES: usize = 6000;
/// Dose in the clean part of the arc, g s/m3, taken away from every receptor.
const BACKGROUND: f64 = 2e-4;

struct Case {
    experiment: u32,
    stability: Stability,
    release_m: f32,
    /// Observed `(Cy, sigma_y)` per arc; Cy per gram released.
    arcs: [Option<(f64, f64)>; 3],
}

fn numbers(line: &str) -> Vec<f64> {
    line.split([',', ' ', '\t', '\r'])
        .filter_map(|w| w.parse().ok())
        .collect()
}

fn load(dir: &Path) -> Vec<Case> {
    let mut cases: Vec<Case> = Vec::new();
    for name in ["GGlowHorzConc01.txt", "GGlowHorzConc02.txt"] {
        let text = fs::read_to_string(dir.join(name)).expect("Green Glow horizontal file");
        let mut lines = text.lines().peekable();
        while let Some(head) = lines.next() {
            let h: Vec<&str> = head.split(',').collect();
            if h.len() != 7 || !h[2].contains('/') {
                continue;
            }
            let (Ok(experiment), Ok(distance)) =
                (h[0].trim().parse::<u32>(), h[6].trim().parse::<f64>())
            else {
                continue;
            };
            let count: usize = h[4].trim().parse().expect("count");
            lines.next(); // comment card
            let p = numbers(lines.next().expect("parameters"));
            let (grams, release_m, obukhov, ustar) = (p[3], p[4] as f32, p[5] as f32, p[6] as f32);
            let points: Vec<(f64, f64)> = (0..count)
                .filter_map(|_| {
                    let v = numbers(lines.next()?);
                    (v.len() == 5).then(|| (v[0], (v[4] * 1e-6 - BACKGROUND).max(0.0)))
                })
                .collect();
            let Some(arc) = ARCS
                .iter()
                .position(|&a| (f64::from(a) - distance).abs() < 1.0)
            else {
                continue;
            };
            let peak = points
                .iter()
                .copied()
                .fold((0.0, 0.0), |a, b| if b.1 > a.1 { b } else { a });
            if peak.1 <= 0.0 {
                continue;
            }
            let offset = |a: f64| (a - peak.0 + 540.0).rem_euclid(360.0) - 180.0;
            let mut ordered: Vec<(f64, f64)> =
                points.iter().map(|&(a, c)| (offset(a), c)).collect();
            ordered.sort_by(|a, b| a.0.total_cmp(&b.0));
            let dose: f64 = ordered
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
            let observed = (dose / grams, var.sqrt().to_radians() * distance);
            if !cases.iter().any(|c| c.experiment == experiment) {
                let mixing_height = (0.4 * (ustar * obukhov / 1e-4).sqrt()).max(20.0);
                cases.push(Case {
                    experiment,
                    stability: Stability {
                        ustar,
                        inv_l: 1.0 / obukhov,
                        wstar: 0.0,
                        mixing_height,
                        z0: Z0,
                    },
                    release_m,
                    arcs: [None; 3],
                });
            }
            let case = cases
                .iter_mut()
                .find(|c| c.experiment == experiment)
                .unwrap();
            case.arcs[arc] = Some(observed);
        }
    }
    cases
}

#[derive(Clone, Copy)]
struct Meander {
    sigma: f32,
    time: f32,
    tw: f32,
}

struct SurfaceLayer(Stability, Meander);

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
            t.sigma_v = t.sigma_v.max(self.1.sigma);
            t.tl_v = t.tl_v.max(self.1.time);
            t.tl_w *= self.1.tw;
        }
        t
    }
    fn mixing_height(&self, _: f32, _: f32) -> f32 {
        self.0.mixing_height
    }
    fn extent(&self) -> (f32, f32) {
        (ORIGIN + 1800.0, 2.0 * ORIGIN)
    }
}

#[derive(Clone, Default)]
struct Rings {
    sums: [[f64; 3]; 3],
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

/// `(Cy, sigma_y)` per arc for a release of one gram per second.
fn particles(case: &Case, meander: Meander) -> [(f64, f64); 3] {
    let options = Options {
        seed: u64::from(case.experiment),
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
        z_m: case.release_m,
        rate_g_s: 1.0,
        release_spread_m: 0.0,
    };
    plume.release(&[source], PARTICLES, 1.0);
    let flow = SurfaceLayer(case.stability, meander);
    let batches = plume.advance(&flow, 3600.0, &Rings::default(), 5);
    std::array::from_fn(|k| {
        let sum: [f64; 3] = std::array::from_fn(|m| batches.iter().map(|b| b.sums[k][m]).sum());
        let width = 0.08 * f64::from(ARCS[k]);
        let mean = sum[1] / sum[0].max(1e-30);
        (
            sum[0] / width,
            (sum[2] / sum[0].max(1e-30) - mean * mean).max(0.0).sqrt(),
        )
    })
}

fn gaussian(stability: &Stability, release_g_s: f32, release_m: f32) -> [(f64, f64); 3] {
    // Nearest Pasquill class by Golder's inverse Obukhov length at z0 = 3 cm.
    let golder = [-0.140, -0.081, -0.029, 0.0, 0.031, 0.090];
    let inv_l = f64::from(stability.inv_l);
    let class = (0..6)
        .min_by(|&a, &b| {
            (golder[a] - inv_l)
                .abs()
                .total_cmp(&(golder[b] - inv_l).abs())
        })
        .unwrap();
    let u = f64::from(
        SurfaceLayer(
            *stability,
            Meander {
                sigma: 0.0,
                time: 0.0,
                tw: 1.0,
            },
        )
        .speed(2.0),
    );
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
    let dir = Path::new(args.get(1).expect("usage: green_glow <data dir>"));
    let cases = load(dir);
    println!("# Green Glow: a test nothing was chosen on\n");
    println!("Written by `green_glow <data>`; do not edit by hand.\n");
    println!(
        "{} stable-night experiments at 200, 800 and 1600 m. The tracer deposited and neither \
         model includes that, so both are expected to run high (negative FB). Friction \
         velocity and Obukhov length are the experiment's own. Meander: sigma_v >= 0.2 m/s, \
         time scale >= 30 s, as chosen on Prairie Grass.\n",
        cases.len()
    );
    let none = Meander {
        sigma: 0.0,
        time: 0.0,
        tw: 1.0,
    };
    let chosen = Meander {
        sigma: 0.2,
        time: 30.0,
        tw: 1.0,
    };
    let mixed = Meander { tw: 1.5, ..chosen };
    let mut rows = Vec::new();
    for c in &cases {
        let before = particles(c, none);
        let after = particles(c, chosen);
        let mix = particles(c, mixed);
        let simple = gaussian(&c.stability, 1.0, c.release_m);
        for k in 0..3 {
            if let Some(o) = c.arcs[k] {
                rows.push((o, before[k], after[k], simple[k], mix[k]));
            }
        }
    }
    type Pick = fn(&(f64, f64)) -> f64;
    let quantities: [(&str, Pick); 3] = [
        ("Crosswind-integrated dose per gram", |v| v.0),
        ("Lateral spread sigma_y", |v| v.1),
        ("Arc maximum", |v| v.0 / (v.1.max(1e-9) * 2.5066)),
    ];
    for (title, pick) in quantities {
        println!("## {title}\n");
        println!("| model | n | FAC2 | FB | NMSE |\n|---|---|---|---|---|");
        for (name, which) in [
            ("particles, before", 1),
            ("particles, meander", 2),
            ("particles, meander + T_w x1.5", 4),
            ("Gaussian (Briggs)", 3),
        ] {
            let pairs: Vec<(f64, f64)> = rows
                .iter()
                .map(|r| {
                    let m = match which {
                        1 => &r.1,
                        2 => &r.2,
                        4 => &r.4,
                        _ => &r.3,
                    };
                    (pick(&r.0), pick(m))
                })
                .collect();
            println!("| {name} | {} |", scores(&pairs));
        }
        println!();
    }
    println!(
        "## Reading\n\n\
         - The meander chosen on Prairie Grass carries over: sigma_y FAC2 0.11 to 0.57, arc \
         maximum 0.01 to 0.26, on a site, tracer and roughness it was not chosen on.\n\
         - With the vertical time scale x1.5 (chosen on the odd Prairie Grass runs, not here) \
         the crosswind-integrated dose FAC2 goes from 0.50 to 0.71 and the arc maximum from \
         0.26 to 0.34: both above the Gaussian (0.61, 0.33). The lateral spread FAC2 is \
         still higher for the Gaussian (0.62 against 0.57).\n\
         - Both are high by a factor of about 3 in dose (FB -0.75): the tracer settled out and \
         neither model removes it. This test cannot say which model handles the vertical mixing \
         better. Receptors on arcs of 3 km or more were not used."
    );
}
