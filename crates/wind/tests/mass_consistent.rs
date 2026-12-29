//! Against exact solutions and against an independent dense iteration.

#![allow(clippy::disallowed_methods)] // expected values only

use bruma_wind::poisson::{Mesh, Multigrid};
use bruma_wind::{AdjustOptions, Levels, Terrain, WindField, mass_consistent};
use std::f64::consts::PI;

fn hill(nx: usize, ny: usize, dx: f32, height: f32) -> Terrain {
    let (cx, cy) = (nx as f32 * dx * 0.5, ny as f32 * dx * 0.5);
    let h = (0..ny)
        .flat_map(|j| {
            (0..nx).map(move |i| {
                let x = (i as f32 + 0.5) * dx - cx;
                let y = (j as f32 + 0.5) * dx - cy;
                height * (-(x * x + y * y) / (800.0 * 800.0)).exp()
            })
        })
        .collect();
    Terrain::new(nx, ny, dx, h)
}

/// Manufactured solution honouring the boundary conditions.
fn manufactured(n: usize, nz: usize) -> f64 {
    let (lx, ly, h) = (4000.0, 3000.0, 300.0);
    let (ah, av) = (1.0, 0.09);
    let mesh = Mesh {
        dx: vec![lx / n as f64; n],
        dy: vec![ly / n as f64; n],
        dz: vec![h / nz as f64; nz],
        ah,
        av,
    };
    let (kx, ky, kz) = (PI / lx, PI / ly, PI / (2.0 * h));
    let exact: Vec<f64> = (0..nz)
        .flat_map(|k| {
            (0..n).flat_map(move |j| {
                (0..n).map(move |i| {
                    let x = (i as f64 + 0.5) * lx / n as f64;
                    let y = (j as f64 + 0.5) * ly / n as f64;
                    let z = (k as f64 + 0.5) * h / nz as f64;
                    (kx * x).sin() * (ky * y).sin() * (kz * z).cos()
                })
            })
        })
        .collect();
    let lambda = -(ah * (kx * kx + ky * ky) + av * kz * kz);
    let f: Vec<f64> = exact.iter().map(|p| lambda * p).collect();
    let mut p = vec![0.0; f.len()];
    let report = Multigrid::new(mesh).solve(&mut p, &f, 1e-10, 60);
    assert!(report.relative_residual <= 1e-10, "{report:?}");
    p.iter()
        .zip(&exact)
        .map(|(a, b)| (a - b).abs())
        .fold(0.0, f64::max)
}

#[test]
fn solver_converges_at_second_order() {
    let errors = [
        manufactured(16, 8),
        manufactured(32, 16),
        manufactured(64, 32),
    ];
    for pair in errors.windows(2) {
        let order = (pair[0] / pair[1]).log2();
        assert!(
            (1.8..2.2).contains(&order),
            "order {order}, errors {errors:?}"
        );
    }
}

#[test]
fn cycle_count_does_not_grow_with_size() {
    for n in [32, 64, 128, 97] {
        let levels = Levels::stretched(14, 8.0, 1.25);
        let dz = (0..levels.count())
            .map(|k| f64::from(levels.thickness(k)))
            .collect();
        let mesh = Mesh {
            dx: vec![150.0; n],
            dy: vec![150.0; n],
            dz,
            ah: 1.0,
            av: 0.04,
        };
        let f: Vec<f64> = (0..n * n * 14)
            .map(|i| f64::from((i as u32).wrapping_mul(2_654_435_761) >> 16) - 32768.0)
            .collect();
        let mut p = vec![0.0; f.len()];
        let report = Multigrid::new(mesh).solve(&mut p, &f, 1e-8, 60);
        assert!(
            report.relative_residual <= 1e-8 && report.cycles <= 14,
            "n={n}: {report:?}"
        );
    }
}

