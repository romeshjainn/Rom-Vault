import { Plus } from "lucide-react";
import type { CustomField } from "@/lib/types";
import { Button } from "@/components/ui/button";
import type { AccountSectionSpec } from "@/components/finance/account-detail";
import { customFieldSpecs } from "@/components/finance/field-list";

export function customSection(fields: CustomField[], onEdit: () => void): AccountSectionSpec {
  if (fields.length > 0) return { id: "custom", fields: customFieldSpecs(fields) };
  return {
    id: "custom",
    children: (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">No custom fields yet.</p>
        <Button variant="ghost" className="h-11 shrink-0 px-3 text-muted-foreground md:h-9" onClick={onEdit}>
          <Plus aria-hidden />
          Add field
        </Button>
      </div>
    ),
  };
}
