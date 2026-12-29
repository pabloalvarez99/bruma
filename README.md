# bruma

When to open your windows, and when to close them.

Early development.

## What we found about neighbourhoods without a station

Our model is worse than the nearest official station at telling the air of a
place that has no station. Hiding each of the three stations in turn in the 2025
winter (report weeks, whole night, RMSE in µg/m³): nearest station 41.4, mean of
the other two 41.7, our model 57.0, model corrected with the other stations 55.7.
One last attempt, the nearest station moved by the model's pattern between the
two places, was worse still (58.7), so we have stopped trying.
So the map does not paint neighbourhoods with the model. Where there is no
station within 1 km, the page is to say "not known; the nearest official station
is X km away" and link to SINCA, without copying its readings. Only three places,
all urban, were tested. Details: [docs/where-it-helps-results-2025.md](docs/where-it-helps-results-2025.md).

## The test winter

The 2026 readings are set aside to test the model once. Only the project's tools
refuse to read them; the files can be opened by other means, so the seal rests
on our word. See [docs/test-winter.md](docs/test-winter.md).

## License

Code: MIT. Data keeps its own licences, listed in [DATA.md](DATA.md):
neighbourhood names come from OpenStreetMap under the
[ODbL](https://www.openstreetmap.org/copyright) (not MIT), and terrain from the
Copernicus DEM. Dependencies: [THIRD_PARTY.md](THIRD_PARTY.md).
