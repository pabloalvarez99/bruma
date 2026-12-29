# How many nights, and which winters, before any more data is downloaded

Written on 2026-12-29, before a single value of any winter other than 2025 was
fetched or read by `motor`. 2026 stays closed; nothing here needs it.

## The question

"Model plus floor" (`background-protocol.md`) scores 54.3 µg/m³ on the 90 report
nights of 2025 and ties with all five rivals. Its point estimate is below each
rival's, so the tie is a matter of how wide the interval is. How many nights
would it take to tell a real gain of 2, 3 or 5 µg/m³ from nothing?

## The calculation

The statistic is the one the bench already uses: RMSE of ours minus RMSE of the
rival over the whole night (18:00 to 10:59), resampling whole nights, and also
whole weeks (blocks of 7 nights). The size of the interval comes from how much
the difference moves from night to night, which is what the 90 nights give us.

For each night *i* with *n_i* station-hours, take the sum of
`(our error)² − (rival error)²`, remove the average difference times *n_i*, and
divide by the mean hours per night and by twice the RMSE (the first-order
expression of an RMSE difference). The standard deviation *s* of that quantity
across nights, or across weeks, gives a standard error `s/√n`. To exclude zero at
95 % with 80 % power when the true gain is *d*: `n = (2.8 s / d)²`.

Check against the bench: this standard error reproduces the intervals the bench
printed (against yesterday, 95 % half-width 4.3 by this formula and 4.3 by the
night bootstrap; against the model alone 1.9 and 1.65). With 13 weeks the week
figure is rough.

Script: `scripts/power/background-power.patch`, a function added to `datos`
`background.rs` at c77b913 (`git apply`, then `bruma-eval CACHE --model 2025-B`).
Only the setting-B run was used, as in `background-results-2025.md`; if F or G
replaces B the figures must be run again. It prints only differences of errors,
standard errors and counts, nothing from which a station reading can be rebuilt.

## What 90 nights allow, and what each gain needs

Report weeks of 2025, whole night, model plus floor against each rival. "Needed"
is the number of nights for 80 % power, the larger of the night and the week
estimate.

| Against | Difference now (µg/m³) | 95 % half-width, nights / weeks | Needed for 2 | for 3 | for 5 |
|---|---|---|---|---|---|
| Model alone | −2.3 | 1.9 / 2.8 | 350 | 160 | 56 |
| Last hour | −2.1 | 3.5 / 3.6 | 590 | 260 | 95 |
| Yesterday | −2.9 | 4.3 / 3.9 | 850 | 380 | 140 |
| CAMS × hour factor | −2.5 | 5.2 / 6.0 | 1 640 | 730 | 260 |
| CAMS × factor | −5.0 | 6.3 / 6.2 | 1 810 | 800 | 290 |
| Hourly mean | −4.2 | 4.3 / 7.0 | 2 260 | 1 000 | 360 |

So 90 nights are enough only to see a gain of about 5 over the model alone. For
the rivals that matter (yesterday, hourly mean, CAMS) 90 nights cannot tell 3
from nothing, and the figures come from the same 90 nights, so they are rough:
read them as orders of magnitude, not as promises.

## Which other winters can be used

