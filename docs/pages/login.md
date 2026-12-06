# Login — `/login`

**Purpose:** Owner sign-in; one master password signs in and unlocks the vault.
**Verified at runtime [R]:** `GET /login` → 200; `/` → 307 to `/login`. Responses carry CSP, `X-Frame-Options: DENY`.
**Source:** `app/(auth)/login/page.tsx`, `components/auth/*` **[V]**.

## Functionality
- Title "Sign in to Vault", description "One password signs you in and unlocks your vault."
- Field "Master password" with hint "First time? Use your temporary password." **[V]**.
- First-run flow: `setup-password-form` ("New master password", min 12 chars, confirm) then recovery-key step **[V]**.
- Suspense skeleton; pending label "Signing in…". Guest-only route; authenticated users redirected (`lib/auth/routes.ts`).
- No email field visible in the form: owner identity is fixed (`lib/auth/owner.ts`) **[V]**.

## Strengths
Single-field, calm, skeleton on load.

## Problems / missing
- No visible "forgot password" path on the form from what was read; recovery key flow lives in `components/lock/recovery-unlock.tsx` **[I]**: verify discoverability.
- No biometric option.

## Recommendations
Ensure a labelled "Use recovery key" link; password reveal toggle exists (`password-input`) **[V name]**; show lockout countdown (`use-retry-countdown`) **[V name]**.

## Mobile
Single column card; autofill attributes should be set (`autocomplete="current-password"`) — verify **[I]**.

## Priority / complexity
P2 · S. Screens beyond this one were **not** inspected in a browser.
