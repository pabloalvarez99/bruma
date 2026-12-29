//! Time and memory for one simulated hour. `scripts/scaling.sh` runs it.

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};
use std::time::Instant;

/// Peak resident memory of this process, MB (Linux).
fn peak_mb() -> f64 {
    std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|s| {
            let line = s.lines().find(|l| l.starts_with("VmHWM:"))?;
            line.split_whitespace().nth(1)?.parse::<f64>().ok()
        })
        .map_or(f64::NAN, |kb| kb / 1024.0)
}

fn main() {
    let args: Vec<usize> = std::env::args()
        .skip(1)
        .filter_map(|a| a.parse().ok())
        .collect();
    let [particles, threads] = args[..] else {
        panic!("usage: scaling <particles> <threads>")
    };
    // 30 x 24 km of rolling valley at 200 m: about the size of a city domain.
    let (nx, ny) = (150, 120);
    let height = (0..nx * ny)
        .map(|k| {
            let (i, j) = ((k % nx) as f32, (k / nx) as f32);
            100.0 + 0.04 * (i - 75.0) * (i - 75.0) + 0.3 * j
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
    let sources: Vec<Source> = (0..400)
        .map(|k| Source {
            x_m: 10_000.0 + 500.0 * (k % 20) as f32,
            y_m: 7_000.0 + 500.0 * (k / 20) as f32,
            z_m: 8.0,
            rate_g_s: 0.2,
            release_spread_m: 400.0,
        })
        .collect();
    let config = Config {
        particles_per_hour: particles,
        threads,
        ..Config::default()
    };
    let mut model = Model::new(Terrain::new(nx, ny, 200.0, height), config);
    model.hour(&night, &sources).expect("complete input");
    let start = Instant::now();
    model.hour(&night, &sources).expect("complete input");
    let seconds = start.elapsed().as_secs_f64();
    println!(
        "| {particles} | {threads} | {seconds:.2} | {:.0} |",
        peak_mb()
    );
}
