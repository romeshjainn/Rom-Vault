import { cn } from "@/lib/utils";
import { utilizationTone } from "@/lib/credit-cards";

type UtilizationMeterProps = { value: number; label: string } & React.ComponentProps<"div">;

const SEGMENTS = 20;

const zoneClass = {
  low: { on: "bg-success", off: "bg-success/20" },
  medium: { on: "bg-warning", off: "bg-warning/20" },
  high: { on: "bg-destructive", off: "bg-destructive/20" },
};

export function UtilizationMeter({ value, label, className, ...props }: UtilizationMeterProps) {
  const percent = Math.min(100, Math.max(0, value));
  const filled = Math.ceil((percent / 100) * SEGMENTS);

  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={`${Math.round(value)}% used`}
      className={cn("flex gap-0.5", className)}
      {...props}
    >
      {Array.from({ length: SEGMENTS }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-2 flex-1 rounded-full transition-colors duration-200 motion-reduce:transition-none",
            zoneClass[utilizationTone((index / SEGMENTS) * 100)][index < filled ? "on" : "off"]
          )}
        />
      ))}
    </div>
  );
}
