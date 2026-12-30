# bruma — wood smoke in Temuco, Chile

[Español](README.md)

**In an emergency, call: 131 ambulance, 132 fire brigade (Bomberos), 133 police (Carabineros).** GitHub issues are for problems with the page; nobody reads them right away.

**On health matters, official sources come first:** [today's notice](https://airechile.mma.gob.cl/) · [readings](https://sinca.mma.gob.cl/) · Salud Responde **600 360 7777**.

![The bruma page on a phone: official guidance, a warning about the model and a made-up example map](docs/screenshot.png)

## Who it is for

People living with wood smoke in Temuco and Padre Las Casas who want to know **what to do tonight**: the page shows the official notice, official advice and whom to call first. We are also building a model that estimates how the smoke moves.

## How to use it

1. Open the page and follow **"Esta noche"** (tonight).
2. Open **"Qué hacer con humo"** (what to do about smoke) for more, or print the one-page sheet for a neighbourhood hall or school.
3. The map is a **made-up example**: it shows three invented points; everywhere else, not known. It does not tell you what the air is like.

## How reliable it is

**Today our model does not predict better than simple methods. Do not use it to decide.**

- **Winter 2025 is a tie** ([results](docs/bench-results-2025.md)): typical error 56.7 µg/m³, against 56.8 to 59.2 for the simple methods.
- **Without a correction fitted afterwards, it loses:** 66.0 against 57.4 to 62.7 ([results](docs/bench-results-2025.md)).
- **By neighbourhood it loses:** using the nearest station is better than our model.
  For a neighbourhood with no station (winter 2025, tested on only three places), the model's typical error is 57.0 µg/m³, against 41.4 for using the nearest station; correcting that station with the model does not help either: 58.7 ([results](docs/where-it-helps-results-2025.md)).
- **Adding background air was not enough either:** a tie over the whole night, and in the morning it loses to repeating yesterday and to the hourly average ([results](docs/background-results-2025.md)).
- No method tested is good at announcing bad hours ([results](docs/bench-results-2025.md)).
- **Winter 2026 is set aside to test the model once.** The seal is not complete: only our tools refuse to read it, and part was looked at before sealing ([details](docs/test-winter.md)).

## What it does NOT do

- No forecast of today's air and no readings.
- No advice by neighbourhood, and nothing about the air inside your home.
- No alerts.
- No account, location or personal data.

## How to help

Tell us if something is unclear or could cause harm ([open an issue](https://github.com/pabloalvarez99/bruma/issues/new/choose) or see [how to report privately](SECURITY.md)). If you write code: [first tasks](docs/first-tasks.md) and [contributing guide](CONTRIBUTING.md).

## Run it

Needs Rust (with `wasm32-unknown-unknown`) and Node 22.

```sh
cd web && npm ci && npm run dev
```

`./ci.sh` runs every check.

## Licence

Code: [MIT](LICENSE), Copyright (c) 2026 Pablo Figueroa Álvarez. Data keeps its own licences ([DATA.md](DATA.md)): neighbourhood names come from OpenStreetMap (ODbL) and terrain from Copernicus DEM. [Third parties](THIRD_PARTY.md). The [code of conduct](CODE_OF_CONDUCT.md) is adapted from Contributor Covenant 2.1, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
