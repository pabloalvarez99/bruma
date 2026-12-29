mod fingerprint;

/// `scripts/check-wasm-determinism.sh` requires the WebAssembly build to print
/// this same value.
#[test]
fn print_fingerprint() {
    println!("fingerprint={}", fingerprint::fingerprint());
}
