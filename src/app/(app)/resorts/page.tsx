import { PageHeader } from "@/components/ui";
import { listResorts } from "@/lib/db/repo";
import { ResortEditor } from "./ResortEditor";

export const metadata = { title: "Resorts · Layer Log" };

export default async function ResortsPage() {
  const resorts = await listResorts();
  return (
    <>
      <PageHeader title="Resorts" />
      <p className="mb-4 text-sm text-slate-600">
        Weather is fetched for these coordinates and downscaled to the elevation you set — use the height where you
        spend most of the day, not the village. Changes apply to new entries and weather retries.
      </p>
      <div className="space-y-3">
        {resorts.map((r) => <ResortEditor key={r.id} resort={r} />)}
        <ResortEditor />
      </div>
    </>
  );
}
