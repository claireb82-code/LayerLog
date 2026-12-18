import { logoutAction } from "@/app/actions";
import { Button, Card, LinkButton, PageHeader, buttonClass } from "@/components/ui";
import { requireUser } from "@/lib/auth/server";
import { storageMode } from "@/lib/db/kv";
import { getSettings, listEntries } from "@/lib/db/repo";
import { CURRENT_SCHEMA_VERSION } from "@/lib/types";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { MigrateButton, SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings · Layer Log" };

export default async function SettingsPage() {
  const me = await requireUser();
  const [settings, entries] = await Promise.all([getSettings(me.id), listEntries(me.id)]);
  const outdated = entries.filter((e) => e.schemaVersion !== CURRENT_SCHEMA_VERSION).length;
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold">Account</h2>
            <p className="truncate text-sm text-slate-600">{me.name ? `${me.name} · ` : ""}{me.email}</p>
          </div>
          <form action={logoutAction}>
            <Button variant="secondary" type="submit">Sign out</Button>
          </form>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-sky-800">Change password</summary>
          <ChangePasswordForm />
        </details>
      </Card>
      <Card className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Resorts</h2>
          <p className="text-sm text-slate-600">Shared by everyone: coordinates and skiing elevation used for weather.</p>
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
    </div>
  );
}
