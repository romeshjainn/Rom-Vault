import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { IMPORTANT_DATES_HREF } from "@/lib/important-dates";
import { SearchTrigger } from "@/components/dashboard/search-trigger";

type DashboardHeaderProps = {
  greeting: string;
  name?: string;
  date: string;
  status: string;
  attention: number;
  className?: string;
};

function NotificationsLink({ attention, className }: { attention: number; className?: string }) {
  return (
    <Link
      href={IMPORTANT_DATES_HREF}
      aria-label={attention > 0 ? `Notifications, ${attention} need attention` : "Notifications, all clear"}
      className={cn(
        "relative size-11 shrink-0 items-center justify-center rounded-xl border bg-card text-muted-foreground shadow-card outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <Bell className="size-[18px]" aria-hidden />
      {attention > 0 && (
        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-white tabular-nums ring-2 ring-background">
          {attention}
        </span>
      )}
    </Link>
  );
}

export function DashboardHeader({ greeting, name, date, status, attention, className }: DashboardHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-8", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{date}</p>
          <h2 className="mt-0.5 truncate text-xl leading-tight font-semibold tracking-tight md:text-[1.75rem]">
            {greeting}
            {name && `, ${name}`}
          </h2>
          <p className="mt-1 truncate text-[13px] text-muted-foreground">{status}</p>
        </div>
        <NotificationsLink attention={attention} className="flex md:hidden" />
      </div>
      <div className="flex items-center gap-2 md:w-[26rem] md:shrink-0">
        <SearchTrigger className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border bg-card px-3.5 text-left text-sm text-muted-foreground shadow-card outline-none transition-colors duration-150 hover:border-input focus-visible:ring-2 focus-visible:ring-ring">
          <Search className="size-[18px] shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">Search your vault</span>
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium md:inline">Ctrl K</kbd>
        </SearchTrigger>
        <NotificationsLink attention={attention} className="hidden md:flex" />
      </div>
    </header>
  );
}
