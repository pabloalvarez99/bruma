//! One call per hour: coarse meteorology and sources in, ground-level smoke out.

use crate::flow::ValleyFlow;
use crate::plume::{Options, Plume, Source, SurfaceGrid, simulate_hour};
use bruma_wind::{
    AdjustOptions, Drainage, HourlyMet, Levels, Stability, Terrain, WindField, first_guess,
    mass_consistent,
};

#[derive(Clone, Debug)]
pub struct Config {
    pub levels: Levels,
    /// Roughness length, m. About 0.5 for low-rise neighbourhoods.
    pub z0: f32,
    pub drainage: Drainage,
    pub min_sigma_h: f32,
    pub canopy_m: f32,
    pub particles_per_hour: usize,
    /// Depth of the layer whose mean concentration is reported, m.
    pub sample_depth_m: f32,
    pub threads: usize,
    pub particles: Options,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            levels: Levels::stretched(14, 8.0, 1.25),
            z0: 0.5,
            drainage: Drainage::default(),
            min_sigma_h: 0.3,
            canopy_m: 5.0,
            particles_per_hour: 20_000,
            sample_depth_m: 20.0,
            threads: 1,
            particles: Options::default(),
        }
    }
}

/// What one simulated hour leaves behind. Grids match the terrain cells.
#[derive(Clone, Debug)]
pub struct Hour {
    /// Hourly mean of the modelled sources only, µg/m³.
    pub concentration: Vec<f32>,
    /// Sampling noise of the particle count, one standard error, µg/m³.
    pub sampling_error: Vec<f32>,
    pub stability: Stability,
    pub wind: WindField,
}

/// Smoke carried from hour to hour. It starts from clean air, so begin at
/// least six hours before the period of interest.
#[derive(Clone, Debug)]
pub struct Model {
    terrain: Terrain,
    config: Config,
    plume: Plume,
}

impl Model {
    pub fn new(terrain: Terrain, config: Config) -> Self {
        let plume = Plume::new(config.particles);
        Self {
            terrain,
            config,
            plume,
        }
    }

    /// Advances one hour under `met`, with `sources` emitting throughout.
    pub fn hour(&mut self, met: &HourlyMet, sources: &[Source]) -> Hour {
        let c = &self.config;
        let stability = Stability::from_met(met, c.z0);
        let mut wind = first_guess(&self.terrain, &c.levels, met, c.z0, &c.drainage);
        // Stable air resists being lifted over hills.
        let vertical_ease = if stability.inv_l > 0.0 { 0.2 } else { 1.0 };
        mass_consistent(
            &mut wind,
            AdjustOptions {
                vertical_ease,
                ..AdjustOptions::default()
            },
        );
        let flow = ValleyFlow {
            field: &wind,
            stability,
            min_sigma_h: c.min_sigma_h,
            canopy_m: c.canopy_m,
        };
        let t = &self.terrain;
        let grid = SurfaceGrid::new(t.nx, t.ny, t.dx_m, c.sample_depth_m);
        let out = simulate_hour(
            &mut self.plume,
            &flow,
            sources,
            c.particles_per_hour,
            &grid,
            c.threads,
        );
        Hour {
            concentration: out.concentration,
            sampling_error: out.sampling_error,
            stability,
            wind,
        }
    }
}
