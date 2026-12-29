//! WebAssembly side of the determinism check.

#[path = "../tests/fingerprint/mod.rs"]
mod fingerprint;

#[unsafe(no_mangle)]
#[allow(unsafe_code)] // exporting a symbol is all this does
pub extern "C" fn fingerprint() -> u64 {
    fingerprint::fingerprint()
}
