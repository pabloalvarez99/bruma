//! Cell-centred finite-volume Poisson solver.
//!
//! Solves `ah (d2/dx2 + d2/dy2) p + av d2p/dz2 = f` with `p = 0` on the four
//! sides and the top, and no flux through the bottom. Cells are far wider than
//! tall, so the smoother solves whole columns at once (red-black order, which
//! gives the same result however the columns are scheduled) and multigrid
//! coarsens only in the horizontal.

/// One grid of the hierarchy: cell widths in each direction.
#[derive(Clone, Debug)]
pub struct Mesh {
    pub dx: Vec<f64>,
    pub dy: Vec<f64>,
    pub dz: Vec<f64>,
    pub ah: f64,
    pub av: f64,
}

/// Conductance over distance for the faces of each cell along one axis.
struct Axis {
    lo: Vec<f64>,
    hi: Vec<f64>,
}

impl Axis {
    /// `open_lo` / `open_hi`: whether `p = 0` is imposed on that end.
    fn new(widths: &[f64], coeff: f64, open_lo: bool, open_hi: bool) -> Self {
        let n = widths.len();
        let face = |a: usize, b: usize| coeff / (0.5 * (widths[a] + widths[b]));
        let edge = |a: usize, open: bool| {
            if open { coeff / (0.5 * widths[a]) } else { 0.0 }
        };
        let lo = (0..n)
            .map(|i| if i == 0 { edge(0, open_lo) } else { face(i - 1, i) } / widths[i])
            .collect();
        let hi = (0..n)
            .map(|i| if i + 1 == n { edge(i, open_hi) } else { face(i, i + 1) } / widths[i])
            .collect();
        Self { lo, hi }
    }
}

struct Level {
    mesh: Mesh,
    x: Axis,
    y: Axis,
    z: Axis,
}

impl Level {
    fn new(mesh: Mesh) -> Self {
        let x = Axis::new(&mesh.dx, mesh.ah, true, true);
        let y = Axis::new(&mesh.dy, mesh.ah, true, true);
        let z = Axis::new(&mesh.dz, mesh.av, false, true);
        Self { mesh, x, y, z }
    }

    fn dims(&self) -> (usize, usize, usize) {
        (self.mesh.dx.len(), self.mesh.dy.len(), self.mesh.dz.len())
    }

    fn cells(&self) -> usize {
        let (nx, ny, nz) = self.dims();
        nx * ny * nz
    }

    /// Sum of the horizontal neighbour terms of cell `(i, j, k)`.
    fn lateral(&self, p: &[f64], i: usize, j: usize, k: usize) -> f64 {
        let (nx, ny, _) = self.dims();
        let at = (k * ny + j) * nx + i;
        let mut s = 0.0;
        if i > 0 {
            s += self.x.lo[i] * p[at - 1];
        }
        if i + 1 < nx {
            s += self.x.hi[i] * p[at + 1];
        }
        if j > 0 {
            s += self.y.lo[j] * p[at - nx];
        }
        if j + 1 < ny {
            s += self.y.hi[j] * p[at + nx];
        }
        s
    }

    fn diagonal(&self, i: usize, j: usize, k: usize) -> f64 {
        -(self.x.lo[i] + self.x.hi[i] + self.y.lo[j] + self.y.hi[j] + self.z.lo[k] + self.z.hi[k])
    }

    /// One red-black sweep of exact column solves.
    fn smooth(&self, p: &mut [f64], f: &[f64]) {
        let (nx, ny, nz) = self.dims();
        let stride = nx * ny;
        let mut c = vec![0.0; nz];
        let mut d = vec![0.0; nz];
        for colour in 0..2 {
            for j in 0..ny {
                for i in ((j + colour) % 2..nx).step_by(2) {
                    for k in 0..nz {
                        let rhs = f[k * stride + j * nx + i] - self.lateral(p, i, j, k);
                        let lower = if k > 0 { self.z.lo[k] } else { 0.0 };
                        let upper = if k + 1 < nz { self.z.hi[k] } else { 0.0 };
                        let prev_c = if k > 0 { c[k - 1] } else { 0.0 };
                        let prev_d = if k > 0 { d[k - 1] } else { 0.0 };
                        let m = self.diagonal(i, j, k) - lower * prev_c;
                        c[k] = upper / m;
                        d[k] = (rhs - lower * prev_d) / m;
                    }
                    let mut above = 0.0;
                    for k in (0..nz).rev() {
                        above = d[k] - c[k] * above;
                        p[k * stride + j * nx + i] = above;
                    }
                }
            }
        }
    }

    fn residual(&self, p: &[f64], f: &[f64], r: &mut [f64]) {
        let (nx, ny, nz) = self.dims();
        let stride = nx * ny;
        for k in 0..nz {
            for j in 0..ny {
                for i in 0..nx {
                    let at = k * stride + j * nx + i;
                    let mut ap = self.diagonal(i, j, k) * p[at] + self.lateral(p, i, j, k);
                    if k > 0 {
                        ap += self.z.lo[k] * p[at - stride];
                    }
                    if k + 1 < nz {
                        ap += self.z.hi[k] * p[at + stride];
                    }
                    r[at] = f[at] - ap;
                }
            }
        }
    }
}

