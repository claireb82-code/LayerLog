"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveResortAction } from "@/app/actions";
import { Button, ErrorNote } from "@/components/ui";
import type { Resort } from "@/lib/types";

export function ResortEditor({ resort }: { resort?: Resort }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return resort ? (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="min-w-0">
          <div className="font-medium">{resort.name}</div>
          <div className="text-xs tabular-nums text-slate-500">
            {resort.latitude.toFixed(4)}, {resort.longitude.toFixed(4)} · {resort.elevationM} m ·{" "}
            <a className="underline" target="_blank" rel="noreferrer" href={`https://map.geo.admin.ch/?swisssearch=${resort.latitude},${resort.longitude}`}>map</a>
          </div>
          {resort.notes && <div className="mt-1 text-xs text-slate-600">{resort.notes}</div>}
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)}>Edit</Button>
      </div>
    ) : (
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>+ Add resort</Button>
    );
  }

  return (
    <form
      className="grid grid-cols-2 gap-3 rounded-2xl border border-sky-300 bg-white p-4 shadow-sm"
      action={(fd) => {
        setError(null);
        start(async () => {
          const r = await saveResortAction(resort?.id ?? null, Object.fromEntries(fd));
          if (!r.ok) return setError(r.error);
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <div className="col-span-2 flex flex-col gap-1">
        <label>Name<input name="name" className="mt-1 w-full" defaultValue={resort?.name} required /></label>
      </div>
      <label className="flex flex-col gap-1">Latitude<input name="latitude" type="number" step="any" inputMode="decimal" defaultValue={resort?.latitude} required /></label>
      <label className="flex flex-col gap-1">Longitude<input name="longitude" type="number" step="any" inputMode="decimal" defaultValue={resort?.longitude} required /></label>
      <label className="col-span-2 flex flex-col gap-1">Skiing elevation (m)<input name="elevationM" type="number" inputMode="numeric" defaultValue={resort?.elevationM} required /></label>
      <label className="col-span-2 flex flex-col gap-1">Notes<textarea name="notes" rows={2} defaultValue={resort?.notes} /></label>
      {error && <div className="col-span-2"><ErrorNote>{error}</ErrorNote></div>}
      <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}
