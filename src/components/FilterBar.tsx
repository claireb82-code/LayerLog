"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface FilterDef {
  name: string;
  label: string;
  options: { value: string; label: string }[];
}

/** Select filters stored in the URL query string, so views are linkable and server-rendered. */
export function FilterBar({ filters }: { filters: FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (name: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(name, value);
    else p.delete(name);
    router.replace(`${pathname}?${p}`, { scroll: false });
  };
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2">
      {filters.map((f) => (
        <select
          key={f.name}
          aria-label={f.label}
          value={params.get(f.name) ?? ""}
          onChange={(e) => set(f.name, e.target.value)}
          className="min-w-0 px-2 py-1.5 text-sm"
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