fn coarsen(widths: &[f64]) -> Vec<f64> {
    widths.chunks(2).map(|c| c.iter().sum()).collect()
}

fn centres(widths: &[f64]) -> Vec<f64> {
    let mut edge = 0.0;
    widths
        .iter()
        .map(|w| {
            edge += w;
            edge - 0.5 * w
        })
        .collect()
}

/// Linear interpolation from coarse centres to each fine centre: the two coarse
/// indices and the weight of the second. Beyond the outer centres the value
/// falls linearly to the zero imposed on the boundary.
fn transfer(fine: &[f64], coarse: &[f64]) -> Vec<(usize, usize, f64, f64)> {
    let (xf, xc) = (centres(fine), centres(coarse));
    let length: f64 = coarse.iter().sum();
    let n = xc.len();
    xf.iter()
        .map(|&x| {
            if x <= xc[0] {
                (0, 0, x / xc[0], 0.0)
            } else if x >= xc[n - 1] {
                (n - 1, n - 1, (length - x) / (length - xc[n - 1]), 0.0)
            } else {
                let b = xc.partition_point(|&c| c < x);
                let t = (x - xc[b - 1]) / (xc[b] - xc[b - 1]);
                (b - 1, b, 1.0 - t, t)
            }
        })
        .collect()
}

pub struct Multigrid {
    levels: Vec<Level>,
}

/// How a solve ended.
#[derive(Clone, Copy, Debug)]
pub struct Report {
    pub cycles: usize,
    /// Largest residual relative to the largest right-hand side.
    pub relative_residual: f64,
}

impl Multigrid {
    pub fn new(mesh: Mesh) -> Self {
        let mut levels = vec![Level::new(mesh)];
        loop {
            let m = &levels[levels.len() - 1].mesh;
            if m.dx.len() <= 2 && m.dy.len() <= 2 {
                break;
            }
            let next = Mesh {
                dx: coarsen(&m.dx),
                dy: coarsen(&m.dy),
                dz: m.dz.clone(),
                ah: m.ah,
                av: m.av,
            };
            levels.push(Level::new(next));
        }
        Self { levels }
    }

    /// V-cycles until the largest residual drops below `tolerance` times the
    /// largest value of `f`. `p` holds the initial guess.
    pub fn solve(&self, p: &mut [f64], f: &[f64], tolerance: f64, max_cycles: usize) -> Report {
        let fine = &self.levels[0];
        assert!(p.len() == fine.cells() && f.len() == fine.cells(), "size");
        let scale = max_abs(f);
        let mut r = vec![0.0; f.len()];
        let mut cycles = 0;
        loop {
            fine.residual(p, f, &mut r);
            let relative = if scale > 0.0 {
                max_abs(&r) / scale
            } else {
                0.0
            };
            if relative <= tolerance || cycles == max_cycles {
                return Report {
                    cycles,
                    relative_residual: relative,
                };
            }
            self.cycle(0, p, f);
            cycles += 1;
        }
    }

    fn cycle(&self, l: usize, p: &mut [f64], f: &[f64]) {
        let level = &self.levels[l];
        if l + 1 == self.levels.len() {
            for _ in 0..30 {
                level.smooth(p, f);
            }
            return;
        }
        for _ in 0..2 {
            level.smooth(p, f);
        }
        let mut r = vec![0.0; f.len()];
        level.residual(p, f, &mut r);

        let coarse = &self.levels[l + 1];
        let (nx, ny, nz) = level.dims();
        let (cx, cy, _) = coarse.dims();
        // Area-weighted restriction keeps the integral of the residual.
        let mut rc = vec![0.0; coarse.cells()];
        for k in 0..nz {
            for j in 0..ny {
                for i in 0..nx {
                    let w = level.mesh.dx[i] * level.mesh.dy[j]
                        / (coarse.mesh.dx[i / 2] * coarse.mesh.dy[j / 2]);
                    rc[(k * cy + j / 2) * cx + i / 2] += w * r[(k * ny + j) * nx + i];
                }
            }
        }
        let mut ec = vec![0.0; coarse.cells()];
        self.cycle(l + 1, &mut ec, &rc);

        let tx = transfer(&level.mesh.dx, &coarse.mesh.dx);
        let ty = transfer(&level.mesh.dy, &coarse.mesh.dy);
        for k in 0..nz {
            for (j, &(ja, jb, wa, wb)) in ty.iter().enumerate() {
                for (i, &(ia, ib, va, vb)) in tx.iter().enumerate() {
                    let at = |a: usize, b: usize| ec[(k * cy + b) * cx + a];
                    p[(k * ny + j) * nx + i] += wa * (va * at(ia, ja) + vb * at(ib, ja))
                        + wb * (va * at(ia, jb) + vb * at(ib, jb));
                }
            }
        }
        for _ in 0..2 {
            level.smooth(p, f);
        }
    }

    /// `f - A p` on the finest grid.
    pub fn residual(&self, p: &[f64], f: &[f64]) -> Vec<f64> {
        let mut r = vec![0.0; f.len()];
        self.levels[0].residual(p, f, &mut r);
        r
    }
}

fn max_abs(v: &[f64]) -> f64 {
    v.iter().fold(0.0, |m, x| m.max(x.abs()))
}
