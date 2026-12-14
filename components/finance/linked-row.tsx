import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type LinkedRowProps = {
  href: string;
  leading: React.ReactNode;
  title: string;
  meta?: string;
  caption?: string;
  className?: string;
};

export function LinkedRow({ href, leading, title, meta, caption, className }: LinkedRowProps) {
  return (
    <Link
      href={href}
      className={cn(
        "-mx-2 flex min-h-12 items-center gap-3 rounded-md px-2 py-1 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
        className
      )}
    >
      {leading}
      <span className="min-w-0 flex-1">
        {caption && <span className="block text-xs text-muted-foreground">{caption}</span>}
        <span className="block truncate text-sm font-medium">{title}</span>
        {meta && <span className="block truncate font-mono text-xs text-muted-foreground tabular-nums">{meta}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function LinkedRowMissing({ children }: { children: React.ReactNode }) {
  return <p className="flex min-h-12 items-center text-sm text-muted-foreground">{children}</p>;
}

export function LinkedValue({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex max-w-full items-center gap-1 truncate rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="truncate">{children}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function LinkedFace({ tint }: { tint: string }) {
  return <span aria-hidden className={cn("h-6 w-9 shrink-0 rounded-sm", tint)} />;
}
