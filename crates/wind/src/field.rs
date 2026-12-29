//! Staggered wind field and its mass-consistent adjustment.

use crate::poisson::{Mesh, Multigrid, Report};
use crate::terrain::{Levels, Terrain};

/// Normal fluxes on the faces of a ground-following grid.
///
/// `u` has `(nx + 1) ny nz` values, `v` has `nx (ny + 1) nz` and `omega` has
/// `nx ny (nz + 1)`, all ordered with x fastest and level slowest.
#[derive(Clone, Debug)]
pub struct WindField {
    pub terrain: Terrain,
    pub levels: Levels,
    pub u: Vec<f32>,
    pub v: Vec<f32>,
    pub omega: Vec<f32>,
}

impl WindField {
    /// First guess from a wind profile given per column: `wind(i, j, zeta)`
    /// returns the horizontal wind, taken as level (no vertical velocity).
    pub fn first_guess(
        terrain: Terrain,
        levels: Levels,
        wind: impl Fn(usize, usize, f32) -> (f32, f32),
    ) -> Self {
        let (nx, ny, nz) = (terrain.nx, terrain.ny, levels.count());
        let mut u = vec![0.0; (nx + 1) * ny * nz];
        let mut v = vec![0.0; nx * (ny + 1) * nz];
        let mut omega = vec![0.0; nx * ny * (nz + 1)];
        for k in 0..nz {
            let z = levels.centre(k);
            for j in 0..ny {
                for i in 0..=nx {
                    let a = wind(i.saturating_sub(1), j, z).0;
                    let b = wind(i.min(nx - 1), j, z).0;
                    u[(k * ny + j) * (nx + 1) + i] = 0.5 * (a + b);
                }
            }
            for j in 0..=ny {
                for i in 0..nx {
                    let a = wind(i, j.saturating_sub(1), z).1;
                    let b = wind(i, j.min(ny - 1), z).1;
                    v[(k * (ny + 1) + j) * nx + i] = 0.5 * (a + b);
                }
            }
        }
        // Level flow crosses the sloping coordinate surfaces. The ground itself
        // (k = 0) stays impermeable.
        for k in 1..=nz {
            let z = levels.faces()[k];
            for j in 0..ny {
                for i in 0..nx {
                    let (sx, sy) = terrain.slope(i, j);
                    let (a, b) = wind(i, j, z.min(levels.centre(nz - 1)));
                    omega[(k * ny + j) * nx + i] = -(a * sx + b * sy);
                }
            }
        }
        Self {
            terrain,
            levels,
            u,
            v,
            omega,
        }
    }

    /// Net outflow per unit volume of each cell, in 1/s.
    pub fn divergence(&self) -> Vec<f64> {
        let (nx, ny, nz) = (self.terrain.nx, self.terrain.ny, self.levels.count());
        let dx = f64::from(self.terrain.dx_m);
        let mut out = Vec::with_capacity(nx * ny * nz);
        for k in 0..nz {
            let dz = f64::from(self.levels.thickness(k));
            for j in 0..ny {
                for i in 0..nx {
                    let iu = (k * ny + j) * (nx + 1) + i;
                    let iv = (k * (ny + 1) + j) * nx + i;
                    let iw = (k * ny + j) * nx + i;
                    let du = f64::from(self.u[iu + 1]) - f64::from(self.u[iu]);
                    let dv = f64::from(self.v[iv + nx]) - f64::from(self.v[iv]);
                    let dw = f64::from(self.omega[iw + nx * ny]) - f64::from(self.omega[iw]);
                    out.push(du / dx + dv / dx + dw / dz);
                }
            }
        }
        out
    }

