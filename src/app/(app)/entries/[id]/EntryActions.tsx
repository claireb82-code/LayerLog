"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteEntryAction, retryWeatherAction } from "@/app/actions";
import { Button } from "@/components/ui";

export function RetryWeatherButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        className="min-h-9 px-3 py-1"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await retryWeatherAction(id);
            setMsg(!r.ok ? r.error : r.status === "ok" ? null : (r.error ?? "Still unavailable"));
            router.refresh();
          })
        }
      >
        {pending ? "Retrying…" : "Retry weather"}
      </Button>
      {msg && <span className="text-xs text-amber-900">{msg}</span>}
    </div>
  );
}

export function DeleteEntryButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="danger"
      disabled={pending}
      onClick={() => {
        if (!confirm("Delete this entry? This can't be undone.")) return;
        start(async () => {
          const r = await deleteEntryAction(id);
          if (!r.ok) return alert(r.error);
          router.push("/history");
          router.refresh();
        });
      }}
    >
      {pending ? "Deleting…" : "Delete entry"}
    </Button>
  );
}
