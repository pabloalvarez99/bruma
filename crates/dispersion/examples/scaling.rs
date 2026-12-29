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
    // Optional third argument: cells along x (y is 4/5 of it); default 150 x 120.
    let (particles, threads, nx) = match args[..] {
        [p, t] => (p, t, 150),
        [p, t, n] => (p, t, n),
        _ => panic!("usage: scaling <particles> <threads> [cells along x]"),
    };
    let ny = nx * 4 / 5;
    // 30 x 24 km of rolling valley at 200 m: about the size of a city domain.
    let height = (0..nx * ny)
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
        "| {nx} x {ny} | {:.0} x {:.0} | {} | {particles} | {threads} | {seconds:.2} | {:.0} |",
        w / 1000.0,
        h / 1000.0,
        sources.len(),
        peak_mb()
    );
}
