# Debit Cards — `/debit-cards`

**Purpose:** Keep debit card number, expiry, CVV and limits, each tied to a bank account.
**Source:** `debit-cards-view.tsx` (223); page accepts `?id`, `?new=1`, `?account=<id>` **[V]**.

## Current functionality
Model: accountId, nickname, number, expiry, cvv, network (visa/mastercard/rupay/amex), tier, contactless, ATM/POS limits, custom fields, links **[V]**. Shares `components/cards/*` with credit cards: payment-card render, network mark, bank mark, security fields, CVV value, OCR **card scanner** **[V names]**. Expiry feeds `getExpiringItems` **[V]**.

## Strengths
`?account=` deep link lets a bank account open "add card" pre-bound.

## Problems
Expiry alerts computed but not shown outside this module (unused selector).

## Missing
Block/lost-card helper info (issuer helpline number), replacement date.

## Recommendations
Store issuer helpline as custom field template; show linked account with tap-through; add expiry chip on card.

## Visual
Realistic card art is a good identity, keep restrained shine; mask number and CVV with reveal + copy.

## Mobile
Card is natural at 375px; CVV reveal should auto-hide on blur **[I]**.

## Priority / complexity
P2 · S.
