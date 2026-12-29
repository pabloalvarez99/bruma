//! From the model's local grid (rows south to north) to the page's grid in
//! longitude and latitude (rows north to south).

use terreno_height::LocalPlane;

/// A field on square cells whose south-west corner is the plane origin.
pub struct Local<'a> {
    pub plane: LocalPlane,
    pub dx: f64,
    pub nx: usize,
    pub ny: usize,
    pub values: &'a [f32],
}

impl Local<'_> {
    /// Bilinear value at a point, held constant beyond the outer cell centres.
    pub fn at(&self, lon: f64, lat: f64) -> f32 {
        let (x, y) = self.plane.forward(lon, lat);
        let fx = (x / self.dx - 0.5).clamp(0.0, (self.nx - 1) as f64);
        let fy = (y / self.dx - 0.5).clamp(0.0, (self.ny - 1) as f64);
        let (i, j) = (
            (fx as usize).min(self.nx - 2),
            (fy as usize).min(self.ny - 2),
        );
        let (tx, ty) = ((fx - i as f64) as f32, (fy - j as f64) as f32);
        let v = |i: usize, j: usize| self.values[j * self.nx + i];
        let south = v(i, j) + (v(i + 1, j) - v(i, j)) * tx;
        let north = v(i, j + 1) + (v(i + 1, j + 1) - v(i, j + 1)) * tx;
        south + (north - south) * ty
    }

    /// Cell centres of a `nx` by `ny` grid over `[west, south, east, north]`,
    /// row 0 to the north.
    pub fn to_page(&self, bbox: [f64; 4], nx: usize, ny: usize) -> Vec<f32> {
        let [west, south, east, north] = bbox;
        (0..ny)
            .flat_map(|j| {
                let lat = north - (j as f64 + 0.5) * (north - south) / ny as f64;
                (0..nx)
                    .map(move |i| self.at(west + (i as f64 + 0.5) * (east - west) / nx as f64, lat))
            })
            .collect()
    }
}

/// Smoke byte of a cell with no figure; the page draws it as unknown.
pub const NO_DATA: u8 = 255;

/// `round(255 ln(1 + c) / ln(1 + max))`, saturating at 255, then rounded down
/// to a multiple of 4 so that the field compresses: figures end at 252.
/// A value that is negative or not finite is [`NO_DATA`], never clean air.
pub fn smoke_byte(c: f32, max: f32) -> u8 {
    if !c.is_finite() || c < 0.0 {
        return NO_DATA;
    }
    (255.0 * libm::log1pf(c) / libm::log1pf(max))
        .round()
        .min(255.0) as u8
        & !3
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_rows_run_north_to_south() {
        let plane = LocalPlane::new(-72.7, -38.8);
        // Value equals the row number, so it grows northwards.
        let values: Vec<f32> = (0..100).map(|k| (k / 10) as f32).collect();
        let local = Local {
            plane,
            dx: 1000.0,
            nx: 10,
            ny: 10,
            values: &values,
        };
        let (east, north) = plane.inverse(10_000.0, 10_000.0);
        let page = local.to_page([-72.7, -38.8, east, north], 2, 10);
        assert!((page[0] - 9.0).abs() < 0.1, "{}", page[0]);
        assert!((page[18] - 0.0).abs() < 0.1, "{}", page[18]);
    }

    #[test]
    fn smoke_bytes_follow_the_contract() {
        assert_eq!(smoke_byte(0.0, 800.0), 0);
        assert_eq!(smoke_byte(800.0, 800.0), 252);
        assert_eq!(smoke_byte(1e9, 800.0), 252);
        let back = libm::expm1f(f32::from(smoke_byte(100.0, 800.0)) / 255.0 * libm::log1pf(800.0));
        assert!(back <= 101.0 && back > 90.0, "{back}");
    }

    #[test]
    fn a_missing_value_is_never_encoded_as_clean_air() {
        for c in [
            f32::NAN,
            f32::INFINITY,
            f32::NEG_INFINITY,
            -0.5,
            -1.0,
            -999.0,
        ] {
            assert_eq!(smoke_byte(c, 800.0), NO_DATA);
        }
    }
}
