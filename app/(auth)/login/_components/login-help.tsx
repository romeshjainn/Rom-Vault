import { ChevronDown } from "lucide-react";

export function LoginHelp() {
  return (
    <details className="group mt-4 rounded-xl text-sm text-muted-foreground">
      <summary className="mx-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 font-medium outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        Trouble signing in?
        <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      <div className="mt-2 space-y-2 rounded-xl border bg-card p-4 text-xs/5 shadow-card">
        <p>
          <span className="font-medium text-foreground">Lost your master password?</span> Use your recovery key or recovery questions: follow
          the recovery steps you set up in Settings.
        </p>
        <p>Your vault is encrypted with your master password, so Vault can&apos;t reset it for you.</p>
      </div>
    </details>
  );
}
