import { logoutAction } from "@/app/actions";
import { Button, Card, LinkButton, PageHeader, buttonClass } from "@/components/ui";
import { authEnabled } from "@/lib/auth/session";
import { storageMode } from "@/lib/db/kv";
import { getSettings, listEntries } from "@/lib/db/repo";
import { CURRENT_SCHEMA_VERSION } from "@/lib/types";
import { MigrateButton, SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings · Layer Log" };

export default async function SettingsPage() {
  const [settings, entries] = await Promise.all([getSettings(), listEntries()]);
  const outdated = entries.filter((e) => e.schemaVersion !== CURRENT_SCHEMA_VERSION).length;
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Card className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Resorts</h2>
          <p className="text-sm text-slate-600">Coordinates and skiing elevation used for weather.</p>
        </div>
        <LinkButton variant="secondary" href="/resorts">Manage</LinkButton>
      </Card>
      <SettingsForm settings={settings} />
      <Card className="space-y-3">
        <h2 className="font-semibold">Your data</h2>
        <p className="text-sm text-slate-600">
          {entries.length} entries · stored in {storageMode() === "redis" ? "Upstash Redis" : "a local dev file"} · schema v{CURRENT_SCHEMA_VERSION}
        </p>
        <div className="flex flex-wrap gap-2">
          <a className={buttonClass("secondary")} href="/api/export?format=csv">Export CSV</a>
          <a className={buttonClass("secondary")} href="/api/export?format=json">Export JSON</a>
          <MigrateButton outdated={outdated} />
        </div>
      </Card>
      {authEnabled() ? (
        <form action={logoutAction}>
          <Button variant="ghost" type="submit">Sign out</Button>
        </form>
      ) : (
        <p className="text-xs text-slate-500">No passcode set — anyone with this link can use the app. Set APP_PASSCODE in Vercel to lock it.</p>
      )}
    </div>
  );
}
