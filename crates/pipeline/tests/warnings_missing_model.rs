//! `bruma-eval --warnings` on a winter that has its CAMS and station files but no
//! model run must fail, saying which winter. Invented numbers only; no reading
//! of any station is involved.

use bruma_pipeline::episode::{date, unix};
use bruma_pipeline::scene::UTC_OFFSET_S;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/// An invented value for the hour `t` (UTC), always positive.
fn invented(t: i64, shift: i64) -> f64 {
    5.0 + ((t / 3600 * 37 + shift) % 60) as f64
}

/// A cache with the files of `years` and a model run for those in `with_model`.
fn cache(name: &str, years: &[i64], with_model: &[i64]) -> PathBuf {
    let root = std::env::temp_dir().join(format!("bruma-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    for dir in ["sinca", "openmeteo", "model"] {
        fs::create_dir_all(root.join(dir)).unwrap();
    }
    for &year in years {
        let hours = (unix(year, 3, 31, 0)..unix(year, 10, 2, 0)).step_by(3600);
        let mut cams_time = Vec::new();
        let mut cams_value = Vec::new();
        let mut model = String::from("time,901,902,905\n");
        let mut stations = vec![String::from("date;hour;validated;preliminary;unvalidated\n"); 3];
        for t in hours {
            cams_time.push(format!("\"{}T{:02}:00\"", date(t), (t % 86_400) / 3600));
            cams_value.push(format!("{:.1}", invented(t, 3)));
            model.push_str(&format!(
                "{t},{:.2},{:.2},{:.2}\n",
                invented(t, 5),
                invented(t, 7),
                invented(t, 11)
            ));
            let local = t + UTC_OFFSET_S;
            let day = date(local).replace('-', "");
            for (k, text) in stations.iter_mut().enumerate() {
                text.push_str(&format!(
                    "{};{};{:.1};;\n",
                    &day[2..],
                    (local % 86_400) / 3600 * 100,
                    invented(t, 13 + k as i64)
                ));
            }
        }
        let cams = format!(
            "{{\"hourly\":{{\"time\":[{}],\"pm2_5\":[{}]}}}}",
            cams_time.join(","),
            cams_value.join(",")
        );
        fs::write(
            root.join(format!("openmeteo/cams_winter_{year}.json")),
            cams,
        )
        .unwrap();
        for (text, station) in stations.iter().zip(["901", "902", "905"]) {
            fs::write(root.join(format!("sinca/{station}_pm25_{year}w.csv")), text).unwrap();
        }
        if with_model.contains(&year) {
            fs::write(root.join(format!("model/{year}-F-era5.csv")), model).unwrap();
        }
    }
    root
}

fn warnings(cache: &Path, years: &str) -> (bool, String) {
    let out = Command::new(env!("CARGO_BIN_EXE_bruma-eval"))
        .arg(cache)
        .args(["--warnings", years])
        .output()
        .unwrap();
    let text = String::from_utf8_lossy(&out.stderr) + String::from_utf8_lossy(&out.stdout);
    (out.status.success(), text.into_owned())
}

#[test]
fn a_winter_with_data_and_no_model_run_fails_and_says_which() {
    let root = cache("no-model", &[2024, 2025], &[2025]);
    let (ok, text) = warnings(&root, "2024");
    let _ = fs::remove_dir_all(&root);
    assert!(
        !ok,
        "a winter without a model run was scored or skipped: {text}"
    );
    assert!(
        text.contains("no ERA5 run of 2024"),
        "failed for another reason: {text}"
    );
}

#[test]
fn the_same_cache_with_the_model_run_does_not_fail_for_that_reason() {
    let root = cache("with-model", &[2024, 2025], &[2024, 2025]);
    let (_, text) = warnings(&root, "2024");
    let _ = fs::remove_dir_all(&root);
    assert!(!text.contains("no ERA5 run of 2024"), "{text}");
}
