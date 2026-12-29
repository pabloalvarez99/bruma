//! Cases with a known answer.
#![allow(clippy::disallowed_methods)] // expected values only

use bruma_dispersion::{
    Flow, Options, Plume, Source, SurfaceGrid, Turbulence, ValleyFlow, hanna, simulate_hour,
};
use bruma_wind::{AdjustOptions, Levels, Stability, Terrain, WindField, mass_consistent};

/// Uniform wind and homogeneous turbulence.
struct Homogeneous {
    wind: f32,
    turbulence: Turbulence,
}

impl Flow for Homogeneous {
    fn wind(&self, _: f32, _: f32, _: f32) -> (f32, f32, f32) {
        (self.wind, 0.0, 0.0)
    }
    fn turbulence(&self, _: f32, _: f32, _: f32) -> Turbulence {
        self.turbulence
    }
    fn mixing_height(&self, _: f32, _: f32) -> f32 {
        1e6
    }
    fn extent(&self) -> (f32, f32) {
        (1e6, 1e6)
    }
}

fn spread(values: &[f32]) -> (f64, f64) {
    let n = values.len() as f64;
    let mean = values.iter().map(|&v| f64::from(v)).sum::<f64>() / n;
    let var = values
        .iter()
        .map(|&v| (f64::from(v) - mean).powi(2))
        .sum::<f64>()
        / n;
    (mean, var.sqrt())
}

/// Taylor (1921): the spread of a plume in homogeneous turbulence, ballistic at
/// first and diffusive later. This is the width of the exact Gaussian plume.
#[test]
fn gaussian_plume_widths_follow_taylor() {
    let (sigma, tl) = (0.5f32, 100.0f32);
    let flow = Homogeneous {
        wind: 3.0,
        turbulence: Turbulence {
            sigma_u: 0.0,
            sigma_v: sigma,
            sigma_w: sigma,
            dsigma_w_dz: 0.0,
            tl_u: tl,
            tl_v: tl,
            tl_w: tl,
        },
    };
    let source = Source {
        x_m: 100.0,
        y_m: 5e5,
        z_m: 5e4,
        rate_g_s: 1.0,
        release_spread_m: 0.0,
    };
    for t in [20.0f32, 100.0, 800.0] {
        let options = Options {
            dt_fraction: 0.01,
            dt_min: 0.2,
            dt_max: 1.0,
            deposition_m_s: 0.0,
            ..Options::default()
        };
        let mut plume = Plume::new(options);
        plume.release(&[source], 20_000, 0.0);
        plume.advance(&flow, t, &SurfaceGrid::new(1, 1, 1.0, 1.0), 4);
        let y: Vec<f32> = plume.positions().map(|p| p.1).collect();
        let z: Vec<f32> = plume.positions().map(|p| p.2).collect();
        let x: Vec<f32> = plume.positions().map(|p| p.0).collect();
        let k = f64::from(t / tl);
        let exact = f64::from(sigma * tl) * (2.0 * (k - 1.0 + (-k).exp())).sqrt();
        for got in [spread(&y).1, spread(&z).1] {
            assert!((got / exact - 1.0).abs() < 0.03, "t={t}: {got} vs {exact}");
        }
        assert!((spread(&x).0 - f64::from(100.0 + 3.0 * t)).abs() < 0.5);
    }
}

/// Thomson's well-mixed condition: a uniform tracer must stay uniform in
/// strongly inhomogeneous turbulence.
#[test]
fn a_well_mixed_tracer_stays_mixed() {
    for (inv_l, wstar) in [(-0.02, 1.5), (0.0, 0.0), (0.02, 0.0)] {
        let stability = Stability {
            ustar: 0.3,
            inv_l,
            wstar,
            mixing_height: 200.0,
            z0: 0.5,
        };
        struct Column(Stability);
        impl Flow for Column {
            fn wind(&self, _: f32, _: f32, _: f32) -> (f32, f32, f32) {
                (0.0, 0.0, 0.0)
            }
            fn turbulence(&self, _: f32, _: f32, z: f32) -> Turbulence {
                let mut t = hanna(z.max(5.0), &self.0);
                if z < 5.0 {
                    t.dsigma_w_dz = 0.0;
                }
                t
            }
            fn mixing_height(&self, _: f32, _: f32) -> f32 {
                self.0.mixing_height
            }
            fn extent(&self) -> (f32, f32) {
                (1e6, 1e6)
            }
        }
        // Particles spread evenly from the ground to the lid.
        let sources: Vec<Source> = (0..200)
            .map(|k| Source {
                x_m: 5e5,
                y_m: 5e5,
                z_m: k as f32 + 0.5,
                rate_g_s: 1.0,
                release_spread_m: 0.0,
            })
            .collect();
        let options = Options {
            dt_fraction: 0.05,
            dt_min: 0.1,
            dt_max: 5.0,
            deposition_m_s: 0.0,
            ..Options::default()
        };
        let mut plume = Plume::new(options);
        plume.release(&sources, 40_000, 0.0);
        plume.advance(
            &Column(stability),
            1800.0,
            &SurfaceGrid::new(1, 1, 1.0, 1.0),
            4,
        );
        let mut bins = [0u32; 8];
        for (.., z) in plume.positions() {
            bins[((z / 25.0) as usize).min(7)] += 1;
        }
        for (k, &n) in bins.iter().enumerate() {
            let ratio = f64::from(n) / 5000.0;
            assert!(
                (ratio - 1.0).abs() < 0.08,
                "1/L={inv_l} bin {k}: {ratio} {bins:?}"
            );
        }
    }
}

