//! Boundary-layer turbulence after Hanna (1982): velocity spreads and
//! Lagrangian time scales as functions of height.

use bruma_wind::Stability;
use bruma_wind::met::VON_KARMAN;

/// Turbulence at one point, along and across the mean wind and vertical.
#[derive(Clone, Copy, Debug)]
pub struct Turbulence {
    pub sigma_u: f32,
    pub sigma_v: f32,
    pub sigma_w: f32,
    /// Vertical gradient of `sigma_w`, 1/s.
    pub dsigma_w_dz: f32,
    pub tl_u: f32,
    pub tl_v: f32,
    pub tl_w: f32,
}

const CORIOLIS: f32 = 1e-4;
const MIN_SIGMA: f32 = 0.02;

fn sigma_w(z: f32, s: &Stability) -> f32 {
    let h = s.mixing_height;
    let r = (z / h).clamp(0.0, 1.0);
    let hl = h * s.inv_l;
    let sigma = if hl < -1.0 {
        let convective = 1.2 * s.wstar * s.wstar * (1.0 - 0.9 * r) * libm::powf(r, 2.0 / 3.0);
        (convective + (1.8 - 1.4 * r) * s.ustar * s.ustar).sqrt()
    } else if hl > 1.0 || s.inv_l > STABLE_INV_L {
        1.3 * s.ustar * (1.0 - r)
    } else {
        1.3 * s.ustar * libm::expf(-2.0 * CORIOLIS * z / s.ustar)
    };
    sigma.max(MIN_SIGMA)
}

/// Stable air with an Obukhov length under 200 m, or under the mixing height.
/// The ratio `h/L` alone is not enough: a very stable night with a 20 m layer
/// has `h/L` below 1.
const STABLE_INV_L: f32 = 0.005;

/// `z` is height above ground; the caller keeps it away from zero.
pub fn hanna(z: f32, s: &Stability) -> Turbulence {
    let h = s.mixing_height;
    if z > h {
        // Above the mixed layer only a residual stirring is left.
        return Turbulence {
            sigma_u: MIN_SIGMA,
            sigma_v: MIN_SIGMA,
            sigma_w: MIN_SIGMA,
            dsigma_w_dz: 0.0,
            tl_u: 100.0,
            tl_v: 100.0,
            tl_w: 100.0,
        };
    }
    let top = z > 0.99 * h;
    let z = z.min(0.99 * h);
    let r = z / h;
    let hl = h * s.inv_l;
    let sw = sigma_w(z, s);
    let dz = 0.05 * z;
    // Held constant in the last 1 % of the layer, so no drift there.
    let gradient = if top {
        0.0
    } else {
        (sigma_w(z + dz, s) - sigma_w(z - dz, s)) / (2.0 * dz)
    };
    let (su, sv, tl_u, tl_v, tl_w);
    if hl < -1.0 {
        su = (s.ustar * libm::cbrtf(12.0 - 0.5 * hl)).max(MIN_SIGMA);
        sv = su;
        tl_u = 0.15 * h / su;
        tl_v = tl_u;
        tl_w = 0.15 * h / sw * (1.0 - libm::expf(-5.0 * r));
    } else if hl > 1.0 || s.inv_l > STABLE_INV_L {
        su = (2.0 * s.ustar * (1.0 - r)).max(MIN_SIGMA);
        sv = (1.3 * s.ustar * (1.0 - r)).max(MIN_SIGMA);
        tl_u = 0.15 * h / su * r.sqrt();
        tl_v = 0.07 * h / sv * r.sqrt();
        tl_w = 0.10 * h / sw * libm::powf(r, 0.8);
    } else {
        su = (2.0 * s.ustar * libm::expf(-3.0 * CORIOLIS * z / s.ustar)).max(MIN_SIGMA);
        sv = (1.3 * s.ustar * libm::expf(-2.0 * CORIOLIS * z / s.ustar)).max(MIN_SIGMA);
        let t = 0.5 * z / sw / (1.0 + 15.0 * CORIOLIS * z / s.ustar);
        (tl_u, tl_v, tl_w) = (t, t, t);
    }
    // Surface layer: take the vertical time scale that makes the far-field
    // diffusivity sigma_w^2 T equal Monin-Obukhov's k u* z / phi_h. Hanna's own
    // near-ground values give about half of it in neutral and unstable air.
    // Above 0.1 h the value blends back into Hanna's by 0.2 h.
    let phi_h = if s.inv_l >= 0.0 {
        1.0 + 5.0 * (z * s.inv_l).min(1.0)
    } else {
        1.0 / (1.0 - 16.0 * z * s.inv_l).sqrt()
    };
    let surface = VON_KARMAN * s.ustar * z / (phi_h * sw * sw);
    let blend = ((r - 0.1) / 0.1).clamp(0.0, 1.0);
    let tl_w = surface + blend * (tl_w - surface);
    Turbulence {
        sigma_u: su,
        sigma_v: sv,
        sigma_w: sw,
        dsigma_w_dz: gradient,
        tl_u: tl_u.max(0.05),
        tl_v: tl_v.max(0.05),
        tl_w: tl_w.max(0.05),
    }
}
