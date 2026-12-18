import { Skeleton } from "@/components/ui/skeleton";

export default function DebitCardsLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading your cards">
      <Skeleton className="h-13 w-full rounded-xl sm:w-72 md:h-11" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-11 w-28 max-md:hidden md:h-9" />
      </div>
      <div className="space-y-2">
        <div className="-mx-4 md:mx-0">
          <div className="flex gap-3 overflow-hidden px-[calc(50%-var(--strip-item)/2)] py-2 md:pr-[calc(100%-var(--strip-item)-0.25rem)] md:pl-1 [--strip-item:min(20rem,78vw)]">
            {[0, 1, 2].map((card) => (
              <div key={card} className="w-(--strip-item) shrink-0">
                <Skeleton className="aspect-[1.586/1] w-full rounded-2xl" />
                <div className="mt-2.5 flex justify-between px-1">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-h-8 items-center justify-center md:justify-start">
          <Skeleton className="h-1.5 w-20 rounded-full" />
        </div>
      </div>
      <div className="rounded-xl border bg-card">
        <div className="flex flex-col gap-4 p-4 md:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-xl" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
          <div className="flex gap-2">
            {[0, 1, 2].map((action) => (
              <Skeleton key={action} className="h-11 flex-1 sm:w-20 sm:flex-none md:h-9" />
            ))}
            <Skeleton className="size-11 md:size-9" />
          </div>
        </div>
        <div className="grid gap-x-6 border-t px-4 sm:grid-cols-2 md:px-5">
          {[0, 1].map((column) => (
            <div key={column} className="space-y-1.5 py-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-40" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 border-t p-4 md:px-5">
          <Skeleton className="size-7 rounded-md" />
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      </div>
      <div className="divide-y rounded-xl border bg-card px-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex min-h-12 items-center gap-2.5">
            <Skeleton className="size-4" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}
