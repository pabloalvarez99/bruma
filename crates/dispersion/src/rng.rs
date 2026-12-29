//! Counter-based random numbers: Philox4x32-10 (Salmon et al., SC 2011).
//!
//! A draw depends only on the key and the counter, never on what was drawn
//! before, so particles can be processed in any order on any number of threads.

/// Ten rounds of Philox4x32.
pub fn philox(mut counter: [u32; 4], mut key: [u32; 2]) -> [u32; 4] {
    for _ in 0..10 {
        let a = u64::from(0xD251_1F53_u32) * u64::from(counter[0]);
        let b = u64::from(0xCD9E_8D57_u32) * u64::from(counter[2]);
        counter = [
            (b >> 32) as u32 ^ counter[1] ^ key[0],
            b as u32,
            (a >> 32) as u32 ^ counter[3] ^ key[1],
            a as u32,
        ];
        key = [
            key[0].wrapping_add(0x9E37_79B9),
            key[1].wrapping_add(0xBB67_AE85),
        ];
    }
    counter
}

/// Uniform in the open interval (0, 1).
pub fn uniform(bits: u32) -> f32 {
    ((bits >> 9) as f32 + 0.5) * (1.0 / 8_388_608.0)
}

/// Two independent standard normals (Box-Muller).
pub fn normal_pair(a: u32, b: u32) -> (f32, f32) {
    let r = (-2.0 * libm::logf(uniform(a))).sqrt();
    let (s, c) = libm::sincosf(core::f32::consts::TAU * uniform(b));
    (r * c, r * s)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Known-answer vectors published with Random123.
    #[test]
    fn matches_the_reference_vectors() {
        assert_eq!(
            philox([0; 4], [0; 2]),
            [0x6627e8d5, 0xe169c58d, 0xbc57ac4c, 0x9b00dbd8]
        );
        assert_eq!(
            philox([u32::MAX; 4], [u32::MAX; 2]),
            [0x408f276d, 0x41c83b0e, 0xa20bc7c6, 0x6d5451fd]
        );
        assert_eq!(
            philox(
                [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344],
                [0xa4093822, 0x299f31d0]
            ),
            [0xd16cfe09, 0x94fdcceb, 0x5001e420, 0x24126ea1]
        );
    }

    #[test]
    fn normals_have_unit_moments() {
        let n = 200_000u32;
        let (mut m1, mut m2, mut m4) = (0.0f64, 0.0f64, 0.0f64);
        for i in 0..n / 2 {
            let x = philox([i, 0, 0, 0], [7, 0]);
            let (a, b) = normal_pair(x[0], x[1]);
            for v in [f64::from(a), f64::from(b)] {
                m1 += v;
                m2 += v * v;
                m4 += v * v * v * v;
            }
        }
        let n = f64::from(n);
        assert!((m1 / n).abs() < 0.01, "{}", m1 / n);
        assert!((m2 / n - 1.0).abs() < 0.02, "{}", m2 / n);
        assert!((m4 / n - 3.0).abs() < 0.1, "{}", m4 / n);
    }
}
