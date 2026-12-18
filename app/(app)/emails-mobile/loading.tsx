import { Skeleton } from "@/components/ui/skeleton";

function GroupSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2.5">
      <div className="flex justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </div>
      <div className="divide-y rounded-xl border bg-card shadow-card">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex min-h-16 items-center gap-3 px-3 py-2.5 md:px-4">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-44 md:w-56" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="hidden h-3 w-16 md:block" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function EmailsMobileLoading() {
  return (
    <div className="space-y-6 md:space-y-8" aria-busy="true" aria-label="Loading your emails and numbers">
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-36" />
          </div>
          <Skeleton className="h-9 w-44 max-md:hidden" />
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <Skeleton className="h-11 w-full md:h-9 md:flex-1" />
          <Skeleton className="h-11 w-full md:h-9 md:w-60" />
        </div>
      </div>
      <div className="space-y-6">
        <GroupSkeleton rows={4} />
        <GroupSkeleton rows={3} />
      </div>
    </div>
  );
}
