import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getVaultOwner } from "@/lib/auth/owner";
import { lockStatus, ticketValid } from "@/lib/recovery/gate";
import { getRecoveryPepper, loadRecovery, loadRecoveryEnvelope, RECOVERY_TICKET_COOKIE } from "@/lib/recovery/store";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { RemoteRecoveryFlow } from "@/components/recovery/remote-recovery-flow";

export const metadata: Metadata = { title: "Sign in" };

async function loadRecoveryPage() {
  const pepper = getRecoveryPepper();
  if (!pepper || !ticketValid(pepper, (await cookies()).get(RECOVERY_TICKET_COOKIE)?.value, Date.now())) return null;
  const owner = await getVaultOwner().catch(() => null);
  if (!owner?.userId) return null;
  const record = await loadRecovery(pepper, owner.userId).catch(() => null);
  if (!record) return null;
  const recoveryEnvelope = await loadRecoveryEnvelope(owner.userId).catch(() => null);
  const locked = lockStatus(record, Date.now()) === "locked";
  return {
    userId: owner.userId,
    prompts: record.settings.prompts,
    answersKdf: record.answersKdf,
    recoveryEnvelope,
    initialLock: locked ? { until: record.lockedUntil } : null,
  };
}

async function RecoveryContent() {
  const page = await loadRecoveryPage();
  if (!page) notFound();
  return <RemoteRecoveryFlow {...page} />;
}

export default function ContinuePage() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <RecoveryContent />
    </Suspense>
  );
}
