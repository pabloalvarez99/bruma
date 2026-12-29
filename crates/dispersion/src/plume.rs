//! Particle release, transport and sampling.

use crate::flow::Flow;
use crate::rng::{normal_pair, philox, uniform};
use bruma_wind::met::norm;

/// A steady source during the release window.
#[derive(Clone, Copy, Debug)]
pub struct Source {
    pub x_m: f32,
    pub y_m: f32,
    /// Release height above ground, plume rise included. Above the mixing
    /// height the smoke does not reach the ground until the layer grows.
    pub z_m: f32,
    pub rate_g_s: f32,
    /// Particles start uniformly over a square of this side, so that a block of
    /// chimneys is not a single point.
    pub release_spread_m: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct Options {
    pub seed: u64,
    /// Time step as a fraction of the vertical Lagrangian time scale...
    pub dt_fraction: f32,
    /// ...kept within these bounds, s.
    pub dt_min: f32,
    pub dt_max: f32,
    /// Dry deposition velocity, m/s, and the depth it drains.
    pub deposition_m_s: f32,
    pub deposition_depth_m: f32,
    pub max_age_s: f32,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            seed: 0,
            dt_fraction: 0.2,
            dt_min: 1.0,
            dt_max: 10.0,
            deposition_m_s: 0.002,
            deposition_depth_m: 20.0,
            max_age_s: 6.0 * 3600.0,
        }
    }
}

#[derive(Clone, Copy, Debug)]
struct Particle {
    x: f32,
    y: f32,
    z: f32,
    /// Turbulent velocity along and across the mean wind, m/s.
    along: f32,
    across: f32,
    /// Vertical turbulent velocity in units of `sigma_w`.
    r: f32,
    mass_g: f32,
    age_s: f32,
    /// Seconds still to wait before release.
    wait_s: f32,
    id: u64,
    step: u32,
}

/// Where particles leave their mark.
pub trait Tally: Clone + Send {
    /// `mass_time` is grams times seconds spent at this point.
    fn add(&mut self, x: f32, y: f32, z: f32, mass_time: f64);
}

/// Time-integrated mass in a layer next to the ground, on a horizontal grid.
#[derive(Clone, Debug)]
pub struct SurfaceGrid {
    pub nx: usize,
    pub ny: usize,
    pub dx_m: f32,
    pub depth_m: f32,
    pub mass_time: Vec<f64>,
}

impl SurfaceGrid {
    pub fn new(nx: usize, ny: usize, dx_m: f32, depth_m: f32) -> Self {
        Self {
            nx,
            ny,
            dx_m,
            depth_m,
            mass_time: vec![0.0; nx * ny],
        }
    }
}

impl Tally for SurfaceGrid {
    fn add(&mut self, x: f32, y: f32, z: f32, mass_time: f64) {
        if z < self.depth_m && x >= 0.0 && y >= 0.0 {
            let (i, j) = ((x / self.dx_m) as usize, (y / self.dx_m) as usize);
            if i < self.nx && j < self.ny {
                self.mass_time[j * self.nx + i] += mass_time;
            }
        }
    }
}

/// Independent sub-ensembles. Fixed, so that sums never depend on the number of
/// threads; their scatter measures the sampling error.
pub const BATCHES: usize = 32;

/// The particles aloft.
#[derive(Clone, Debug)]
pub struct Plume {
    options: Options,
    batches: Vec<Vec<Particle>>,
    next_id: u64,
}

impl Plume {
    pub fn new(options: Options) -> Self {
        assert!(
            options.dt_min > 0.0 && options.dt_max >= options.dt_min,
            "time step"
        );
        Self {
            options,
            batches: vec![Vec::new(); BATCHES],
            next_id: 0,
        }
    }

