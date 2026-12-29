//! Compact encoding of an hourly byte field: differences in time, then gzip.

use flate2::{Compression, GzBuilder};
use std::io::{self, Write};

/// `q[t] - q[t-1] mod 256` for each cell; the first frame is kept as is.
/// `frames` is time-major with `cells` values per frame.
pub fn delta_in_time(frames: &[u8], cells: usize) -> Vec<u8> {
    frames
        .iter()
        .enumerate()
        .map(|(k, &q)| match k.checked_sub(cells) {
            Some(before) => q.wrapping_sub(frames[before]),
            None => q,
        })
        .collect()
}

/// A gzip stream with no timestamp, so equal input gives equal bytes.
pub fn gzip(bytes: &[u8]) -> io::Result<Vec<u8>> {
    let mut encoder = GzBuilder::new().write(Vec::new(), Compression::best());
    encoder.write_all(bytes)?;
    encoder.finish()
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::read::GzDecoder;
    use std::io::Read;

    #[test]
    fn differences_add_back_to_the_frames() {
        let frames = [8u8, 0, 252, 4, 252, 0, 0, 4, 252];
        let delta = delta_in_time(&frames, 3);
        let mut back = delta.clone();
        for k in 3..back.len() {
            back[k] = back[k].wrapping_add(back[k - 3]);
        }
        assert_eq!(back, frames);
        assert_eq!(delta[..3], frames[..3]);
    }

    #[test]
    fn gzip_is_reproducible_and_reads_back() {
        let data: Vec<u8> = (0..5000).map(|k| (k % 7) as u8).collect();
        let packed = gzip(&data).unwrap();
        assert_eq!(packed, gzip(&data).unwrap());
        let mut back = Vec::new();
        GzDecoder::new(&packed[..]).read_to_end(&mut back).unwrap();
        assert_eq!(back, data);
    }
}