- **2023 and 2024.** Open-Meteo serves the CAMS global forecast, the rival and
  the floor's source, from August 2022 on ([Open-Meteo, air quality
  API](https://open-meteo.com/en/docs/air-quality-api)). That gives two full
  April–September winters, about 180 nights each. The weather the model needs
  comes from the same historical forecast service as in 2025.
- **2022:** only August and September have CAMS in that form. Left out.
- **Before 2022:** left out. CAMS reanalysis exists, but it is another product
  (coarser in time and space) and would change the rival and the floor, so the
  comparison would no longer be the one that was scored in 2025.
- **Other cities:** left out. Another inventory, another valley.

Two winters, if they come with most of their nights, give about 300 to 360 nights
that nobody has used. By the table that is enough for a gain of 5 against every
rival except the hourly mean at its limit, and for a gain of 3 against the model
alone, and the last hour, and nearly for yesterday (380 needed). It is not enough for 3 against the
hourly mean or CAMS, nor for 2 against anything but the model alone. If that is
what comes out, the answer is "cannot be told with the data there is", and it is
published like that. 2026 is not opened to make up the difference.

## Rule, fixed before downloading

1. **Nothing is fitted again.** Emission factor, the two coefficients of the
   floor, every rival's single factor, the hourly means and the CAMS hour factor:
   all as fitted on the choosing weeks of 2025 and used for the report weeks. The
   model has the setting that the A to G runs leave. No setting is changed after
   a 2023 or 2024 night has been seen.
2. **Nights first, errors later.** `datos` fetches the three stations' readings
   and the CAMS and weather series for 2023 and 2024 and prints only how many
   nights are complete (the 13-of-17-hour rule and the 24 CAMS hours for the
   floor, as in the bench). No error is computed or printed before that count is
   written down. If it is under 200 nights in total, the verdict can speak only
   of gains of 5 and the page says so.
3. **Same verdict as before.** Whole nights resampled 10 000 times with a fixed
   seed, and whole weeks of 7 nights (inside each winter); 95 % interval
   including zero is a tie; a win needs both intervals to exclude zero. Over the
   whole night, then night and morning separately.
4. **Both winters must agree.** A win needs the point difference to have the same
   sign in 2023 and in 2024; otherwise it is a tie and the disagreement is
   printed.
5. **One check against a changed city.** For each winter, the mean of our night
   forecast over the mean measured is printed beside 2025's 0.82. The inventory
   is the 2025 one; if a winter is far from it (outside 0.6 to 1.1) the loss
   would be the inventory's, not the model's, and the text says so.
6. **Seen or not.** Before downloading, `datos` writes down whether any of these
   winters was ever looked at by anyone on the project. If one was, it is
   calibration, as the 2025 report weeks are.
7. **What may leave the bench.** Verdicts and whole-winter errors, as now. No
   SINCA reading is committed; the new files go in `DATA.md` with their licence
   (SINCA: no open licence, bench only; CAMS and Open-Meteo: CC BY 4.0, with the
   Copernicus notice).
8. **The page.** `advice_allowed` stays false unless the model beats all three
   rivals (yesterday, hourly mean, CAMS) with this rule.

## Answer to rule 6, written before downloading

`datos`, 2026-12-29: its cache and commits hold no SINCA, CAMS or weather reading
of 2023 or 2024 (the `openaq` files numbered 2023 and 2024 are location ids from
2025-07-03, not years). It cannot vouch for what other roles may have read in
reports or news. `motor` has read nothing of those winters. Cost given by
`datos`: one winter with one setting is one thread, about 94 minutes on a loaded
machine; two winters in parallel, two threads, 1.5 to 2 hours.

## The count (rule 2), 2026-12-29, before any error

`bruma-eval CACHE_DIR --coverage YEAR` counts presence only. Night hours are 18:00
to 10:59, 181 nights a winter.

| Winter | Night hours missing, stations 901 / 902 / 905 | Nights with CAMS floor and enough hours, all three stations | Night hours without the weather the model needs |
|---|---|---|---|
| 2023 | 0.9 / 0.8 / 0.1 % | 177 | 100 % |
| 2024 | 0.1 / 2.8 / 0.2 % | 176 | 83.5 % |
| 2025 | 2.4 / 1.0 / 0.7 % | 175 | 0 % |

The stations are complete enough. The weather is not: the historical forecast
service has no `boundary_layer_height` for 2023, and for 2024 only from
1 September. The model cannot be run on those nights as it was run on 2025. The
ERA5 archive of the same provider has it for all of 2023 and, in 2024, only for
July to September. Using it would change an input of the model; that is not
decided here. Nothing has been computed on 2023 or 2024.

## Amendment: the mixing height is not in the 2023 and 2024 forecasts

`datos`, 2026-12-29, counting before any error: the stations are fine (at most
2.8 % of hours missing), but the historical forecast service has no boundary
layer height in 2023 and, in 2024, before 1 September. The model is not run on
those winters as it was on 2025. ERA5 has it (2023 whole; 2024 only July to
September as downloaded). Changing the source is changing an input of the model,
so it is not decided here: the orchestrator decides. Whatever is chosen, written
now so that nothing depends on a result:

1. Rule 1 holds in spirit only if 2025 is run again with the **same** source of
   mixing height, once, and the factors and coefficients are fitted again on the
   choosing weeks of that run. The 2025 report weeks then show what the change of
   source did, before 2023 or 2024 is run. If that change alone loses the tie with
   the model of the main table, it is said and the next step stops.
2. A winter or part of a winter where the source is missing is not filled with
   another one: 2024 is then only the months that have it, and the count of nights
   is printed.
3. Nothing about 2023 and 2024 is computed before the orchestrator has chosen.

## Amendment: option A, four winters, ERA5 mixing height

Decided by the orchestrator on 2026-12-29; written by `datos` before the 2021 and
2022 files were downloaded and before any error on 2021 to 2024.

1. **Mixing height.** ERA5 `BLH`, from the NSF NCAR copy (dataset d633000,
   `tds.gdex.ucar.edu`, no account or key), licence CC BY 4.0. Grid point 38.75° S
   72.50° W, the nearest to Temuco. It replaces `boundary_layer_height` in every
   year, 2025 included. All other weather stays from the historical forecast
   service.
2. **Winters.** 2021, 2022, 2023 and 2024.
3. **Minimum for a winter** (nights of 2 April to 29 September, hours 18:00 to
   10:59): at each of the three stations at most 20 % of hours missing, and at
   most 20 % of hours without the weather the model needs. Every winter that
   meets it is used; none is taken out afterwards. A winter that does not is
   listed with its figures.
4. **CAMS.** A method that needs the CAMS global forecast (the floor, both CAMS
   rivals) is scored only on the nights that have it. No other CAMS product is
   put in its place. Each verdict prints its own number of nights.
5. **Agreement.** Rule 4 above now reads: a win needs the point difference to
   have the same sign in every winter used.
6. **2025 is run again** with ERA5 and fitted again on its choosing weeks, only so
   that the comparison is like for like. Its report weeks have been seen and are
   not a test.
7. **Nights needed for the main measure**, before any run on 2021 to 2024: from
   the 2025 report weeks, level 80, the number of nights at which a difference of
   10 and of 20 points in the share of bad station-nights missed would be told
   from zero (95 %, 80 % power, the calculation above, nights and weeks).
8. **One heavy computation at a time** across this project and `cauce`, 4
   threads, `nice -n 15`. 2026 stays closed.

### The European forecast changed version between these winters

CAMS global is one product with successive cycles:

| Cycle | Operational from | Source |
|---|---|---|
| 47r3 | 12 October 2021 | [ECMWF](https://confluence.ecmwf.int/display/COPSRV/Implementation+of+IFS+cycle+47r3) |
| 48r1 | 27 June 2023 | [HYGEOS](https://hygeos.com/en/upgrades-in-cams-global/) |
| 49r1 | 12 November 2024 | [HYGEOS](https://hygeos.com/en/upgrades-in-cams-global/) |

So winter 2023 changes cycle part way through, and 2025, where the factors and the
floor are fitted, ran on a cycle (49r1, which changed surface PM2.5) that none of
2021 to 2024 had. A difference between winters may come from this. The weather
service's own model changes are not recorded here.

### Count with ERA5 mixing height, 2021 to 2024

`bruma-eval CACHE --coverage YEAR`: presence of values only, no error computed.
All four winters use the same weather: the historical forecast service with the
ERA5 mixing height. Each has 181 nights of 17 hours; no hour lacks weather.

| Winter | Night hours missing, 901 / 902 / 905 | Nights with 13+ hours at all three | Of those, with the CAMS floor | Meets the minimum |
|---|---|---|---|---|
| 2021 | 0.8 % / 0.2 % / 0.1 % | 180 | 0 | yes |
| 2022 | 0.1 % / 0.8 % / 0.4 % | 178 | 55 | yes |
| 2023 | 0.9 % / 0.8 % / 0.1 % | 177 | 177 | yes |
| 2024 | 0.1 % / 2.8 % / 0.2 % | 176 | 176 | yes |

All four are used: 711 nights, 408 of them with CAMS. 2025, counted the same
way for the like-for-like rerun (not a test): 2.4 % / 1.0 % / 0.7 % of hours
missing, 175 nights, all with the CAMS floor.

### Nights needed for the main measure (point 7)

From the 89 report nights of 2025 that all methods have (254 station-nights,
19 nights bad at 80 µg/m³), model setting F with the weather service's mixing
height (the ERA5 rerun of 2025 is not done yet). Ours is model plus floor. The
figure is the nights of winter, bad or not, needed to tell a difference in the
share of bad station-nights missed from zero (95 %, 80 % power), assuming bad
nights come as often as in 2025. Each cell is "resampling nights / weeks".

| Ours against | Difference of 10 points | Difference of 20 points |
|---|---|---|
| Yesterday | 835 / 1011 | 209 / 253 |
| Hourly mean | 356 / 306 | 89 / 76 |
| CAMS x hour factor | 457 / 214 | 114 / 53 |
| CAMS x factor | 457 / 214 | 114 / 53 |
| Last hour | 1290 / 608 | 322 / 152 |
| Model alone | 110 / 107 | 27 / 27 |

Ours needs CAMS, so 2021 to 2024 give 408 nights. That is enough to see a
difference of 20 points against every rival, and not one of 10 points against
yesterday or the last hour. A tie there does not show that the two warn equally
well. With 13 report weeks and 19 bad nights these figures are orders of
magnitude. Script: `scripts/power/warnings-power.patch` (`git apply` on this
commit's tree, then `bruma-eval CACHE --model 2025-F`).