    pub fn len(&self) -> usize {
        self.batches.iter().map(Vec::len).sum()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// Mass aloft, g.
    pub fn mass_g(&self) -> f64 {
        self.batches
            .iter()
            .flatten()
            .map(|p| f64::from(p.mass_g))
            .sum()
    }

    /// `(x, y, z)` of every particle aloft.
    pub fn positions(&self) -> impl Iterator<Item = (f32, f32, f32)> {
        self.batches.iter().flatten().map(|p| (p.x, p.y, p.z))
    }

    /// Queues `count` particles carrying what the sources emit over
    /// `window_s`, released at random moments within it. Sources get particles
    /// in proportion to their rate.
    pub fn release(&mut self, sources: &[Source], count: usize, window_s: f32) {
        let total: f64 = sources.iter().map(|s| f64::from(s.rate_g_s.max(0.0))).sum();
        if total <= 0.0 || count == 0 {
            return;
        }
        let mass = (total * f64::from(window_s) / count as f64) as f32;
        let mut source = 0;
        let mut below = 0.0;
        for n in 0..count {
            let target = (n as f64 + 0.5) / count as f64 * total;
            while below + f64::from(sources[source].rate_g_s.max(0.0)) < target
                && source + 1 < sources.len()
            {
                below += f64::from(sources[source].rate_g_s.max(0.0));
                source += 1;
            }
            let s = sources[source];
            let id = self.next_id;
            self.next_id += 1;
            let a = draw(self.options.seed, id, 0, 1);
            let b = draw(self.options.seed, id, 0, 2);
            let (n0, n1) = normal_pair(a[0], a[1]);
            let (n2, _) = normal_pair(a[2], a[3]);
            // Initial velocities are drawn in units of each spread and scaled
            // on the first step, when the local turbulence is known.
            self.batches[n % BATCHES].push(Particle {
                x: s.x_m + (uniform(b[0]) - 0.5) * s.release_spread_m,
                y: s.y_m + (uniform(b[1]) - 0.5) * s.release_spread_m,
                z: s.z_m.max(0.0),
                along: n0,
                across: n1,
                r: n2,
                mass_g: mass,
                age_s: 0.0,
                wait_s: uniform(b[2]) * window_s,
                id,
                step: 0,
            });
        }
    }

    /// Moves every particle forward by `duration_s` and returns one tally per
    /// batch.
    pub fn advance<F: Flow, T: Tally>(
        &mut self,
        flow: &F,
        duration_s: f32,
        empty: &T,
        threads: usize,
    ) -> Vec<T> {
        let options = self.options;
        let mut tallies = vec![empty.clone(); BATCHES];
        let work = |batch: &mut Vec<Particle>, tally: &mut T| {
            batch.retain_mut(|p| transport(p, flow, &options, duration_s, tally));
        };
        let per_thread = BATCHES.div_ceil(threads.clamp(1, BATCHES));
        if per_thread == BATCHES || cfg!(target_arch = "wasm32") {
            for (batch, tally) in self.batches.iter_mut().zip(&mut tallies) {
                work(batch, tally);
            }
        } else {
            std::thread::scope(|scope| {
                for (batches, tallies) in self
                    .batches
                    .chunks_mut(per_thread)
                    .zip(tallies.chunks_mut(per_thread))
                {
                    let work = &work;
                    scope.spawn(move || {
                        for (batch, tally) in batches.iter_mut().zip(tallies) {
                            work(batch, tally);
                        }
                    });
                }
            });
        }
        tallies
    }
}

fn draw(seed: u64, id: u64, step: u32, stream: u32) -> [u32; 4] {
    philox(
        [id as u32, (id >> 32) as u32, step, stream],
        [seed as u32, (seed >> 32) as u32],
    )
}

/// Returns false once the particle is to be forgotten.
fn transport<F: Flow, T: Tally>(
    p: &mut Particle,
    flow: &F,
    o: &Options,
    duration_s: f32,
    tally: &mut T,
) -> bool {
    if p.wait_s >= duration_s {
        p.wait_s -= duration_s;
        return true;
    }
    let mut left = duration_s - p.wait_s;
    p.wait_s = 0.0;
    let (width, depth) = flow.extent();
    while left > 0.0 {
        let turb = flow.turbulence(p.x, p.y, p.z);
        if p.step == 0 {
            p.along *= turb.sigma_u;
            p.across *= turb.sigma_v;
        }
        p.step += 1;
        let dt = (o.dt_fraction * turb.tl_w)
            .clamp(o.dt_min, o.dt_max)
            .min(left);
        left -= dt;

        let x = draw(o.seed, p.id, p.step, 0);
        let (n0, n1) = normal_pair(x[0], x[1]);
        let (n2, _) = normal_pair(x[2], x[3]);
        // Exact Ornstein-Uhlenbeck update over dt: stable for any step.
        let au = libm::expf(-dt / turb.tl_u);
        let av = libm::expf(-dt / turb.tl_v);
        let aw = libm::expf(-dt / turb.tl_w);
        p.along = au * p.along + (1.0 - au * au).sqrt() * turb.sigma_u * n0;
        p.across = av * p.across + (1.0 - av * av).sqrt() * turb.sigma_v * n1;
        p.r = aw * p.r + (1.0 - aw * aw).sqrt() * n2 + turb.dsigma_w_dz * turb.tl_w * (1.0 - aw);

        let (u, v, w) = flow.wind(p.x, p.y, p.z);
        let speed = norm(u, v);
        let (cos, sin) = if speed > 1e-6 {
            (u / speed, v / speed)
        } else {
            (1.0, 0.0)
        };
        let (x0, y0, z0) = (p.x, p.y, p.z);
        p.x += (u + cos * p.along - sin * p.across) * dt;
        p.y += (v + sin * p.along + cos * p.across) * dt;
        // The mean wind is free to cross the top of the mixed layer; turbulence
        // is not, from either side. So smoke above a shrinking layer, or from a
        // plume that rose past it, stays aloft until the layer grows over it.
        let carried = p.z + w * dt;
        p.z = carried + turb.sigma_w * p.r * dt;
        let lid = flow.mixing_height(p.x, p.y);
        if (carried <= lid) != (p.z <= lid) {
            p.z = 2.0 * lid - p.z;
            p.r = -p.r;
        }
        if p.z < 0.0 {
            p.z = -p.z;
            p.r = -p.r;
        }

        if p.z < o.deposition_depth_m {
            p.mass_g *= libm::expf(-o.deposition_m_s * dt / o.deposition_depth_m);
        }
        p.age_s += dt;
        tally.add(
            0.5 * (x0 + p.x),
            0.5 * (y0 + p.y),
            0.5 * (z0 + p.z),
            f64::from(p.mass_g) * f64::from(dt),
        );

        if p.x < 0.0 || p.y < 0.0 || p.x > width || p.y > depth || p.age_s > o.max_age_s {
            return false;
        }
    }
    true
}

/// Mean concentration over one hour and its sampling error.
#[derive(Clone, Debug)]
pub struct HourResult {
    /// µg/m³, cells ordered like [`SurfaceGrid`].
    pub concentration: Vec<f32>,
    /// One standard error from the finite number of particles. It says nothing
    /// about errors in the wind or the emissions.
    pub sampling_error: Vec<f32>,
}

/// Releases one hour of emissions and advances the plume through that hour.
pub fn simulate_hour<F: Flow>(
    plume: &mut Plume,
    flow: &F,
    sources: &[Source],
    particles: usize,
    grid: &SurfaceGrid,
    threads: usize,
) -> HourResult {
    const HOUR: f32 = 3600.0;
    plume.release(sources, particles, HOUR);
    let batches = plume.advance(flow, HOUR, grid, threads);
    let volume = f64::from(grid.dx_m) * f64::from(grid.dx_m) * f64::from(grid.depth_m);
    let scale = 1e6 / (volume * f64::from(HOUR));
    let n = batches.len() as f64;
    let (concentration, sampling_error) = (0..grid.nx * grid.ny)
        .map(|c| {
            let total: f64 = batches.iter().map(|b| b.mass_time[c]).sum();
            let spread: f64 = batches
                .iter()
                .map(|b| (b.mass_time[c] - total / n).powi(2))
                .sum();
            let error = (n / (n - 1.0) * spread).sqrt();
            ((total * scale) as f32, (error * scale) as f32)
        })
        .unzip();
    HourResult {
        concentration,
        sampling_error,
    }
}
