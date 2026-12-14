import { cn } from "@/lib/utils";

export type CategoryTagType = "asset" | "liability" | "info";

const tags: Record<CategoryTagType, { label: string; className: string }> = {
  asset: { label: "Asset", className: "bg-success/10 text-success" },
  liability: { label: "Liability", className: "bg-destructive/10 text-destructive" },
  info: { label: "Info only", className: "bg-muted text-muted-foreground" },
};

export function CategoryTag({ type, className }: { type: CategoryTagType; className?: string }) {
  const { label, className: tone } = tags[type];
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", tone, className)}>{label}</span>;
}
