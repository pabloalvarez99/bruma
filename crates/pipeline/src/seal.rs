//! Keeps the test winter shut. Its files are listed by SHA-256 in
//! `data/sealed-2026.sha256`; reading one takes a [`Key`], and making a key
//! writes a line to `docs/unsealing.log`.
//!
//! This shows what this program did with those files, not what a person did.

use std::error::Error;
use std::fs;
use std::io::Write;
use std::path::Path;
use std::process::Command;

const SEALED: &str = include_str!("../../../data/sealed-2026.sha256");

/// Proof that an unsealing was asked for and written down.
pub struct Key(());

/// Writes down who opens the test winter and with which code. Refuses without a
/// reason or with uncommitted changes, so the line names the code that ran.
pub fn unseal(reason: &str) -> Result<Key, Box<dyn Error>> {
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let git = |args: &[&str]| -> Result<String, Box<dyn Error>> {
        let out = Command::new("git")
            .arg("-C")
            .arg(&repo)
            .args(args)
            .output()?;
        if !out.status.success() {
            return Err("git failed".into());
        }
        Ok(String::from_utf8(out.stdout)?.trim().to_owned())
    };
    if reason.trim().is_empty() {
        return Err("unsealing needs a reason".into());
    }
    if !git(&["status", "--porcelain", "--untracked-files=no"])?.is_empty() {
        return Err("commit every change before unsealing".into());
    }
    let line = format!(
        "{} commit {} reason: {}",
        git(&["log", "-1", "--format=run after %cI,"])?,
        git(&["rev-parse", "HEAD"])?,
        reason.replace('\n', " ")
    );
    let seconds = std::time::UNIX_EPOCH.elapsed()?.as_secs();
    let mut log = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(repo.join("docs/unsealing.log"))?;
    writeln!(log, "unix {seconds}; {line}")?;
    Ok(Key(()))
}

/// Reads a cached file. A sealed one, known by its name or by its content,
/// needs the key and must still be what was sealed.
pub fn read(path: &Path, key: Option<&Key>) -> Result<String, Box<dyn Error>> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    check(SEALED, path, &bytes, key.is_some())?;
    Ok(String::from_utf8(bytes)?)
}

fn check(list: &str, path: &Path, bytes: &[u8], open: bool) -> Result<(), String> {
    let digest = hex(&sha256(bytes));
    let entries = list.lines().filter_map(|l| l.split_once("  "));
    let by_name = entries.clone().find(|(_, name)| path.ends_with(name));
    let by_content = entries.clone().any(|(sum, _)| sum == digest);
    if (by_name.is_some() || by_content) && !open {
        return Err(format!(
            "{} belongs to the sealed test winter",
            path.display()
        ));
    }
    match by_name {
        Some((sum, _)) if sum != digest => Err(format!("{} changed since sealing", path.display())),
        _ => Ok(()),
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// SHA-256 as in FIPS 180-4.
fn sha256(data: &[u8]) -> [u8; 32] {
    #[rustfmt::skip]
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    #[rustfmt::skip]
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    // Padding: a one bit, zeros, then the length in bits.
    let mut message = data.to_vec();
    message.push(0x80);
    message.resize((data.len() + 9).next_multiple_of(64) - 8, 0);
    message.extend((data.len() as u64 * 8).to_be_bytes());
    for block in message.as_chunks::<64>().0 {
        let mut w = [0u32; 64];
        for (i, word) in block.as_chunks::<4>().0.iter().enumerate() {
            w[i] = u32::from_be_bytes(*word);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let mut v = h;
        for i in 0..64 {
            let [a, b, c, d, e, f, g, last] = v;
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let choice = (e & f) ^ (!e & g);
            let t1 = last
                .wrapping_add(s1)
                .wrapping_add(choice)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let majority = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(majority);
            v = [t1.wrapping_add(t2), a, b, c, d.wrapping_add(t1), e, f, g];
        }
        for (total, part) in h.iter_mut().zip(v) {
            *total = total.wrapping_add(part);
        }
    }
    let mut out = [0; 32];
    for (bytes, word) in out.as_chunks_mut::<4>().0.iter_mut().zip(h) {
        *bytes = word.to_be_bytes();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Examples published with the standard.
    #[test]
    fn sha256_matches_the_published_examples() {
        for (input, digest) in [
            (
                "",
                "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            ),
            (
                "abc",
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            ),
            (
                "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
                "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
            ),
        ] {
            assert_eq!(hex(&sha256(input.as_bytes())), digest);
        }
    }

    #[test]
    fn a_sealed_file_needs_the_key_even_under_another_name() {
        let list = format!("{}  sinca/x_2026.csv\n", hex(&sha256(b"abc")));
        let sealed = Path::new("/cache/sinca/x_2026.csv");
        assert!(check(&list, sealed, b"abc", false).is_err());
        assert!(check(&list, Path::new("/tmp/copy.csv"), b"abc", false).is_err());
        assert!(check(&list, sealed, b"abd", false).is_err());
        assert!(check(&list, sealed, b"abc", true).is_ok());
        assert!(check(&list, sealed, b"abd", true).is_err());
        assert!(check(&list, Path::new("/cache/sinca/x_2025.csv"), b"other", false).is_ok());
    }
}
