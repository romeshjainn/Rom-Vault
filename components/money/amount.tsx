import { cn } from "@/lib/utils";
import { MASKED_AMOUNT, formatInr } from "@/lib/format";

type AmountProps = { value: number | undefined; show: boolean; surplus?: boolean; className?: string };

export function Amount({ value, show, surplus = false, className }: AmountProps) {
  if (value === undefined) return <span className={cn("text-muted-foreground", className)}>Not added</span>;
  const extra = surplus && value < 0;
  return (
    <span
      key={String(show)}
      className={cn("font-mono tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150", className, extra && "text-success")}
    >
      {show ? formatInr(extra ? -value : value) : MASKED_AMOUNT}
      {extra && <span className="font-sans"> credit balance</span>}
    </span>
  );
}
