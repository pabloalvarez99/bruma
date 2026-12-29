//! What a particle needs to know about the air around it.

use crate::turbulence::{Turbulence, hanna};
use bruma_wind::{Stability, WindField};

pub trait Flow: Sync {
    /// Mean velocity `(dx/dt, dy/dt, dz/dt)`, `z` above ground.
    fn wind(&self, x: f32, y: f32, z: f32) -> (f32, f32, f32);
    fn turbulence(&self, x: f32, y: f32, z: f32) -> Turbulence;
    fn mixing_height(&self, x: f32, y: f32) -> f32;
    /// Particles leaving this box `(width, depth)` from the origin are dropped.
    fn extent(&self) -> (f32, f32);
}

/// An adjusted valley wind with the turbulence of one hour.
pub struct ValleyFlow<'a> {
    pub field: &'a WindField,
    pub stability: Stability,
    /// Lower bound on the horizontal spread, for the meandering of light winds
    /// that surface-layer formulas do not contain. m/s.
    pub min_sigma_h: f32,
    /// Turbulence is evaluated no closer to the ground than this: in a city the
    /// air below roof level is stirred by the buildings.
    pub canopy_m: f32,
}

impl Flow for ValleyFlow<'_> {
    fn wind(&self, x: f32, y: f32, z: f32) -> (f32, f32, f32) {
        self.field.sample(x, y, z)
    }

    fn turbulence(&self, _x: f32, _y: f32, z: f32) -> Turbulence {
        let mut t = hanna(z.max(self.canopy_m), &self.stability);
        t.sigma_u = t.sigma_u.max(self.min_sigma_h);
        t.sigma_v = t.sigma_v.max(self.min_sigma_h);
        if z < self.canopy_m {
            t.dsigma_w_dz = 0.0;
        }
        t
    }

    fn mixing_height(&self, _x: f32, _y: f32) -> f32 {
        self.stability.mixing_height
    }

    fn extent(&self) -> (f32, f32) {
        let t = &self.field.terrain;
        (t.nx as f32 * t.dx_m, t.ny as f32 * t.dx_m)
    }
}
