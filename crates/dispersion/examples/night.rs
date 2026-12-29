//! Replays one episode hour by hour and prints station values.
//! `night EPISODE.txt [setting=value ...]`. The input holds station
//! measurements that may not be redistributed, so it is never committed.

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};

struct Episode {
    nx: usize,
    ny: usize,
    dx: f32,
    height: Vec<f32>,
    sources: Vec<[f32; 5]>,
    stations: Vec<(String, f32, f32, Vec<f32>)>,
    hours: Vec<(f32, HourlyMet)>,
}

fn read(path: &str) -> Episode {
    let text = std::fs::read_to_string(path).expect("episode file");
    let mut e = Episode {
        nx: 0,
        ny: 0,
        dx: 0.0,
        height: Vec::new(),
        sources: Vec::new(),
        stations: Vec::new(),
        hours: Vec::new(),
    };
    for line in text.lines() {
        let mut words = line.split_whitespace();
        let tag = words.next().unwrap_or("");
        let station = (tag == "station").then(|| words.next().expect("id").to_string());
        let time = (tag == "met").then(|| {
            let factor: f32 = words.next().expect("factor").parse().expect("factor");
            let time: i64 = words.next().expect("time").parse().expect("time");
            (factor, time)
        });
        let v: Vec<f32> = words.map(|w| w.parse().expect("number")).collect();
        match tag {
            "grid" => (e.nx, e.ny, e.dx) = (v[0] as usize, v[1] as usize, v[2]),
            "height" => e.height = v,
            "source" => e.sources.push([v[0], v[1], v[2], v[3], v[4]]),
            "station" => e
                .stations
                .push((station.expect("id"), v[0], v[1], v[2..].to_vec())),
            "met" => {
                let (factor, time) = time.expect("time");
                e.hours.push((
                    factor,
                    HourlyMet {
                        time,
                        u10: v[0],
                        v10: v[1],
                        u_top: v[2],
                        v_top: v[3],
                        z_top_m: v[4],
                        t2m_c: v[5],
                        t_top_c: v[6],
                        cloud_cover: v[7],
                        shortwave_w_m2: v[8],
                        mixing_height_m: v[9],
                    },
                ));
            }
            _ => {}
        }
    }
    e
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let episode = read(&args[0]);
    let mut config = Config {
        threads: 5,
        ..Config::default()
    };
    let (mut floor, mut wind_factor, mut rate_factor) = (0.0f32, 1.0f32, 1.0f32);
    for arg in &args[1..] {
        let (name, value) = arg.split_once('=').expect("setting=value");
        let value: f32 = value.parse().expect("number");
        match name {
            "floor" => floor = value,
            "ustar" => config.min_ustar = value,
            "lid" => config.min_mixing_m = value,
            "invl" => config.max_inv_l = value,
            "wind" => wind_factor = value,
            "rate" => rate_factor = value,
            "sigma_h" => config.min_sigma_h = value,
            "tl_h" => config.min_tl_h = value,
            "tw" => config.stable_tw_factor = value,
            "deposition" => config.particles.deposition_m_s = value,
            "drain" => config.drainage.cooling_k = value,
            "z0" => config.z0 = value,
            _ => panic!("unknown setting {name}"),
        }
    }
    let terrain = Terrain::new(episode.nx, episode.ny, episode.dx, episode.height.clone());
    let mut model = Model::new(terrain, config);
    println!("local   lid | measured / model at each station");
    let mut error = (0.0f64, 0.0f64, 0);
    for (k, (factor, met)) in episode.hours.iter().enumerate() {
        let sources: Vec<Source> = episode
            .sources
            .iter()
            .map(|s| Source {
                x_m: s[0],
                y_m: s[1],
                z_m: s[2],
                rate_g_s: s[3] * factor * rate_factor,
                release_spread_m: s[4],
            })
            .collect();
        let mut met = *met;
        met.mixing_height_m = met.mixing_height_m.max(floor);
        met.u10 *= wind_factor;
        met.v10 *= wind_factor;
        let hour = model.hour(&met, &sources).expect("complete input");
        let local = (met.time - 4 * 3600).rem_euclid(86_400) / 3600;
        let mut row = String::new();
        for (_, x, y, seen) in &episode.stations {
            let cell = (y / episode.dx) as usize * episode.nx + (x / episode.dx) as usize;
            let c = hour.concentration[cell];
            let o = seen.get(k).copied().unwrap_or(f32::NAN);
            row += &format!(" | {o:4.0} /{c:5.0}");
            if o.is_finite() {
                error.0 += f64::from((c - o).abs());
                error.1 += f64::from(c - o);
                error.2 += 1;
            }
        }
        println!("{local:02}:00 {:5.0}{row}", hour.stability.mixing_height);
    }
    let n = f64::from(error.2);
    println!(
        "mean absolute error {:.0}, bias {:+.0}, n {}",
        error.0 / n,
        error.1 / n,
        error.2
    );
}
