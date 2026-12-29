//! Lagrangian particle dispersion.
//!
//! Each particle carries a mass of smoke, follows the mean wind and adds a
//! turbulent velocity from a Langevin equation. In the vertical the drift
//! satisfies Thomson's (1987) well-mixed condition for Gaussian turbulence.

pub mod flow;
pub mod model;
pub mod plume;
pub mod rng;
pub mod turbulence;

pub use flow::{Flow, ValleyFlow};
pub use model::{Config, Hour, InputError, Model};
pub use plume::{HourResult, Options, Plume, Source, SurfaceGrid, Tally, simulate_hour};
pub use turbulence::{Turbulence, hanna};
// The inputs callers must build, so that one dependency is enough.
pub use bruma_wind::{Drainage, HourlyMet, Levels, Stability, Terrain, WindField};
