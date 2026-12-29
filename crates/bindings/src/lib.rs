//! WebAssembly interface: the page sets up a domain once, then asks for one
//! hour of smoke at a time under a wind of its choosing.
//!
//! Everything crosses the boundary as `f32` through one shared input buffer, so
//! no glue generator is needed. Rows run from south to north, as in the model.

// Exporting a symbol is the only reason this crate needs the attribute.
#![allow(unsafe_code)]

use bruma_dispersion::{Config, HourlyMet, Model, Source, Terrain};
use std::cell::RefCell;

/// Fields of one `HourlyMet`, in the order the page writes them.
pub const MET_FIELDS: usize = 10;
/// `x_m, y_m, z_m, rate_g_s, release_spread_m`.
pub const SOURCE_FIELDS: usize = 5;

#[derive(Default)]
pub struct Session {
    input: Vec<f32>,
    terrain: Option<Terrain>,
    config: Config,
    model: Option<Model>,
    sources: Vec<Source>,
    output: Vec<f32>,
}

impl Session {
    pub fn input(&mut self, len: usize) -> &mut [f32] {
        self.input.clear();
        self.input.resize(len, 0.0);
        &mut self.input
    }

    /// Takes `nx * ny` heights from the input. False if they do not make a domain.
    pub fn domain(&mut self, nx: usize, ny: usize, dx_m: f32, particles: usize) -> bool {
        let ok = nx >= 2
            && ny >= 2
            && dx_m > 0.0
            && self.input.len() == nx * ny
            && self.input.iter().all(|h| h.is_finite());
        if ok {
            self.terrain = Some(Terrain::new(nx, ny, dx_m, self.input.clone()));
            self.config.particles_per_hour = particles;
            self.model = None;
        }
        ok
    }

    /// Takes the sources from the input.
    pub fn sources(&mut self) -> bool {
        let ok = self.input.len().is_multiple_of(SOURCE_FIELDS);
        if ok {
            self.sources = self
                .input
                .as_chunks::<SOURCE_FIELDS>()
                .0
                .iter()
                .map(|&[x_m, y_m, z_m, rate_g_s, release_spread_m]| Source {
                    x_m,
                    y_m,
                    z_m,
                    rate_g_s,
                    release_spread_m,
                })
                .collect();
        }
        ok
    }

    /// Forgets the smoke in the air.
    pub fn clear(&mut self) {
        self.model = None;
    }

    /// Advances one hour under the meteorology in the input, with every source
    /// scaled by `factor`. False, and nothing advances, on bad input.
    pub fn hour(&mut self, factor: f32) -> bool {
        let Some(terrain) = &self.terrain else {
            return false;
        };
        let &[
            u10,
            v10,
            u_top,
            v_top,
            z_top_m,
            t2m_c,
            t_top_c,
            cloud_cover,
            sw,
            mixing,
        ] = self.input.as_slice()
        else {
            return false;
        };
        let met = HourlyMet {
            time: 0,
            u10,
            v10,
            u_top,
            v_top,
            z_top_m,
            t2m_c,
            t_top_c,
            cloud_cover,
            shortwave_w_m2: sw,
            mixing_height_m: mixing,
        };
        let sources: Vec<Source> = self
            .sources
            .iter()
            .map(|s| Source {
                rate_g_s: s.rate_g_s * factor,
                ..*s
            })
            .collect();
        let model = self
            .model
            .get_or_insert_with(|| Model::new(terrain.clone(), self.config.clone()));
        match model.hour(&met, &sources) {
            Ok(hour) => {
                self.output = hour.concentration;
                true
            }
            Err(_) => false,
        }
    }

    /// Ground-level concentration of the last hour, µg/m³.
    pub fn output(&self) -> &[f32] {
        &self.output
    }
}

thread_local!(static SESSION: RefCell<Session> = RefCell::default());

fn with<T>(f: impl FnOnce(&mut Session) -> T) -> T {
    SESSION.with_borrow_mut(f)
}

#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut f32 {
    with(|s| s.input(len).as_mut_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn domain(nx: usize, ny: usize, dx_m: f32, particles: usize) -> u32 {
    with(|s| s.domain(nx, ny, dx_m, particles).into())
}

#[unsafe(no_mangle)]
pub extern "C" fn sources() -> u32 {
    with(|s| s.sources().into())
}

#[unsafe(no_mangle)]
pub extern "C" fn clear() {
    with(Session::clear);
}

#[unsafe(no_mangle)]
pub extern "C" fn hour(factor: f32) -> u32 {
    with(|s| s.hour(factor).into())
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const f32 {
    with(|s| s.output().as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    const NIGHT: [f32; MET_FIELDS] = [1.0, 0.0, 2.0, 0.0, 800.0, 3.0, 5.0, 0.2, 0.0, 40.0];

    #[test]
    fn smoke_goes_downwind_and_bad_input_is_refused() {
        let mut s = Session::default();
        assert!(!s.hour(1.0), "no domain yet");
        s.input(400);
        assert!(s.domain(20, 20, 200.0, 2000));
        s.input(SOURCE_FIELDS)
            .copy_from_slice(&[2000.0, 2000.0, 6.0, 1.0, 100.0]);
        assert!(s.sources());
        s.input(MET_FIELDS).copy_from_slice(&NIGHT);
        assert!(s.hour(1.0));
        let row = &s.output()[10 * 20..11 * 20];
        let east: f32 = row[11..].iter().sum();
        let west: f32 = row[..9].iter().sum();
        assert!(east > 10.0 * west, "east {east}, west {west}");
        s.input(MET_FIELDS)[0] = f32::NAN;
        assert!(!s.hour(1.0));
    }
}
