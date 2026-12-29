//! Smallest case of a calm clear night: flat ground, no wind, the same source
//! everywhere. If smoke filled the mixed layer, a deeper layer would dilute it.

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};

fn main() {
    let night = |mixing_height_m| HourlyMet {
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
        mixing_height_m,
    };
    let (n, dx) = (30, 200.0);
    let sources: Vec<Source> = (0..n * n)
        .map(|c| Source {
            x_m: ((c % n) as f32 + 0.5) * dx,
            y_m: ((c / n) as f32 + 0.5) * dx,
            z_m: 7.0,
            rate_g_s: 0.1,
            release_spread_m: dx / 2.0,
        })
        .collect();
    println!("least u*, most 1/L, lid | centre after 4 h, ug/m3 | filled box without losses");
    for (ustar, inv_l) in [(0.05, f32::INFINITY), (0.2, f32::INFINITY), (0.2, 0.01)] {
        for lid in [20.0, 100.0, 200.0] {
            let config = Config {
                min_ustar: ustar,
                max_inv_l: inv_l,
                threads: 5,
                ..Config::default()
            };
            let mut model = Model::new(Terrain::new(n, n, dx, vec![100.0; n * n]), config);
            let mut last = 0.0;
            for _ in 0..4 {
                let h = model.hour(&night(lid), &sources).expect("complete input");
                let mid = |i: usize, j: usize| h.concentration[j * n + i];
                last = (10..20)
                    .flat_map(|j| (10..20).map(move |i| mid(i, j)))
                    .sum::<f32>()
                    / 100.0;
            }
            // Mean of the fourth hour: 3.5 h of emissions per unit area.
            let filled = 0.1 / (dx * dx) * 3.5 * 3600.0 / lid * 1e6;
            println!("{ustar:4.2} {inv_l:5.2} {lid:4.0} | {last:5.0} | {filled:5.0}");
        }
    }
}
