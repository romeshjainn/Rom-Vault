"use client";

import { useIsDesktop } from "@/lib/use-media-query";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type DetailOverlayProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function DetailOverlay({ open, onOpenChange, title, description, header, footer, children }: DetailOverlayProps) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full gap-0 sm:max-w-md">
          <SheetHeader className="gap-1 border-b p-5 pr-12">
            {header}
            <SheetTitle className="truncate text-base font-semibold tracking-tight">{title}</SheetTitle>
            {description && <SheetDescription className="line-clamp-2">{description}</SheetDescription>}
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <SheetFooter className="flex-row border-t bg-subtle p-4">{footer}</SheetFooter>}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh]!">
        <DrawerHeader className="gap-1 text-left">
          {header}
          <DrawerTitle className="truncate text-base font-semibold tracking-tight">{title}</DrawerTitle>
          {description && <DrawerDescription className="line-clamp-2">{description}</DrawerDescription>}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <DrawerFooter className="flex-row border-t pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  );
}
