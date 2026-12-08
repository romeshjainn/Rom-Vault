"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";
import { useVault, type CollectionKey, type ItemOf } from "@/lib/vault-store";
import { Skeleton } from "@/components/ui/skeleton";
import { useReportBusy } from "@/components/common/form-overlay";

type RevealedFormProps<K extends CollectionKey> = {
  collection: K;
  id?: string;
  label: string;
  onFailed: () => void;
  children: (item: ItemOf<K> | undefined) => React.ReactNode;
};

function RevealLoading() {
  useReportBusy("Opening…");
  return (
    <div role="status" aria-label="Opening saved details" className="space-y-4">
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-2/3" />
    </div>
  );
}

export function RevealedForm<K extends CollectionKey>({ collection, id, label, onFailed, children }: RevealedFormProps<K>) {
  const { actions } = useVault();
  const [loaded, setLoaded] = useState<{ id: string; item: ItemOf<K> } | null>(null);

  const load = useEffectEvent((target: string, isActive: () => boolean) => {
    const fail = () => {
      if (!isActive()) return;
      toast.error(`Couldn't open the ${label}`, { description: "Unlock your vault and try again." });
      onFailed();
    };
    actions.reveal(collection, target).then((item) => {
      if (!isActive()) return;
      if (item) setLoaded({ id: target, item });
      else fail();
    }, fail);
  });

  useEffect(() => {
    if (!id) return;
    let active = true;
    load(id, () => active);
    return () => {
      active = false;
    };
  }, [id]);

  if (!id) return children(undefined);
  if (loaded?.id !== id) return <RevealLoading />;
  return children(loaded.item);
}
