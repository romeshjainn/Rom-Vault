import { ListPlus } from "lucide-react";
import type { CustomField } from "@/lib/types";
import { FieldList, customFieldSpecs } from "@/components/finance/field-list";
import { Section } from "@/components/finance/section";

type CustomFieldsBlockProps = { fields: CustomField[]; title?: string; className?: string };

export function CustomFieldsBlock({ fields, title = "Custom fields", className }: CustomFieldsBlockProps) {
  if (fields.length === 0) return null;

  return (
    <Section title={title} icon={ListPlus} className={className}>
      <FieldList fields={customFieldSpecs(fields)} />
    </Section>
  );
}
