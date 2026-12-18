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
    // Gotschnagrat summit per Open-Meteo geocoding (2,285 m; terrain model 2,267 m).
    // The rough 46.85, 9.88 sits at ~1,450 m above Klosters Platz, i.e. the valley.
    latitude: 46.859,
    longitude: 9.848,
    elevationM: 2300,
    notes:
      "Gotschnagrat area. Range ~1,200 m (Klosters village) to 2,844 m (Weissfluhgipfel).",
  },
  {
    id: "klosters-madrisa",
    name: "Klosters Madrisa",
    // Terrain model gives ~2,300 m here: on the Madrisa slopes, consistent with the ski area.
    latitude: 46.89,
    longitude: 9.93,
    elevationM: 2200,
    notes: "Saaser Alp area. Range ~1,880 m to ~2,600 m.",
  },
];