fn valley() -> (WindField, Stability, Vec<Source>) {
    let (nx, ny) = (30, 24);
    let h = (0..ny)
        .flat_map(|_| (0..nx).map(|i| (i as f32 - 15.0).abs() * 4.0))
        .collect();
    let terrain = Terrain::new(nx, ny, 200.0, h);
    let mut field = WindField::first_guess(terrain, Levels::stretched(8, 10.0, 1.3), |_, _, _| {
        (1.0, 0.3)
    });
    mass_consistent(&mut field, AdjustOptions::default());
    let stability = Stability {
        ustar: 0.15,
        inv_l: 0.03,
        wstar: 0.0,
        mixing_height: 60.0,
        z0: 0.5,
    };
    let sources = vec![
        Source {
            x_m: 1500.0,
            y_m: 2000.0,
            z_m: 8.0,
            rate_g_s: 3.0,
            release_spread_m: 100.0,
        },
        Source {
            x_m: 3500.0,
            y_m: 2600.0,
            z_m: 8.0,
            rate_g_s: 1.0,
            release_spread_m: 100.0,
        },
    ];
    (field, stability, sources)
}

#[test]
fn same_bits_on_any_number_of_threads() {
    let (field, stability, sources) = valley();
    let flow = ValleyFlow {
        field: &field,
        stability,
        min_sigma_h: 0.3,
        min_tl_h: 0.0,
        stable_tw_factor: 1.0,
        canopy_m: 5.0,
    };
    let run = |threads| {
        let mut plume = Plume::new(Options::default());
        let grid = SurfaceGrid::new(30, 24, 200.0, 20.0);
        simulate_hour(&mut plume, &flow, &sources, 3000, &grid, threads);
        simulate_hour(&mut plume, &flow, &sources, 3000, &grid, threads)
    };
    let one = run(1);
    assert!(one.concentration.iter().any(|&c| c > 0.0));
    for threads in [3, 8, 32] {
        let other = run(threads);
        let bits = |v: &[f32]| v.iter().map(|x| x.to_bits()).collect::<Vec<_>>();
        assert_eq!(
            bits(&one.concentration),
            bits(&other.concentration),
            "{threads}"
        );
        assert_eq!(
            bits(&one.sampling_error),
            bits(&other.sampling_error),
            "{threads}"
        );
    }
}

/// Without deposition, inside a box nothing leaves, what is emitted is aloft.
#[test]
fn mass_is_conserved() {
    let (field, stability, sources) = valley();
    let flow = ValleyFlow {
        field: &field,
        stability,
        min_sigma_h: 0.3,
        min_tl_h: 0.0,
        stable_tw_factor: 1.0,
        canopy_m: 5.0,
    };
    let mut plume = Plume::new(Options {
        deposition_m_s: 0.0,
        ..Options::default()
    });
    plume.release(&sources, 4000, 600.0);
    plume.advance(&flow, 600.0, &SurfaceGrid::new(30, 24, 200.0, 20.0), 4);
    assert_eq!(plume.len(), 4000);
    assert!(
        (plume.mass_g() - 4.0 * 600.0).abs() < 0.01,
        "{}",
        plume.mass_g()
    );
}

/// Smoke above the mixed layer must stay there, in every stability.
#[test]
fn the_lid_holds_from_above() {
    for (inv_l, h, z) in [
        (0.0, 100.0, 150.0),
        (0.046, 40.0, 60.0),
        (-0.02, 100.0, 150.0),
    ] {
        let stability = Stability {
            ustar: 0.3,
            inv_l,
            wstar: 1.0,
            mixing_height: h,
            z0: 0.5,
        };
        let field = WindField::first_guess(
            Terrain::flat(4, 4, 1e5),
            Levels::stretched(8, 10.0, 1.3),
            |_, _, _| (0.0, 0.0),
        );
        let flow = ValleyFlow {
            field: &field,
            stability,
            min_sigma_h: 0.0,
            min_tl_h: 0.0,
            stable_tw_factor: 1.0,
            canopy_m: 5.0,
        };
        let source = Source {
            x_m: 2e5,
            y_m: 2e5,
            z_m: z,
            rate_g_s: 1.0,
            release_spread_m: 0.0,
        };
        let mut plume = Plume::new(Options {
            deposition_m_s: 0.0,
            ..Options::default()
        });
        plume.release(&[source], 4000, 0.0);
        plume.advance(&flow, 4.0 * 3600.0, &SurfaceGrid::new(1, 1, 1.0, 1.0), 4);
        let below = plume.positions().filter(|p| p.2 <= h).count();
        assert_eq!(below, 0, "1/L={inv_l}, h={h}");
    }
}

/// A very stable night with a 20 m layer has h/L under 1 and is still stable:
/// vertical stirring dies out towards the top of the layer.
#[test]
fn a_shallow_stable_night_is_not_neutral() {
    let s = Stability {
        ustar: 0.1,
        inv_l: 0.046,
        wstar: 0.0,
        mixing_height: 20.0,
        z0: 0.5,
    };
    assert!(hanna(18.0, &s).sigma_w < 0.3 * hanna(2.0, &s).sigma_w);
}
