// Neighbourhoods without a station. Not published (BRUMA_BARRIOS=1 builds it):
// until the hide-one-station test says how far a value may be carried, the
// answer there is that nobody knows.
export const NEAR_KM = 1;
export const hasStation = (km: number) => km <= NEAR_KM;
export const UNKNOWN = {
  es: { here: "En este barrio no hay estación: no se sabe.", short: "no se sabe" },
  en: { here: "There is no station in this neighbourhood: nobody knows.", short: "not known" },
};
