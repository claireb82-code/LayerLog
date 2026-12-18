import type { ResortInput } from "./schemas";

/**
 * Starting resorts. Coordinates point at the main skiing area, not the village;
 * elevation is the typical skiing height used for Open-Meteo's downscaling.
 * All editable on the Resorts page.
 */
export const SEED_RESORTS: (ResortInput & { id: string })[] = [
  {
    id: "klosters-parsenn",
    name: "Klosters Parsenn",
    latitude: 46.85,
    longitude: 9.88,
    elevationM: 2300,
    notes:
      "Gotschnagrat area. Range ~1,200 m (Klosters village) to 2,844 m (Weissfluhgipfel).",
  },
  {
    id: "klosters-madrisa",
    name: "Klosters Madrisa",
    latitude: 46.89,
    longitude: 9.93,
    elevationM: 2200,
    notes: "Saaser Alp area. Range ~1,880 m to ~2,600 m.",
  },
];
