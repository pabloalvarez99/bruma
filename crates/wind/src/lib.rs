//! Mass-consistent valley winds.
//!
//! Coordinates follow the ground: a point is `(x, y, zeta)` with `zeta` the
//! height above the terrain. The map `z = h(x, y) + zeta` has unit Jacobian, so
//! a flow is divergence free in space exactly when the fluxes
//! `(u, v, omega = w - u dh/dx - v dh/dy)` are divergence free in `(x, y, zeta)`.

pub mod field;
pub mod met;
pub mod poisson;
pub mod terrain;

pub use field::{AdjustOptions, WindField, mass_consistent};
pub use met::{Drainage, HourlyMet, Stability, first_guess};
pub use terrain::{Levels, Terrain};
