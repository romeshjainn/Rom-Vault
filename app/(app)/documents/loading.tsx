import { Skeleton } from "@/components/ui/skeleton";

export default function DocumentsLoading() {
  return (
    <div
      className="flex flex-col gap-5 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-6"
      aria-busy="true"
      aria-label="Loading documents"
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          <Skeleton className="h-12 min-w-0 flex-1 rounded-xl md:h-11" />
          <Skeleton className="h-11 w-28 shrink-0 max-md:hidden" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-11 w-36 md:h-9" />
          <Skeleton className="ml-auto h-11 w-20 md:h-9" />
          <Skeleton className="h-11 w-11 md:h-9 md:w-24" />
        </div>
      </div>

      <div className="-mx-4 flex gap-1.5 overflow-hidden px-4 md:mx-0 md:px-0 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex-col lg:gap-1">
        {[0, 1, 2, 3, 4, 5, 6].map((item) => (
          <Skeleton key={item} className="h-11 w-24 shrink-0 rounded-full md:h-9 lg:w-full lg:rounded-lg" />
        ))}
      </div>

      <div className="space-y-4 lg:col-start-2">
        <Skeleton className="h-4 w-40" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:gap-x-4 md:gap-y-6 xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((card) => (
            <div key={card}>
              <Skeleton className="aspect-[4/3] w-full rounded-xl" />
              <Skeleton className="mt-2.5 h-4 w-4/5" />
              <Skeleton className="mt-1.5 h-3 w-1/2" />
              <Skeleton className="mt-1 h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
