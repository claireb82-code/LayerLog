import { notFound } from "next/navigation";
import { EntryForm } from "@/components/EntryForm";
import { PageHeader } from "@/components/ui";
import { getEntry, getSettings, listEntries, listResorts } from "@/lib/db/repo";
import { todayIn } from "@/lib/dates";
import { itemHistory } from "@/lib/history";

export default async function EditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [entry, resorts, settings, entries] = await Promise.all([getEntry(id), listResorts(), getSettings(), listEntries()]);
  if (!entry) notFound();
  // Keep the entry's resort selectable even if it was edited/removed since.
  const options = resorts.some((r) => r.id === entry.resortId)
    ? resorts
    : [...resorts, { ...entry.resort, id: entry.resortId, schemaVersion: 1, createdAt: "", updatedAt: "" }];
  return (
    <>
      <PageHeader title={`Edit ${entry.date}`} />
      <EntryForm resorts={options} settings={settings} history={itemHistory(entries)} today={todayIn()} entry={entry} />
    </>
  );
}
