import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";
import type { BankId, CardNetwork } from "@/lib/types";
import { banks } from "@/lib/banks";
import { resolveBankLogo, resolveNetworkLogo, resolveServiceLogo, type LogoResolution } from "@/lib/logos";

export type LogoSource = { bank: BankId; bankName?: string } | { network: CardNetwork } | { url?: string; name?: string };

export type BrandLogoSize = "xs" | "sm" | "md" | "lg";

const brandLogo = cva("flex shrink-0 items-center justify-center font-semibold tracking-tight select-none", {
  variants: {
    size: {
      xs: "size-6 rounded-md text-[0.6875rem]",
      sm: "size-7 rounded-md text-xs",
      md: "size-10 rounded-lg text-base",
      lg: "size-12 rounded-xl text-lg",
    },
    tone: {
      face: "bg-face-foreground/15 text-face-foreground",
      tint: "bg-muted text-foreground",
      plain: "",
    },
  },
  defaultVariants: { size: "md", tone: "plain" },
});

export function resolveLogo(source: LogoSource): LogoResolution {
  if ("bank" in source) return resolveBankLogo(source.bank, source.bankName);
  if ("network" in source) {
    const icon = resolveNetworkLogo(source.network);
    return icon
      ? { kind: "icon", id: source.network, name: icon.title, icon, via: "network" }
      : { kind: "monogram", id: source.network, text: source.network.slice(0, 1).toUpperCase(), via: "network" };
  }
  return resolveServiceLogo(source);
}

type BrandLogoProps = {
  source: LogoSource;
  size?: BrandLogoSize;
  tone?: "face" | "tint" | "plain";
  label?: string;
} & Omit<React.ComponentProps<"span">, "children">;

export function BrandGlyph({ path, className }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false" className={className}>
      <path d={path} />
    </svg>
  );
}

export function BrandLogo({ source, size = "md", tone = "plain", label, className, ...props }: BrandLogoProps) {
  const resolved = resolveLogo(source);
  const toneClass = tone === "tint" && "bank" in source ? banks[source.bank].accent : undefined;
  const labelled = label ? ({ role: "img", "aria-label": label } as const) : ({ "aria-hidden": true } as const);

  return (
    <span
      data-logo={resolved.kind === "icon" ? resolved.id : "monogram"}
      {...labelled}
      className={cn(brandLogo({ size, tone }), toneClass, className)}
      {...props}
    >
      {resolved.kind === "icon" ? <BrandGlyph path={resolved.icon.path} className="size-3/5" /> : resolved.text}
    </span>
  );
}
