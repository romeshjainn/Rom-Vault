"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const PRINT_ONLY_BODY = "print:[&>*:not([data-recovery-print])]:hidden";

const subscribe = () => () => {};

type RecoveryKeyPrintSheetProps = { groups: string[] };

export function RecoveryKeyPrintSheet({ groups }: RecoveryKeyPrintSheetProps) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  useEffect(() => {
    document.body.classList.add(PRINT_ONLY_BODY);
    return () => document.body.classList.remove(PRINT_ONLY_BODY);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div data-recovery-print aria-hidden className="hidden bg-white p-10 text-black print:block">
      <h1 className="text-2xl font-semibold tracking-tight">Vault recovery key</h1>
      <p className="mt-1 text-sm">Printed {new Date().toISOString().slice(0, 10)}</p>
      <ol className="mt-8 grid grid-cols-4 gap-x-6 gap-y-5 font-mono text-2xl tracking-widest tabular-nums">
        {groups.map((group, index) => (
          <li key={index} className="flex flex-col">
            <span className="text-xs tracking-normal">{index + 1}</span>
            {group}
          </li>
        ))}
      </ol>
      <p className="mt-10 max-w-prose text-sm/6">
        This key is the only way back into your vault if you forget your master password. Keep it offline, away from this device. Anyone with this key and
        access to your account can reset your master password.
      </p>
    </div>,
    document.body
  );
}
