//! Readers for the cached inputs of one episode.

use bruma_dispersion::HourlyMet;
use serde_json::Value;
use std::collections::BTreeMap;

/// Civil time to seconds since 1970, without leap seconds.
pub fn unix(year: i64, month: i64, day: i64, hour: i64) -> i64 {
    // Howard Hinnant's days-from-civil.
    let y = if month <= 2 { year - 1 } else { year };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    (era * 146_097 + doe - 719_468) * 86_400 + hour * 3600
}

/// `AAAA-MM-DD` of an instant, in GMT.
pub fn date(time: i64) -> String {
    // Howard Hinnant's civil-from-days.
    let z = time.div_euclid(86_400) + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}")
}

/// Hourly meteorology from an Open-Meteo answer in GMT with wind in m/s,
/// keyed by time. Hours with any missing value are left out.
pub fn meteorology(json: &Value) -> BTreeMap<i64, HourlyMet> {
    let hourly = &json["hourly"];
    let times = hourly["time"].as_array().map_or(&[][..], Vec::as_slice);
    times
        .iter()
        .enumerate()
        .filter_map(|(k, t)| {
            let time = parse_iso(t.as_str()?)?;
            let get = |name: &str| hourly[name][k].as_f64().map(|v| v as f32);
            // Meteorological direction is where the wind comes from.
            let wind = |speed: &str, from: &str| {
                let (s, d) = (f64::from(get(speed)?), f64::from(get(from)?).to_radians());
                Some(((-s * libm::sin(d)) as f32, (-s * libm::cos(d)) as f32))
            };
            let (u10, v10) = wind("wind_speed_10m", "wind_direction_10m")?;
            let (u_top, v_top) = wind("wind_speed_925hPa", "wind_direction_925hPa")?;
            let met = HourlyMet {
                time,
                u10,
                v10,
                u_top,
                v_top,
                z_top_m: get("geopotential_height_925hPa")?,
                t2m_c: get("temperature_2m")?,
                t_top_c: get("temperature_925hPa")?,
                cloud_cover: get("cloud_cover")? / 100.0,
                shortwave_w_m2: get("shortwave_radiation")?,
                mixing_height_m: get("boundary_layer_height")?,
            };
            Some((time, met))
        })
        .collect()
}

/// One variable of an Open-Meteo answer in GMT, keyed by time; gaps left out.
pub fn series(json: &Value, name: &str) -> BTreeMap<i64, f32> {
    let hourly = &json["hourly"];
    let times = hourly["time"].as_array().map_or(&[][..], Vec::as_slice);
    times
        .iter()
        .enumerate()
        .filter_map(|(k, t)| Some((parse_iso(t.as_str()?)?, hourly[name][k].as_f64()? as f32)))
        .collect()
}

/// An ERA5 point series as the NCAR server writes it: a header, then
/// `time,station,latitude,longitude,value`.
pub fn era5_series(csv: &str) -> BTreeMap<i64, f32> {
    csv.lines()
        .skip(1)
        .filter_map(|line| {
            let value = line.rsplit(',').next()?.trim().parse::<f32>().ok()?;
            value.is_finite().then_some((parse_iso(line)?, value))
        })
        .collect()
}

/// Puts another source of mixing height into an Open-Meteo answer. An hour the
/// source lacks is left empty, never filled from the old one.
pub fn replace_mixing_height(json: &mut Value, blh: &BTreeMap<i64, f32>) {
    let values: Vec<Value> = json["hourly"]["time"]
        .as_array()
        .map_or(&[][..], Vec::as_slice)
        .iter()
        .map(|t| {
            let time = t.as_str().and_then(parse_iso);
            time.and_then(|t| blh.get(&t))
                .map_or(Value::Null, |&v| Value::from(v))
        })
        .collect();
    json["hourly"]["boundary_layer_height"] = Value::from(values);
}

