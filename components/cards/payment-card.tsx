"use client";

import { Nfc } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CardNetwork } from "@/lib/types";
import { bankFace } from "@/lib/banks";
import { formatCardNumber, type CardFace } from "@/lib/cards";
import { lastFour } from "@/lib/format";
import { usePersonalDetails } from "@/lib/personal/context";
import { CardNetworkMark } from "@/components/cards/card-network-mark";

type PaymentCardProps = {
  card: Omit<CardFace, "network"> & { network?: CardNetwork };
  revealed?: boolean;
  kind?: string;
} & React.ComponentProps<"div">;

export function PaymentCard({ card, revealed = false, kind = "Debit", className, ...props }: PaymentCardProps) {
  const { ownerName } = usePersonalDetails();
  const digits = card.number.replace(/\D/g, "");
  const number = revealed && digits && !card.number.includes("•") ?formatCardNumber(digits) : `•••• •••• •••• ${lastFour(card.number) || "••••"}`;

  return (
    <div
      className={cn(
        "@container relative isolate flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-face-foreground shadow-card ring-1 ring-face-foreground/10 select-none ring-inset",
        bankFace(card.bank, card.bankName),
        className
      )}
      {...props}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-br from-face-foreground/14 via-face-foreground/0 to-face-foreground/0"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">{card.bankName}</p>
          <p className="truncate text-xs text-face-foreground/70">{card.tier ? `${card.tier} · ${kind}` : kind}</p>
        </div>
        {card.contactless && <Nfc className="size-5 shrink-0 text-face-foreground/80" aria-label="Contactless" />}
      </div>

      <div>
        <span aria-hidden className="block h-5 w-7 rounded-sm bg-face-chip ring-1 ring-face-foreground/10 ring-inset @[17rem]:h-7 @[17rem]:w-10 @[17rem]:rounded-md" />
        <p
          key={String(revealed)}
          className="mt-2 font-mono text-base tracking-wider whitespace-nowrap tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150 @[17rem]:mt-3 @[20rem]:text-lg"
        >
          {number}
        </p>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 gap-5">
          <div className="min-w-0">
            <p className="text-[0.625rem] text-face-foreground/65">Cardholder</p>
            <p className="truncate text-xs font-medium tracking-wide uppercase">{card.holder || ownerName || "Your name"}</p>
          </div>
          <div className="shrink-0">
            <p className="text-[0.625rem] text-face-foreground/65">Valid thru</p>
            <p className="font-mono text-xs font-medium tabular-nums">{card.expiry || "MM/YY"}</p>
          </div>
        </div>
        {card.network && <CardNetworkMark network={card.network} className="shrink-0" />}
      </div>
    </div>
  );
}
