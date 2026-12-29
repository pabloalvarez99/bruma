//! A winter night and day in a synthetic valley.
#![allow(clippy::disallowed_methods)] // expected values only

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};

fn valley() -> Terrain {
    let (nx, ny) = (40, 30);
    let h = (0..ny)
        .flat_map(|_| (0..nx).map(|i| 100.0 + 0.12 * (i as f32 - 20.0).powi(2) * 5.0))
        .collect();
    Terrain::new(nx, ny, 200.0, h)
}

#[test]
fn a_calm_night_holds_more_smoke_than_a_windy_afternoon() {
    let night = HourlyMet {
        time: 0,
        u10: 0.5,
        v10: 0.0,
        u_top: 2.0,
        v_top: 0.0,
        z_top_m: 850.0,
        t2m_c: 2.0,
        t_top_c: 6.0,
        cloud_cover: 0.0,
        shortwave_w_m2: 0.0,
        mixing_height_m: 30.0,
    };
    let afternoon = HourlyMet {
        u10: 4.0,
        u_top: 9.0,
        shortwave_w_m2: 400.0,
        mixing_height_m: 600.0,
        ..night
    };
    // Chimneys on the western slope of the valley.
    let sources: Vec<Source> = (0..10)
        .map(|k| Source {
            x_m: 2500.0,
            y_m: 2000.0 + 200.0 * k as f32,
            z_m: 8.0,
            rate_g_s: 1.0,
            release_spread_m: 200.0,
        })
        .collect();
    let run = |met: HourlyMet| {
        let mut model = Model::new(
            valley(),
            Config {
                particles_per_hour: 5000,
                threads: 4,
                ..Config::default()
            },
        );
        model.hour(&met, &sources).unwrap();
        model.hour(&met, &sources).unwrap()
    };
    let total = |c: &[f32]| c.iter().map(|&v| f64::from(v)).sum::<f64>();
    let (still, windy) = (run(night), run(afternoon));
    assert!(total(&still.concentration) > 5.0 * total(&windy.concentration));

    // Cold air drains east, towards the valley floor at x = 4 km.
    let mean_x = |c: &[f32]| {
        let moment: f64 = c
            .iter()
            .enumerate()
            .map(|(k, &v)| f64::from(v) * ((k % 40) as f64 + 0.5) * 200.0)
            .sum();
        moment / total(c)
    };
    let x = mean_x(&still.concentration);
    assert!(x > 3000.0, "smoke should move downhill from 2.5 km: {x}");

    // A gap is an error, never calm air.
    let mut model = Model::new(valley(), Config::default());
    let gap = HourlyMet {
        mixing_height_m: f32::NAN,
        ..night
    };
    assert_eq!(model.hour(&gap, &sources).unwrap_err().0, "mixing_height_m");
    let gap = HourlyMet {
        u10: f32::NAN,
        ..night
    };
    assert_eq!(model.hour(&gap, &sources).unwrap_err().0, "u10");
}

#[test]
fn the_town_floors_reach_the_stability_that_moves_the_particles() {
    let night = HourlyMet {
        time: 0,
        u10: 0.3,
        v10: 0.0,
        u_top: 0.0,
        v_top: 0.0,
        z_top_m: 800.0,
        t2m_c: 3.0,
        t_top_c: 10.0,
        cloud_cover: 0.3,
        shortwave_w_m2: 0.0,
        mixing_height_m: 15.0,
    };
    let run = |config: Config| {
        let mut model = Model::new(Terrain::new(8, 8, 200.0, vec![0.0; 64]), config);
        model.hour(&night, &[]).expect("complete input").stability
    };
    let as_is = run(Config::default());
    let town = run(Config {
        min_ustar: 0.2,
        min_mixing_m: 120.0,
        max_inv_l: 0.01,
        ..Config::default()
    });
    assert!(as_is.mixing_height < 25.0 && as_is.ustar < 0.1 && as_is.inv_l > 0.03);
    assert_eq!(
        (town.ustar, town.mixing_height, town.inv_l),
        (0.2, 120.0, 0.01)
    );
}

#[test]
fn a_source_below_ground_or_with_negative_spread_is_refused() {
    let night = HourlyMet {
        time: 0,
        u10: 1.0,
        v10: 0.0,
        u_top: 2.0,
        v_top: 0.0,
        z_top_m: 800.0,
        t2m_c: 3.0,
        t_top_c: 10.0,
        cloud_cover: 0.3,
        shortwave_w_m2: 0.0,
        mixing_height_m: 100.0,
    };
    let source = |z_m, release_spread_m| Source {
        x_m: 500.0,
        y_m: 500.0,
        z_m,
        rate_g_s: 1.0,
        release_spread_m,
    };
    let mut model = Model::new(Terrain::new(8, 8, 200.0, vec![0.0; 64]), Config::default());
    assert!(model.hour(&night, &[source(7.0, 100.0)]).is_ok());
    for bad in [source(-1.0, 100.0), source(7.0, -5.0)] {
        assert_eq!(model.hour(&night, &[bad]).unwrap_err().0, "sources");
    }
}

#[test]
fn the_defaults_are_the_values_chosen_on_the_validation_runs() {
    // `docs/validation/` chose these on the odd Prairie Grass runs; changing
    // them means redoing that split, so this test makes it a deliberate act.
    let c = Config::default();
    assert_eq!((c.min_tl_h, c.stable_tw_factor), (30.0, 1.5));
    assert_eq!(
        (c.min_ustar, c.min_mixing_m, c.max_inv_l),
        (0.05, 0.0, f32::INFINITY)
    );
}

#[test]
fn a_wind_that_is_not_a_number_is_refused_and_nothing_is_advanced() {
    let night = HourlyMet {
        time: 0,
        u10: 1.0,
        v10: 0.0,
        u_top: 2.0,
        v_top: 0.0,
        z_top_m: 800.0,
        t2m_c: 3.0,
        t_top_c: 10.0,
        cloud_cover: 0.3,
        shortwave_w_m2: 0.0,
        mixing_height_m: 100.0,
    };
    let source = Source {
        x_m: 500.0,
        y_m: 500.0,
        z_m: 7.0,
        rate_g_s: 1.0,
        release_spread_m: 100.0,
    };
    // A drainage setting that is not a number: the only way to a wind of NaN that
    // the inputs' own checks let through.
    let config = Config {
        drainage: bruma_dispersion::Drainage {
            cooling_k: f32::NAN,
            ..Config::default().drainage
        },
        ..Config::default()
    };
    let height = (0..64).map(|k| 0.5 * (k % 8) as f32 * 10.0).collect();
    let mut model = Model::new(Terrain::new(8, 8, 200.0, height), config);
    let error = model
        .hour(&night, &[source])
        .expect_err("an invalid wind came back as a finished hour");
    assert_eq!(error.0, "wind");
}
