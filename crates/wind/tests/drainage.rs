#![allow(clippy::disallowed_methods)] // expected values only

use bruma_wind::{
    AdjustOptions, Drainage, HourlyMet, Levels, Terrain, first_guess, mass_consistent,
};

/// A north-south valley whose floor is at the middle column.
fn valley() -> Terrain {
    let (nx, ny) = (41, 20);
    let h = (0..ny)
        .flat_map(|_| (0..nx).map(|i| (i as f32 - 20.0).abs() * 6.0))
        .collect();
    Terrain::new(nx, ny, 200.0, h)
}

fn calm_night() -> HourlyMet {
    HourlyMet {
        time: 0,
        u10: 0.0,
        v10: 0.0,
        u_top: 0.0,
        v_top: 0.0,
        z_top_m: 800.0,
        t2m_c: 2.0,
        t_top_c: 6.0,
        cloud_cover: 0.0,
        shortwave_w_m2: 0.0,
        mixing_height_m: 30.0,
    }
}

#[test]
fn cold_air_runs_down_and_rises_over_the_floor() {
    let terrain = valley();
    let levels = Levels::stretched(10, 8.0, 1.3);
    let mut field = first_guess(&terrain, &levels, &calm_night(), 0.5, &Drainage::default());
    mass_consistent(
        &mut field,
        AdjustOptions {
            vertical_ease: 0.3,
            ..Default::default()
        },
    );
    let (y, z) = (2000.0, 13.0);
    let (west, ..) = field.sample(2000.0, y, z);
    let (east, ..) = field.sample(6200.0, y, z);
    assert!(west > 0.3 && east < -0.3, "west {west} east {east}");
    let (.., up) = field.sample(20.5 * 200.0, y, 60.0);
    assert!(up > 0.0, "converging air must rise: {up}");
}

#[test]
fn no_drainage_by_day_or_in_strong_wind() {
    let d = Drainage::default();
    let night = calm_night();
    assert!(d.strength(&night) > 0.99);
    assert_eq!(
        d.strength(&HourlyMet {
            shortwave_w_m2: 400.0,
            ..night
        }),
        0.0
    );
    assert!(
        d.strength(&HourlyMet {
            u_top: 15.0,
            ..night
        }) < 0.01
    );
    assert!(
        d.strength(&HourlyMet {
            cloud_cover: 1.0,
            ..night
        }) < 0.3
    );
}
