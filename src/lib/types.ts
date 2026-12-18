export const CURRENT_SCHEMA_VERSION = 2 as const;

export const ACTIVITIES = ["piste", "touring"] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const ACTIVITY_LABEL: Record<Activity, string> = {
  piste: "Piste day",
  touring: "Ski touring",
};

export const COMFORTS = [
  "much_too_cold",
  "slightly_cold",
  "just_right",
  "slightly_warm",
  "much_too_warm",
] as const;
export type Comfort = (typeof COMFORTS)[number];
export const COMFORT_LABEL: Record<Comfort, string> = {
  much_too_cold: "Much too cold",
  slightly_cold: "Slightly cold",
  just_right: "Just right",
  slightly_warm: "Slightly warm",
  much_too_warm: "Much too warm",
};
/** -2 (much too cold) … +2 (much too warm). */
export const COMFORT_DELTA: Record<Comfort, number> = {
  much_too_cold: -2,
  slightly_cold: -1,
  just_right: 0,
  slightly_warm: 1,
  much_too_warm: 2,
};

export const SLOTS = [
  "base",
  "mid",
  "insulation",
  "shell",
  "legsBase",
  "legsShell",
  "gloves",
  "head",
  "extras",
] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABEL: Record<Slot, string> = {
  base: "Base layer",
  mid: "Mid layer",
  insulation: "Insulation layer",
  shell: "Shell jacket",
  legsBase: "Legs – base",
  legsShell: "Legs – shell / pants",
  gloves: "Gloves",
  head: "Head",
  extras: "Extras",
};
export const SLOT_HINT: Record<Slot, string> = {
  base: "e.g. merino 200 long-sleeve",
  mid: "e.g. grid fleece",
  insulation: "e.g. light synthetic puffy",
  shell: "e.g. Gore-Tex hardshell",
  legsBase: "e.g. merino leggings",
  legsShell: "e.g. insulated ski pants",
  gloves: "e.g. leather gloves + liners",
  head: "hat / buff / helmet liner",
  extras: "neck gaiter, hand warmers…",
};

export const WARMTHS = ["light", "medium", "heavy"] as const;
export type Warmth = (typeof WARMTHS)[number];

export const EYEWEAR = ["goggles", "glasses", "both", "none"] as const;
export type Eyewear = (typeof EYEWEAR)[number];

export interface ClothingItem {
  item: string;
  warmth: Warmth;
}
export type Clothing = Record<Slot, ClothingItem[]>;

export interface SkiWindow {
  startHour: number;
  endHour: number;
}

export const HOURLY_VARS = [
  "temperature_2m",
  "apparent_temperature",
  "wind_speed_10m",
  "wind_gusts_10m",
  "precipitation",
  "snowfall",
  "cloud_cover",
  "sunshine_duration",
  "relative_humidity_2m",
] as const;
export type HourlyVar = (typeof HOURLY_VARS)[number];
export type HourlyData = { time: string[] } & Record<HourlyVar, (number | null)[]>;

export interface WeatherSummary {
  hours: number;
  tempMin: number | null;
  tempAvg: number | null;
  tempMax: number | null;
  apparentMin: number | null;
  apparentAvg: number | null;
  apparentMax: number | null;
  windAvg: number | null;
  windMax: number | null;
  gustMax: number | null;
  precipSum: number | null;
  snowfallSum: number | null;
  cloudAvg: number | null;
  sunshineHours: number | null;
  humidityAvg: number | null;
}

export interface WeatherRequest {
  latitude: number;
  longitude: number;
  elevation: number;
  date: string;
  timezone: string;
}

export interface WeatherCapture {
  status: "ok" | "pending" | "error";
  source?: "archive" | "forecast";
  fetchedAt?: string;
  error?: string;
  request?: WeatherRequest;
  /** Model grid-cell elevation reported by Open-Meteo (after our override). */
  elevationUsed?: number;
  hourly?: HourlyData;
  summary?: WeatherSummary;
}

export interface ResortSnapshot {
  name: string;
  latitude: number;
  longitude: number;
  elevationM: number;
}

export interface Resort extends ResortSnapshot {
  schemaVersion: number;
  id: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PhaseNotes {
  start?: string;
  midday?: string;
  descent?: string;
  liftQueues?: string;
  uphill?: string;
}

export interface TouringDetails {
  maxElevationM?: number;
  ascentMinutes?: number;
  changedLayers?: boolean;
}

export interface User {
  schemaVersion: number;
  id: string;
  email: string;
  name?: string;
  passwordHash: string;
  /** Bumped on password change/reset to sign out existing sessions. */
  sessionEpoch: number;
  createdAt: string;
  updatedAt: string;
}

/** What the UI may see of a user. */
export type PublicUser = Pick<User, "id" | "email" | "name">;

export interface LogEntry {
  schemaVersion: number;
  id: string;
  /** Owner. Empty only for legacy (pre-accounts) entries not yet assigned. */
  userId: string;
  date: string;
  activity: Activity;
  resortId: string;
  resort: ResortSnapshot;
  window: SkiWindow;
  weather: WeatherCapture;
  clothing: Clothing;
  eyewear: Eyewear;
  comfort: Comfort;
  phaseNotes: PhaseNotes;
  wouldChange?: string;
  touring?: TouringDetails;
  warmthScore: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  schemaVersion: number;
  slotPoints: Record<Slot, number>;
  warmthMultiplier: Record<Warmth, number>;
  comfortStepPoints: number;
  defaultWindow: SkiWindow;
  learnThreshold: number;
}

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  slotPoints: {
    base: 2,
    mid: 2,
    insulation: 3,
    shell: 1,
    legsBase: 1,
    legsShell: 2,
    gloves: 1,
    head: 1,
    extras: 0.5,
  },
  warmthMultiplier: { light: 0.6, medium: 1, heavy: 1.5 },
  comfortStepPoints: 2,
  defaultWindow: { startHour: 9, endHour: 16 },
  learnThreshold: 15,
};

export function emptyClothing(): Clothing {
  return Object.fromEntries(SLOTS.map((s) => [s, []])) as unknown as Clothing;
}
