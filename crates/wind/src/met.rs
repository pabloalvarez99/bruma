//! From a coarse hourly forecast to the flow in the valley.
//!
//! The closures here are textbook ones with round constants. They have not been
//! fitted to any station yet; `assimilation` is where that happens.

use crate::field::WindField;
use crate::terrain::{Levels, Terrain};

pub const VON_KARMAN: f32 = 0.4;

/// One hour of coarse meteorology over the domain.
#[derive(Clone, Copy, Debug)]
pub struct HourlyMet {
    /// Unix seconds, UTC.
    pub time: i64,
    pub u10: f32,
    pub v10: f32,
    /// Wind near 925 hPa.
    pub u_top: f32,
    pub v_top: f32,
    /// Altitude above sea level of that pressure level.
    pub z_top_m: f32,
    pub t2m_c: f32,
    pub t_top_c: f32,
    /// 0 to 1.
    pub cloud_cover: f32,
    pub shortwave_w_m2: f32,
    pub mixing_height_m: f32,
}

impl HourlyMet {
    /// Names the first field that is missing or impossible. A gap must never
    /// be filled in silently: here it would turn into calm air under a low lid.
    pub fn validate(&self) -> Result<(), &'static str> {
        let fields = [
            ("u10", self.u10),
            ("v10", self.v10),
            ("u_top", self.u_top),
            ("v_top", self.v_top),
            ("z_top_m", self.z_top_m),
            ("t2m_c", self.t2m_c),
            ("t_top_c", self.t_top_c),
            ("cloud_cover", self.cloud_cover),
            ("shortwave_w_m2", self.shortwave_w_m2),
            ("mixing_height_m", self.mixing_height_m),
        ];
        if let Some((name, _)) = fields.iter().find(|(_, v)| !v.is_finite()) {
            return Err(name);
        }
        if self.mixing_height_m < 0.0 {
            return Err("mixing_height_m");
        }
        if !(0.0..=1.0).contains(&self.cloud_cover) {
            return Err("cloud_cover");
        }
        Ok(())
    }
}

/// Surface-layer scaling.
#[derive(Clone, Copy, Debug)]
pub struct Stability {
    /// Friction velocity, m/s.
    pub ustar: f32,
    /// Inverse Obukhov length, 1/m. Positive when stable.
    pub inv_l: f32,
    /// Convective velocity scale, m/s; 0 unless unstable.
    pub wstar: f32,
    /// Mixing height above ground, m.
    pub mixing_height: f32,
    /// Roughness length, m.
    pub z0: f32,
}

impl Stability {
    /// Pasquill class from wind, sunshine and cloud, converted to an Obukhov
    /// length with the fit of Golder (1972) as tabulated by Seinfeld & Pandis.
    pub fn from_met(met: &HourlyMet, z0: f32) -> Self {
        let speed = norm(met.u10, met.v10).max(0.5);
        // 0 = A (very unstable) .. 5 = F (very stable).
        let class = if met.shortwave_w_m2 > 20.0 {
            let sun = if met.shortwave_w_m2 > 600.0 {
                0
            } else if met.shortwave_w_m2 > 300.0 {
                1
            } else {
                2
            };
            let row: [usize; 3] = if speed < 2.0 {
                [0, 1, 1]
            } else if speed < 3.0 {
                [1, 1, 2]
            } else if speed < 5.0 {
                [1, 2, 2]
            } else {
                [2, 3, 3]
            };
            row[sun]
        } else if met.cloud_cover >= 0.9 {
            3
        } else {
            let cloudy = met.cloud_cover >= 0.5;
            if speed < 2.0 {
                5
            } else if speed < 3.0 {
                if cloudy { 4 } else { 5 }
            } else if speed < 5.0 {
                if cloudy { 3 } else { 4 }
            } else {
                3
            }
        };
        const GOLDER: [(f32, f32); 6] = [
            (-0.096, 0.029),
            (-0.037, 0.029),
            (-0.002, 0.018),
            (0.0, 0.0),
            (0.004, -0.018),
            (0.035, -0.036),
        ];
        let (a, b) = GOLDER[class];
        let inv_l = a + b * libm::log10f(z0);
        // Golder's fit can change sign for very rough ground; keep the class sign.
        let inv_l = match class {
            0..=2 => inv_l.min(0.0),
            3 => 0.0,
            _ => inv_l.max(0.0),
        };
        let floor = if inv_l > 0.0 { 20.0 } else { 100.0 };
        let mixing_height = met.mixing_height_m.max(floor);
        let profile = libm::logf(10.0 / z0) - psi_m(10.0 * inv_l) + psi_m(z0 * inv_l);
        let ustar = (VON_KARMAN * speed / profile).max(0.05);
        let wstar = if inv_l < 0.0 {
            ustar * libm::cbrtf(-mixing_height * inv_l / VON_KARMAN)
        } else {
            0.0
        };
        Self {
            ustar,
            inv_l,
            wstar,
            mixing_height,
            z0,
        }
    }
}

