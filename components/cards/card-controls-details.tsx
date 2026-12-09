import { cn } from "@/lib/utils";
import type { CardControls, CardLimits } from "@/lib/types";
import { formatInr } from "@/lib/format";
import { CARD_CONTROL_ROWS } from "@/components/cards/card-controls-fields";

type CardControlsDetailsProps = { card: CardLimits & { contactless: boolean; controls?: CardControls } };

export function CardControlsDetails({ card }: CardControlsDetailsProps) {
  return (
    <dl className="divide-y">
      {CARD_CONTROL_ROWS.map(({ key, title, limit }) => {
        const enabled = key === "contactless" ? card.contactless : card.controls?.[key];
        const amount = limit ? card[limit] : undefined;
        return (
          <div key={key} className="flex min-h-12 items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <dt className="text-sm font-medium">{title}</dt>
              {amount !== undefined && <dd className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">Limit {formatInr(amount)}</dd>}
            </div>
            <span className={cn("shrink-0 text-sm font-medium", enabled ? "text-success" : "text-muted-foreground")}>
              {enabled === undefined ? "Not set" : enabled ? "On" : "Off"}
            </span>
          </div>
        );
      })}
      <div className="flex min-h-12 items-center justify-between gap-3 py-2">
        <dt className="text-sm font-medium">UPI transaction limit</dt>
        <dd className={cn("shrink-0 font-mono text-sm tabular-nums", card.upiLimit === undefined && "text-muted-foreground")}>
          {card.upiLimit === undefined ? "Not set" : formatInr(card.upiLimit)}
        </dd>
      </div>
    </dl>
  );
}
