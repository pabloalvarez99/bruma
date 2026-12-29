//! What every run over Temuco shares: the domain, its terrain, the stoves and
//! the stations.

use crate::episode::{era5_series, meteorology, replace_mixing_height, station_series};
use crate::seal::{self, Key};
use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};
use bruma_emissions::{Block, annual_grams, heating_degrees, inventory, rate_g_s};
use serde_json::Value;
use std::collections::BTreeMap;
use std::error::Error;
use std::path::Path;
use terreno_cog::{Cog, FileSource};
use terreno_height::{Grid, LocalPlane};

/// Area shown by the page: west, south, east, north.
pub const BBOX: [f64; 4] = [-72.72, -38.81, -72.50, -38.67];
const MARGIN_M: f64 = 3000.0;
pub const CELL_M: f64 = 200.0;
/// Winter civil time. SINCA rows are read with it all winter.
pub const UTC_OFFSET_S: i64 = -4 * 3600;
/// Chimney top plus a small rise, m. Assumption.
pub const RELEASE_M: f32 = 7.0;
/// Id, name, longitude, latitude.
pub const STATIONS: [(&str, &str, f64, f64); 3] = [
    ("901", "Las Encinas", -72.619012, -38.748651),
    ("902", "Padre Las Casas II", -72.598796, -38.764768),
    ("905", "Ñielol", -72.580002, -38.727003),
];

pub fn read_json(path: &Path, key: Option<&Key>) -> Result<Value, Box<dyn Error>> {
    Ok(serde_json::from_str(&seal::read(path, key)?)?)
}

/// Area-weighted centroid of a ring of `[lon, lat]`; the mean if it is flat.
fn centroid(ring: &[Value]) -> Option<(f64, f64)> {
    let p: Vec<(f64, f64)> = ring
        .iter()
        .filter_map(|v| Some((v[0].as_f64()?, v[1].as_f64()?)))
        .collect();
    let (x0, y0) = *p.first()?;
    let (mut a, mut cx, mut cy) = (0.0, 0.0, 0.0);
    for w in p.windows(2) {
        let (ax, ay, bx, by) = (w[0].0 - x0, w[0].1 - y0, w[1].0 - x0, w[1].1 - y0);
        let cross = ax * by - bx * ay;
        a += cross;
        cx += (ax + bx) * cross;
        cy += (ay + by) * cross;
    }
    if a.abs() < 1e-14 {
        let n = p.len() as f64;
        return Some((
            p.iter().map(|v| v.0).sum::<f64>() / n,
            p.iter().map(|v| v.1).sum::<f64>() / n,
        ));
    }
    Some((x0 + cx / (3.0 * a), y0 + cy / (3.0 * a)))
}

/// A block and its longitude and latitude.
type Placed = (Block, f64, f64);

/// Census blocks (urban) and entities (rural) with their position.
fn census(dir: &Path) -> Result<Vec<Placed>, Box<dyn Error>> {
    let mut out = Vec::new();
    for (layer, urban) in [(0, true), (1, false)] {
        let json = read_json(&dir.join(format!("temuco_layer{layer}.geojson")), None)?;
        for f in json["features"].as_array().ok_or("census: no features")? {
            let p = &f["properties"];
            let g = &f["geometry"];
            let ring = if g["type"] == "MultiPolygon" {
                &g["coordinates"][0][0]
            } else {
                &g["coordinates"][0]
            };
            let commune = p["CUT"].as_u64().ok_or("census: no commune")? as u32;
            let id = p["MANZENT"].as_u64().ok_or("census: no block id")?;
            // CUT (4 digits) then district (2), then seven more digits.
            let district = urban.then_some((id / 10_000_000) as u32);
            let block = Block {
                commune,
                district,
                wood_households: p["n_comb_calefaccion_lena"].as_u64().unwrap_or(0) as u32,
            };
            let (lon, lat) = ring
                .as_array()
                .and_then(|r| centroid(r))
                .ok_or("census: no geometry")?;
            out.push((block, lon, lat));
        }
    }
    Ok(out)
}

pub struct Scene {
    pub plane: LocalPlane,
    pub nx: usize,
    pub ny: usize,
    /// Size of the domain, m.
    pub width_m: f64,
    pub height_m: f64,
    /// Mean terrain height of each model cell, rows south to north.
    pub ground: Vec<f32>,
    /// Annual wood smoke of each model cell, g.
    pub cells: Vec<f64>,
    /// Annual wood smoke that falls outside the domain, g.
    pub outside_g: f64,
    /// Heating degrees of the reference year.
    degrees: f64,
    dem: [Cog<FileSource>; 1],
}