/// Plain Gauss-Seidel over an explicitly assembled operator, sharing no code
/// with the multigrid.
#[test]
fn matches_a_naive_solver() {
    let (nx, ny) = (11, 9);
    let dz: [f64; 5] = [10.0, 14.0, 20.0, 30.0, 45.0];
    let (dx, ah, av) = (120.0, 1.0, 0.25);
    let nz = dz.len();
    let f: Vec<f64> = (0..nx * ny * nz)
        .map(|i| ((i * 37 % 101) as f64 - 50.0) * 1e-4)
        .collect();
    let mesh = Mesh {
        dx: vec![dx; nx],
        dy: vec![dx; ny],
        dz: dz.to_vec(),
        ah,
        av,
    };
    let mut fast = vec![0.0; f.len()];
    Multigrid::new(mesh).solve(&mut fast, &f, 1e-11, 60);

    let mut slow = vec![0.0; f.len()];
    for _ in 0..6000 {
        for k in 0..nz {
            for j in 0..ny {
                for i in 0..nx {
                    let at = (k * ny + j) * nx + i;
                    let (mut sum, mut diag) = (0.0, 0.0);
                    let mut link = |other: Option<usize>, c: f64| {
                        diag += c;
                        if let Some(o) = other {
                            sum += c * slow[o];
                        }
                    };
                    let side = ah / (dx * dx);
                    link(
                        (i > 0).then(|| at - 1),
                        if i > 0 { side } else { 2.0 * side },
                    );
                    link(
                        (i + 1 < nx).then(|| at + 1),
                        if i + 1 < nx { side } else { 2.0 * side },
                    );
                    link(
                        (j > 0).then(|| at - nx),
                        if j > 0 { side } else { 2.0 * side },
                    );
                    link(
                        (j + 1 < ny).then(|| at + nx),
                        if j + 1 < ny { side } else { 2.0 * side },
                    );
                    if k > 0 {
                        link(Some(at - nx * ny), av / (0.5 * (dz[k - 1] + dz[k]) * dz[k]));
                    }
                    if k + 1 < nz {
                        link(Some(at + nx * ny), av / (0.5 * (dz[k + 1] + dz[k]) * dz[k]));
                    } else {
                        link(None, av / (0.5 * dz[k] * dz[k]));
                    }
                    slow[at] = (sum - f[at]) / diag;
                }
            }
        }
    }
    let scale = slow.iter().fold(0.0f64, |m, x| m.max(x.abs()));
    for (a, b) in fast.iter().zip(&slow) {
        assert!((a - b).abs() < 1e-6 * scale, "{a} vs {b}");
    }
}

#[test]
fn uniform_wind_over_flat_ground_is_untouched() {
    let mut field = WindField::first_guess(
        Terrain::flat(20, 16, 150.0),
        Levels::stretched(8, 10.0, 1.3),
        |_, _, _| (3.0, -1.0),
    );
    mass_consistent(&mut field, AdjustOptions::default());
    assert!(field.u.iter().all(|&u| (u - 3.0).abs() < 1e-6));
    assert!(field.v.iter().all(|&v| (v + 1.0).abs() < 1e-6));
    assert!(field.omega.iter().all(|&w| w.abs() < 1e-6));
}

fn adjusted(ease: f32) -> (f64, f64, WindField) {
    let mut field = WindField::first_guess(
        hill(48, 40, 150.0, 150.0),
        Levels::stretched(12, 10.0, 1.3),
        |_, _, _| (3.0, 0.0),
    );
    let max = |v: Vec<f64>| v.iter().fold(0.0f64, |m, x| m.max(x.abs()));
    let before = max(field.divergence());
    let report = mass_consistent(
        &mut field,
        AdjustOptions {
            vertical_ease: ease,
            ..Default::default()
        },
    );
    assert!(report.relative_residual <= 1e-6, "{report:?}");
    let after = max(field.divergence());
    (before, after, field)
}

#[test]
fn divergence_vanishes_over_a_hill() {
    let (before, after, field) = adjusted(1.0);
    assert!(
        before > 1e-3,
        "the test needs something to remove: {before}"
    );
    assert!(after < 2e-6 * before.max(1.0), "{before} -> {after}");
    let ground = field.terrain.nx * field.terrain.ny;
    assert!(
        field.omega[..ground].iter().all(|&w| w == 0.0),
        "flow through the ground"
    );
}

/// Stable air resists vertical motion, so it must deflect further sideways.
#[test]
fn stable_air_goes_around() {
    let sideways = |f: &WindField| f.v.iter().map(|v| f64::from(*v).powi(2)).sum::<f64>();
    let neutral = sideways(&adjusted(1.0).2);
    let stable = sideways(&adjusted(0.1).2);
    assert!(stable > 1.3 * neutral, "stable {stable} neutral {neutral}");
}
