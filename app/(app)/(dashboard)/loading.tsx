import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div
      className="flex flex-col gap-6 md:gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      aria-busy="true"
      aria-label="Loading home"
    >
      <div className="space-y-2 lg:col-span-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-6 w-56 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>

      <div className="grid grid-cols-2 gap-2 md:gap-3 lg:col-start-2 lg:row-start-2">
        {[0, 1, 2].map((tile) => (
          <div key={tile} className={cn("space-y-2 rounded-xl border bg-card px-3 py-2 shadow-card", tile === 0 && "col-span-2")}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-28 max-w-full" />
          </div>
        ))}
      </div>

      <div className="flex min-w-0 flex-col gap-6 md:gap-8 lg:col-start-1 lg:row-start-2">
        <div className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-card">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
        </div>

        <div className="space-y-3">
          <Skeleton className="h-5 w-24" />
          <ul className="grid grid-cols-4 gap-x-2 gap-y-3 md:grid-cols-6 md:gap-y-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }, (_, tile) => (
              <li key={tile} className="flex flex-col items-center gap-1.5 p-1">
                <Skeleton className="size-14 rounded-2xl md:size-16" />
                <Skeleton className="h-3 w-12" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
