const pulse = "rounded-md bg-muted motion-safe:animate-pulse";

export default function DashboardLoading() {
  return (
    <div className="space-y-7 md:space-y-9" aria-busy="true" aria-label="Loading home">
      <div className="h-56 rounded-3xl bg-muted motion-safe:animate-pulse md:h-52" />

      <div className="space-y-3">
        <div className={`h-5 w-36 ${pulse}`} />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 2 }, (_, bill) => (
            <div key={bill} className="flex min-h-[4.5rem] items-center gap-3 rounded-2xl border bg-card px-4">
              <div className={`size-10 shrink-0 rounded-xl ${pulse}`} />
              <div className="flex-1 space-y-2">
                <div className={`h-3.5 w-28 max-w-full ${pulse}`} />
                <div className={`h-3 w-20 ${pulse}`} />
              </div>
              <div className={`h-4 w-16 ${pulse}`} />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className={`h-5 w-28 ${pulse}`} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, tile) => (
            <div key={tile} className="flex min-h-[7.5rem] flex-col justify-between rounded-2xl border bg-card p-4">
              <div className={`size-11 rounded-xl ${pulse}`} />
              <div className="space-y-2">
                <div className={`h-3.5 w-20 ${pulse}`} />
                <div className={`h-3 w-24 max-w-full ${pulse}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
