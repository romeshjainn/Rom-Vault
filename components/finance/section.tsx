import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type SectionProps = {
  title: string;
  icon?: LucideIcon;
  meta?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export function Section({ title, icon: Icon, meta, className, children }: SectionProps) {
  const id = useId();

  return (
    <section aria-labelledby={id} className={cn("space-y-2 px-4 py-4 md:px-5", className)}>
      <h3 id={id} className="flex items-center gap-2 text-sm font-semibold tracking-tight">
        {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
        {title}
        {meta != null && <span className="ml-auto text-xs font-normal text-muted-foreground">{meta}</span>}
      </h3>
      {children}
    </section>
  );
}