    /// Velocity `(dx/dt, dy/dt, dzeta/dt)` at a point, clamped to the domain.
    ///
    /// Each component varies linearly only along its own axis (Pollock), so the
    /// interpolated flow is exactly divergence free inside every cell and a
    /// uniform tracer stays uniform.
    pub fn sample(&self, x: f32, y: f32, zeta: f32) -> (f32, f32, f32) {
        let (nx, ny, nz) = (self.terrain.nx, self.terrain.ny, self.levels.count());
        let gx = (x / self.terrain.dx_m).clamp(0.0, nx as f32);
        let gy = (y / self.terrain.dx_m).clamp(0.0, ny as f32);
        let i = (gx as usize).min(nx - 1);
        let j = (gy as usize).min(ny - 1);
        let k = self.levels.layer(zeta);
        let (tx, ty) = (gx - i as f32, gy - j as f32);
        let tz = ((zeta - self.levels.faces()[k]) / self.levels.thickness(k)).clamp(0.0, 1.0);
        let iu = (k * ny + j) * (nx + 1) + i;
        let iv = (k * (ny + 1) + j) * nx + i;
        let iw = (k * ny + j) * nx + i;
        debug_assert!(k < nz);
        (
            self.u[iu] + tx * (self.u[iu + 1] - self.u[iu]),
            self.v[iv] + ty * (self.v[iv + nx] - self.v[iv]),
            self.omega[iw] + tz * (self.omega[iw + nx * ny] - self.omega[iw]),
        )
    }
}

#[derive(Clone, Copy, Debug)]
pub struct AdjustOptions {
    /// Cost of a horizontal correction relative to a vertical one. 1 treats
    /// them alike (neutral air); near 0 the flow goes around hills (stable air).
    pub vertical_ease: f32,
    pub tolerance: f64,
    pub max_cycles: usize,
}

impl Default for AdjustOptions {
    fn default() -> Self {
        Self {
            vertical_ease: 1.0,
            tolerance: 1e-6,
            max_cycles: 60,
        }
    }
}

/// Smallest change to the fluxes that leaves no divergence: minimises
/// `du^2 + dv^2 + domega^2 / ease^2`, with open sides and top and an
/// impermeable ground. The norm is taken on the fluxes, which approximates the
/// physical velocity norm to first order in the slope.
///
/// # Panics
/// If `vertical_ease` is not positive.
pub fn mass_consistent(field: &mut WindField, options: AdjustOptions) -> Report {
    assert!(
        options.vertical_ease > 0.0,
        "vertical_ease must be positive"
    );
    let (nx, ny, nz) = (field.terrain.nx, field.terrain.ny, field.levels.count());
    let dx = f64::from(field.terrain.dx_m);
    let dz: Vec<f64> = (0..nz)
        .map(|k| f64::from(field.levels.thickness(k)))
        .collect();
    let av = f64::from(options.vertical_ease).powi(2);
    let mesh = Mesh {
        dx: vec![dx; nx],
        dy: vec![dx; ny],
        dz: dz.clone(),
        ah: 1.0,
        av,
    };
    let solver = Multigrid::new(mesh);
    let rhs: Vec<f64> = field.divergence().iter().map(|d| -d).collect();
    let mut p = vec![0.0; rhs.len()];
    let report = solver.solve(&mut p, &rhs, options.tolerance, options.max_cycles);

    // Gradient across each face, with p = 0 half a cell outside open faces.
    let at = |i: usize, j: usize, k: usize| p[(k * ny + j) * nx + i];
    let grad = |lo: Option<f64>, hi: Option<f64>, between: f64| match (lo, hi) {
        (Some(a), Some(b)) => (b - a) / between,
        (Some(a), None) => -a / (0.5 * between),
        (None, Some(b)) => b / (0.5 * between),
        (None, None) => 0.0,
    };
    for k in 0..nz {
        for j in 0..ny {
            for i in 0..=nx {
                let lo = (i > 0).then(|| at(i - 1, j, k));
                let hi = (i < nx).then(|| at(i, j, k));
                field.u[(k * ny + j) * (nx + 1) + i] += grad(lo, hi, dx) as f32;
            }
        }
        for j in 0..=ny {
            for i in 0..nx {
                let lo = (j > 0).then(|| at(i, j - 1, k));
                let hi = (j < ny).then(|| at(i, j, k));
                field.v[(k * (ny + 1) + j) * nx + i] += grad(lo, hi, dx) as f32;
            }
        }
    }
    for k in 1..=nz {
        let between = if k == nz {
            dz[nz - 1]
        } else {
            0.5 * (dz[k - 1] + dz[k])
        };
        for j in 0..ny {
            for i in 0..nx {
                let lo = Some(at(i, j, k - 1));
                let hi = (k < nz).then(|| at(i, j, k));
                field.omega[(k * ny + j) * nx + i] += (av * grad(lo, hi, between)) as f32;
            }
        }
    }
    report
}
