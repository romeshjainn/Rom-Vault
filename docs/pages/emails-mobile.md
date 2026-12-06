# Emails & Mobile — `/emails-mobile`

**Purpose:** Directory of the user's email addresses and phone numbers, reused by other modules.
**Source:** `contacts-view.tsx` (324), `lib/selectors.ts#contactUsage` **[V/I]**.

## Current functionality
- `Contact`: kind email|phone, value, label, primary, note, addedOn, links **[V]**.
- Grouped list, chips, detail, form, segmented control, primary marker **[V names]**.
- **Usage tracking:** `contactUsage` lists where a contact is used: profile, bank accounts, passwords (login or recovery) with deep links **[V]**.
- Profile email/phone/alt phone reference contacts (`profile.emailId/phoneId`) **[V]**.

## Strengths
Single source of truth for emails/phones; usage list answers "what breaks if I change this number?".

## Problems
Usage excludes debit/credit cards and documents; contact deletion consequences not verified **[I]**.

## Missing
"Change this number everywhere" guided flow; SIM/operator, recharge-expiry data.

## Recommendations
Show usage count on row; extend `contactUsage` to cards/documents via `links`; warn on delete if used.

## Visual
`cat-contact` teal; mono for values.

## Mobile
Tap-to-copy and tap-to-call/mail affordances **[I]**.

## Priority / complexity
P2 · S.
