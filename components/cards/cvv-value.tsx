import { MaskedValue } from "@/components/common/masked-value";

const dots = (value: string) => "•".repeat(value.length);

export function CvvValue({ value }: { value: string }) {
  if (!value) return <span className="text-sm text-muted-foreground">Not saved</span>;

  return <MaskedValue value={value} label="CVV" requireReveal mask={dots} />;
}
