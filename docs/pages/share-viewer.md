# Share viewer — `/s/[token]`

**Purpose:** Public page a recipient opens to view/download shared documents.
**Source:** `app/s/[token]/page.tsx`, `_components/*` **[V]**. Not opened in a browser (needs a real token).

## Functionality
- Bypasses app auth (`/s` prefix in `lib/auth/routes.ts`); layout sets `robots: noindex, nofollow, nocache` **[V]**.
- Components: password form (`share-password-form`), status panel (expired/revoked), skeleton, viewer, shared document card, shared files, shared value (copyable field) **[V names]**.
- Token: 43-char base64url from 32 random bytes; validated by regex and decode **[V]**. API: `POST /api/shares/access` returns error codes incl. `password_required`, `wrong_password` **[V]**.
- Decryption happens client-side using a key (design in `lib/sharing/bundle.ts`, `SHARE_KEY_BYTES`) **[I]**: confirm the key is carried in the URL fragment, not sent to the server.

## Strengths
Unindexed; password-protectable; revocable; activity recorded.

## Problems / missing
- Rate limiting exists in migrations (`rate_limits_maintenance`) **[V name]**; behaviour not tested.
- Recipient cannot see who/when/why; no "report" or branding.

## Recommendations
Add clear expiry date on viewer; "Download" state respects `allowDownload`; verify no sensitive values in referrer (Referrer-Policy already strict-origin-when-cross-origin **[V]**).

## Mobile
Recipients are mostly on phones: single-column card, copy buttons, ≥44px targets **[I]**.

## Priority / complexity
P1 · S (security verification), P2 · S.
