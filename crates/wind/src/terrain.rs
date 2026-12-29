//! Ground elevation and vertical levels.

/// Cell-centred ground elevation on square cells, rows from south to north.
#[derive(Clone, Debug)]
pub struct Terrain {
    pub nx: usize,
    pub ny: usize,
    pub dx_m: f32,
    pub height_m: Vec<f32>,
}

impl Terrain {
    /// # Panics
    /// If the sizes do not match or a height is not finite.
    pub fn new(nx: usize, ny: usize, dx_m: f32, height_m: Vec<f32>) -> Self {
        assert!(nx >= 2 && ny >= 2 && dx_m > 0.0, "degenerate terrain");
        assert_eq!(height_m.len(), nx * ny, "height count");
        assert!(height_m.iter().all(|h| h.is_finite()), "missing height");
        Self {
            nx,
            ny,
            dx_m,
            height_m,
        }
    }

    pub fn flat(nx: usize, ny: usize, dx_m: f32) -> Self {
        Self::new(nx, ny, dx_m, vec![0.0; nx * ny])
    }

    pub fn height(&self, i: usize, j: usize) -> f32 {
        self.height_m[j * self.nx + i]
    }

    /// Ground slope `(dh/dx, dh/dy)` at a cell centre, one sided on the edges.
    pub fn slope(&self, i: usize, j: usize) -> (f32, f32) {
        let (w, e) = (i.saturating_sub(1), (i + 1).min(self.nx - 1));
        let (s, n) = (j.saturating_sub(1), (j + 1).min(self.ny - 1));
        (
            (self.height(e, j) - self.height(w, j)) / ((e - w) as f32 * self.dx_m),
            (self.height(i, n) - self.height(i, s)) / ((n - s) as f32 * self.dx_m),
        )
    }

    /// Repeated 3x3 binomial average.
    pub fn smoothed(&self, passes: usize) -> Self {
        let mut out = self.clone();
        for _ in 0..passes {
            let src = out.height_m.clone();
            for j in 0..self.ny {
                for i in 0..self.nx {
                    let mut sum = 0.0;
                    for (dj, wj) in [(-1isize, 1.0f32), (0, 2.0), (1, 1.0)] {
                        for (di, wi) in [(-1isize, 1.0f32), (0, 2.0), (1, 1.0)] {
                            let a = i.saturating_add_signed(di).min(self.nx - 1);
                            let b = j.saturating_add_signed(dj).min(self.ny - 1);
                            sum += wi * wj * src[b * self.nx + a];
                        }
                    }
                    out.height_m[j * self.nx + i] = sum / 16.0;
                }
            }
        }
        out
    }
}

/// Vertical layers above ground, given by their interfaces from 0 upwards.
#[derive(Clone, Debug)]
pub struct Levels {
    faces: Vec<f32>,
}

impl Levels {
    /// # Panics
    /// If the interfaces do not start at zero and increase.
    pub fn new(faces: Vec<f32>) -> Self {
        assert!(
            faces.len() >= 2 && faces[0] == 0.0,
            "levels start at the ground"
        );
        assert!(
            faces.windows(2).all(|p| p[1] > p[0]),
            "levels must increase"
        );
        Self { faces }
    }

    /// `n` layers, the first `first_m` thick, each `ratio` times the one below.
    pub fn stretched(n: usize, first_m: f32, ratio: f32) -> Self {
        let mut faces = vec![0.0];
        let mut dz = first_m;
        for _ in 0..n {
            faces.push(faces[faces.len() - 1] + dz);
            dz *= ratio;
        }
        Self::new(faces)
    }

    pub fn count(&self) -> usize {
        self.faces.len() - 1
    }

    pub fn faces(&self) -> &[f32] {
        &self.faces
    }

    pub fn top(&self) -> f32 {
        self.faces[self.faces.len() - 1]
    }

    pub fn thickness(&self, k: usize) -> f32 {
        self.faces[k + 1] - self.faces[k]
    }

    pub fn centre(&self, k: usize) -> f32 {
        0.5 * (self.faces[k] + self.faces[k + 1])
    }

    /// Layer holding `zeta`, clamped to the column.
    pub fn layer(&self, zeta: f32) -> usize {
        self.faces[1..self.faces.len() - 1].partition_point(|&f| f <= zeta)
    }
}
