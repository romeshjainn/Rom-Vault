"use client";

import type { CardFace } from "@/lib/cards";
import { formatCardNumber } from "@/lib/cards";
import { BackCell } from "@/components/finance/back-cell";
import { FaceBack } from "@/components/finance/face-back";
import { SecretBackCell } from "@/components/cards/secret-back-cell";

export type CardSecrets = { number: string; expiry: string; cvv: string; pin: string };

type CardBackProps = {
  face: Pick<CardFace, "bank" | "bankName">;
  details: CardSecrets;
  onFlipBack: () => void;
  className?: string;
};

export function CardBack({ face, details, onFlipBack, className }: CardBackProps) {
  const digits = details.number.replace(/\D/g, "");

  return (
    <FaceBack
      bank={face.bank}
      bankName={face.bankName}
      label={`${face.bankName} card details`}
      flipLabel="Hide card details"
      onFlipBack={onFlipBack}
      className={className}
    >
      <BackCell label="Card number" value={digits} display={digits ? formatCardNumber(digits) : undefined} />
      <div className="grid grid-cols-3 gap-1.5 @[19rem]:gap-2">
        <BackCell label="Expiry" value={details.expiry} />
        <SecretBackCell label="CVV" value={details.cvv} />
        <SecretBackCell label="PIN" value={details.pin} />
      </div>
    </FaceBack>
  );
}
