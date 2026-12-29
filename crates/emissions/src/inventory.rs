//! Residential wood combustion, PM2.5, tonnes per year by census district.
//!
//! SICAM Ingeniería for the Chilean Environment Ministry, "Actualización del
//! inventario de emisiones, Temuco y Padre Las Casas", base year 2020, table 35.
//! <https://planesynormas.mma.gob.cl/archivos/2024/proyectos/6fc_Folio_996_al_1173_Informe_Final_Inv._Emisiones_Tco_y_PLC_2020.pdf>

pub const YEAR: u32 = 2020;

/// `(district code, tonnes of PM2.5 per year)`, urban area only.
pub const TEMUCO_2020: [(u32, f64); 21] = [
    (910101, 52.5),
    (910102, 30.0),
    (910103, 101.6),
    (910104, 89.9),
    (910105, 135.2),
    (910106, 98.0),
    (910107, 35.1),
    (910108, 140.7),
    (910109, 35.7),
    (910110, 349.8),
    (910111, 64.0),
    (910112, 46.4),
    (910114, 96.4),
    (910116, 56.6),
    (910117, 74.1),
    (910118, 95.9),
    (910119, 169.2),
    (911204, 61.8),
    (911205, 99.8),
    (911206, 24.4),
    (911207, 28.3),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_the_published_total() {
        let total: f64 = TEMUCO_2020.iter().map(|d| d.1).sum();
        // The report prints 1,885.7 t; its rows are rounded to 0.1 t.
        assert!((total - 1885.7).abs() < 0.5, "{total}");
    }
}
