import { cn } from "@/lib/utils";
import type { CardNetwork } from "@/lib/types";
import { networkLabels } from "@/lib/cards";
import { resolveNetworkLogo } from "@/lib/logos";
import { BrandGlyph } from "@/components/brand/brand-logo";

type CardNetworkMarkProps = { network: CardNetwork } & React.ComponentProps<"span">;

export function CardNetworkMark({ network, className, ...props }: CardNetworkMarkProps) {
  const icon = resolveNetworkLogo(network);

  return (
    <span role="img" aria-label={networkLabels[network]} className={cn("inline-flex items-center", className)} {...props}>
      {icon && <BrandGlyph path={icon.path} className="size-8" />}
      {network === "rupay" && (
        <span className="flex items-center gap-0.5 text-lg font-bold tracking-tight italic">
          RuPay
          <span className="flex flex-col gap-px">
            <span className="h-1.5 w-1 -skew-x-12 rounded-[1px] bg-face-foreground/85" />
            <span className="h-1.5 w-1 -skew-x-12 rounded-[1px] bg-face-foreground/45" />
          </span>
        </span>
      )}
      {network === "unionpay" && (
        <span className="rounded-sm border border-face-foreground/60 px-1.5 py-0.5 text-xs leading-none font-black tracking-wider">UnionPay</span>
      )}
    </span>
  );
}
