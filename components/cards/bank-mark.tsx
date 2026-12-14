import type { BankId } from "@/lib/types";
import { BrandLogo, type BrandLogoSize } from "@/components/brand/brand-logo";

type BankMarkProps = { bank: BankId; bankName?: string; size?: BrandLogoSize } & Omit<React.ComponentProps<"span">, "children">;

export function BankMark({ bank, bankName, size, ...props }: BankMarkProps) {
  return <BrandLogo source={{ bank, bankName }} tone="tint" size={size} {...props} />;
}