impl Scene {
    pub fn load(cache: &Path) -> Result<Self, Box<dyn Error>> {
        // Domain: the page area plus a margin, origin at its south-west corner.
        let page = LocalPlane::new(BBOX[0], BBOX[1]);
        let (width, height) = page.forward(BBOX[2], BBOX[3]);
        let (lon0, lat0) = page.inverse(-MARGIN_M, -MARGIN_M);
        let plane = LocalPlane::new(lon0, lat0);
        let (width_m, height_m) = (width + 2.0 * MARGIN_M, height + 2.0 * MARGIN_M);
        let nx = (width_m / CELL_M).ceil() as usize;
        let ny = (height_m / CELL_M).ceil() as usize;
        let dem = [Cog::open(FileSource(
            cache.join("dem/Copernicus_DSM_COG_10_S39_00_W073_00_DEM.tif"),
        ))?];

        // Sources: blocks added up into model cells.
        let blocks = census(&cache.join("census"))?;
        let grams = annual_grams(
            &blocks.iter().map(|b| b.0).collect::<Vec<_>>(),
            &inventory::TEMUCO_2020,
        );
        let mut cells = vec![0.0f64; nx * ny];
        let mut outside_g = 0.0;
        for ((_, lon, lat), g) in blocks.iter().zip(&grams) {
            let (x, y) = plane.forward(*lon, *lat);
            let (i, j) = ((x / CELL_M).floor(), (y / CELL_M).floor());
            if i >= 0.0 && j >= 0.0 && (i as usize) < nx && (j as usize) < ny {
                cells[j as usize * nx + i as usize] += g;
            } else {
                outside_g += g;
            }
        }

        let year = read_json(&cache.join("openmeteo/daily_2020.json"), None)?;
        let degrees: f64 = year["daily"]["temperature_2m_mean"]
            .as_array()
            .ok_or("no daily temperatures")?
            .iter()
            .map(|t| t.as_f64().map(heating_degrees).ok_or("gap in 2020"))
            .sum::<Result<_, _>>()?;

        let mut scene = Self {
            plane,
            nx,
            ny,
            width_m,
            height_m,
            ground: Vec::new(),
            cells,
            outside_g,
            degrees,
            dem,
        };
        scene.ground = scene.terrain(CELL_M, nx, ny)?;
        if scene.ground.iter().any(|h| !h.is_finite()) {
            return Err("terrain has gaps".into());
        }
        Ok(scene)
    }

    /// Terrain averaged over an `nx` by `ny` grid of `dx` metre cells.
    pub fn terrain(&self, dx: f64, nx: usize, ny: usize) -> Result<Vec<f32>, Box<dyn Error>> {
        let grid = Grid {
            plane: self.plane,
            x0: 0.0,
            y0: 0.0,
            dx,
            nx,
            ny,
        };
        Ok(grid.average(&self.dem)?)
    }

    pub fn model(&self, particles: usize) -> Model {
        let threads = std::thread::available_parallelism().map_or(1, |n| n.get().min(3));
        self.model_with(Config {
            threads,
            particles_per_hour: particles,
            ..Config::default()
        })
    }
    pub fn model_with(&self, config: Config) -> Model {
        Model::new(
            Terrain::new(self.nx, self.ny, CELL_M as f32, self.ground.clone()),
            config,
        )
    }

    /// Emission rate of `annual_g` grams a year in the hour starting at `time`
    /// whose local day averaged `day_mean_c`. `shape` rescales each local hour.
    pub fn rate(&self, annual_g: f64, day_mean_c: f64, time: i64, shape: &[f64; 24]) -> f64 {
        let hour = local_hour(time);
        rate_g_s(annual_g, day_mean_c, self.degrees, hour) * shape[hour]
    }

    pub fn sources(&self, day_mean_c: f64, time: i64, shape: &[f64; 24]) -> Vec<Source> {
        self.cells
            .iter()
            .enumerate()
            .filter(|(_, g)| **g > 0.0)
            .map(|(c, g)| Source {
                x_m: ((c % self.nx) as f32 + 0.5) * CELL_M as f32,
                y_m: ((c / self.nx) as f32 + 0.5) * CELL_M as f32,
                z_m: RELEASE_M,
                rate_g_s: self.rate(*g, day_mean_c, time, shape) as f32,
                release_spread_m: CELL_M as f32 / 2.0,
            })
            .collect()
    }
}

/// The declared hourly profile, unchanged.
pub const AS_DECLARED: [f64; 24] = [1.0; 24];

pub fn local_hour(time: i64) -> usize {
    ((time + UTC_OFFSET_S).rem_euclid(86_400) / 3600) as usize
}

/// Hourly meteorology keyed by UTC seconds.
pub type Meteorology = BTreeMap<i64, HourlyMet>;

/// Meteorology of one cached Open-Meteo answer.
pub fn load_meteorology(path: &Path, key: Option<&Key>) -> Result<Meteorology, Box<dyn Error>> {
    Ok(meteorology(&read_json(path, key)?))
}

/// A winter's meteorology with the mixing height of ERA5 in place of the
/// forecast service's (`docs/more-winters-protocol.md`, amendment point 1).
pub fn era5_meteorology(
    cache: &Path,
    year: i64,
    key: Option<&Key>,
) -> Result<Meteorology, Box<dyn Error>> {
    let mut json = read_json(&cache.join(format!("openmeteo/winter_{year}.json")), key)?;
    let mut blh = BTreeMap::new();
    for month in 4..=9 {
        let path = cache.join(format!("era5/blh_{year}{month:02}.csv"));
        let csv = std::fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        blh.extend(era5_series(&csv));
    }
    replace_mixing_height(&mut json, &blh);
    Ok(meteorology(&json))
}

/// Mean temperature of the local day that holds `time`.
pub fn day_mean_c(met: &BTreeMap<i64, HourlyMet>, time: i64) -> Result<f64, Box<dyn Error>> {
    let start = (time + UTC_OFFSET_S).div_euclid(86_400) * 86_400 - UTC_OFFSET_S;
    let temps: Vec<f64> = met
        .range(start..start + 86_400)
        .map(|(_, m)| f64::from(m.t2m_c))
        .collect();
    if temps.len() != 24 {
        return Err("incomplete day of meteorology".into());
    }
    Ok(temps.iter().sum::<f64>() / 24.0)
}

/// Measured PM2.5 of the three stations in one year's winter, keyed by UTC.
pub fn measurements(
    cache: &Path,
    year: i64,
    key: Option<&Key>,
) -> Result<Vec<BTreeMap<i64, f32>>, Box<dyn Error>> {
    STATIONS
        .iter()
        .map(|s| {
            let path = cache.join(format!("sinca/{}_pm25_{year}w.csv", s.0));
            let csv = seal::read(&path, key)?;
            Ok(station_series(&csv, UTC_OFFSET_S))
        })
        .collect()
}
