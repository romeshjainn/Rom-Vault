import { Skeleton } from "@/components/ui/skeleton";

export default function CreditCardsLoading() {
  return (
    <div className="space-y-4 md:space-y-6" aria-busy="true" aria-label="Loading your credit cards">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-11 w-44 md:h-9" />
        <Skeleton className="h-11 w-28 max-md:hidden md:h-9" />
      </div>
      <div className="flex min-h-11 items-center md:min-h-9">
        <Skeleton className="h-5 w-52" />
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

      <div className="space-y-3">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
    </div>
  );
}
