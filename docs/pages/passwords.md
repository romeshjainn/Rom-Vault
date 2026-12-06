# Passwords — `/passwords`

**Purpose:** Credential store with generator and health.
**Source:** `passwords-view.tsx` (395), `lib/password-health.ts`, `lib/crypto/password-generator.ts` **[V/I]**.

## Current functionality
- Model: name, url, username, contactId (login email/phone), recoveryContactId, password, category (social/banking/work/shopping/email/custom), favorite, notes, custom fields, createdAt/updatedAt/**passwordChangedAt**/lastUsedAt, links **[V]**.
- Health: strength score, reused detection, `old` if unchanged > 365 days (`PASSWORD_MAX_AGE_DAYS`) **[V]**; `findReuse` during edit **[V]**.
- Pinned strip (favorites), grouped rows, site mark, quick-copy button, row menu, detail, generator (page + dialog), strength meter **[V names]**.
- Clipboard auto-clear after 30 s (`CLIPBOARD_CLEAR_MS`) **[V]**.

## Strengths
Solid health model tied to the dashboard score; username/recovery contacts are linked entities.

## Problems / missing
- No TOTP/2FA code storage **[V: none in code]**; no breach check (and none claimed).
- No health summary screen; issues appear per row.
- No import (CSV from browser/other managers) found **[I]**.

## Recommendations
Top-of-page "N need attention" chip filtering weak/reused/old; import CSV (P3); show the linked bank/email entities in the detail.

## Visual
Masked by default with reveal and copy toast; password characters in Geist Mono.

## Mobile
Bottom tab includes Passwords; quick-copy should be a one-handed target.

## Priority / complexity
P1 · S (health chip), P3 · M (import/TOTP).
