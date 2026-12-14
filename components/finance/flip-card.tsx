"use client";

import { SelectableStrip, type SelectableStripProps } from "@/components/common/selectable-strip";

export type FlipReveal<R> = {
  revealed?: R & { id: string };
  toggle: (id: string) => void;
  hide: () => void;
  flipBack: (id: string) => void;
};

type FlipCardProps<T, R> = Omit<SelectableStripProps<T>, "renderItem" | "renderBack" | "onActivate"> & {
  reveal: FlipReveal<R>;
  renderFront: (item: T) => React.ReactNode;
  renderBack: (item: T, revealed: R & { id: string }, flipBack: () => void) => React.ReactNode;
};

export function FlipCard<T, R>({ reveal, renderFront, renderBack, onSelect, getId, selectedId, ...props }: FlipCardProps<T, R>) {
  return (
    <SelectableStrip
      {...props}
      selectedId={selectedId}
      getId={getId}
      onSelect={(id) => {
        reveal.hide();
        onSelect(id);
      }}
      onActivate={reveal.toggle}
      renderItem={renderFront}
      renderBack={(item) => {
        const id = getId(item);
        const revealed = reveal.revealed;
        return revealed && id === selectedId && id === revealed.id ? renderBack(item, revealed, () => reveal.flipBack(id)) : null;
      }}
    />
  );
}
