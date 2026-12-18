import { requireUser } from "@/lib/auth/server";
import { EntryForm } from "@/components/EntryForm";
import { PageHeader } from "@/components/ui";
import { getSettings, listEntries, listResorts } from "@/lib/db/repo";
import { todayIn } from "@/lib/dates";
import { itemHistory } from "@/lib/history";

export const metadata = { title: "Log a day · Layer Log" };

export default async function LogPage() {
  const me = await requireUser();
  const [resorts, settings, entries] = await Promise.all([listResorts(), getSettings(me.id), listEntries(me.id)]);
  return (
    <>
      <PageHeader title="Log a day" />
      <EntryForm
        resorts={resorts}
        settings={settings}
        history={itemHistory(entries)}
        today={todayIn()}
        lastEntry={entries[0] ?? null}
      />
    </>
  );
}
