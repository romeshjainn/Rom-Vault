import type { BankAccount } from "@/lib/types";
import { bankNameOf } from "@/lib/banks";
import { lastFour } from "@/lib/format";

export type BankShareKind = "receiving" | "masked";

export function bankShareText(account: BankAccount, kind: BankShareKind) {
  const bank = `Bank: ${bankNameOf(account.bank, account.bankName)}`;
  const ifsc = account.ifsc && `IFSC: ${account.ifsc}`;
  if (kind === "masked") {
    const ending = lastFour(account.accountNumber);
    return [bank, ending && `Account ending ${ending}`, ifsc].filter(Boolean).join("\n");
  }
  return [
    account.holder && `Account holder: ${account.holder}`,
    account.accountNumber && `Account number: ${account.accountNumber}`,
    ifsc,
    bank,
    account.branch && `Branch: ${account.branch}`,
  ]
    .filter(Boolean)
    .join("\n");
}
