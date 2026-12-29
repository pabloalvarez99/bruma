// A figure is given only beside a station. Elsewhere the answer is that nobody
// knows, until the hide-one-station test says how far a value may be carried.
export const NEAR_KM = 1;
export const hasStation = (km: number) => km <= NEAR_KM;
// Between stations the map is hatched grey and nothing coloured by the model is drawn,
// the wind and stove exercises included. Test 1 of docs/where-it-helps-protocol.md
// has to pass, and its error be shown, before this is turned on.
export const MODEL_BETWEEN_STATIONS: boolean = false;
export const UNKNOWN = {
  es: { here: "En este barrio no hay estación: no se sabe.", short: "no se sabe" },
  en: { here: "There is no station in this neighbourhood: nobody knows.", short: "not known" },
};
