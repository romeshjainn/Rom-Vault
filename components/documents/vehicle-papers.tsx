import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatDate } from "@/lib/format";
import { documentKinds, type VehiclePaper } from "@/lib/vehicles";

export function VehiclePapers({ papers }: { papers: VehiclePaper[] }) {
  if (papers.length === 0) return null;

  return (
    <section aria-labelledby="vehicle-papers-heading" className="space-y-3">
      <h2 id="vehicle-papers-heading" className="flex items-baseline gap-2 text-sm font-semibold tracking-tight">
        Vehicle papers
        <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">{papers.length}</span>
      </h2>
      <ul className="divide-y rounded-xl border bg-card shadow-card">
        {papers.map(({ paper, vehicleId, vehicle }) => {
          const Icon = documentKinds[paper.kind].icon;
          return (
            <li key={`${vehicleId}:${paper.id}`}>
              <Link
                href={`/vehicle?id=${encodeURIComponent(vehicleId)}`}
                className="flex min-h-15 items-center gap-3 rounded-lg px-3 py-2 outline-none transition-colors duration-150 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cat-vehicle/10 text-cat-vehicle">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{paper.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {vehicle}
                    {paper.expiresOn && `, expires ${formatDate(paper.expiresOn)}`}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