/// `YYYY-MM-DDTHH:00` to Unix seconds.
fn parse_iso(t: &str) -> Option<i64> {
    let n = |r: std::ops::Range<usize>| t.get(r)?.parse::<i64>().ok();
    Some(unix(n(0..4)?, n(5..7)?, n(8..10)?, n(11..13)?))
}

/// One SINCA hourly CSV as `local time -> µg/m³`, taking the validated value
/// when there is one, else preliminary, else unvalidated. `utc_offset_s` is
/// applied to give UTC keys.
pub fn station_series(csv: &str, utc_offset_s: i64) -> BTreeMap<i64, f32> {
    csv.lines()
        .skip(1)
        .filter_map(|line| {
            let cells: Vec<&str> = line.split(';').collect();
            let date = cells.first()?;
            let n = |r: std::ops::Range<usize>| date.get(r)?.parse::<i64>().ok();
            let hour = cells.get(1)?.parse::<i64>().ok()? / 100;
            let value = cells.get(2..5)?.iter().find(|v| !v.trim().is_empty())?;
            let value = value.trim().replace(',', ".").parse::<f32>().ok()?;
            let local = unix(2000 + n(0..2)?, n(2..4)?, n(4..6)?, hour);
            Some((local - utc_offset_s, value))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn civil_time_matches_known_instants() {
        assert_eq!(unix(1970, 1, 1, 0), 0);
        assert_eq!(unix(2000, 3, 1, 0), 951_868_800);
        assert_eq!(unix(2025, 7, 3, 16), 1_751_558_400);
        assert_eq!(date(1_751_558_400), "2025-07-03");
        assert_eq!(date(unix(2024, 2, 29, 23)), "2024-02-29");
        assert_eq!(date(unix(2027, 1, 1, 0)), "2027-01-01");
    }

    #[test]
    fn another_mixing_height_replaces_and_never_falls_back() {
        let csv = "time,station,latitude[unit=\"degrees_north\"],lon,BLH[unit=\"m\"]\n\
                   2025-07-03T01:00:00Z,p,-38.75,-72.5,412.5\n";
        let blh = era5_series(csv);
        assert_eq!(blh.get(&unix(2025, 7, 3, 1)), Some(&412.5));
        let mut data = json!({"hourly": {
            "time": ["2025-07-03T00:00", "2025-07-03T01:00"],
            "boundary_layer_height": [30, 40]}});
        replace_mixing_height(&mut data, &blh);
        assert_eq!(
            data["hourly"]["boundary_layer_height"],
            json!([null, 412.5])
        );
    }

    #[test]
    fn a_west_wind_blows_east_and_gaps_drop_the_hour() {
        let data = json!({"hourly": {
            "time": ["2025-07-03T00:00", "2025-07-03T01:00"],
            "wind_speed_10m": [2.0, 2.0], "wind_direction_10m": [270, 270],
            "wind_speed_925hPa": [3.0, 3.0], "wind_direction_925hPa": [180, 180],
            "geopotential_height_925hPa": [800, 800], "temperature_2m": [4, 4],
            "temperature_925hPa": [9, 9], "cloud_cover": [50, 50],
            "shortwave_radiation": [0, 0], "boundary_layer_height": [30, null]}});
        let met = meteorology(&data);
        assert_eq!(met.len(), 1);
        let m = met.values().next().unwrap();
        assert!((m.u10 - 2.0).abs() < 1e-6 && m.v10.abs() < 1e-6);
        assert!(m.u_top.abs() < 1e-6 && (m.v_top - 3.0).abs() < 1e-6);
        assert_eq!(m.cloud_cover, 0.5);
    }

    #[test]
    fn sinca_rows_prefer_validated_and_skip_empty() {
        let csv = "h\n250703;1200;61;;;\n250703;1300;;53,5;58;\n250703;1400;;;;\n";
        let s = station_series(csv, -4 * 3600);
        let noon = unix(2025, 7, 3, 16);
        assert_eq!(s.get(&noon), Some(&61.0));
        assert_eq!(s.get(&(noon + 3600)), Some(&53.5));
        assert_eq!(s.len(), 2);
    }
}
