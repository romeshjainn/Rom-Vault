import { toast } from "sonner";
import { haptic } from "@/lib/haptics";

export const UNDO_TOAST_MS = 10_000;

export function toastWithUndo(message: string, undo: () => void, description?: string) {
  haptic("success");
  toast.success(message, { description, duration: UNDO_TOAST_MS, action: { label: "Undo", onClick: undo } });
}
