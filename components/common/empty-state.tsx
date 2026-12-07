import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
};

export function EmptyState({ icon: Icon, title, description, children, className }: EmptyStateProps) {
  return (
    <section className={cn("flex flex-col items-center rounded-xl border border-dashed bg-subtle px-6 py-12 text-center md:py-16", className)}>
      <span className="flex size-12 items-center justify-center rounded-xl border bg-card text-muted-foreground shadow-card" aria-hidden>
        <Icon className="size-6" />
      </span>
      <h2 className="mt-4 text-base font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}
