"use client";

import { Fragment } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type ItemAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  hidden?: boolean;
};

type ItemActionsMenuProps = { actions: ItemAction[]; label?: string; className?: string };

export function ItemActionsMenu({ actions, label = "More actions", className }: ItemActionsMenuProps) {
  const visible = actions.filter((action) => !action.hidden);
  if (visible.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-9", className)} aria-label={label}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {visible.map((action, index) => (
          <Fragment key={action.id}>
            {action.destructive && index > 0 && !visible[index - 1].destructive && <DropdownMenuSeparator />}
            <DropdownMenuItem className="min-h-11 md:min-h-8" variant={action.destructive ? "destructive" : undefined} onSelect={action.onSelect}>
              <action.icon aria-hidden />
              {action.label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