/// Businger-Dyer integrated stability correction for momentum, argument `z/L`.
pub fn psi_m(zeta: f32) -> f32 {
    if zeta >= 0.0 {
        -5.0 * zeta.min(1.0)
    } else {
        let x = libm::powf(1.0 - 16.0 * zeta, 0.25);
        2.0 * libm::logf(0.5 * (1.0 + x)) + libm::logf(0.5 * (1.0 + x * x)) - 2.0 * libm::atanf(x)
            + core::f32::consts::FRAC_PI_2
    }
}

/// Large-scale wind at height `zeta` above ground of altitude `ground`:
/// logarithmic up to 10 m, then linear in `ln z` up to the upper level.
pub fn background(met: &HourlyMet, z0: f32, ground: f32, zeta: f32) -> (f32, f32) {
    if zeta <= 10.0 {
        let f = (libm::logf(zeta.max(2.0 * z0) / z0) / libm::logf(10.0 / z0)).max(0.0);
        return (f * met.u10, f * met.v10);
    }
    let top = (met.z_top_m - ground).max(100.0);
    let t = (libm::logf(zeta / 10.0) / libm::logf(top / 10.0)).clamp(0.0, 1.0);
    (
        met.u10 + t * (met.u_top - met.u10),
        met.v10 + t * (met.v_top - met.v10),
    )
}

/// Nocturnal downslope (katabatic) flow.
#[derive(Clone, Copy, Debug)]
pub struct Drainage {
    /// Temperature deficit of the air next to the ground on a calm clear night, K.
    pub cooling_k: f32,
    /// Depth of the draining layer, m.
    pub depth_m: f32,
    /// Ground drag plus entrainment.
    pub drag: f32,
    /// Upper wind at which the flow is mostly mixed away, m/s.
    pub washout_wind: f32,
    /// Smoothing passes applied to the terrain before taking slopes.
    pub smoothing: usize,
}

impl Default for Drainage {
    fn default() -> Self {
        Self {
            cooling_k: 4.0,
            depth_m: 40.0,
            drag: 0.05,
            washout_wind: 6.0,
            smoothing: 4,
        }
    }
}

impl Drainage {
    /// 0 by day or under strong wind, up to 1 on a calm clear night.
    pub fn strength(&self, met: &HourlyMet) -> f32 {
        let night = (1.0 - met.shortwave_w_m2 / 100.0).clamp(0.0, 1.0);
        let sky = 1.0 - 0.75 * met.cloud_cover.clamp(0.0, 1.0).powi(2);
        let wind = norm(met.u_top, met.v_top) / self.washout_wind;
        night * sky * libm::expf(-wind * wind)
    }

    /// Peak downslope velocity per column, from the balance between buoyancy
    /// along the slope and drag (Manins & Sawford 1979).
    pub fn peak(&self, met: &HourlyMet, terrain: &Terrain) -> Vec<(f32, f32)> {
        let smooth = terrain.smoothed(self.smoothing);
        let theta = met.t2m_c + 273.15;
        let reduced_gravity = 9.81 * self.cooling_k * self.strength(met) / theta;
        let mut out = Vec::with_capacity(terrain.nx * terrain.ny);
        for j in 0..terrain.ny {
            for i in 0..terrain.nx {
                let (sx, sy) = smooth.slope(i, j);
                let tan = norm(sx, sy);
                let sin = tan / (1.0 + tan * tan).sqrt();
                let speed = (reduced_gravity * self.depth_m * sin / self.drag).sqrt();
                out.push(if tan > 0.0 {
                    (-speed * sx / tan, -speed * sy / tan)
                } else {
                    (0.0, 0.0)
                });
            }
        }
        out
    }

    /// Shape of the flow with height: 0 at the ground, 1 at a third of the
    /// layer depth, fading above it.
    pub fn profile(&self, zeta: f32) -> f32 {
        let s = 3.0 * zeta / self.depth_m;
        s * libm::expf(1.0 - s)
    }
}

/// First guess for one hour: the large-scale wind plus the drainage flow.
pub fn first_guess(
    terrain: &Terrain,
    levels: &Levels,
    met: &HourlyMet,
    z0: f32,
    drainage: &Drainage,
) -> WindField {
    let peak = drainage.peak(met, terrain);
    WindField::first_guess(terrain.clone(), levels.clone(), |i, j, zeta| {
        let (u, v) = background(met, z0, terrain.height(i, j), zeta);
        let (du, dv) = peak[j * terrain.nx + i];
        let s = drainage.profile(zeta);
        (u + s * du, v + s * dv)
    })
}

/// Length of a horizontal vector, bit for bit the same on every platform.
pub fn norm(x: f32, y: f32) -> f32 {
    (x * x + y * y).sqrt()
}
