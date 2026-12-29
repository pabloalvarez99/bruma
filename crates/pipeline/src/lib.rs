//! Turns cached public data into the static files the page reads.

pub mod background;
pub mod bench;
pub mod episode;
pub mod grid;
pub mod helps;
pub mod mixed;
pub mod pack;
pub mod warn;
pub mod warnrun;
// Reads files, so it only exists natively.
#[cfg(not(target_arch = "wasm32"))]
pub mod scene;
pub mod scores;
#[cfg(not(target_arch = "wasm32"))]
pub mod seal;
