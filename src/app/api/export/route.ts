import { getCurrentUser } from "@/lib/auth/server";
import { getSettings, listEntries, listResorts } from "@/lib/db/repo";
import { entriesToCsv } from "@/lib/export";
import { CURRENT_SCHEMA_VERSION } from "@/lib/types";

export async function GET(request: Request) {
  const me = await getCurrentUser();
  if (!me) return Response.json({ error: "Not signed in" }, { status: 401 });
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";
  try {
    const [entries, resorts, settings] = await Promise.all([listEntries(me.id), listResorts(), getSettings(me.id)]);
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      return new Response(entriesToCsv([...entries].reverse()), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="layer-log-${stamp}.csv"`,
          "cache-control": "no-store",
        },
      });
    }
    const body = { exportedAt: new Date().toISOString(), schemaVersion: CURRENT_SCHEMA_VERSION, user: { email: me.email, name: me.name }, settings, resorts, entries };
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="layer-log-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: 503 });
  }
}
