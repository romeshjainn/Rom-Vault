"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, KeyRound, Plus, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { QuickAddMenu } from "@/components/layout/quick-add-menu";
import { GeneratorDialog } from "@/components/passwords/generator-dialog";

const actionClass =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring md:h-9";
const outlineClass = cn(actionClass, "border bg-card shadow-card hover:bg-muted/60");

export function QuickActions({ className }: { className?: string }) {
  const router = useRouter();
  const [generatorOpen, setGeneratorOpen] = useState(false);

  async function useGenerated(password: string) {
    setGeneratorOpen(false);
    try {
      await navigator.clipboard.writeText(password);
      toast.success("Password copied", { description: "Paste it into the new password." });
    } catch {
      toast.error("Couldn't copy the password");
    }
    router.push("/passwords?new=1");
  }

  return (
    <section aria-label="Quick actions" className={cn("grid grid-cols-2 gap-2 md:flex md:flex-wrap", className)}>
      <QuickAddMenu align="start">
        <button type="button" className={cn(actionClass, "bg-primary text-primary-foreground hover:bg-primary/90")}>
          <Plus className="size-4" aria-hidden />
          Add item
        </button>
      </QuickAddMenu>
      <button type="button" className={outlineClass} onClick={() => setGeneratorOpen(true)}>
        <KeyRound className="size-4 text-cat-password" aria-hidden />
        Generate password
      </button>
      <Link href="/documents?new=1" className={outlineClass}>
        <FileText className="size-4 text-cat-document" aria-hidden />
        Add document
      </Link>
      <Link href="/notes/dates?new=bill" className={outlineClass}>
        <ReceiptText className="size-4 text-cat-bill" aria-hidden />
        Add bill
      </Link>
      <GeneratorDialog open={generatorOpen} onOpenChange={setGeneratorOpen} onSave={useGenerated} />
    </section>
  );
}
