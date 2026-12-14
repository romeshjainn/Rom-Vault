"use client";

import type { BankId } from "@/lib/types";
import { BackCell } from "@/components/finance/back-cell";
import { FaceBack } from "@/components/finance/face-back";

export type AccountSecrets = { accountNumber: string; ifsc: string; upiId: string };

type AccountBackProps = {
  face: { bank: BankId; bankName: string };
  details: AccountSecrets;
  onFlipBack: () => void;
  className?: string;
};

export function AccountBack({ face, details, onFlipBack, className }: AccountBackProps) {
  const digits = details.accountNumber.replace(/\s/g, "");

  return (
    <FaceBack
      bank={face.bank}
      bankName={face.bankName}
      label={`${face.bankName} account details`}
      flipLabel="Hide account details"
      onFlipBack={onFlipBack}
      className={className}
    >
      <BackCell label="Account number" value={digits} display={/^\d+$/.test(digits) ? digits.replace(/(\d{4})(?=\d)/g, "$1 ") : digits} />
      <div className="grid grid-cols-2 gap-1.5 @[19rem]:gap-2">
        <BackCell label="IFSC" value={details.ifsc} />
        <BackCell label="UPI ID" value={details.upiId} />
      </div>
    </FaceBack>
  );
}
