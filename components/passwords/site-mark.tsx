import { cn } from "@/lib/utils";
import type { Credential } from "@/lib/types";
import { credentialCategories } from "@/lib/credentials";
import { BrandLogo, resolveLogo, type BrandLogoSize } from "@/components/brand/brand-logo";

type SiteMarkSize = "sm" | "md" | "lg";

const sizes: Record<SiteMarkSize, { logo: BrandLogoSize; className: string }> = {
  sm: { logo: "md", className: "size-9" },
  md: { logo: "md", className: "" },
  lg: { logo: "lg", className: "" },
};

type SiteMarkProps = { credential: Pick<Credential, "name" | "category"> & { url?: string }; size?: SiteMarkSize } & Omit<
  React.ComponentProps<"span">,
  "children"
>;

export function SiteMark({ credential, size = "md", className, ...props }: SiteMarkProps) {
  const source = { url: credential.url, name: credential.name };
  const resolved = resolveLogo(source);
  const tint = resolved.kind === "icon" ? "bg-muted text-foreground" : credentialCategories[credential.category].tint;

  return (
    <BrandLogo
      source={source}
      size={sizes[size].logo}
      className={cn("ring-1 ring-current/10 ring-inset", sizes[size].className, tint, className)}
      {...props}
    />
  );
}
