"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { migrateAllAction, saveSettingsAction } from "@/app/actions";
import { Button, Card, ErrorNote } from "@/components/ui";
import { SLOTS, SLOT_LABEL, WARMTHS, type Settings } from "@/lib/types";

export function SettingsForm({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      action={(fd) => {
        setError(null);
        setMsg(null);
        const n = (k: string) => fd.get(k) as string;
        start(async () => {
          const r = await saveSettingsAction({
            slotPoints: Object.fromEntries(SLOTS.map((s) => [s, n(`slot.${s}`)])),
            warmthMultiplier: Object.fromEntries(WARMTHS.map((w) => [w, n(`mult.${w}`)])),
            comfortStepPoints: n("comfortStepPoints"),
            defaultWindow: { startHour: n("startHour"), endHour: n("endHour") },
            learnThreshold: n("learnThreshold"),
          });
          if (!r.ok) return setError(r.error);
          setMsg(`Saved. ${r.rescored} ${r.rescored === 1 ? "entry" : "entries"} re-scored.`);
          router.refresh();
        });
      }}
      className="space-y-4"
    >
      <Card className="space-y-3">
        <div>
          <h2 className="font-semibold">Warmth score</h2>
          <p className="text-sm text-slate-600">Each item scores its slot&apos;s points × its warmth multiplier. Saving re-scores every entry.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SLOTS.map((s) => (
            <label key={s} className="flex flex-col gap-1">
              {SLOT_LABEL[s]}
              <input name={`slot.${s}`} type="number" step="0.1" min={0} max={20} inputMode="decimal" defaultValue={settings.slotPoints[s]} />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {WARMTHS.map((w) => (
            <label key={w} className="flex flex-col gap-1 capitalize">
              {w} item ×
              <input name={`mult.${w}`} type="number" step="0.1" min={0} max={5} inputMode="decimal" defaultValue={settings.warmthMultiplier[w]} />
            </label>
          ))}
        </div>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">Prediction & defaults</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">Points per comfort step<input name="comfortStepPoints" type="number" step="0.5" min={0} max={20} defaultValue={settings.comfortStepPoints} /></label>
          <label className="flex flex-col gap-1">Entries before learning<input name="learnThreshold" type="number" min={3} max={200} defaultValue={settings.learnThreshold} /></label>
          <label className="flex flex-col gap-1">Ski window from (h)<input name="startHour" type="number" min={0} max={23} defaultValue={settings.defaultWindow.startHour} /></label>
          <label className="flex flex-col gap-1">to (h)<input name="endHour" type="number" min={1} max={24} defaultValue={settings.defaultWindow.endHour} /></label>
        </div>
      </Card>
      {error && <ErrorNote>{error}</ErrorNote>}
      {msg && <p className="text-sm text-emerald-800">{msg}</p>}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Save settings"}</Button>
    </form>
  );
}

export function MigrateButton({ outdated }: { outdated: number }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await migrateAllAction();
            setMsg(r.ok ? `Migrated ${r.entries} entries, ${r.resorts} resorts, ${r.settings} settings, ${r.users} users.` : r.error);
            router.refresh();
          })
        }
      >
        {pending ? "Migrating…" : `Migrate data${outdated ? ` (${outdated} outdated)` : ""}`}
      </Button>
      {msg && <p className="w-full text-sm text-slate-600">{msg}</p>}
    </>
  );
}
