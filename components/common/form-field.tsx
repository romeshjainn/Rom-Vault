import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export const inputClass = "h-11 text-base md:h-9 md:text-sm";
export const triggerClass = "h-11! w-full text-base md:h-9! md:text-sm";

export type FieldControlProps = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  "aria-required"?: true;
};

export function fieldControlProps(
  id: string,
  { error, hint, required, describedBy }: { error?: string | null; hint?: string; required?: boolean; describedBy?: string } = {}
): FieldControlProps {
  const message = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const ids = [message, describedBy].filter(Boolean).join(" ");
  return {
    id,
    ...(error ? { "aria-invalid": true as const } : {}),
    ...(ids ? { "aria-describedby": ids } : {}),
    ...(required ? { "aria-required": true as const } : {}),
  };
}

type FormFieldProps = {
  id: string;
  label: string;
  optional?: boolean;
  required?: boolean;
  hint?: string;
  error?: string | null;
  describedBy?: string;
  className?: string;
  children: React.ReactNode | ((control: FieldControlProps) => React.ReactNode);
};

export function FormField({ id, label, optional, required, hint, error, describedBy, className, children }: FormFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> · optional</span>}
      </Label>
      {typeof children === "function" ? children(fieldControlProps(id, { error, hint, required, describedBy })) : children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
