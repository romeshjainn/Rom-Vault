type DetailBlockProps = { title: string; meta?: React.ReactNode; children: React.ReactNode };

export function DetailBlock({ title, meta, children }: DetailBlockProps) {
  return (
    <div className="space-y-1">
      <h4 className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        {title}
        {meta != null && <span className="font-normal">{meta}</span>}
      </h4>
      {children}
    </div>
  );
}
