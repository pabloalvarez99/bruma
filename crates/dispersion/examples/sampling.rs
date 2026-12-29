//! How wrong is one run from the finite number of particles, and does the
//! model's own `sampling_error` say so? `scripts/sampling.sh` runs it.

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};

fn main() {
    let args: Vec<usize> = std::env::args()
        .skip(1)
        .filter_map(|a| a.parse().ok())
        .collect();
    let [particles, runs] = args[..] else {
        panic!("usage: sampling <particles per hour> <independent runs>")
    };
    let nx = 75;
    let ny = nx * 4 / 5;
    // 30 x 24 km of rolling valley at 200 m: about the size of a city domain.
    let height: Vec<f32> = (0..nx * ny)
        .map(|k| {
            let (i, j) = ((k % nx) as f32, (k / nx) as f32);
            100.0 + 0.04 * (i - nx as f32 / 2.0) * (i - nx as f32 / 2.0) + 0.3 * j
        })
        .collect();
    let night = HourlyMet {
        time: 0,
        u10: 1.0,
        v10: 0.3,
        u_top: 4.0,
        v_top: 1.0,
        z_top_m: 850.0,
        t2m_c: 3.0,
        t_top_c: 6.0,
        cloud_cover: 0.1,
        shortwave_w_m2: 0.0,
        mixing_height_m: 40.0,
    };
    // The built-up area is the middle third of the domain on each side, one
    // source every 500 m, so the number of sources grows with the area.
    let (w, h) = (nx as f32 * 200.0, ny as f32 * 200.0);
    let (cols, rows) = ((w / 3.0 / 500.0) as usize, (h / 3.0 / 500.0) as usize);
    let sources: Vec<Source> = (0..cols * rows)
        .map(|k| Source {
            x_m: w / 3.0 + 500.0 * (k % cols) as f32,
            y_m: h / 3.0 + 500.0 * (k / cols) as f32,
            z_m: 8.0,
            rate_g_s: 0.2,
            release_spread_m: 400.0,
        })
        .collect();
    let one = |seed: u64| {
        let config = Config {
            particles_per_hour: particles,
            threads: 5,
            particles: bruma_dispersion::plume::Options {
                seed,
                ..Default::default()
            },
            ..Config::default()
        };
        let mut model = Model::new(Terrain::new(nx, ny, 200.0, height.clone()), config);
        model.hour(&night, &sources).expect("complete input");
        model.hour(&night, &sources).expect("complete input")
    };
    let hours: Vec<_> = (0..runs as u64).map(one).collect();
    let cells = hours[0].concentration.len();
    let mean: Vec<f64> = (0..cells)
        .map(|c| {
            hours
                .iter()
                .map(|h| f64::from(h.concentration[c]))
                .sum::<f64>()
                / runs as f64
        })
        .collect();
    let peak = mean.iter().copied().fold(0.0, f64::max);
    let (mut rel, mut in80, mut in95, mut n) = (Vec::new(), 0, 0, 0);
    for h in &hours {
        for c in 0..cells {
            if mean[c] < 0.1 * peak {
                continue;
            }
            let d = (f64::from(h.concentration[c]) - mean[c]).abs();
            let se = f64::from(h.sampling_error[c]);
            rel.push(d / mean[c]);
            in80 += usize::from(d <= 1.2816 * se);
            in95 += usize::from(d <= 1.96 * se);
            n += 1;
        }
    }
    rel.sort_by(f64::total_cmp);
    println!(
        "| {particles} | {runs} | {n} | {:.0} % | {:.0} % | {:.0} % |",
        100.0 * rel[rel.len() / 2],
        100.0 * in80 as f64 / n as f64,
        100.0 * in95 as f64 / n as f64
    );
}
