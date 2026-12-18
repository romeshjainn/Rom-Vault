import { Skeleton } from "@/components/ui/skeleton";

export default function SharedLoading() {
  return (
    <div className="space-y-5 md:space-y-6" aria-busy="true" aria-label="Loading shared links">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-80 max-w-full rounded-full" />
        <Skeleton className="h-11 w-44 rounded-lg md:h-9" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Skeleton className="h-11 w-full rounded-lg sm:w-48 md:h-9" />
        <Skeleton className="h-11 w-full rounded-lg sm:w-72 md:h-9" />
      </div>
      <div className="divide-y overflow-hidden rounded-xl border bg-card shadow-card">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-40 max-w-full rounded-full" />
              <Skeleton className="h-2.5 w-28 rounded-full" />
              <Skeleton className="h-5 w-24 sm:hidden" />
            </div>
            <Skeleton className="hidden h-5 w-28 sm:block" />
            <Skeleton className="size-11 md:size-8" />
          </div>
        ))}
      </div>
    </div>
  );
}
