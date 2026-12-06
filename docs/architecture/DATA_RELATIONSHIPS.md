# Data Relationships

From `lib/types.ts`, `lib/relations.ts`, `lib/selectors.ts` **[V]**. Collections stored: documents, vehicles, bankAccounts, debitCards, creditCards, credentials, contacts, notes, holdings, reminders, shares, profile (`lib/backup/format.ts`).

## Existing relations
```
Profile ──emailId/phoneId/altPhoneId──▶ Contact
BankAccount ──mobileId/emailId──▶ Contact
Credential ──contactId / recoveryContactId──▶ Contact
DebitCard ──accountId──▶ BankAccount
CreditCard ──autopayAccountId──▶ BankAccount
Share ──documentIds/fileIds──▶ VaultDocument (+ files)
Vehicle ──(driving licence read by type)──▶ VaultDocument
Document|Vehicle|BankAccount|Debit|Credit|Credential|Note|Contact ──links[]──▶ any linkable ItemRef
Money = BankAccount.balance + Holding.amount − CreditCard.outstanding
```

## Missing / one-directional
| Gap | Effect |
|---|---|
| `Reminder` has no `links` | A bill/date can't open its card/document/vehicle |
| Reverse links not shown: account → debit cards (computed via `cardsForAccount`), account → autopay credit cards | Account page can't be "hub" |
| Vehicle documents vs Documents | Two stores for RC/insurance |
| `contactUsage` ignores cards and documents | Incomplete "where is this number used" |
| Credit-card bills (statements) vs reminders with `bill` | Two bill concepts |

## Proposed **[P]**
1. Add `links?` to `Reminder`; generate read-only expiry rows from `getExpiringItems`.
2. Generic `backlinks(ref)` selector: scan all `links`, `accountId`, `autopayAccountId`, `contactId` to produce a "Related" list for any entity (one function, no new storage).
3. Treat vehicle documents as `links` to Documents or migrate with a one-time import.
4. Extend `contactUsage` using `backlinks`.

Examples: Bank account → debit card + autopay credit cards + net-banking password + passbook document; Vehicle → RC, insurance (Documents), EMI account; Online account → email contact, recovery contact, linked card.
