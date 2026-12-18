import { ACTIVITIES, ACTIVITY_LABEL, COMFORTS, COMFORT_LABEL, type LogEntry, type Resort } from "./types";

export interface EntryFilter {
  activity?: string;
  resort?: string;
  comfort?: string;
}

export function applyFilter(entries: LogEntry[], f: EntryFilter): LogEntry[] {
  return entries.filter(
    (e) =>
      (!f.activity || e.activity === f.activity) &&
      (!f.resort || e.resortId === f.resort) &&
      (!f.comfort || e.comfort === f.comfort),
  );
}

export function filterDefs(resorts: Resort[], include: (keyof EntryFilter)[] = ["activity", "resort", "comfort"]) {
  const all = {
    activity: { name: "activity", label: "Activity", options: [{ value: "", label: "All activities" }, ...ACTIVITIES.map((a) => ({ value: a, label: ACTIVITY_LABEL[a] }))] },
    resort: { name: "resort", label: "Resort", options: [{ value: "", label: "All resorts" }, ...resorts.map((r) => ({ value: r.id, label: r.name }))] },
    comfort: { name: "comfort", label: "Comfort", options: [{ value: "", label: "Any comfort" }, ...COMFORTS.map((c) => ({ value: c, label: COMFORT_LABEL[c] }))] },
  };
  return include.map((k) => all[k]);
}
