# Bank Accounts — `/bank-accounts`

**Purpose:** Store account details (number, IFSC, UPI, nominee) and see the debit cards attached.
**Source:** `bank-accounts-view.tsx` (237), `bank-account-carousel/details/form` **[V/I]**.

## Current functionality
- Model: bank (hdfc/sbi/icici/axis/kotak/other), nickname, type (Savings/Salary/Current/NRE/NRO), holder, joint holder, account number, IFSC, MICR, SWIFT, branch(+address), customer id, UPI id, nominee, opened on, balance (+history), primary flag, linked mobile/email contact ids, custom fields, links **[V]**.
- Carousel of bank cards + details panel; deep link `?id=`, `?new=1` **[V]**.
- `cardsForAccount` gives attached debit cards **[V]**.

## Strengths
Complete Indian banking fields; contacts linked rather than retyped.

## Problems
Balance duplicated conceptually with `/money`; accounts do not show credit-card autopay links back (`autopayAccountId` is stored on cards only) **[V]**.

## Missing
"Related" block showing debit cards, credit cards autopaying from it, documents (passbook), and password for net-banking.

## Recommendations
Add `RelatedItemsSection` (exists in `components/relations`) plus computed reverse links for debit cards and autopay cards. One-tap copy for account no./IFSC with auto-clear clipboard (already global).

## Visual
`cat-bank` green; masked account number `•••• 4821` by default.

## Mobile
Carousel + details stack naturally; ensure copy buttons ≥44px.

## Priority / complexity
P2 · S–M.
