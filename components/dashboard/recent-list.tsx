import Link from "next/link";
import type { RecentActivity, RecentItem } from "@/lib/selectors";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DashboardSection, dashboardPanelClass, dashboardRowClass } from "@/components/dashboard/dashboard-section";

const activityLabel: Record<RecentActivity, string> = { added: "Added", updated: "Updated", opened: "Opened" };

type RecentListProps = {
  items: RecentItem[];
} & React.ComponentProps<"section">;

export function RecentList({ items, ...props }: RecentListProps) {
  return (
    <DashboardSection title="Recent activity" {...props}>
      <ul className={cn(dashboardPanelClass, "grid md:grid-cols-2 md:gap-x-2")}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.id} className="min-w-0">
              <Link href={item.href} className={dashboardRowClass}>
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-current/10", item.tint)}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{item.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {activityLabel[item.activity]} · {item.section}
                  </span>
                </span>
                <time dateTime={item.at} title={formatDateTime(item.at)} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatRelative(item.at)}
                </time>
              </Link>
            </li>
          );
        })}
      </ul>
    </DashboardSection>
  );
}
