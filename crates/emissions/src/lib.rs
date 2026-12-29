//! Wood smoke sources in space and time.
//!
//! Where: an official inventory gives tonnes of PM2.5 per census district, and
//! the census says which blocks heat with wood. When: the yearly total is shared
//! between days by heating degrees and between hours by a fixed profile.
//!
//! The place comes from data. The timing is an assumption of this project, not a
//! measurement, and it has not been fitted to any station.

pub mod inventory;

use std::collections::BTreeMap;

/// Days colder than this need heating, °C. Assumption.
pub const HEATING_BASE_C: f64 = 15.0;

/// Relative wood burning by local hour. Assumption: a morning start, little in
/// the early afternoon, an evening peak and stoves banked overnight.
pub const HOURLY_WEIGHT: [f64; 24] = [
    0.8, 0.6, 0.5, 0.5, 0.5, 0.6, 0.9, 1.2, 1.2, 1.0, 0.8, 0.7, //
    0.7, 0.7, 0.6, 0.6, 0.8, 1.2, 1.7, 2.0, 2.0, 1.8, 1.5, 1.1,
];

/// A census block or rural entity.
#[derive(Clone, Copy, Debug)]
pub struct Block {
    /// Commune code, such as 9101.
    pub commune: u32,
    /// District code, such as 910101; `None` outside the urban inventory.
    pub district: Option<u32>,
    /// Households whose heating fuel is wood.
    pub wood_households: u32,
}

/// PM2.5 emitted in a year by each block, in grams, in the order given.
///
/// A district of the inventory shares its own total between its households.
/// Every other block uses the mean rate per household of its commune.
pub fn annual_grams(blocks: &[Block], inventory: &[(u32, f64)]) -> Vec<f64> {
    let tonnes: BTreeMap<u32, f64> = inventory.iter().copied().collect();
    let mut households: BTreeMap<u32, f64> = BTreeMap::new();
    for b in blocks {
        if let Some(d) = b.district.filter(|d| tonnes.contains_key(d)) {
            *households.entry(d).or_default() += f64::from(b.wood_households);
        }
    }
    // (tonnes, households) of the matched districts of each commune.
    let mut commune: BTreeMap<u32, (f64, f64)> = BTreeMap::new();
    for (d, h) in households.iter().filter(|(_, h)| **h > 0.0) {
        let c = commune.entry(d / 100).or_default();
        c.0 += tonnes[d];
        c.1 += h;
    }
    blocks
        .iter()
        .map(|b| {
            let district = b
                .district
                .and_then(|d| households.get(&d).map(|h| (tonnes[&d], *h)));
            let (t, h) = district
                .filter(|(_, h)| *h > 0.0)
                .or_else(|| commune.get(&b.commune).copied())
                .unwrap_or((0.0, 1.0));
            f64::from(b.wood_households) * t / h * 1e6
        })
        .collect()
}

/// Heating degrees of one day from its mean temperature.
pub fn heating_degrees(mean_c: f64) -> f64 {
    (HEATING_BASE_C - mean_c).max(0.0)
}

/// Mean emission in g/s during one local hour.
///
/// `annual_g` is the yearly total, `day_mean_c` the mean temperature of the day
/// and `year_degrees` the sum of [`heating_degrees`] over the inventory year.
pub fn rate_g_s(annual_g: f64, day_mean_c: f64, year_degrees: f64, local_hour: usize) -> f64 {
    let day = annual_g * heating_degrees(day_mean_c) / year_degrees;
    let weights: f64 = HOURLY_WEIGHT.iter().sum();
    day * HOURLY_WEIGHT[local_hour % 24] / weights / 3600.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn block(commune: u32, district: Option<u32>, wood_households: u32) -> Block {
        Block {
            commune,
            district,
            wood_households,
        }
    }

    #[test]
    fn a_district_shares_exactly_its_total() {
        let blocks = [
            block(9101, Some(910101), 30),
            block(9101, Some(910101), 10),
            block(9101, Some(910102), 5),
        ];
        let g = annual_grams(&blocks, &[(910101, 8.0), (910102, 1.0)]);
        assert_eq!(g, [6e6, 2e6, 1e6]);
    }

    #[test]
    fn blocks_outside_the_inventory_use_their_commune_mean() {
        let blocks = [
            block(9101, Some(910101), 10),
            block(9101, None, 3),
            block(9101, Some(910199), 1),
            block(9112, None, 4),
        ];
        let g = annual_grams(&blocks, &[(910101, 5.0)]);
        assert_eq!(g, [5e6, 1.5e6, 0.5e6, 0.0]);
    }

    #[test]
    fn a_year_of_hours_adds_up_to_the_annual_total() {
        let days: Vec<f64> = (0..365).map(|d| 5.0 + f64::from(d % 20)).collect();
        let degrees: f64 = days.iter().map(|&t| heating_degrees(t)).sum();
        let total: f64 = days
            .iter()
            .flat_map(|&t| (0..24).map(move |h| rate_g_s(1e6, t, degrees, h) * 3600.0))
            .sum();
        assert!((total - 1e6).abs() < 1e-3, "{total}");
    }

    #[test]
    fn warm_days_burn_nothing_and_evenings_burn_most() {
        assert_eq!(rate_g_s(1e6, 20.0, 1000.0, 20), 0.0);
        assert!(rate_g_s(1e6, 5.0, 1000.0, 20) > 3.0 * rate_g_s(1e6, 5.0, 1000.0, 3));
    }
}
