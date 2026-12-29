//! A short run of the whole model reduced to one number, shared by the native
//! test and the WebAssembly build so both hash exactly the same work.

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};

pub fn fingerprint() -> u64 {
    let (nx, ny) = (24, 20);
    let height = (0..nx * ny)
        .map(|k| {
            let (i, j) = ((k % nx) as f32, (k / nx) as f32);
            (i - 11.0) * (i - 11.0) * 1.5 + j * 2.0
        })
        .collect();
    let terrain = Terrain::new(nx, ny, 200.0, height);
    let night = HourlyMet {
        time: 0,
        u10: 0.7,
        v10: -0.4,
        u_top: 3.0,
        v_top: 1.0,
        z_top_m: 800.0,
        t2m_c: 3.0,
        t_top_c: 6.0,
        cloud_cover: 0.2,
        shortwave_w_m2: 0.0,
        mixing_height_m: 40.0,
    };
    // A second hour by day, to take the unstable branches too.
    let day = HourlyMet {
        shortwave_w_m2: 350.0,
        mixing_height_m: 500.0,
        u10: 2.5,
        ..night
    };
    let sources = [Source {
        x_m: 1500.0,
        y_m: 1800.0,
        z_m: 8.0,
        rate_g_s: 2.0,
        release_spread_m: 150.0,
    }];
    let config = Config {
        particles_per_hour: 1500,
        ..Config::default()
    };
    let mut model = Model::new(terrain, config);
    let mut hash = 0xcbf2_9ce4_8422_2325_u64;
    for met in [night, day] {
        let hour = model.hour(&met, &sources).expect("complete input");
        let words = hour
            .concentration
            .iter()
            .chain(&hour.wind.u)
            .chain(&hour.wind.omega);
        for word in words {
            hash = (hash ^ u64::from(word.to_bits())).wrapping_mul(0x0000_0100_0000_01b3);
        }
    }
    hash
}
