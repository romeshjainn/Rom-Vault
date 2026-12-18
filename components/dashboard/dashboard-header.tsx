import { cn } from "@/lib/utils";

type DashboardHeaderProps = {
  greeting: string;
  name?: string;
  date: string;
  status: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
};

export function DashboardHeader({ greeting, name, date, status, action, className }: DashboardHeaderProps) {
  return (
    <header className={cn("flex min-w-0 items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{date}</p>
        <h2 className="mt-0.5 truncate text-lg leading-tight font-semibold tracking-tight md:text-xl">
          {greeting}
          {name && `, ${name}`}
        </h2>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{status}</p>
      </div>
      {action}
    </header>
  );
}
