"use client";

import type { BankAccount } from "@/lib/types";
import { bankNameOf } from "@/lib/banks";
import { lastFour } from "@/lib/format";
import { AccountBack, type AccountSecrets } from "@/components/finance/account-back";
import { FlipCard, type FlipReveal } from "@/components/finance/flip-card";
import { BankAccountCard } from "@/components/bank-accounts/bank-account-card";

type BankAccountCarouselProps = {
  accounts: BankAccount[];
  selectedId: string;
  onSelect: (id: string) => void;
  reveal: FlipReveal<AccountSecrets>;
  showBalance: boolean;
  cardCountOf: (account: BankAccount) => number;
};

function labelOf(account: BankAccount) {
  const ending = lastFour(account.accountNumber);
  return [bankNameOf(account.bank, account.bankName), account.nickname, ending && `account ending ${ending}`].filter(Boolean).join(", ");
}

export function BankAccountCarousel({ accounts, selectedId, onSelect, reveal, showBalance, cardCountOf }: BankAccountCarouselProps) {
  return (
    <FlipCard
      items={accounts}
      selectedId={selectedId}
      onSelect={onSelect}
      reveal={reveal}
      getId={(account) => account.id}
      getLabel={labelOf}
      label="Your bank accounts"
      noun="Account"
      renderFront={(account) => <BankAccountCard account={account} showBalance={showBalance} cardCount={cardCountOf(account)} />}
      renderBack={(account, revealed, flipBack) => (
        <AccountBack face={{ bank: account.bank, bankName: bankNameOf(account.bank, account.bankName) }} details={revealed} onFlipBack={flipBack} />
      )}
    />
  );
}
