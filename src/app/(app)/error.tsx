"use client";

import { Button, Card } from "@/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // In production Next.js hides server error messages, so keep the wording generic.
  const storage = /storage/i.test(error.message);
  return (
    <Card className="mt-6 space-y-3">
      <h1 className="text-lg font-semibold">{storage ? "Can't reach the database" : "Something went wrong"}</h1>
      <p className="text-sm text-slate-600">
        {storage
          ? "Upstash Redis didn't respond. Your data is safe; try again in a moment."
          : "This page couldn't load. If it keeps happening, the database (Upstash Redis) may be unreachable — your data is safe."}
      </p>
      <p className="font-mono text-xs text-slate-500">{error.message}</p>
      <Button onClick={reset}>Try again</Button>
    </Card>
  );
}
