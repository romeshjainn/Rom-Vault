import { cn } from "@/lib/utils";

type DashboardHeaderProps = {
  greeting: string;
  name?: string;
  date: string;
  status: string;
  className?: string;
};

export function DashboardHeader({ greeting, name, date, status, className }: DashboardHeaderProps) {
  return (
    <header className={cn("min-w-0", className)}>
      <p className="text-xs font-medium text-muted-foreground">{date}</p>
      <h2 className="mt-0.5 truncate text-lg leading-tight font-semibold tracking-tight md:text-xl">
        {greeting}
        {name && `, ${name}`}
      </h2>
      <p className="mt-1 text-sm text-pretty text-muted-foreground">{status}</p>
    </header>
  );
}
