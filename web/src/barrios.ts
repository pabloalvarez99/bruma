// A figure is given only beside a station. Elsewhere the answer is that nobody
// knows, until the hide-one-station test says how far a value may be carried.
export const NEAR_KM = 1;
export const hasStation = (km: number) => km <= NEAR_KM;
// Between stations the map is hatched grey and nothing coloured by the model is drawn,
// the wind and stove exercises included. Test 1 of docs/where-it-helps-protocol.md
// has to pass, and its error be shown, before this is turned on.
export const MODEL_BETWEEN_STATIONS: boolean = false;
/** The official stations of Temuco and Padre Las Casas, as in crates/pipeline/src/scene.rs.
 *  Only where they are and their page at SINCA: none of their readings reaches ours.
 *  Museo Ferroviario is listed there too, with PM2.5 only up to January 2017. */
export const OFFICIAL = [
  { name: "Las Encinas", lon: -72.619012, lat: -38.748651, page: 186 },
  { name: "Padre Las Casas II", lon: -72.598796, lat: -38.764768, page: 263 },
  { name: "Ñielol", lon: -72.580002, lat: -38.727003, page: 237 },
];
export const stationPage = (page: number) => `https://sinca.mma.gob.cl/index.php/estacion/index/id/${page}`;
export const UNKNOWN = {
  es: (km: string) => `no se sabe; la estación oficial más cercana está a ${km} km`,
  en: (km: string) => `not known; the nearest official station is ${km} km away`,
};
