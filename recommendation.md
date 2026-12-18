# Product UX/UI Audit & Improvement Recommendations

**Product:** Vault, a personal encrypted vault and organizer (Next.js 16 App Router, React 19, Tailwind v4, shadcn/ui, Supabase, client-side encryption, offline sync, share links, PWA, Android Capacitor shell)
**Audit date:** 18 Dec 2026
**Method:** I read the implementation screen by screen. I did not run the app (see §2.6 Audit limitations).
**Scope:** every route under `app/(app)`, `app/(auth)` and `app/s`, every feature folder under `components/`, and the domain logic in `lib/` that decides what users see.

### How to read this document

**Recommendation IDs** use the pattern `AREA-n`, for example `DASH-1` or `MONEY-4`. Later sections refer back to these IDs instead of repeating them.

**Each recommendation is tagged on five axes:**
- **Priority**
  - **P0:** critical. Wrong or misleading information, a data-loss risk, or a broken core path.
  - **P1:** high impact; do soon.
  - **P2:** a meaningful follow-up.
  - **P3:** polish.
- **Complexity:** Low (under half a day, one or two files), Medium (one to three days, several files), High (multi-day, touches contracts, schema or server).
- **Type:** Visual polish, Usability, Data presentation, Feature enhancement, or New feature.
- **Evidence:**
  - **Observed:** a problem confirmed in the code, cited as `file:line`.
  - **Opportunity:** an improvement idea, not a defect.
- **Deps:** what the change needs besides UI work, such as a schema change, a server change, or the shared contracts owner (`lib/types.ts`, vault store, sync and backup lists, migrations; see CLAUDE.md "RomOS work").

**File references:** paths are relative to the repo root. Line numbers come from the code at the time of the audit, so treat them as anchors, not exact positions.

**Guard rails for anyone implementing this:**
- Respect CLAUDE.md:
  - Don't change auth, encryption, sync, schemas, routes or deep links without approval.
  - Use `FormOverlay` and `FormField` for forms.
  - Use `MaskedValue` and `lib/use-copy` for secrets.
  - Use `toastWithUndo` for deletes.
  - Use `lib/finance` for money movement.
  - Use `getFinancialSummary` for totals.
- Another engineer currently owns `public/sw.js`, `lib/pwa/*`, `components/offline/*`, `lib/sync/*`, `native-shell/*` and `package.json`. Recommendations that touch those files are marked **Deps: offline owner**.

---

## 1. Executive Summary

### What the product does
Vault is a single-owner, zero-knowledge personal vault. Everything is encrypted in the browser behind a master password (Argon2id + AES-256-GCM) before it reaches Supabase.

**It stores:**
- Identity and other documents, with files, scans and generated PDFs
- Vehicles and their papers
- Bank accounts, debit cards and credit cards, including bills, utilisation, statements and balance history
- Wallets, cash, provident fund (PF) and investments, plus a ledger of money movements: salary, PF contributions, lending, repayments and transfers
- Money owed in both directions
- Passwords, with a generator and health checks
- Emails and mobile numbers
- Notes and links with checklists
- Bills and dates: reminders, birthdays, recharges, salary

**Around the data, it offers:**
- Encrypted share links, including a public recipient viewer
- Offline use (service worker, encrypted local DB, offline files)
- Encrypted backup and restore
- A recovery key and remote recovery
- Biometric unlock on Android
- Android widgets
- Over-the-air (OTA) updates

### Overall assessment
This is an unusually complete and careful product for a personal app.

**The engineering quality shows in the UX details:**
- Every list has a loading skeleton.
- Deep links (`?id=`, `?new=1`) work everywhere.
- Forms guard against losing unsaved changes.
- Copying clears the clipboard after 30s.
- Revealed secrets hide themselves again.
- Command search (Ctrl/Cmd+K) masks private matches.
- Reduced motion is honoured globally.
- Focus moves on route change, and a skip link exists.

**The visual language follows the brief:** calm neutrals, Manrope with Geist Mono for numbers, one accent colour, category tints, and no gradients in the components.

**The weaknesses are coherence and surfacing, not capability.**
1. **The app computes more than it shows.**
   - The dashboard status line counts "N items to renew" and "N reminders this week", but nothing on the page lists them or links to them (`components/dashboard/dashboard-view.tsx:36-45,73-75`).
   - `lib/security-score.ts` is used only in a test.
   - `getFinancialSummary` returns receivables, PF, net and "last updated", none of which appear on Home.
   - `balanceHistory` and `transactions` exist for every account, but the app has **no charts at all**. The `--chart-*` tokens are defined and never used.
2. **Some numbers disagree with each other.**
   - The /money hero shows the total *without* excluded categories, while the tiles beside it use `byCategory`, which *includes* them.
   - The Quick update bar labels `net` as "after cards", but `net` also subtracts personal debts.
   - In a money app, figures that disagree erode trust faster than anything else.
3. **The same thing behaves differently on different screens.**
   - Three eye toggles use opposite icon semantics.
   - Deletes follow three different patterns: confirm plus undo, undo only, and confirm only.
   - Item actions live in three different places on the three card screens.
   - Filters come in three forms: chips, segmented control, or none.
   - Loading skeletons often don't match the real layout.
   - The mobile "Add" button is hidden on five screens.
4. **Some features are half-wired.**
   - Credit-card autopay can be displayed but never set.
   - `/shared` is missing from navigation.
   - The "Most urgent" sort on Documents only sorts within each category.
   - Bills cannot debit an account.
   - Document and vehicle "Remind me" settings only change colours; they never send a notification.
5. **The information architecture has drifted.**
   - "Bills & Dates" sits under `/notes` but holds mostly financial content (salary, card bills, debts, expiring documents).
   - Money Owed is rendered on two screens.
   - The Reminders settings page covers only credit-card bills.

### Strengths to preserve
- **Security-first interaction design:** MaskedValue with auto-hide, clipboard clearing, masked search hits, a forced recovery-key step at setup, a typed confirmation for destructive account actions, and honest share-link copy ("recipient sees the earlier version").
- **Fast capture:** the global Quick Add menu, a section-aware floating add button on mobile, Notes quick capture that detects URLs, card OCR scanning, the document scanner, image-to-PDF, and "Save and add another".
- **Real domain modelling:** credit-card bill cycles and statements, PF with separate employee and employer contributions, a salary flow that credits the account and the PF together, recharge validity, debts with partial payments, and vehicle renewals including a check that the driving licence covers the vehicle class.
- **Offline and resilience states:** sync status with six states, conflict resolution in notes, queued share revokes, and session-ended handling.

### Highest-impact opportunities
| # | Recommendation | Priority |
|---|---|---|
| 1 | Make every money figure agree: honour exclusions everywhere, label `net` correctly, and show what is excluded (MONEY-1, MONEY-2, UPD-1) | P0 |
| 2 | Turn the dashboard status line into an "Attention" list of renewals, reminders and bills with deep links (DASH-1) | P1 |
| 3 | Unify the eye toggles into one privacy model with consistent icons (SHELL-3) | P1 |
| 4 | Make Documents "Most urgent" sort truly global and add a "Needs attention" group (DOC-1) | P1 |
| 5 | Wire credit-card autopay end to end, or remove its UI (CC-1) | P1 |
| 6 | Stop share re-access and file retries from using up views on view-limited links (VIEW-1) | P1 |
| 7 | Add a net-worth trend and per-account sparklines from the existing `balanceHistory` and `transactions` (DATA-1, DATA-2) | P1 |
| 8 | Show the passwords security score and a URL-addressable "Needs attention" filter (PW-1) | P1 |
| 9 | Restore a visible "Add" on every mobile screen and fix the skeletons that cause layout jumps (SHELL-5, SHELL-7) | P1 |
| 10 | Rework the IA: move Bills & Dates to the top level, put Shared in navigation, show Money Owed once, rename Settings > Reminders (IA-1 to IA-4) | P1/P2 |

---

## 2. Application Overview

### 2.1 Screens and routes (all verified in `app/`)

| Route | Screen | Main component | Notes |
|---|---|---|---|
| `/` | Home (dashboard) | `components/dashboard/dashboard-view.tsx` | Greeting, status line, money KPIs, salary card, card bill carousel, pinned modules, module grid, quick actions |
| `/documents` | Documents | `components/documents/documents-view.tsx` | Category rail, search, sort, tags, sets, pinned docs, vehicle papers, scanner, image to PDF, multi-select, share |
| `/vehicle` | Vehicles (garage) | `components/vehicles/vehicle-garage.tsx` | Vehicle carousel, licence button, documents, needs attention, details accordions |
| `/shared` | Shared links | `components/shared/shared-view.tsx` | Active and history tabs, detail sheet with activity, revoke. **Not in navigation** |
| `/money` | Money | `components/money/money-overview-view.tsx` | Hero, tiles, reorderable categories, transaction history, controls, CIBIL |
| `/money/update` | Quick update | `components/money/quick-update-view.tsx` | Fast balance entry, spent/paid modes, move money |
| `/investments-wallets` | (redirect) | `app/(app)/investments-wallets/page.tsx` | Old URL; redirects to `/money` |
| `/bank-accounts` | Bank accounts | `components/bank-accounts/bank-accounts-view.tsx` | Card carousel with flip, inline detail panel |
| `/debit-cards` | Debit cards | `components/debit-cards/debit-cards-view.tsx` | Credit/Debit switch, carousel, detail |
| `/credit-cards` | Credit cards | `components/credit-cards/credit-cards-view.tsx` | Network chips, carousel, bills, usage |
| `/passwords` | Passwords | `components/passwords/passwords-view.tsx` | Table-style list, groups, health, generator |
| `/emails-mobile` | Emails & Mobile | `components/contacts/contacts-view.tsx` | Contacts directory and linked passwords |
| `/notes` | Notes & links | `components/notes/notes-view.tsx` | Quick capture, views, filters, cards, autosaving editor |
| `/notes/dates` | Bills & Dates | `components/important-dates/important-dates-view.tsx` | Salary, card bills, reminders by status, expiring items, money owed |
| `/settings`, `/settings/[section]` | Settings | `components/settings/settings-detail.tsx` | Profile, Security, Reminders, Appearance, Data & Offline, About (old paths `vault` and `offline` redirect) |
| `/login` | Sign in or first-time setup | `components/auth/login-form.tsx`, `setup-password-form.tsx` | One master-password field; temporary-password setup |
| `/login/continue` | Remote recovery | `components/recovery/remote-recovery-flow.tsx` | Returns 404 unless the gate cookie is set (`app/(auth)/login/continue/page.tsx:33`) |
| `/s/[token]` | Public share viewer | `app/s/[token]/_components/share-viewer.tsx` | Password gate, status panels, decrypted documents |
| `/s/zz-*` | Development harnesses | `app/s/zz-*-harness` | Return `notFound()` outside development; not user-facing |
| (gate) | Lock, setup, recovery-key, unavailable | `components/lock/*` | Wraps all signed-in screens (`vault-gate.tsx:96-138`) |
| (errors) | Error, not found, global error | `app/(app)/error.tsx`, `not-found.tsx`, `app/global-error.tsx` | |

**Overlays, drawers and sheets:**
- **Forms:** `FormOverlay` is a Dialog on desktop and a vaul Drawer on mobile.
- **Detail views:** `DetailOverlay` is a right-hand Sheet on desktop and a Drawer on mobile.
- **Other overlays:**
  - Quick Add (dropdown on desktop, tile drawer on mobile)
  - Command search
  - Mobile nav sheet
  - Pin picker
  - Password generator
  - Card scanner
  - Document scanner (capture, adjust, review)
  - Image-to-PDF sheet
  - Share-document sheet (create, result, active links)
  - Share detail sheet
  - Revoke dialog
  - File viewer
  - Salary received sheet
  - Bill form
  - Debt and payment forms
  - Move money
  - PF contribution and adjust forms
  - Backup export and restore
  - Change master password
  - Regenerate recovery key
  - Remote recovery dialog
  - Delete account
  - Erase data
  - Confirm-delete dialogs

### 2.2 Navigation structure (`lib/nav.ts:31-61`)
- **Desktop (`lg` and up):** a collapsible sidebar (`components/layout/app-sidebar.tsx`), 256px wide or 64px collapsed, toggled with Ctrl/Cmd+B. Groups and items:
  - **Start:** Home.
  - **Documents & notes:** Documents, Bills & Dates, Vehicles, Notes.
  - **Money & cards:** Money, Bank Accounts, Debit Cards, Credit Cards.
  - **Sign-in & contacts:** Passwords, Emails & Mobile.
  - **Footer:** Settings.
  - Each item carries a count badge.
- **Tablet (`md` to `lg`):** a hamburger opens the same nav in a sheet.
- **Mobile:** a bottom tab bar with Home, Documents, Money, Passwords and More, which opens the full nav sheet. A floating 56px Add button sits above it (`components/layout/bottom-tab-bar.tsx:11-16,54-66`). The Add button is section-aware: on a module screen it opens that module's `?new=1`; elsewhere it opens Quick Add.
- **Top bar:**
  - Page title (h1).
  - Search pill or icon. Ctrl/Cmd+K opens command search over documents, vehicles, bank accounts, debit cards, credit cards, credentials, contacts and notes; reminders are matched by title only.
  - Sync status.
  - Add button (`md` and up).
  - Privacy toggle.
  - Account menu: Settings, theme, Lock, Sign out.

### 2.3 Main user journeys
1. **First run:**
   1. `/login` with the temporary password.
   2. Set an account password.
   3. Vault gate: set the master password.
   4. A forced recovery-key step: copy or download, then confirm one group.
   5. Empty Home with "Add item".
2. **Daily unlock:** the lock screen tries biometrics automatically, then falls back to the password. A handoff (`lib/auth/password-handoff`) avoids asking twice.
3. **Find and copy a secret:** Ctrl/Cmd+K, search, open, reveal, copy. Or go to the module screen, then copy from the row (passwords) or flip the card.
4. **Pay a card bill:** Home bill carousel → "Mark paid" (undo). Or Credit card → Overview → Mark paid.
5. **Salary day:** Home or Bills & Dates salary card → "Mark as Received" → confirm PF → the account and PF are credited through `lib/finance`.
6. **Update balances:** /money → Quick update → type each amount (spent/paid modes), or edit inline on a row.
7. **Renew a document:** Documents → expiry badge → detail → "Update".
8. **Share a document:** Document → Share → Create link → Copy. The recipient opens `/s/[token]#key`, enters a password if one was set, and views or downloads.
9. **Back up:** Home quick action or Settings > Data & Offline → Export (backup password).
10. **Recover:**
    - Lock screen → "Forgot master password?" → recovery key.
    - Or the hidden remote-recovery path via `/login/continue`.

### 2.4 Data model relevant to UX (`lib/types.ts`)
- **Linkable collections and relations:** `LINKABLE_COLLECTIONS` and `lib/relations.ts` let items link to each other ("Related items" on every detail view).
- **Balances:** each account carries `BalanceTracking` with `balanceHistory: {from, to, at}[]`.
- **Ledger:** `Transaction` has `kind` (balance, salary, pf-contribution, pf-adjustment, lend, borrow, repay, transfer) and `source` (sms, manual, edit).
- **Reminders:** a `Reminder` has `repeat` monthly or yearly only, an optional `bill.amount`, an optional `salary` config, and recharge validity.
- **Debts:** `Debt` has a direction (`i-owe` or `owed-to-me`) and `settledAt`.
- **Preferences:** `pinnedModules`, `moneyOrder`, `moneyExcluded`, `maskByDefault` and card reminder settings.
- **Currency:** INR only (`formatInr`, `lib/format.ts:65-67`).

### 2.5 Architecture observations that matter for UX
- **The data is client-side.** All derived views (summaries, expiry, health) are computed in the browser from decrypted state. **Nearly every data-presentation recommendation here needs no backend work.** The exceptions are flagged explicitly.
- **Offline is file-aware:** files are cached as ciphertext after first open, and Settings > Data & Offline has a bulk "Download N MB for offline use" (`components/offline/offline-files-row.tsx`). There is **no per-item offline indicator** in Documents or Vehicles.
- **Share links are server-mediated:** `lib/sharing/server/access.ts`. Views, limits and activity are counted on the server, so any change to view counting is a server change.
- **The project docs are stale.** Files under `docs/` contradict the code:
  - `docs/design/CURRENT_DESIGN_SYSTEM.md` mentions the "Geist Sans" font, a "hero gradient" and `src/design-system`, none of which exist now.
  - `docs/product/FEATURE_OPPORTUNITIES.md` says `getExpiringItems` is unused and that biometrics don't exist; both are now false.
  - Treat `docs/` as historical; this file supersedes those audits (see DOCS-1).

### 2.6 Audit limitations
- **Code-based only.** I could not sign in (no credentials) and did not run the app against production. Rendering, spacing, colour contrast and animation at 375, 768 and 1280px in light and dark mode were **inferred from Tailwind classes, not seen**.
- **Not verified at runtime:**
  - The Android shell: biometrics, widgets, SMS sync, native notifications, the back button, OTA install.
  - Actual notification delivery.
  - Camera and OCR quality.
  - PDF rendering.
  - Carousel swipe-versus-scroll on touch devices.
  - Real-world contrast ratios.
  - Offline behaviour in a real browser.
- **Assumed from data shape:** behaviour with real data volumes, for example 30+ passwords or 10 accounts in a carousel.
- **Not verified:**
  - Whether legacy or imported data sets credit-card `autopay` (no current UI sets it).
  - The contents of `components/widgets/widget-settings.tsx` beyond its loading behaviour.
  - Server-side share rate limiting beyond what `lib/sharing/server/access.ts` shows.
- **Counts as stated in source:** the "54 of 171 brand logos fall back to initials" figure comes from `docs/romos/FINAL_REPORT.md`; I did not re-count it.

---

## 3. Screen-by-Screen Audit

### 3.1 App shell, navigation and global chrome

**Purpose.** A persistent frame that provides:
- Navigation
- Global search and add
- Sync and privacy status
- The lock gate

**Existing functionality.** See §2.2. The shell also includes:
- A skip link (`app/(app)/layout.tsx:30-35`).
- Route focus management (`components/layout/route-focus.tsx`).
- A 200ms `motion-safe` route fade (`app/(app)/template.tsx`).
- Toasts offset above the tab bar (`app/globals.css:385-390`).

**Observed issues**
1. **`/shared` is orphaned:**
   - It is not in `navGroups` and not in the command search "Go to" list.
   - It can't be pinned, because `orderedModules` is built from `moduleNavItems`, even though `lib/pinned-modules.ts:16` lists it.
   - The top-bar title falls back to "Vault" on that screen (`components/layout/page-title.tsx:12`).
   - The only entry point is an icon in the Documents toolbar (`components/documents/document-toolbar.tsx:141`).
2. **Three eye toggles with opposite semantics:**
   - `PrivacyToggle` (top bar) shows **EyeOff when masked**. It has `aria-pressed={masked}`, a static label "Mask sensitive values", and a title "Privacy on/off" (`components/layout/privacy-toggle.tsx:17-27`).
   - `AmountsToggle` (Home header, Bill alerts, Money hero, Quick update) shows **EyeOff when amounts are shown**. It has `aria-pressed={show}` (`components/money/amounts-toggle.tsx:10-33`).
   - Home can show two or three eye buttons at once, with conflicting meanings.
3. **The mobile "Add" button is hidden on module screens.** Header Add buttons are `max-md:hidden` on Documents (`document-toolbar.tsx:78`), Notes (`notes-view.tsx:213`), Bills & Dates (`important-dates-view.tsx:181`), Vehicles (`vehicle-garage.tsx:146`), Passwords, Bank, Debit, Credit and Contacts.
   - Mobile relies entirely on the floating Add button, which is unlabelled (aria-label only).
   - The FAB is reliable, but users scanning the header for an action find none, and the FAB's meaning changes per screen without saying so.
4. **More tab state:** the "More" tab has no `aria-expanded` or `aria-current` state (`bottom-tab-bar.tsx:77-78`).
5. **Touch targets below 44px on touch layouts:**
   - Mobile sheet nav links are 36px (`components/layout/sidebar-nav.tsx:31`).
   - The sync pill is 40px (`sync-status.tsx:141`).
   - MaskedValue and CopyField buttons are 40px (`components/common/masked-value.tsx:87,99`; `copy-field.tsx:37,48`).
6. **Sync detail is hover-only:** the "Last synced", failure reason and pending count live only in a tooltip (`sync-status.tsx:101-104`). Touch users can't see them.
7. **Conflicts and undecryptable items surface only as transient toasts** (`components/layout/vault-sync-indicator.tsx:33-51`). There is no persistent place to review them.
8. **Tints don't distinguish modules:**
   - Money and Bank Accounts share `text-cat-bank`.
   - Debit Cards and Credit Cards share `text-cat-card` (`lib/nav.ts:45-50`).
   - Every Settings section uses `text-primary` (`components/settings/settings-sections.ts:7-12`).
9. **Redundant title on Home:** the h1 "Home" in the top bar repeats on a page whose real heading is the greeting.
10. **Global error typography:** `app/global-error.tsx` loads **Geist** (`:4,11`) instead of Manrope. It also hard-codes `class="dark"` on `<html>` (`:49`) and fixes it in an effect, so light-theme users see a dark flash on fatal errors.
11. **Theme-colour hex duplicated:** `#f6f7f8`/`#0d0e11` appear in `app/layout.tsx:36-37` and `components/layout/theme-color-sync.tsx:7`, approximating the OKLCH token.

**Recommendations**

**SHELL-1 · Put Shared links in navigation** — P1 · Low · Usability · Observed
- **Change:**
  - Add `{ label: "Shared links", href: "/shared", icon: Link2, tint: "text-cat-document" }` to the "Documents & notes" group in `lib/nav.ts`, directly under Documents.
  - Include it in the command search "Go to" list.
  - Make it pinnable. It is already in the pinned-modules ORDER; build `orderedModules` from a list that includes it.
  - The page title then resolves to "Shared links" automatically through `getNavItem`.
- **Why:** shared links are a security surface (who can see what, until when). Burying them behind an unlabelled icon in one toolbar means users forget active links.
- **Benefit:** one tap to audit exposure; the sidebar count badge shows the number of live links (already computed in `lib/selectors.ts:71`).
- **Note:** RomOS requirement §2 says "Remove Share Document from the sidebar". That referred to the *create-share* entry point. A *management* list is a different thing. If the owner wants to keep the sidebar lean, add it to the More sheet and command search at minimum.
- **Deps:** none.

**SHELL-2 · Give the mobile FAB a visible meaning** — P2 · Low · Usability · Observed
- **Change:**
  - On module screens, render the FAB as an extended pill with a label ("Add document", taken from `sectionAddItem().label`) when the page is scrolled to the top.
  - Collapse it to the round icon on scroll (`lib/use-auto-hide.ts` already exists).
  - Keep the icon-only FAB on Home, where it opens Quick Add.
- **Why:** the same button does different things on different screens; a label removes the guesswork.
- **Deps:** none.

**SHELL-3 · One privacy model, one icon language** — P1 · Medium · Usability · Observed
- **Change:**
  - Use a single convention everywhere: **the icon shows the current state** (Eye = values visible, EyeOff = hidden). The aria-label states the action ("Hide amounts" or "Show amounts"), and `aria-pressed` reflects "hidden".
  - Change `PrivacyToggle`:
    - Make the label dynamic ("Hide sensitive values" or "Show sensitive values").
    - Delete the contradictory `title`.
  - Show only **one** eye button per screen:
    - Drop the `AmountsToggle` from `BillAlerts` on Home (`bill-alerts.tsx:60`), because the header already has one.
    - On Home, consider removing the header `AmountsToggle` too and relying on the top-bar toggle, since they control the same session state (`components/money/use-show-amounts.ts:10-13`).
  - Update the Settings > Security "Privacy mode" description (`components/settings/vault-preferences.tsx:246`) so it mentions amounts.
- **Why:** in a security product, a control whose icon means opposite things in two places can lead users to believe values are hidden when they're not.
- **Deps:** none.

**SHELL-4 · Make sync status tappable on touch** — P2 · Low · Usability · Observed
- **Change:**
  - On mobile, tapping the sync icon opens a small popover or drawer containing the existing tooltip content: state, "Last synced X ago", pending count, and a Retry button.
  - Keep "tap to retry" as the primary button inside it.
  - Raise the hit area to 44px.
- **Deps:** `components/layout/sync-status.tsx` is in the shell, not in the offline owner's folders. Coordinate if `lib/sync` signatures are needed.

**SHELL-5 · Visible Add on every screen** — P1 · Low · Usability · Observed
- **Change (pick one pattern and apply it everywhere):**
  - (a) Keep header Add buttons hidden on mobile and implement SHELL-2 so the FAB is labelled. Or:
  - (b) Show a compact icon-plus-label header button on mobile too and hide the FAB on module screens.
  - Recommendation: (a), because thumb reach matters at 375px.
- **Also:** the empty states already include Add; keep them.
- **Deps:** none.

**SHELL-6 · A persistent "Needs review" inbox for sync problems** — P2 · Medium · Feature enhancement · Opportunity
- **Change:**
  - When `vault-sync-indicator` raises a conflict or an undecryptable item, also record it in a small list.
  - Surface the list as a badge on the sync pill and a "Review" row in Settings > Data & Offline > Sync.
  - Each entry offers Open item and Dismiss.
- **Deps:** offline owner, if state has to live in `lib/sync`. Otherwise a local store in the indicator is enough.

**SHELL-7 · Skeletons must match their screens** — P1 · Low · Visual polish · Observed
- **Mismatches and fixes:**

| Skeleton | Problem | Fix |
|---|---|---|
| Home (`app/(app)/(dashboard)/loading.tsx:6-37`) | Shows an `h-56 rounded-3xl` hero that doesn't exist, a bills row that is always present, a 12-tile grid with the wrong columns, no KPI tiles, and no `lg` two-column layout | Mirror the real layout: header lines, a 3-tile KPI block (right column on `lg`), salary or bill card placeholders, and the module grid at 4/6/5/6 columns |
| Documents (`documents/loading.tsx:30-40`) | A card grid | Rows |
| Debit cards | Missing the `CardKindSwitch` placeholder | Add it |
| Emails & Mobile (`emails-mobile/loading.tsx:36`) | Shows an Add button on mobile that the real page hides | Remove it on mobile |
| Shared (`shared/loading.tsx`) | Raw pulse divs | Use `<Skeleton>` |
| Vehicle | Shows Needs attention before Documents | Match the order chosen in VEH-1 |

- **Why:** layout shift on every navigation makes the app feel slower than it is and breaks the "calm" principle.
- **Deps:** none.

**SHELL-8 · Distinct tints per module** — P3 · Low · Visual polish · Observed
- **Change:**
  - Give Money its own tint, e.g. add `--cat-money`, or reuse the unused `--cat-insurance` hue family.
  - Give Credit Cards and Debit Cards distinct tints.
  - In Settings, use tints (or neutral icons) consistently; don't use `text-primary` for all sections.
- **Deps:** `app/globals.css` tokens (light and dark, AA check).

**SHELL-9 · Global error polish** — P3 · Low · Visual polish · Observed
- **Change:**
  - Load Manrope in `app/global-error.tsx`.
  - Read the theme before paint: an inline `prefers-color-scheme` media query on `<html>` CSS, rather than a hard-coded `dark`.
  - Derive `theme-color` from one constant shared by `app/layout.tsx` and `theme-color-sync.tsx`.
- **Deps:** none.

**SHELL-10 · Touch-target sweep** — P1 · Low · Accessibility · Observed
- **Change:** raise to at least 44px on mobile (keep the compact sizes from `md`):
  - Sidebar and sheet nav links: `min-h-11 lg:min-h-8`.
  - MaskedValue and CopyField buttons: `size-11 md:size-8`.
  - Sync pill.
  - The screen-specific items listed in §9.2.
- **Deps:** none.

---

### 3.2 Lock gate, master-password setup and recovery key (`components/lock/*`)

**Purpose.** Protects all signed-in screens. Handles master-password setup, unlock, recovery-key unlock and the "vault unavailable" state.

**Existing functionality.**
- **States:** loading, needs-setup, locked (password or recovery mode), recovery-key step, unavailable (`vault-gate.tsx:96-138`).
- **Setup:** creates the master password, then forces a recovery-key step: numbered groups, copy or download, and confirmation of one random group (`recovery-key-step.tsx:84-91,156-174`).
- **Lock screen:**
  - Tries biometrics automatically once.
  - Shows a backoff countdown.
  - Offers a hint about unlocking offline.
  - Has a "Forgot master password?" link to recovery-key unlock (`lock-screen.tsx:177-178`).
- **Login handoff:** `lib/auth/password-handoff` avoids a second prompt right after login.

**Observed issues**
1. **The brand appears twice:** in the shell header and again as a 48px mark inside the card (`lock-shell.tsx:8-11`, `lock-screen.tsx:112`).
2. **The countdown isn't announced:** it re-renders every 250ms and isn't announced to screen readers (`use-retry-countdown.ts:16`).
3. **"Print it" with no Print button:** the recovery-key help text says "Print it", but only Copy and Download exist (`recovery-key-step.tsx:156-174`).
4. **Password managers blocked:** the master-password input has `autoComplete="off"` (`lock-screen.tsx:144`). This is deliberate, and acceptable for zero-knowledge, but it should come with clear copy.

**Recommendations**

**LOCK-1 · Recovery key: add Print, and say where to keep it** — P2 · Low · Feature enhancement · Observed
- **Change:**
  - Add a "Print" button that opens a print-only view: key groups in large Geist Mono, date, "Vault recovery key", and no other data. A `@media print` block or a small print route.
  - Add a one-line hint: "Keep it offline, away from this device."
- **Why:** this key is the only path back if the master password is lost.
- **Deps:** none. Make sure the print view never leaves the client.

**LOCK-2 · Calmer lock card** — P3 · Low · Visual polish · Observed
- **Change:**
  - Remove the inner 48px brand mark.
  - Show the owner's first name ("Welcome back, Asha") if it is available without decrypting. If the profile is encrypted, keep it generic.
  - Announce the backoff with an `aria-live="polite"` sentence that updates once per second, not four times.
- **Deps:** none.

**LOCK-3 · Recovery-key health reminder** — P2 · Low · Feature enhancement · Opportunity
- **Change:** if no recovery key exists (Settings shows a "No recovery key" badge, `master-password-section.tsx`), add a dismissible item to the Home attention list (DASH-1): "Create a recovery key, or you could lose access."
- **Deps:** DASH-1.

---

### 3.3 Login (`/login`) and remote recovery (`/login/continue`)

**Purpose.** Supabase owner sign-in with first-time setup from a temporary password.

**Existing functionality.**
- **Fields:** a single "Master password" field with the hint "First time? Use your temporary password." (`components/auth/login-form.tsx:90`).
- **Messages:** query-param notices (signed out, password changed, session ended, signed out everywhere) and error mapping (`lib/auth/messages.ts`).
- **Setup form:** a strength meter and a rule that the new password must differ from the temporary one (`setup-password-form.tsx:207-252`).
- **Remote recovery:**
  - Gated by `matchesGate` against the saved birthdate, which sets a ticket cookie (`app/(auth)/actions.ts:68-89`). The page returns 404 otherwise.
  - Flow: Choose → Answers or Recovery key → New password.

**Observed issues**
1. **No visible "Can't sign in?" path on `/login`.** The lock screen has "Forgot master password?", but if the user is signed out *and* has forgotten the password, the login page offers nothing. The remote-recovery how-to appears only in Settings > Security > Remote recovery (`remote-recovery-section.tsx:249-256`), which they can't reach while signed out.
2. **The "Master password" label is ambiguous:** the same label is used for the account sign-in and for vault unlock, which is confusing during first-time setup.

**Recommendations**

**AUTH-1 · A neutral "Trouble signing in?" disclosure** — P1 · Low · Usability · Observed
- **Change:**
  - Below the submit button, add a link that expands static help:
    - "Lost your master password? Use your recovery key or recovery questions: follow the recovery steps you set up in Settings."
    - Reveal nothing about the gate mechanism.
  - Keep `/login/continue` gated exactly as it is.
- **Why:** a single-owner encrypted vault turns a forgotten password into total data loss. The owner needs at least a reminder that recovery exists.
- **Security note:** this must not reveal the gate or weaken it. It is copy only.
- **Deps:** owner decision on the wording.

**AUTH-2 · Clarify setup steps** — P3 · Low · Usability · Opportunity
- **Change:** on the setup form, add a 3-step indicator: "1 Account password · 2 Master password · 3 Recovery key".
  - If the account password and master password are the same secret in this implementation, say so explicitly: "This password signs you in and unlocks your vault."
- **Deps:** confirm whether account and master are the same secret (`app/(auth)/_lib/owner-login.ts`); I could not confirm this without running the flow.

---

### 3.4 Home / Dashboard (`/`)

**Purpose.** A calm "what needs me today" summary plus the entry points to every module.

**Existing functionality** (`components/dashboard/dashboard-view.tsx`)
- **Header:**
  - Date (`en-IN`) and greeting with first name.
  - A **status line** built from three counts: urgent card bills, reminders in the next 7 days, items to renew (`:36-45`).
  - `AmountsToggle`.
- **MoneyKpis:**
  - Total Money (full width), Credit Card Liabilities, Money You Owe.
  - The last two turn red when above 0 (`money-kpis.tsx:30-45`).
- **SalaryCard:** appears when salary is "in view": amount, expected date, account, "Mark as Received", "Skip this month".
- **BillAlerts:** a horizontal snap carousel of open card bills sorted by urgency, each with a Mark paid or Add bill icon button. Plus a ReminderPrompt asking for notification permission.
- **PinnedModules (up to 3)** and **ModuleGrid "Your vault"** with counts.
- **QuickActions:** Backup, Change master password, Offline mode switch, Stay unlocked switch.
- **Empty vault:** "Nothing stored yet" with an Add item button and the module grid.

**Observed issues**
1. **The status line is a dead end.** It says "3 reminders this week and 2 items to renew", but those items appear nowhere on Home and the line isn't a link. `getExpiringItems` and `upcomingReminders` are computed (`:73,75`) and used only to build the sentence. The mobile `order-*` sequence skips 3 (`:91-104`), which suggests a removed section.
2. **"Liabilities" are always red.** Any card balance above 0 is shown in `text-destructive` (`money-kpis.tsx:41`), even when nothing is due for weeks. CLAUDE.md says "Strong colour means urgency".
3. **KPIs lack context.**
   - There is no "as of" date, even though `updatedOn` is available from `getMoneySummary`.
   - Receivables, net position and PF are not shown.
   - Excluded categories are not disclosed: "Total Money" silently omits whatever `moneyExcluded` lists (`lib/money.ts:152-153`).
4. **The KPI font is sans.** KPI values use `font-sans` (`money-kpis.tsx:15`), overriding the `font-mono tabular-nums` that `Amount` applies (`components/money/amount.tsx:11`). This goes against the "Geist Mono for numbers" principle, and the figures don't align with the rest of the app.
5. **Settings controls on Home.** QuickActions puts security toggles on Home. "Stay unlocked" (a security downgrade) sits one tap from the main screen, and its confirmation reuses the destructive-styled `ConfirmDeleteDialog` (`quick-actions.tsx:93-104`). That is a RomOS requirement (§1), so keep it, but give it the right presentation.
6. **Bill carousel discoverability.** On desktop the scrollbar is thin and there are no previous/next controls. The icon-only "Mark paid" relies on a `title` attribute (`bill-alerts.tsx:111-119`), which touch users never see.
7. **Dead code:**
   - The "No card bills to pay" branch can never render (`bill-alerts.tsx:64-68`), because the parent only renders BillAlerts when bills exist (`dashboard-view.tsx:99`).
   - `dashboardPanelClass` and `dashboardRowClass` appear to have no consumers.
8. **Mixed capitalisation:** "Total Money", "Credit Card Liabilities", "Money You Owe" and "Mark as Received" (Title Case) sit next to "Quick actions" and "Your vault" (sentence case).
9. **High-contrast pills.** Count pills (`bg-foreground text-background`, `dashboard-section.tsx:22`) are the darkest elements on the page and compete with urgency colours.
10. **Unused data:** `getRecentItems` (with "added / updated / opened" activity) feeds only command search. Home has no "recent" access. Removing it was a RomOS requirement, so this is noted, not a recommendation.

**Recommendations**

**DASH-1 · Replace the status sentence with an "Attention" list** — P1 · Medium · Data presentation · Observed
- **Change:**
  - Keep the one-line summary, but make each clause a link.
  - Directly under the header (mobile order 3, left column on desktop), render a compact list of at most 5 rows, merged and sorted by urgency:

| Source | Row content | Tap target |
|---|---|---|
| Overdue or soon card bills (`getOpenBills`) | Card + amount + "Due in 3 days" | the card with `?id=` |
| Reminders within 7 days (`upcomingReminders`) | Title + date + amount | `/notes/dates?id=` |
| Expiring items (`getExpiringItems`) | Document or vehicle + "Insurance expires in 12 days" | document or vehicle `?id=` |
| Security items (optional, from `lib/security-score.ts`) | "3 weak passwords" | `/passwords?filter=attention` (PW-1) |
| Backup age (DATA-6) | "Last backup 47 days ago" | opens Backup |

  - Each row uses an icon tint per item type and colour only for urgency (overdue = destructive, at most 7 days = warning).
  - Add a "See all" link to Bills & Dates.
  - When nothing qualifies, show "All caught up" with a check icon. This replaces the dead "No card bills" branch.
  - Move the card-bill carousel *into* this list, or keep the carousel only when more than 3 bills exist. One urgency surface is calmer than two.
- **Why:** this matches the core value, "find anything in seconds". Today Home tells you something needs attention and then makes you hunt for it.
- **RomOS conflict:** RomOS §1 said "Remove Coming Up section if unnecessary". This list replaces Coming Up with a strictly urgency-filtered version (nothing shows when nothing is due), which keeps Home minimal. Confirm with the owner.
- **Deps:** none. All the selectors exist.

**DASH-2 · Honest KPI tiles** — P1 · Low · Data presentation · Observed
- **Change:**
  - Credit Card Liabilities: use neutral text unless a bill is overdue or due within 7 days (reuse `billUrgency`). Add a sub-line: "Next due 5 Jan" or "No bill due".
  - Money You Owe: neutral, with a sub-line "2 people · next due 12 Jan" (from `getDebts`).
  - Total Money:
    - Add a sub-line "Updated 2 days ago". When categories are excluded, add "· Investments not counted".
    - When there are receivables, add "+ ₹X owed to you" in muted text.
  - Remove `font-sans` from `valueClass` so numbers use Geist Mono tabular figures.
- **Why:** red should mean "act now". Without "as of" information, a stale balance looks authoritative.
- **Deps:** none.

**DASH-3 · Net worth trend on the Total Money tile** — P2 · Medium · Data presentation · Opportunity
- See DATA-1. Put a 90-day sparkline (no axes, about 32px tall) inside the Total Money tile, with the delta "+₹12,400 this month" in success or muted text (not red for decreases; it's information, not an alert).
- **Deps:** DATA-1 derivation.

**DASH-4 · Quick actions as status, not switches** — P2 · Low · Usability · Observed
- **Change:**
  - Turn QuickActions into a "Vault health" card with four status rows:
    - "Backup · last 12 Nov" with a **Back up now** button.
    - "Offline · On"
    - "Stay unlocked · Off"
    - "Master password · changed 2 Mar"
  - Each row links to its setting, or toggles in place for Offline.
  - For Stay unlocked, use a neutral confirm dialog variant: add a `tone="default"` prop to `ConfirmDeleteDialog`, or use `AlertDialog` directly with a non-destructive button.
- **Why:** it meets RomOS §1 (quick actions present) while showing *state*, which is what users need at a glance.
- **Deps:** backup timestamp (already shown in Data settings as "last backup time").

**DASH-5 · Bill carousel affordances** — P2 · Low · Usability · Observed
- **Change:**
  - Add desktop previous/next buttons (reuse the `SelectableStrip` arrows).
  - Replace the icon-only "Mark paid" with a labelled small button ("Mark paid").
  - Show "1 of 4" on mobile.
- **Deps:** none.

**DASH-6 · Copy and visual consistency** — P3 · Low · Visual polish · Observed
- **Change:**
  - Sentence case everywhere: "Total money", "Card dues", "Money you owe", "Mark as received".
  - Soften the count pills to `bg-muted text-muted-foreground`.
  - Remove the dead branch and the unused exports.
  - Replace `text-[13px]` with `text-sm`/`text-xs` (`dashboard-section.tsx:39`, `module-grid.tsx:13`).
- **Deps:** none.

**DASH-7 · First-run checklist instead of an empty grid** — P2 · Medium · Feature enhancement · Opportunity
- **Change:** when `totalItems === 0`, or fewer than 5 items, show a "Set up your vault" checklist on Home:
  - Add your ID documents
  - Add your bank accounts
  - Set up salary
  - Save your important passwords
  - Make your first backup
  - Each item has a progress tick computed from counts.
  - The checklist is dismissible, and the dismissal is stored in preferences.
- **Why:** an empty vault with a 12-icon grid doesn't tell the user where to start. The checklist also covers the backup habit.
- **Deps:** a preference flag. Adding it to `Preferences` touches the shared contract (foundation-architect).

---

### 3.5 Documents (`/documents`)

**Purpose.** The core of the vault: identity documents, certificates, insurance and health papers, with files, expiry, sets, tags, sharing and scanning.

**Existing functionality**
- **Layout:**
  - Toolbar (`document-toolbar.tsx`) with:
    - Search, on its own row. Supports `#tag`, and matches title, holder, issuer, type, set, tags, values and custom fields (`lib/document-types.ts:494-519`).
    - Sort: Most urgent (default), Recently updated, Name, Expiry.
    - Tag select, Scan, Image to PDF, Shared links, Select.
  - Category pills on mobile. On `lg`, a rail with Library / Needs attention / Document types and counts (`document-categories.tsx`).
  - "Recently opened" carousel (2-6 items).
  - Sets collapse into a "Layers" row.
  - A "Vehicle papers" section below the list.
- **Row** (`document-row.tsx`):
  - Tapping the title expands an inline panel: facts grid, masked number, file chips, linked docs, and Share / Full preview / Edit.
  - A separate Maximize icon opens the detail sheet.
  - Expiry badge.
  - Up to 4 "missing info" chips.
- **Detail sheet:**
  - Expiry banner with Update.
  - Missing-info banner.
  - File preview.
  - Add file / Scan pages / Image to PDF.
  - Generated PDFs.
  - Masked number and tags.
  - Accordions: Details, Dates and issuer, Additional, Sharing.
  - Related items.
  - Pin and Favourite in the header.
  - Footer: Edit, Share, and an overflow menu with Download and Delete.
- **Form:**
  - Dropzone (Scan / Gallery / Browse, 25 MB).
  - Type, Name, Number (required for Aadhaar, PAN, Passport, DL, Voter ID), Expiry and reminder window, Set, Linked documents.
  - "More details": holder, type-specific fields, issuer, issued on, tags, custom fields.
  - "Save and add another".
- **Scanner:** capture, adjust corners, review (filter, reorder, delete). Save to a new or existing doc, as PDF or JPG.
- **Image to PDF:** pick a doc, choose images, reorder with up/down, name it, create, then share.
- **Selection mode:** bulk delete and bulk share.

**Observed issues**
1. **"Most urgent" isn't global.** The unfiltered list is regrouped by category (Pinned → Identity → Education → Health and insurance → Other; `document-list.tsx:78-103`). An expired insurance policy therefore sits below a valid Aadhaar card. The default sort promises something the layout breaks.
2. **Two different "open" gestures on each row:** title → inline expand, Maximize → sheet. File chips in the expanded panel also open the sheet. The chevron is hidden on mobile (`document-row.tsx:147`), so nothing signals that the row expands.
3. **Expiry text hidden on mobile.** The expiry label is `max-sm:sr-only` (`document-row.tsx:116`), so mobile users see only a clock icon, not "Expires in 5 days".
4. **The 375px toolbar is cramped.** Row 2 holds up to six controls, four of them icon-only below `sm` (`document-toolbar.tsx:132-157`). "Shared links" is a *navigation* link styled like the action buttons.
5. **Delete breaks the house rule.**
   - Single and bulk delete both show a confirm dialog *and* an Undo toast (`documents-view.tsx:343-360,596-631`).
   - They use a raw `toast.success({action})` rather than `toastWithUndo` (`:350`).
   - CLAUDE.md says to confirm only where Undo can't reverse the action.
   - The confirm *is* justified for the side effect "active share links will be revoked" (`:611-615`), because revoking can't be undone.
6. **Scanned documents land as "Other".** A scan saved as a "New document" creates `type: "custom"`, titled "Scan <date>" (`components/scanner/document-scanner.tsx:217-229`). There is no type picker, so the user has to edit the type afterwards.
7. **Vehicle papers are second-class:**
   - They link to the vehicle (`/vehicle?id=`), not to the paper.
   - They aren't counted in the Due soon or Expired filters.
   - They can't be shared, because `createShareLink` takes `VaultDocument[]`.
8. **"Remind me" only changes colour.** It adjusts the expiry *colouring window*. No notification is scheduled for documents; native notifications exist only for important dates (`lib/reminders/*`).
9. **No per-document offline badge.** Files are available offline only once opened or bulk-downloaded in Settings. Nothing on a document says "Available offline".
10. **Limited types.** There are 9 types plus Other (no birth certificate, ration card, property or rent agreement). These go through `customTypeLabel`, which loses type-specific fields and expiry logic.
11. **Odd empty search state.** When search matches only vehicle papers, the main list renders nothing and the header says "0 documents" (`documents-view.tsx:457`).
12. **Under 44px:** preview Download, Replace and Delete are 40px (`document-preview.tsx:132,159,170`).

**Recommendations**

**DOC-1 · A true "Needs attention" group and a global urgency sort** — P1 · Medium · Data presentation · Observed
- **Change:**
  - When sort is "Most urgent" and no filter is active, render a **"Needs attention"** group *first*: expired, due soon and missing-info documents, sorted by days, *including vehicle papers*. Then show the category groups.
  - When the user picks another sort (Name, Recently updated, Expiry), flatten the category grouping. Sorting within categories isn't what "sort" means to users.
  - Keep Pinned above everything. Its 5-item maximum (RomOS §2) keeps it short.
- **Why:** expiry is the highest-value signal in a document vault. Today it's buried by category.
- **Deps:** none. `getExpiringItems` already merges vehicles and documents.

**DOC-2 · One open gesture per row** — P1 · Medium · Usability · Observed
- **Change:**
  - Tapping a row (anywhere) opens the detail sheet, as on every other list (Passwords, Contacts, Shared).
  - Remove the inline expand, or keep it only on desktop as a hover-free "peek" through a chevron button with `aria-expanded`.
  - Move the most-used quick actions (Copy number, Share) into a row ⋯ menu.
- **Why:** consistency with the rest of the app, and fewer mis-taps at 375px.
- **Deps:** none.

**DOC-3 · Show expiry text on mobile rows** — P1 · Low · Data presentation · Observed
- **Change:** remove `max-sm:sr-only` from the badge label and use short forms ("5d left", "Expired") in Geist Mono with the tone colour.
- **Deps:** none.

**DOC-4 · Toolbar triage at 375px** — P2 · Low · Usability · Observed
- **Change:**
  - Row 1: search plus a "⋯ Tools" menu holding Scan, Image to PDF and Select.
  - Row 2: Sort and Tag as labelled selects.
  - Move "Shared links" out of the toolbar once SHELL-1 puts it in navigation. Alternatively, keep a text link "3 active share links" above the list when there are any.
  - On `md` and up, keep the current inline buttons with labels.
- **Deps:** SHELL-1.

**DOC-5 · Deletes: confirm only when links will be revoked** — P2 · Low · Usability · Observed
- **Change:**
  - If the document has no active share links, delete immediately with `toastWithUndo`.
  - If it has active links, keep the confirm (revoking is irreversible), and keep the Undo toast for the document itself.
  - Apply the same logic to bulk delete.
- **Deps:** none.

**DOC-6 · Type picker in the scanner save step** — P1 · Low · Usability · Observed
- **Change:**
  - In the review stage, when "Save to: New document" is chosen, show a compact type Select (default "Other") and a title field.
  - After saving, open the document form (not the read-only sheet) so number and expiry can be added immediately.
- **Deps:** none.

**DOC-7 · Real expiry reminders for documents and vehicles** — P1 · Medium · Feature enhancement · Observed
- **Change:**
  - Feed `getExpiringItems` into the existing native and local reminder planner (`lib/reminders/plan.ts`, `lib/reminders/native.ts`) so that "Remind me 30 days before" schedules a notification at the user's reminder hour.
  - On the web, show the item in the Home attention list (DASH-1) as the fallback.
- **Why:** the form promises a reminder the app never sends.
- **Deps:** reminder planner changes. Android notification permission already exists (ReminderPrompt). Check the platform's pending-notification limits.

**DOC-8 · "Available offline" indicator and "Keep offline" toggle** — P2 · Medium · Feature enhancement · Opportunity
- **Change:**
  - Show a small `CloudCheck` icon on rows and in the detail sheet when all of the document's files are cached.
  - In the detail ⋯ menu, add a "Keep available offline" action that downloads them now.
  - Pre-select ID types (Aadhaar, PAN, DL, RC, insurance) for a one-tap "Make IDs available offline" suggestion in Settings > Data & Offline.
- **Why:** a roadside check with no signal is exactly when the DL, RC and insurance are needed.
- **Deps:** offline owner (`lib/files/attachments.ts` cache lookup). This is read-only use of the cache, so it's a small API.

**DOC-9 · More built-in types** — P3 · Medium · Feature enhancement · Opportunity
- **Change:** add Birth certificate, Ration card, Property/sale deed, Rent agreement and Marriage certificate, each with a field spec in `lib/document-types.ts` and the right expiry behaviour (a rent agreement expires; the others don't).
- **Deps:** `DocumentTypeId` lives in `lib/types.ts`, a shared contract. Check backward compatibility of the sync and backup lists.

**DOC-10 · Search empty-state wording** — P3 · Low · Usability · Observed
- **Change:** when only vehicle papers match, show "No documents match · 2 vehicle papers match" with the papers listed, instead of a "0 documents" header.
- **Deps:** none.

---

### 3.6 Vehicles (`/vehicle`)

**Purpose.** A garage of vehicles with registration, insurance, PUC and service renewals, papers, and a licence check.

**Existing functionality**
- **Header:** "Your garage", a summary line, and a Licence button (••last4, with a warning icon).
- **Vehicle carousel:** illustration, plate, and the most urgent renewal.
- **For the active vehicle:**
  1. Documents (slots for RC, Insurance, PUC, Invoice, Service, plus linked VaultDocuments and the DL "From Documents").
  2. NeedsAttention.
  3. Linked items.
  4. Details accordions.
- **Form:** 12 visible fields plus 6 "More details" sections. Registration is auto-formatted and fills the RTO.
- **Licence check:** registration details show "Your driving licence covers LMV" (`vehicle-overview.tsx:73-82`). A nice cross-module insight.

**Observed issues**
1. **Renewals sit below documents.** NeedsAttention renders *after* a potentially long documents list (`vehicle-overview.tsx:42-45`).
2. **Renewal cards don't target the fix.** A NeedsAttention card opens the *whole* vehicle form (`needs-attention.tsx:43-50`), not the insurance or PUC field.
3. **Three overlapping stores for the same facts:** the `insurance` object, `VehicleDocument` kind "insurance", and possibly a VaultDocument of type insurance. Expiry windows also differ:
   - Documents use a per-document `reminderDays`.
   - Vehicles, the licence sheet and linked papers use a fixed 60 days (`vehicle-linked-papers.tsx:37`, `licence-sheet.tsx:18`).
   - The licence sheet's own `needsRenewal` excludes "upcoming" (`licence-sheet.tsx:21`).
   - Result: the same DL can read "Valid" on /vehicle and "Expires in 50 days" on /documents.
4. **Two document viewers:**
   - `DocumentPreviewSheet` (vehicle papers) has no Share.
   - Linked papers open a **read-only** `DocumentDetailSheet` with no edit (`vehicle-linked-papers.tsx:65-70`).
5. **"Just the essentials" isn't.** The form's description says that (`vehicle-form-overlay.tsx:24`), but it shows 12 fields up front.
6. **Add hidden on mobile:** "Add vehicle" is desktop-only (`vehicle-garage.tsx:146`); mobile uses the last carousel card or the FAB.
7. **Under 44px:** carousel previous/next are 40px (`vehicle-slider.tsx:90`); "Link from Documents" is 40px (`vehicle-documents.tsx:238`).

**Recommendations**

**VEH-1 · Renewals first** — P1 · Low · Data presentation · Observed
- **Change:**
  - Order: **Renewals strip** first (Insurance, PUC, Registration, Service as four compact status tiles, each with date and tone), then Documents, then Linked, then Details.
  - Tiles with a valid status stay neutral. Only due or expired tiles take colour.
  - RomOS §4 asks for "documents at the top for quick access". Satisfy both by keeping the renewal strip to one row of four compact tiles, so documents sit directly beneath it and stay above the fold.
- **Deps:** none.

**VEH-2 · Deep-link renewals to the right field** — P2 · Low · Usability · Observed
- **Change:** a NeedsAttention or renewal tile opens a *small* focused form ("Renew insurance": new valid-till date, optional policy number, attach the new paper). Saving it updates the vehicle renewal and adds the file to the insurance slot. This reuses `vehicle-document-form.tsx`, which already syncs dates.
- **Deps:** none.

**VEH-3 · One expiry engine** — P1 · Medium · Data presentation · Observed
- **Change:**
  - Route every expiry tone (vehicle renewals, licence sheet, linked papers, documents) through one function, `documentExpiryStatus`/`expiryTone`, honouring per-item `reminderDays` with a 60-day default.
  - Remove the special-case `needsRenewal` in `licence-sheet.tsx:21`.
- **Why:** the same document must never show two different statuses.
- **Deps:** `lib/vehicles.ts`, `lib/document-types.ts`, `lib/format.ts`. Add tests.

**VEH-4 · Make vehicle papers first-class** — P2 · High · Feature enhancement · Observed
- **Change:**
  - Short term:
    - Add "Share" to `DocumentPreviewSheet` by converting the paper to a transient `VaultDocument`-shaped bundle.
    - Or offer "Move to Documents" (convert a vehicle paper into a VaultDocument linked to the vehicle through relations).
  - Long term: store vehicle papers as VaultDocuments with a `vehicleId` relation, so Documents, sharing, offline and expiry all work the same.
- **Deps:** the sharing bundle contract (`lib/sharing/bundle.ts`), a data migration for the long-term option, and owner approval (CLAUDE.md protects data structures).

**VEH-5 · Honest form copy** — P3 · Low · Usability · Observed
- **Change:** move chassis, engine, owner and policy number under "More details". Keep type, make, model, registration, fuel, and the three validity dates.
- **Deps:** none.

---

### 3.7 Shared links (`/shared`)

**Purpose.** Manage outgoing share links: status, views and revoking.

**Existing functionality**
- **Stats line:** "N active links · N ending soon · N views".
- **Tabs:** Active / History, with keyboard support.
- **Search and sort.**
- **Row:** title, recipient, status badge, Copy.
- **Detail sheet:**
  - URL with copy and an expiry meter.
  - Documents, with an "Edited after sharing" flag.
  - Access accordion.
  - Activity timeline, collapsed by default.
  - Revoke (with a confirm).
- **Offline revoke:** revokes made while offline are queued.

**Observed issues**
1. **Not in navigation** (SHELL-1).
2. **"Choose documents" leaves the page.** It links to `/documents` (`shared-view.tsx:118-123`); a share can't be created here.
3. **Rows show no views, password, limit or expiry meter** (`share-row.tsx`).
4. **Activity is collapsed.** The timeline is the main reason to open a link, and it starts closed. "View documents: Allowed" is always true (`share-detail-sheet.tsx:195`), so that row is noise.
5. **No fix for stale links.** "Edited after sharing · recipient sees the earlier version" has no refresh or reshare action.
6. **Missing lifecycle actions:** extend expiry, duplicate as a new link, remove from history.
7. **Under 44px:** tabs (`shared-view.tsx:159`), Retry (`:130`) and Copy (`copy-link-button.tsx:20`) are all 40px.

**Recommendations**

**SHARE-1 · Richer rows** — P2 · Low · Data presentation · Observed
- **Change:** add a meta line to each row: views, a password icon, a download icon, and the time left ("3 views · password · download · ends in 5h"), using lucide icons. For view-limited links, show "2 of 5 views".
- **Deps:** none (the data is in `share-sync.ts`).

**SHARE-2 · Activity open by default, noise removed** — P2 · Low · Usability · Observed
- **Change:** set the Activity accordion's `defaultValue` to open and drop the always-true "View documents" row.
- **Deps:** none.

**SHARE-3 · Create from here** — P2 · Medium · Feature enhancement · Observed
- **Change:** turn "Choose documents" into a document picker overlay (reuse `link-items-picker.tsx`, filtered to documents) that then opens the existing share sheet.
- **Deps:** none.

**SHARE-4 · Lifecycle actions** — P2 · High · Feature enhancement · Opportunity
- **Change:** in the detail sheet, add:
  - **Reshare with latest version:** creates a new link with the same settings and offers to revoke the old one.
  - **Duplicate link.**
  - **Extend expiry:** requires a server update of `expires_at`.
- **Deps:** extend needs a server API (`app/api/shares/*`). Reshare and duplicate are client-side reuse of `createShareLink`.

---

### 3.8 Share creation sheet (`components/documents/share-document-sheet.tsx`, 673 lines)

**Existing.**
- **Steps:** What's included (per-file checkboxes), snapshot note, Expiry (1h, 24h, 7d, 30d, pick a date), Who is this for, Download switch, Extra protection (password 8+ characters, view limit), an Active links accordion, and a Result screen (Copy, Share, a 5-row summary, "Create another").
- **Fastest path:** 3 taps.

**Observed issues**
1. **Cramped expiry control.** The expiry toggle is a 5-column grid in `font-mono text-xs` (`:507-526`). "Pick date" in one fifth of 375px is cramped.
2. **Revoking from inside the sheet** closes the sheet, opens a confirm, then reopens the sheet: three overlay transitions with 200ms timeouts (`documents-view.tsx:590-593,633-646`).
3. **Hidden active links.** `activeLinks` lists only links containing **all** selected docs (`:274`), so single-doc links are invisible during multi-doc sharing.
4. **The password can't be shared after creation.** It is cleared on success (`:378`), so the user can't copy "link + password" together. There's no QR code either.

**Recommendations**

**SHARE-5 · Simplify the sheet into Create → Result** — P2 · Medium · Usability · Observed
- **Change:**
  - Replace the expiry grid with labelled chips that wrap ("1 hour", "1 day", "1 week", "30 days", "Custom…").
  - Replace the Active links accordion with a single row, "2 active links for this document → Manage", which opens `/shared` filtered to that document. That also removes the nested revoke round-trip.
  - On the Result screen:
    - If a password was set, offer **"Copy link"** and **"Copy password"** as two separate buttons, with the reminder "Send the password through a different app."
    - Add a **QR code of the link** (rendered locally) for in-person handover.
- **Deps:** the QR needs a small local encoder dependency; ask before adding it (CLAUDE.md global rules). A filtered `/shared` view needs a new query param; routes and deep links are protected, so get approval.
- **Security:** never put the password in the URL or the QR code. Keep the `#key` fragment client-side, as today.

---

### 3.9 Public share viewer (`/s/[token]`)

**Existing functionality**
- **Shell:** brand, "Encrypted link", a footer explaining in-browser decryption, `noindex` and `no-referrer`.
- **Phases:** loading, password gate, 9 problem panels, ready.
- **Ready state:**
  - Title, shared and expires dates, download badge, snapshot disclaimer.
  - A card per document with masked values, file preview and tabs, and details lists.

**Observed issues**
1. **Retries and reloads use up views (P1).**
   - On a file error, "Try again" calls the full `retry`, which re-runs `requestShareAccess` (`share-viewer.tsx:143-146`).
   - The server calls `registerView` on every non-download access (`lib/sharing/server/access.ts:118-122`).
   - So a reload or retry consumes a view against `max_views`. A recipient of a one-view link who hits a decryption hiccup is locked out.
2. **Unhelpful end-state panels:** expired and revoked panels don't say *when* the link ended or how to get a new one ("Ask the sender for a new link").
3. **No navigation for multi-document links:** no table of contents and no "Download all". The Download button is 40px (`shared-files.tsx:135`).
4. **Document expiry has no status tone.** It shows only as a date (`shared-document-card.tsx:46`), so a recipient (say, a bank officer) can't see at a glance that an ID has expired.
5. **Spinners ignore reduced motion:** `animate-spin` lacks `motion-safe:` (`share-password-form.tsx:57`, `shared-files.tsx:139`).

**Recommendations**

**VIEW-1 · Count a view once per session** — P1 · Medium · Feature enhancement · Observed
- **Change:**
  - On the server, register a view only once per (share, viewer session) within a short window, for example using a signed, short-lived "view grant" returned on first access and accepted on retries for about 10 minutes.
  - On the client, file retries should re-fetch the signed URL only, not re-run full access.
- **Why:** this prevents recipients being locked out and keeps the owner's view counts honest.
- **Deps:** a server change in `lib/sharing/server/access.ts` and an API contract change (needs approval). Run a security review: the grant must not outlive the link or bypass revocation.

**VIEW-2 · Recipient clarity** — P2 · Low · Usability · Observed
- **Change:**
  - Expired and revoked panels: "This link has ended. Ask the person who sent it for a new one."
  - Multi-document views: a sticky mini table of contents (document chips that scroll to each card).
  - Show an expiry tone on documents ("Expired", "Valid till…").
  - Raise buttons to 44px.
  - Use `motion-safe:animate-spin`.
- **Deps:** showing *when* the link ended needs the server to return the end time for problem states (check `access.ts`). If it can't, omit the date.

---

### 3.10 Money (`/money`)

**Purpose.** The full financial picture: assets, card dues, PF and investments, debts, history.

**Existing functionality** (`components/money/money-overview-view.tsx`)
- **Hero:**
  - Shows "Left after paying your dues" (net) when there are dues, or "Total money".
  - A `<dl>` of tiles: Credit cards state, Total money, Money you owe, Wallet balance, Salary, Investments, PF.
  - Footnotes: "Owed to you ₹X. Not counted", "N categories not counted", "Last updated".
  - Quick update and Add buttons.
- **SMS sync status:** Android only.
- **"Your money":** reorderable sections. Drag or up/down arrows, a live region, and "Restore default order".
  - Bank Accounts
  - Credit Cards, with a utilisation footer
  - Wallets (wallets and cash merged)
  - Debit Cards: collapsed, "Info only"
  - PF & Investments
  - Money Owed
- **Rows:** tap to edit the balance inline. ⋯ offers Edit or Delete for holdings, or "Open account/card" for banks and cards.
- **Transaction history:** Manual and SMS tabs, kind chips, pages of 30, a pending badge.
- **MoneyControls:** switches that exclude categories from the total.
- **CibilScoreCard.**

**Observed issues**
1. **The tiles contradict the hero (P0).**
   - The hero total honours `moneyExcluded` (`lib/money.ts:153`).
   - The Wallet and Investments tiles use `byCategory`, which **ignores** exclusions (`lib/money.ts:187`; `money-overview-view.tsx:178-203`).
   - With Investments excluded, the Investments tile still shows a value beside a total that leaves it out, and nothing explains why.
2. **"Total money" shown twice.** When there are no dues, the hero says "Total money" and the first tile repeats the same number (`:142-144` vs `:176`).
3. **Zero tiles always shown.** "Wallet balance" and "PF" display even at ₹0. "Salary · Not set up" doesn't link to setup, which lives on `/notes/dates` (`:184`).
4. **Three update patterns for the same act:**
   - Inline edit on a `MoneyRow` has no spent/paid modes (`money-row.tsx:35-45`).
   - `EditableBalance` and Quick update do have them.
   - The ✓ "Save" button has no `onClick` and relies on blur (`money-row.tsx:46`, `editable-balance.tsx:36`). Users who tap ✓ will *probably* save, but only because tapping blurs the input.
5. **Investments show no performance.** The `invested` value is stored and displayed as "₹X invested" (`entry-meta.tsx:9-12`), but gain/loss and return are never computed.
6. **Inconsistent section totals.** The PF & Investments header shows no total, only its sub-headers do (`pf-investments-section.tsx:97,125`); every other section header has a total (`money-section.tsx:38`).
7. **Debts lack history.** Rows show the pending amount but not the original amount or progress. "Settle in full" runs with no confirm (undo only, which is acceptable).
8. **Bank type locked.** Adding a bank account from /money always sets `type: "Savings"` with no choice (`money-item-form.tsx:100-114`).
9. **Transaction history gaps:**
   - No date grouping, search, or per-account filter.
   - The kind chips (Salary, PF, Repayments, Transfers) also apply to the SMS tab, where they make little sense.
   - The "Sync Transaction Records" label is Title Case (`transaction-history.tsx:157`).
10. **No charts anywhere**, even though `balanceHistory` and `transactions` exist. Balance history appears only as a text list inside the edit form (`money-item-form.tsx:261-268`).
11. **Jargon:** "Asset", "Liability" and "Info only" tags on every section (`category-tag.tsx`). "Surplus" and "Extra" for card overpayment.
12. **CIBIL card:** no band (Poor/Fair/Good/Excellent), no history. "Clear it to remove" is the only way to delete it.
13. **Coarse relative times.** `formatRelative` produces "400 days ago", "3h", "5 min" (`lib/format.ts:52-59`). It never says months or years, and it mixes abbreviations.
14. **No first-run state.** A new user sees ₹0 tiles and six empty sections.

**Recommendations**

**MONEY-1 · Make every figure agree** — P0 · Low · Data presentation · Observed
- **Change:**
  - Compute the tiles from the *same* exclusion-aware numbers as the hero. Either add `byCategoryCounted` to `getFinancialSummary`, or mark excluded tiles visually: muted, with a "Not in total" badge.
  - Show the "N categories not counted" footnote as a link that scrolls to MoneyControls *and* names them: "Investments, Cash not counted".
- **Why:** a money screen where the parts don't add up to the whole destroys trust.
- **Deps:** `lib/money.ts` (all totals must come from `getFinancialSummary`, per CLAUDE.md). Add tests.

**MONEY-2 · A clear hero equation** — P1 · Medium · Data presentation · Observed
- **Change:**
  - Restructure the hero as a small, explicit equation (no chart needed):
    ```
    Total money                  ₹4,52,300
    − Card dues                    ₹38,200
    − Money you owe                ₹10,000
    ───────────────────────────────────────
    Left after dues              ₹4,04,100
    Owed to you (not counted)       ₹5,000
    ```
  - Use Geist Mono, right-aligned, with each line tappable to its section.
  - Remove the duplicate "Total money" tile.
  - Hide ₹0 tiles. Make "Salary · Not set up" a link to Bills & Dates salary setup.
- **Why:** "Left after paying your dues" is a great concept that is currently opaque. Showing the arithmetic makes it trustworthy.
- **Deps:** none, if it links to `/notes/dates` (a new `?new=salary` deep link would need route approval).

**MONEY-3 · One balance-update interaction** — P1 · Medium · Usability · Observed
- **Change:**
  - Use the same `BalanceInput` (with modes) for MoneyRow inline edits, `EditableBalance` and Quick update.
  - Give ✓ an explicit `onClick={commit}`.
  - Replace the −/+ icons, whose meaning flips between banks and cards (`balance-input.tsx:191-209`), with a three-option segmented control: "Set balance", "Spent", "Paid" (for cards: "Set owed", "Spent", "Paid off").
- **Deps:** none (`lib/finance` is already used).

**MONEY-4 · Investment performance** — P2 · Low · Data presentation · Opportunity
- **Change:** where `invested` exists, show the current value, then "+₹12,300 (+8.4%)" in success, or "−₹2,100 (−1.9%)" in muted text, not red. Investments fluctuate; that isn't urgent. Put a section total in the PF & Investments header.
- **Deps:** none.

**MONEY-5 · Debt progress** — P2 · Medium · Data presentation · Opportunity
- **Change:** show "₹6,000 of ₹10,000 repaid", with a thin progress bar when partial payments exist, and "since 12 Sep". Repayments are already recorded as `kind: "repay"` transactions.
- **Deps:** if a debt doesn't store its original amount, derive it from the ledger. If that isn't reliable, adding `originalAmount` is a `lib/types.ts` contract change.

**MONEY-6 · Transaction history usability** — P2 · Medium · Data presentation · Observed
- **Change:**
  - Group by day ("Today", "Yesterday", "12 Dec") with a daily net.
  - Add search (title or amount) and an account filter.
  - Show the kind chips only on the Manual tab.
  - Rename the label "Sync Transaction Records" to "Sync now".
- **Deps:** none.

**MONEY-7 · Plain language** — P2 · Low · Visual polish · Observed
- **Change:**
  - Replace the "Asset", "Liability" and "Info only" tags with plain subtitles: "Counted in your total", "Money you owe", "Details only".
  - Replace "Surplus" and "Extra" with "Credit balance".
  - CIBIL: add a band label (confirm the ranges with the owner), and a Remove ⋯ action.
  - `formatRelative`: "2 months ago", "1 year ago", and consistent "3 hours ago" style.
- **Deps:** none.

**MONEY-8 · First-run money setup** — P2 · Low · Usability · Observed
- **Change:** when no money items exist, replace the hero and sections with an empty state offering three CTAs: "Add a bank account", "Add a credit card", "Set up salary".
- **Deps:** none.

**MONEY-9 · Bank type choice in quick add** — P3 · Low · Usability · Observed
- **Change:** add an Account type select (default Savings) to `money-item-form.tsx`'s bank branch.
- **Deps:** none.

---

### 3.11 Quick update (`/money/update`)

**Existing functionality**
- Grouped rows, each with a total.
- −/+ modes, Enter moves to the next row, and each value saves on blur.
- Undo through the struck-through previous value.
- Move money.
- A sticky bar: Total, "{net} after cards", Done.

**Observed issues**
1. **Wrong label (P0):** the bar shows `summary.net` labelled "after cards" (`quick-update-view.tsx:84-92`), but `net` also subtracts personal debts (`lib/money.ts:162`).
2. **Unexplained modes:** the −/+ icons mean "spent" on banks and "paid" on cards (see MONEY-3).
3. **Dense copy:** the "Is this the same payment?" prompt (`same-payment-field.tsx`) is powerful but reads like a log line.

**Recommendations**

**UPD-1 · Correct the bar label** — P0 · Low · Data presentation · Observed
- **Change:**
  - Label it "{net} after dues", or compute "after cards" correctly (total − card dues + surplus).
  - Match the /money hero: if the hero shows net as the headline when dues exist, the bar should too.
- **Deps:** none.

**UPD-2 · Friendlier duplicate-payment prompt** — P2 · Low · Usability · Observed
- **Change:** "Already counted? We found ₹1,250 from HDFC ••12 on 12 Dec (Swiggy). Is it the same payment?" with **Same payment** and **Different** buttons.
- **Deps:** none.

---

### 3.12 Notes & links (`/notes`)

**Existing functionality**
- **Tabs:** `NotesTabs` (Notes | Bills & dates).
- **Header:** "Notes & links" with "{n} saved · {n} pinned · {n} archived".
- **Quick capture:**
  - Enter saves.
  - URLs are detected ("Saves as link").
  - A capture inherits the active filter.
- **Toolbar:**
  - Search with a "/" shortcut.
  - All / Pinned / Favourites.
  - A Filter disclosure: type, sort, Archived, categories, tags.
  - Active filters appear as removable chips.
- **Cards:**
  - Type chip, title, 2-line preview, inline checklist (first 2 items).
  - Link preview, tags.
  - Star and pin.
- **Detail view:** Open or Copy link, content Copy, checklist, chips that apply filters, Related items.
- **Editor:**
  - Autosaves edits after 800ms, with a status line.
  - Conflict banner: Keep mine / Use other device's / Save as new.
  - "More details" holds category, tags, site, pin, favourite.

**Observed issues**
1. **Hover-only actions:** star and pin are `md:opacity-0 md:group-hover:opacity-100` (`note-card.tsx:258,296,306`). They are invisible on touch tablets at `md` and above.
2. **Under 44px:**
   - Card icon buttons are 40px on mobile and 32px on desktop.
   - Tag buttons are 24px tall on desktop (`:348`).
3. **"New note" hidden on mobile** (`notes-view.tsx:213`). Quick capture covers most of this need.
4. **The Archived toggle appears twice:** in the filter panel (`notes-toolbar.tsx:209-218`) and as a chip (`:163-168`). The filter count badge excludes tags and categories (`:74`).
5. **Lost on navigation:** view, filter and sort state isn't in the URL.
6. **Title length mismatch:** `maxLength={NOTE_LIMITS.title*2}` lets users type past the validated limit before an error appears (`note-form.tsx:154`).
7. **Invisible capture context:** a quick capture inherits the active filter's tag or category (`notes-view.tsx:158-161`), but the user isn't told.
8. **Feature gaps:** no bulk select, no checklist reorder, no text formatting.

**Recommendations**

**NOTE-1 · No hover-only actions** — P1 · Low · Accessibility · Observed
- **Change:**
  - Show star and pin at reduced emphasis (`text-muted-foreground/60`) at all widths, or reveal them with `@media (hover:hover)` only.
  - Raise them to 44px on touch.
- **Deps:** none.

**NOTE-2 · Show capture context** — P2 · Low · Usability · Observed
- **Change:** when a filter is active, show a chip inside the quick-capture box ("Will be tagged #travel ×") so the user can remove it before saving.
- **Deps:** none.

**NOTE-3 · Filter state in the URL** — P2 · Low · Usability · Observed
- **Change:** mirror view, type, tag, category and archived into `?view=…&tag=…` with `router.replace`. This also enables links from elsewhere ("open notes tagged #tax").
- **Deps:** new query params; deep links are protected by CLAUDE.md, so check with the owner. They are additive.

**NOTE-4 · Toolbar cleanup** — P3 · Low · Visual polish · Observed
- **Change:**
  - Keep Archived in one place (the chip).
  - Make the filter badge count every active facet.
  - Set `maxLength` to the real limit and show a live counter near the limit.
- **Deps:** none.

**NOTE-5 · Lightweight formatting and checklist reorder** — P3 · Medium · Feature enhancement · Opportunity
- **Change:**
  - Render `**bold**`, lists and links in note content (read-only rendering; storage stays plain text).
  - Add up/down reorder for checklist items, mirroring `category-order-list.tsx`.
- **Deps:** none (no new dependency if a minimal renderer is written).

---

### 3.13 Bills & Dates (`/notes/dates`)

**Purpose.** Reminders, bills, birthdays, recharges, salary, and visibility of card bills, expiring items and money owed.

**Existing functionality**
- **Header:** "{n} overdue · {n} today · {n} upcoming · {n} card bills · {n} expiring".
- **Notification notice, search, and filter chips:** All / Due soon (14 days) / Overdue / Bills / Birthdays.
- **Content, in order:**
  1. **SalarySection:** amount, expected date, account, "Mark as Received", "Skip this month".
  2. "All caught up".
  3. Card `BillAlerts`.
  4. Status sections: Overdue / Today / Expiring soon / Upcoming / Completed (collapsed), with sticky headers.
  5. `MoneyOwedSection`.
- **Row:** a round 48px checkbox, title, date, amount, repeat badge, "Turns N", attachments, and the relative distance in the tone colour. Completing a recurring item rolls it to the next date.
- **Form:**
  - Kinds: Date / Bill (with a Recharge sub-mode) / Birthday.
  - Repeat: Once / Monthly / Yearly.
  - Alert chips: 1 week, 3 days, 1 day, On the day.
  - Quick dates.
  - Time under "More details".
- **Salary form:** amount, day, account, PF employee and employer contributions, alerts.

**Observed issues**
1. **IA:** this financial hub lives under `/notes` and in the "Documents & notes" nav group, behind a Notes tab strip.
2. **Upcoming is one undifferentiated group** (`groupReminders`, `lib/important-dates.ts:133`). There is no calendar or month view.
3. **Limited recurrence:** no weekly, quarterly, half-yearly or custom intervals, and no end date. Insurance premiums are often quarterly, and SIPs are monthly with an end date.
4. **Bills are disconnected from money.** "Mark paid" on a bill doesn't debit an account. The `Reminder.bill` type only has `amount?` (`lib/types.ts:466`).
5. **Money Owed appears here and on /money** (`important-dates-view.tsx:280`).
6. **Alert hint incomplete:** it says "At 9:00 am" (`reminder-form.tsx:164`) without the day offsets. Deselecting every chip silently disables notifications (`:134`).
7. **Two disclosure patterns:** "More details" here is hand-rolled (`reminder-form.tsx:339-353`), while Notes uses `DetailAccordion`.
8. **Title Case button:** "Mark as Received" (`salary-section.tsx:266`).
9. **"Add bill or date" hidden on mobile** (`important-dates-view.tsx:181`).

**Recommendations**

**DATES-1 · Time-bucketed list plus a month strip** — P1 · Medium · Data presentation · Observed
- **Change:**
  - Split Upcoming into "This week", "This month" and "Later", each with a count and, for bills, a **total amount due** ("3 bills · ₹4,850").
  - Add a compact horizontal **month strip**: 30 day cells with dots, coloured by kind. Tapping a day filters the list.
  - Avoid a full calendar grid unless the owner asks for one. The strip gives "what's coming" at a glance and fits 375px.
- **Why:** a "Bills" screen should answer "how much is due this month?". Today you have to add it up yourself.
- **Deps:** none.

**DATES-2 · Richer recurrence** — P2 · Medium · Feature enhancement · Observed
- **Change:** add Weekly, Every 3 months, Every 6 months, and "Ends after N times / on date".
- **Deps:** `ReminderRepeat` lives in `lib/types.ts` (a shared contract), and the reminder planner and rollover logic (`use-toggle-reminder.ts`) need updating. Check backward compatibility with old clients (FINAL_REPORT warns about old builds and new data).

**DATES-3 · Pay a bill from an account** — P2 · High · Feature enhancement · Observed
- **Change:**
  - On "Mark paid" for a bill with an amount, offer "Paid from: [account ▾]", default none.
  - If an account is chosen, post a `lib/finance` transaction (`kind: "balance"`, mode `spent`) and link it to the reminder occurrence.
  - Undo reverses both.
- **Why:** this closes the loop between Bills and Money and removes double entry.
- **Deps:** schema (`Reminder.bill.accountId?`), `lib/finance` posting, and the shared contract owner. Watch for double counting against SMS records; reuse `useSamePayment`.

**DATES-4 · Show alert offsets and make "off" explicit** — P2 · Low · Usability · Observed
- **Change:**
  - Hint: "You'll be notified 3 days and 1 day before, at 9:00 am."
  - When all chips are deselected, show "No notifications for this item" with a "Turn back on" link.
- **Deps:** none.

**DATES-5 · Consistent disclosure and copy** — P3 · Low · Visual polish · Observed
- **Change:** use `DetailAccordion` for "More details" and sentence case for "Mark as received".
- **Deps:** none.

(For the IA moves, see IA-1 and IA-3.)

---

### 3.14 Bank accounts (`/bank-accounts`)

**Existing functionality**
- **Header:** "Your accounts · N accounts · Total ₹X".
- **Card carousel:** bank logo, nickname and type, Primary, last 4, balance, card count. Tapping the selected card flips it to show the account number, IFSC and UPI (tap to copy).
- **Detail panel:**
  - **Overview:** editable balance, Copy / Share / Edit, the hint "Tap the card to see…", linked debit and autopay cards.
  - **Account information:** masked number, IFSC, holder, UPI, customer ID, registered contacts.
  - **Custom fields.**
  - **Additional:** branch, MICR, SWIFT, nominee, balance history list.
- **Form:**
  - Bank (16 options), type, balance, holder, number, IFSC (auto-detects the bank).
  - "More details" holds the rest.

**Observed issues**
1. **Share bypasses the clipboard protection.** Share sends the **full** account details as plain text through `navigator.share` (`bank-accounts-view.tsx:29-40,91-104`), so the 30s clipboard clear doesn't apply.
2. **Delete cascades silently.** Deleting an account also deletes its debit cards; the only warning is the toast after the fact (`:124-133`). Undo restores them, but users don't expect the cascade.
3. **The carousel is the only navigation:** no search, list or grid. That gets awkward beyond about 5 accounts.
4. **The flip affordance is invisible,** hence the helper text (`bank-account-details.tsx:429`).
5. **Sparse accounts are a wall of dashes:** empty fields render "—" (`copy-field.tsx:19`).
6. **Balance history is a buried text list.**
7. **Misleading form copy:** the description says "The bank and its balance are enough to start", but balance is optional (`bank-account-form.tsx:443-444`).
8. **No bank search:** the Bank select has 16 options and can't be searched.

**Recommendations**

**BANK-1 · Safer share** — P1 · Low · Usability · Observed
- **Change:** Share opens a small chooser:
  - **"For receiving money":** holder, account number, IFSC, bank, branch. The full number is needed for payments, so this is the explicit, labelled option.
  - **"Masked summary":** bank, last 4, IFSC.
  - Show the text preview before sending. Note: "Shared text isn't cleared automatically."
- **Deps:** none.

**BANK-2 · Warn about the delete cascade** — P2 · Low · Usability · Observed
- **Change:** when an account has linked debit cards, the ⋯ Delete item reads "Delete account and 2 debit cards". Keep immediate delete with Undo, per the house rule.
- **Deps:** none.

**BANK-3 · Hide empty fields** — P2 · Low · Visual polish · Observed
- **Change:**
  - In Account information and Additional, render only filled fields.
  - Add one "Add missing details (IFSC, UPI, nominee…)" link that opens the edit form at More details.
- **Why:** RomOS §6 asks for a "clean, organized and readable layout".
- **Deps:** none.

**BANK-4 · List mode for 4+ items** — P2 · Medium · Usability · Opportunity
- **Change:**
  - On `md` and up, and on mobile when there are 4 or more accounts, add a "Cards / List" segmented toggle.
  - List mode is a compact table: bank logo, nickname, last 4, balance, and an updated-ago column. The selected row drives the same detail panel.
  - Share this component across Bank, Debit and Credit (see CARD-1).
- **Deps:** none.

**BANK-5 · Balance sparkline** — P2 · Low · Data presentation · Opportunity
- **Change:** in Overview, beside the balance, show a 90-day sparkline from `balanceHistory`, plus "+₹8,200 vs 30 days ago". Keep the text list under Additional for exact values.
- **Deps:** DATA-2 component.

**BANK-6 · Visible flip affordance** — P3 · Low · Usability · Observed
- **Change:**
  - Add a small "Show details" button (with a FlipHorizontal icon) on the selected card face, which performs the flip and is keyboard-reachable.
  - Remove the helper sentence.
- **Deps:** none.

---

### 3.15 Debit cards (`/debit-cards`)

**Existing functionality**
- A Credit/Debit kind switch and "Your debit cards · N cards · X expire soon".
- Card carousel. Flipping a card shows the number, expiry, CVV and PIN, each copyable.
- **Detail:** linked account, card information, custom fields, controls and limits, and `CardActions` (Copy summary, Edit, ⋯ Share / Delete).
- **Form:**
  - Card scan, linked account (required), number and expiry (required), nickname.
  - "More details": CVV, PIN, network, type, controls.

**Observed issues**
1. **CVV and PIN show on flip with no second reveal** (`cards/card-back.tsx:131-136`). This conflicts with the CLAUDE.md rule: "CVV and passwords always need a reveal".
2. **A required field hides in a collapsed section.** Network is required (`debit-card-form.tsx:124`), but it lives inside collapsed "More details" with no required marker (`card-network-field.tsx:26-28`). When auto-detection fails, the user only finds out on save.
3. **Blocked without a bank account.** A debit card can't be added before a bank account exists: there's a dashed message, but no inline "Add bank account".
4. **Missing pieces:** no notes field (Credit has one) and no "Encrypted in your vault" footer.
5. **Skeleton mismatch:** see SHELL-7.

**Recommendations**

**DEBIT-1 · Second reveal for PIN and CVV on the card back** — P1 · Low · Usability · Observed
- **What happens today:** `components/cards/card-back.tsx:29-33` renders number, expiry, CVV and PIN in plain text, through `BackCell`, as soon as the card is flipped. The flip is a deliberate tap and auto-hides, so it does act as a reveal. But it reveals the ATM PIN together with everything else, in one casual gesture.
- **Change:**
  - Keep the flip, which is required by RomOS §6-8.
  - Inside the back, show PIN (and optionally CVV) as `••••` until that cell is tapped once more; tapping again copies.
  - Labels on the back are `text-[0.625rem]` (10px, `components/finance/back-cell.tsx:20`). Raise them to at least 11-12px for legibility.
- **Why:** an ATM PIN is the one value that is dangerous on its own. CLAUDE.md asks that CVV always need a reveal.
- **Deps:** none. The same component serves credit cards.

**DEBIT-2 · Network next to number** — P1 · Low · Usability · Observed
- **Change:** move the Network field directly under Number. Show it only when auto-detection fails ("We couldn't tell the network. Pick one"), and mark it required.
- **Deps:** none.

**DEBIT-3 · Inline bank account creation** — P2 · Medium · Usability · Observed
- **Change:** in the "add a bank account first" message, add a button that opens the bank form in a nested overlay and returns to the debit form with the new account selected. Alternatively, link to `/bank-accounts?new=1&then=debit`, which needs a new param and therefore approval.
- **Deps:** nested `FormOverlay` support (Radix supports stacked dialogs; check the vaul drawer stacking on mobile).

---

### 3.16 Credit cards (`/credit-cards`)

**Existing functionality**
- Kind switch. Header: "₹X owed across N cards · M with dues". Network filter chips.
- **Carousel caption:** dues and the last payment due date.
- **Detail:**
  - Overview with the bill (amount, tone, Mark paid / Clear / Add or Edit bill).
  - `CardUsage`: used, available, a utilisation bar, and limit with %.
  - Card information.
  - Custom fields.
  - Additional: controls, bill history, balance history, notes.
- **Bills:** mark paid, save and remove, all with undo.
- **Form:** scan, bank, nickname, limit, amount owed (owe or surplus), bill day and due day (auto-suggested), with accordions.

**Observed issues**
1. **Autopay is a dead feature.**
   - `autopay` is always initialised to `false` (`credit-card-form-sheet.tsx:145`), and no UI sets `autopay` or `autopayAccountId` (grep: readers only).
   - Yet autopay drives bill tones (`lib/card-bills.ts:8,32`), reminder titles (`lib/reminders/plan.ts:50`), the Settings copy "Cards on autopay get one reminder" (`reminder-settings.tsx:87`), and the bank linked-cards list.
   - `CreditCardDetails` receives `autopayAccount` but never renders it (`credit-card-details.tsx:28`).
2. **Network chips aren't useful.** RomOS §8 asked for them, but they're far less useful than status chips. With one network, you see "All" plus a single chip.
3. **Action placement differs per card type:**
   - Credit: pencil and ⋯ in the header.
   - Debit: footer `CardActions`.
   - Bank: Overview buttons plus header ⋯.
4. **Inconsistent utilisation colours:**
   - The utilisation bar uses primary, warning, destructive (`card-usage.tsx`).
   - The Money `UtilizationMeter` uses success, warning, destructive.
   - The portfolio utilisation isn't on this screen at all.
5. **CardUsage ✓ relies on blur** (`card-usage.tsx:267-269`).
6. **Inconsistent requirements:**
   - Number, expiry and network are optional here but required for debit cards.
   - "Bank name" is optional here but required in the bank form.
   - The empty-state copy ("just its name and what you owe") contradicts the form ("The bank is enough").
7. **Off-palette green button:** "Mark as paid" in the bill form uses `bg-success text-background` (`bill-form.tsx:105`). That's a one-off green primary.
8. **No page h2,** and the Add button is the outline variant (`credit-cards-view.tsx:148`), unlike the other screens.

**Recommendations**

**CC-1 · Make autopay real, or remove it** — P1 · Medium · Feature enhancement · Observed
- **Change:**
  - In the form's "Card details" or a new "Payment" group, add:
    - An **"Autopay from"** select: None, or a bank account.
    - When set, a "Pays: Full amount / Minimum due" choice, if the owner wants it. Otherwise "Full amount" is implied.
  - In Overview, render "Autopay from HDFC ••1234 on 5 Jan" using the already-passed `autopayAccount`.
  - Alternatively, if autopay isn't wanted, remove the tones, copy and toast references.
- **Why:** half-built features confuse users. The bank screen lists "autopay cards" that can never exist for new data.
- **Deps:** none for the UI (the fields already exist in `lib/types.ts:375`). Confirm the reminder planner behaviour.

**CC-2 · Status chips** — P1 · Low · Usability · Observed
- **Change:**
  - Replace the network chips with **All · Overdue · Due soon · Has dues · Paid**, each with counts.
  - Keep the network as a facet only when there are 3 or more networks, or drop it. RomOS §8 explicitly asked for network tabs, so flag this as a deliberate deviation for the owner to approve, or keep both: status chips first, then the network select.
- **Deps:** none (`getOpenBills`/`billUrgency` exist).

**CC-3 · Portfolio header** — P2 · Low · Data presentation · Observed
- **Change:** above the carousel, add a 3-figure strip:
  - Total due this cycle, with the next due date.
  - Total limit.
  - Overall utilisation, using the same `UtilizationMeter` as /money.
- Use one colour scale for utilisation everywhere: under 30% neutral or success, 30–50% warning, over 50% destructive. Thresholds are to be confirmed.
- **Deps:** none.

**CC-4 · Consistent requirements and copy** — P2 · Low · Usability · Observed
- **Change:**
  - Align the empty-state and form copy: "Start with the bank and what you owe. Add card details any time."
  - Use the primary variant for Add.
  - Use the standard primary button for "Mark as paid".
  - Add the "Your credit cards" h2.
- **Deps:** none.

---

### 3.17 Passwords (`/passwords`)

**Existing functionality**
- **Header:** "N saved · X weak · Y reused · Z old". Generate and Add buttons.
- **Toolbar:** search ("/" shortcut), sort (Name / Last used), chips (All, Needs attention, categories).
- **List:**
  - A Pinned section, then All, grouped by site through accordions.
  - Sticky section headers.
  - Desktop columns: Name, Username, Website, Health, Last used, Actions.
- **Row:** quick-copy password and a ⋯ menu.
- **Detail:**
  - Health warnings, with "Update saved password".
  - Open the login page.
  - Fields: username, password (reveal and strength), website, linked emails and phone, 2FA, recovery contacts.
  - Related items and accordions.
- **Form:**
  - Every field shows at once, per the house rule.
  - Website auto-suggests the name and category.
  - Inline generator, live reuse warning.
- **Generator:** length, character sets, "avoid look-alikes", with options persisted.

**Observed issues**
1. **The security score is unused.** `lib/security-score.ts` is imported only by a test (`tests/dashboard/security-score.test.ts`).
2. **Filters can't be linked to.** There's no URL filter, so nothing can link to "Needs attention".
3. **TOTP is a label only.** `twoFactorMethod: "app"` is just a label; codes can't be stored or generated.
4. **"Update saved password" opens the full form** (`credential-detail.tsx:137`), not the generator.
5. **Icon mismatch:** "Pin to top" uses a Star icon in menus (`credential-row-menu.tsx:56`), but a Pin icon on the row.
6. **Under 44px:** the row ⋯ is 40px (`credential-row-menu.tsx:35`); the username picker is 40px (`username-field.tsx:149`).
7. **No page h2,** unlike Bank and Debit.
8. **A long form at 375px:** about 13 controls with no visual grouping.

**Recommendations**

**PW-1 · Password health panel and a linkable filter** — P1 · Low · Data presentation · Observed
- **Change:**
  - Above the list, when there are any issues, show a compact panel: a "Password health 72/100" score from `lib/security-score.ts`, and three counters (Weak 3 · Reused 4 · Older than a year 6), each a filter link.
  - Support `?filter=attention|weak|reused|old` in `app/(app)/passwords/page.tsx`.
  - When everything is healthy, collapse the panel to one line: "All passwords look healthy".
- **Why:** it uses existing logic, and it gives Home's attention list (DASH-1) a destination.
- **Deps:** a new query param (an additive deep link; get approval).

**PW-2 · "Change password" flow** — P2 · Low · Usability · Observed
- **Change:** "Update saved password" opens the edit form scrolled to Password, with the generator expanded and a new password pre-generated. After saving, offer "Open login page" to change it on the site.
- **Deps:** none.

**PW-3 · Group the long form visually** — P3 · Low · Visual polish · Observed
- **Change:** keep every field visible (house rule), but add three light section labels: "Sign-in", "Recovery and 2FA", "Organise". Use `space-y` separation.
- **Deps:** none.

**PW-4 · Icon and heading consistency** — P3 · Low · Visual polish · Observed
- **Change:** use Pin icons for pin actions everywhere, and Star only for Favourite (Notes, Documents). Add an h2 "Passwords".
- **Deps:** none.

(For TOTP and breach checks, see NEW-3 and NEW-4.)

---

### 3.18 Emails & Mobile (`/emails-mobile`)

**Existing functionality**
- **Directory:** emails and phones that other items link to.
- **Search:** includes digit matching.
- **SegmentedControl:** All / Email / Mobile.
- **Grouped list:** primary first, "Used in N items".
- **Detail:** the value, Status, a "Shown on your profile" link, and **saved passwords** (linked logins with reveal and copy, per RomOS §9), plus "Used in".
- **Form:** duplicate warning, auto-label.

**Observed issues**
1. **Emails in monospace:** emails render in `font-mono` (`contact-row.tsx:31`). Mono suits phone digits, but it makes long emails wider and harder to read.
2. **Copy doesn't update last-used.** Copying a password from here doesn't update `lastUsedAt` (`linked-credentials.tsx:242`), unlike Passwords.
3. **Under 44px:** menu items are 40px (`contact-detail.tsx:116,121`).
4. **No row ⋯ menu,** unlike Passwords.
5. **Different deep-link toast delay:** 2s here vs 1.5s on Passwords.

**Recommendations**

**CONTACT-1 · Typography and parity** — P3 · Low · Visual polish · Observed
- **Change:**
  - Use sans for emails and mono only for phone numbers.
  - Make linked-password copy call the same `onCopied` as Passwords, so last-used updates.
  - Add a row ⋯ with Copy, Make primary, Edit, Delete.
  - Unify the toast delay through a shared constant.
- **Deps:** none.

**CONTACT-2 · "Where is this used" as a checklist for changing a number** — P3 · Medium · Feature enhancement · Opportunity
- **Change:** in the detail view, add "Changing this number?". It lists every linked login, bank and profile entry with links, so the user can work through them.
- **Deps:** none (relations already exist).

---

### 3.19 Settings (`/settings`, `/settings/[section]`)

**Structure.** A 14rem sidebar on `lg`; list-then-detail on mobile. Sections:
- Account: Profile, Security.
- Preferences: Reminders, Appearance.
- Data: Data & Offline, About.

**Profile:** overview, name and DOB, contacts (picked from the vault), city and country, profile picture.
- **Observed:** the contact pickers depend on data entered elsewhere, and there's no inline "add".
- **Recommendation SET-1** (P3 · Low): add "Add email or mobile" inside the picker's empty state, opening the contact form overlay.

**Security** (`security-settings.tsx:47-75`) is a very long single page with 10 blocks:
1. Master password and recovery key
2. Auto-lock, lock when hidden, Stay unlocked, biometric, Lock now
3. Privacy mode
4. Widgets
5. Remote recovery
6. Sessions
7. Device history
8. Recent security activity
9. This device: Sign out
10. Danger zone: Delete account

**Observed issues**
- Delete account appears in **both** Security and Data (`security-settings.tsx:62-69`, `data-settings.tsx:150-155`).
- Jargon: "the server's recovery secret isn't set" (`remote-recovery-section.tsx:222`).
- "Trust this device" isn't explained (`devices-list.tsx:179-199`).
- The Stay unlocked confirm is styled as destructive.

**Recommendations**

**SET-2 · Structure Security into scannable groups** — P2 · Medium · Usability · Observed
- **Change:**
  - Keep the single page (RomOS §11 wants security together), but add a sticky in-page index on `lg`, or anchored group headers. Use three groups:
    - **Unlock:** master password, recovery key, biometric, auto-lock, stay unlocked, lock now.
    - **Privacy:** privacy mode, widgets.
    - **Devices and sessions:** sessions, device history, activity, sign out.
  - Put Remote recovery under Unlock.
  - Keep Delete account **only** in Security > Danger zone. In Data, link to it.
  - Explain "Trust this device" in one line: "Trusted devices can unlock offline and skip extra checks". Confirm the actual meaning in `lib/security` before writing it.
  - Rewrite the jargon: "Remote recovery isn't available on this server yet."
- **Deps:** none.

**Reminders section**
- **Observed:** it covers only credit-card bill reminders. The section name over-promises.
- **Recommendation SET-3** (P2 · Low): rename it "Card bill reminders". Alternatively, expand it into a real "Notifications" hub that adds the default reminder time and offsets for new bills and dates, document-expiry reminders (DOC-7), and a test-notification button.

**Appearance**
- **Observed:** Light, Dark and System only.
- **Recommendation SET-4** (P3 · Low): add "Reduce motion: follow system / always" and "Compact lists" (density). Skip accent pickers; one restrained accent is part of the brand.

**Data & Offline**
- **Observed:**
  - Covers backup and restore, the app, offline access, sync, encrypted storage, account storage, and a danger zone.
  - The last backup time is shown here only.
  - Copy is long (`offline-settings.tsx:169`).
- **Recommendation SET-5** (P1 · Low): add a backup-age status ("Last backup 47 days ago" in warning after 30 days) and surface the same status on Home (DASH-4, DATA-6). Deps: none.
- **Recommendation SET-6** (P3 · Low): trim descriptions to one sentence each, and move the details into an "i" popover or "Learn more" disclosure. Deps: offline owner for `components/offline/*` copy.

**About**
- **Observed:**
  - Covers updates, the Android APK, data migrations (Apply), database migrations shown as a CLI command in a `<pre>` (`migrations-section.tsx:120-138`), the error log, and technical details.
  - Developer jargon is exposed to end users.
- **Recommendation SET-7** (P3 · Low): collapse "Database migrations", "Error log" and "Technical details" under an "Advanced" disclosure. Keep "Updates" and "Data migrations that need your action" at the top with plain copy: "1 update needs to be applied to your data. Apply".

---

### 3.20 Error, not-found and redirect screens

- **Observed:**
  - `app/(app)/error.tsx` and `not-found.tsx` use the dashed EmptyState box with 44px buttons. That's good.
  - For `global-error.tsx`, see SHELL-9.
  - `/investments-wallets` redirects correctly.
  - The `zz-*` harnesses 404 in production.
- **Recommendation ERR-1** (P3 · Low): on `not-found`, offer a search box (open command search) as well as "Go to dashboard". Most 404s here come from stale deep links (`?id=` handling already toasts "isn't in your vault any more").

---

## 4. Data Presentation & Visualization Improvements

**Principle.** Add a chart only where a trend or comparison answers a real question. Today the app has **zero** charts, and the `--chart-1…5` tokens (`app/globals.css:168-172`) are unused. Every item below can be derived on the client from data that already exists, unless it says otherwise. Load the `dataviz` skill before building any of these (CLAUDE.md).

**DATA-1 · Net-worth trend** — P1 · Medium · Data presentation · Opportunity
- **Now:** a single "Total money" number on Home and /money. There's no sense of direction.
- **Missing:** "Am I better or worse off than last month?"
- **Proposal:**
  - A derived series: reconstruct total money per day by walking each account's `balanceHistory` (`{from,to,at}`) backward from current balances. Use `transactions` for holdings where history is missing.
  - Presentation:
    - On Home: a sparkline in the Total Money tile (DASH-3).
    - On /money: below the hero equation, a 90-day / 1-year area or line chart, 120px tall, with a single series in the accent colour. Include a hover or tap crosshair and the value, and a "+₹X (y%) since <date>" delta.
- **Why better:** turns a static snapshot into a direction, which is the main thing people check finances for.
- **Data needs:** none new. Accuracy is limited by how often balances are updated, so show "Based on your updates" under the chart. Respect `moneyExcluded` (MONEY-1).
- **Implementation note:** no chart library is installed. A 120px line or area chart and sparklines can be inline SVG (one small `components/finance/sparkline.tsx`), which avoids a dependency. Ask before adding Recharts or similar.

**DATA-2 · Per-account sparkline** — P2 · Low · Data presentation · Opportunity
- **Now:** balance history is a "from → to" text list inside the edit form (`money-item-form.tsx:261-268`) and under Additional on Bank and Credit.
- **Proposal:**
  - A 30/90-day sparkline next to the balance in Bank Overview, credit-card `CardUsage` (owed over time), and MoneyRow (desktop only).
  - Keep the list as "History" under the chart for exact values.
- **Data needs:** none.

**DATA-3 · Monthly cash-flow summary** — P2 · Medium · Data presentation · Opportunity
- **Now:** transactions are a flat list.
- **Proposal:** at the top of Transaction history, a "This month" block:
  - Money in (salary, repayments received)
  - Money out (spent, card payments, lent)
  - Net
  - A 6-month bar pair (in versus out) with a caption.
- **Data needs:** this relies on transaction `kind` and `mode` being consistent.
- **Caveat:** "set" mode balance edits aren't flows. Exclude them, or show them as "Adjustments", so the numbers stay honest.

**DATA-4 · Card utilisation over time and per card** — P2 · Low · Data presentation · Opportunity
- **Now:**
  - A single utilisation meter on /money.
  - A per-card bar in `CardUsage`.
  - Inconsistent colour scales.
- **Proposal:**
  - On /credit-cards (CC-3), a horizontal bar list: one bar per card showing used against limit, with the percentage, sorted by utilisation.
  - Use one shared colour scale.
- **Data needs:** none.

**DATA-5 · Bills due this month** — P1 · Low · Data presentation · Observed gap
- **Now:** counts only ("3 upcoming").
- **Proposal:**
  - Sum bill amounts and card dues per bucket (DATES-1).
  - On /money, add one line under the hero: "₹18,400 in bills and card dues before 31 Dec · ₹2,10,000 in bank". It compares upcoming outflow with liquid cash, and both numbers are already computed.
- **Data needs:** none.

**DATA-6 · Backup and vault health indicators** — P1 · Low · Data presentation · Observed gap
- **Now:** the last backup time appears only in Settings > Data.
- **Proposal:**
  - A status row on Home (DASH-4) and an attention item after N days (default 30; confirm with the owner).
  - Items: last backup, recovery key present, offline readiness, password health score.
- **Data needs:** backup timestamp (exists), recovery-key status (exists in master-password-section), `security-score` (exists).

**DATA-7 · Consistent number and date formatting** — P2 · Low · Visual polish · Observed
- **Numbers:** every amount through `Amount` with Geist Mono tabular figures. Remove the `font-sans` override in `money-kpis.tsx:15`.
- **Large amounts:**
  - Keep the Indian grouping (₹4,52,300) on detail views.
  - Use "₹4.5L", "₹1.2Cr" compact forms only in sparkline labels and tight tiles, with the full value in `title` and `aria-label`.
- **Relative time:** one helper used everywhere ("just now", "5 min ago", "3 hours ago", "yesterday", "12 days ago", "2 months ago", "1 year ago"), switching to an absolute date when more than 30 days old in lists.
- **Expiry:** always "Expires in 12 days · 30 Dec" (relative + absolute).

**DATA-8 · Document completeness at a glance** — P3 · Low · Data presentation · Opportunity
- **Now:** "missing info" chips per row, and an "Incomplete" filter.
- **Proposal:**
  - In the desktop category rail, a small "8 of 12 complete" indicator per type group.
  - In the detail view, show missing fields as tappable chips that open the form focused on that field.
- **Data needs:** none.

---

## 5. Existing Feature Improvements

These are grouped by theme. The detailed specs are in §3.

| Theme | Recommendations | Priority |
|---|---|---|
| Correct and coherent money figures | MONEY-1, UPD-1, MONEY-2, DASH-2 | P0/P1 |
| Expiry and renewals | DOC-1, DOC-3, DOC-7, VEH-1, VEH-2, VEH-3 | P1 |
| Credit cards | CC-1 (autopay), CC-2 (status chips), CC-3 (portfolio), CC-4 | P1/P2 |
| Balance editing | MONEY-3 (one interaction, explicit commit, labelled modes) | P1 |
| Sharing | SHARE-1 to SHARE-5, VIEW-1, VIEW-2 | P1/P2 |
| Passwords | PW-1 (health panel and URL filter), PW-2 (change flow), PW-3 | P1/P2 |
| Bills and dates | DATES-1 (buckets and totals), DATES-2 (recurrence), DATES-3 (pay from account), DATES-4 | P1/P2 |
| Scanner and capture | DOC-6 (type picker), NOTE-2 (capture context) | P1/P2 |
| Bank details | BANK-1 (safe share), BANK-2 (cascade warning), BANK-3 (hide empty fields) | P1/P2 |
| Card secrets | DEBIT-1 (PIN second reveal), DEBIT-2 (network field) | P1 |
| Settings clarity | SET-2, SET-3, SET-5, SET-7 | P1-P3 |

**Additional cross-cutting enhancements**

**FEAT-1 · Undo everywhere is consistent** — P2 · Low · Usability · Observed
- **Change:**
  - Route every delete through `toastWithUndo` (`components/common/undo-toast.ts`), with one toast phrasing: "{Name} deleted" plus Undo, 10s.
  - Replace the raw `toast.success({action})` calls (Documents) and the differing phrasings ("Card deleted" with the name as description, "Email deleted", "{Bank} account deleted").
- **Deps:** none.

**FEAT-2 · Non-destructive confirm variant** — P2 · Low · Visual polish · Observed
- **Change:** add `tone: "default" | "destructive"` to `ConfirmDeleteDialog`, or create a `ConfirmDialog`. Use the default tone for "Stay unlocked" (`quick-actions.tsx:93-104`, Security) and for "Discard changes".
- **Deps:** none.

**FEAT-3 · Section-aware command search** — P2 · Medium · Feature enhancement · Opportunity
- **Change:**
  - Index money holdings (wallets, investments, PF), debts, shares, and reminder notes and amounts (`components/layout/vault-search.ts` currently covers only `LINKABLE_COLLECTIONS`).
  - Add type prefixes: `card:`, `doc:`, `pw:`, `#tag`.
  - Add a "/" shortcut on screens without their own search.
- **Deps:** none (client-side index).

**FEAT-4 · "Everything about this bank"** — P3 · Medium · Feature enhancement · Opportunity
- **Change:** in the bank detail view, a "Related" summary listing debit cards, autopay cards, the registered email and phone, logins in the banking category matching the bank's domain, and documents tagged with the bank. Relations already exist; this is presentation only.
- **Deps:** none.

---

## 6. New Feature Opportunities

All of these fit a **single-user, zero-knowledge** vault. None needs server-side access to plaintext. Anything that weakens encryption is flagged.

**NEW-1 · Emergency card / "Essentials" sheet** — P2 · Medium · New feature
- **Purpose:** one printable or exportable page with the user's chosen essentials: blood group (if stored), emergency contacts, insurance policy numbers, vehicle registration, ID numbers (masked or unmasked, the user chooses per field).
- **Value:** fast help in emergencies, and for family.
- **Placement:** Documents ⋯ → "Essentials sheet", rendered client-side to print or PDF.
- **Encryption:** the output is plaintext by design. Show a clear warning and never store it on the server.

**NEW-2 · Renewal timeline** — P2 · Medium · New feature
- **Purpose:** a single chronological list of every expiry for the next 12 months: documents, vehicle insurance, PUC and RC, card expiries, recharges.
- **Placement:** the Bills & Dates "Expiring" section, extended with a "Next 12 months" view.
- **Data:** `getExpiringItems` with a larger window. No new data.

**NEW-3 · TOTP codes for saved logins** — P3 · High · New feature
- **Purpose:** store the 2FA secret and show rolling 6-digit codes next to the password. 1Password and Bitwarden do this.
- **Value:** one place for sign-in.
- **Security trade-off:** keeping the password and its second factor in the same vault reduces the protection 2FA offers if the vault is ever compromised. Make it opt-in, per login, with an explanation.
- **Deps:** a new encrypted field on `Credential` (shared contract and migration), a QR import (camera, reusing the scanner), and a local TOTP implementation (Web Crypto HMAC, no dependency).

**NEW-4 · Breach check (k-anonymity)** — P3 · Medium · New feature
- **Purpose:** flag passwords that appear in known breaches, using the Have I Been Pwned range API. Only the first 5 hex characters of SHA-1 leave the device.
- **Security and privacy:** this is a network call from the client. Make it opt-in and explain exactly what is sent. It needs a CSP and service-worker allowance.
- **Deps:** offline owner (`lib/pwa` rules), owner approval.

**NEW-5 · Statement and bill attachments for cards** — P3 · Medium · New feature
- **Purpose:** attach the PDF statement to a bill entry. The files infrastructure exists (`lib/files/attachments.ts`, reminder attachments).
- **Deps:** `CardStatement` gets an attachment reference (shared contract).

**NEW-6 · Spending insights from SMS (Android)** — P3 · High · New feature
- **Purpose:** monthly category totals from SMS-parsed transactions.
- **Caveats:** only after DATA-3 proves the data is reliable. FINAL_REPORT lists several matching caveats. Processing stays on the device.

**NEW-7 · Guided "vault check-up"** — P2 · Medium · New feature
- **Purpose:** a periodic (monthly) checklist:
  - Update balances (links to Quick update)
  - Review weak passwords
  - Renew expiring documents
  - Make a backup
  - Review active share links
- **Placement:** Home attention list (DASH-1), with one entry: "Monthly check-up · 5 steps".
- **Data:** existing selectors, plus a "last check-up" preference (shared contract).

**Rejected as scope creep or bad fit:**
- Multi-user sharing of the vault.
- Bank API aggregation: it breaks zero-knowledge and adds third-party custody.
- Cloud OCR: it sends plaintext images off-device.
- AI summaries that need server-side plaintext.

---

## 7. Navigation & Information Architecture

**Current problems (observed)**
- Bills & Dates is a finance-heavy screen filed under `/notes` and "Documents & notes".
- `/shared` is missing from navigation.
- Money Owed renders on two screens.
- Settings > Reminders covers only card bills.
- The mobile tab bar shows Home, Documents, Money, Passwords and More, but Bills & Dates (daily-use, time-sensitive) is two taps away.

**IA-1 · Promote Bills & Dates** — P1 · Low · Usability · Observed
- **Change:**
  - Move "Bills & Dates" to its own position in the sidebar, directly under Home: "Start: Home, Bills & Dates". Keep the route `/notes/dates`; routes are protected, so this only changes the menu.
  - Remove the Notes ↔ Bills tab strip (`notes-tabs.tsx`), or keep it only on Notes.
  - Give `isActivePath` a cleaner special case.
- **Mobile tab bar:** consider Home · Documents · **Bills** · Money · More, with Passwords reached through More, search or Quick Add. Passwords are usually reached by search and copy rather than browsing.
  - **This is a judgement call:** validate with the owner's real usage. Command search "Recent" data could reveal which modules they actually open.
- **Deps:** none.

**IA-2 · Shared links in navigation** — see SHELL-1. P1.

**IA-3 · Money Owed has one home** — P2 · Low · Usability · Observed
- **Change:**
  - Keep the full `MoneyOwedSection` on /money.
  - On Bills & Dates, show only *due-dated* debts as rows in the Overdue, Today and Upcoming buckets: "Pay Ravi ₹5,000 · due 20 Dec". Each links to /money#money-owed.
  - RomOS §3 asks for Money Owed to be integrated into Bills & Dates with pending amounts and due dates. These rows satisfy that without duplicating the whole section.
- **Deps:** none.

**IA-4 · Rename Settings > Reminders** — see SET-3. P2.

**IA-5 · Sidebar grouping** — P3 · Low · Visual polish · Opportunity
- **Proposed groups:**
  - **Today:** Home, Bills & Dates.
  - **Vault:** Documents, Vehicles, Notes, Shared links.
  - **Money:** Money, Bank accounts, Credit cards, Debit cards.
  - **Sign-in:** Passwords, Emails & mobile.
  - **Footer:** Settings.
- Use sentence case throughout ("Bank accounts", not "Bank Accounts").
- **Deps:** none.

**IA-6 · Consistent page headers** — P2 · Low · Visual polish · Observed
- **Change:**
  - Every module page gets the same header block: an h2 title, a summary line (counts and the one key figure), and a right-aligned primary action.
  - Passwords and Credit Cards lack the h2. Wording varies: "Your accounts", "Your debit cards", "Your garage", "Notes & links".
  - Remove the duplicate top-bar h1 on Home, or make the greeting the h1.
- **Deps:** none.

**IA-7 · Breadcrumb-like back on sub-routes** — P3 · Low · Usability · Observed
- **Change:** `/money/update` has a back arrow. Make sure `/settings/[section]` on mobile shows "‹ Settings" consistently. Bills & Dates needs nothing once it is promoted.
- **Deps:** none.

---

## 8. Design System & Visual Polish

**Foundations are sound.**
- Tokens: OKLCH colours, a radius scale, `shadow-card`, 11 category tints, semantic colours.
- Fonts: Manrope plus Geist Mono.
- Motion: global reduced-motion handling.
- Gaps are in *application*, not in the tokens.

**DS-1 · Spec card-detail actions once** — P1 · Medium · Visual polish · Observed
- **Problem:** Bank, Debit and Credit place Edit, Share, Copy and Delete in three different places (§3.14-3.16).
- **Spec:**
  - Detail header: title and subtitle on the left. On the right, **Edit** (icon button with a label tooltip on desktop and a visible text label on mobile) and **⋯** (Copy summary, Share, Make primary, Delete).
  - The Overview section holds only *money actions*: Mark paid, Add bill, Update balance.
  - Put this in `components/finance/account-detail.tsx`, which already provides the shared section template (RomOS §17 "Unified Account Detail Template").
- **Deps:** none.

**DS-2 · Typography scale in practice** — P2 · Low · Visual polish · Observed
- **Change:**
  - Remove the arbitrary sizes: `text-[13px]` (dashboard), `text-[0.625rem]` and `text-[0.8125rem]` (card back), `bg-warning/12`.
  - Use the defined `--text-metric` (1.75rem/600, `app/globals.css:57-60`, currently unused) for hero figures on Home and /money, so big numbers share one style.
  - Raise FormField labels (`text-xs muted`, `form-field.tsx:40-60`) to `text-sm font-medium text-foreground` on mobile, for faster scanning of long forms.
- **Deps:** none.

**DS-3 · Colour semantics** — P1 · Low · Visual polish · Observed
- **Rules:**
  - Destructive red only for overdue or expired, and for destructive actions.
  - Warning for "due within 7 days" or "expires within the window".
  - Success sparingly: positive deltas and "all caught up".
  - Neutral for everything else, including non-urgent liabilities (DASH-2).
- **Audit targets:**
  - `money-kpis.tsx:41`.
  - Debt rows (red only when overdue; already correct).
  - The CardUsage bar (`primary` vs `success` mismatch).
  - The bill form's green button.
  - High-contrast count pills.
- **Deps:** none.

**DS-4 · Empty, loading and no-results contract** — P2 · Low · Visual polish · Observed
- **Change:** document and enforce three states per list:
  - **Skeleton:** must match the layout (SHELL-7).
  - **EmptyState:** icon, title, one-sentence value, a primary CTA, and an optional secondary CTA.
  - **No-results:** SearchX, "No results for 'x'", Clear filters.
- Bank and Debit have no search, so they need none. Give them search once list mode exists (BANK-4).
- **Deps:** none.

**DS-5 · Motion consistency** — P3 · Low · Visual polish · Observed
- **Change:**
  - Every spinner gets `motion-safe:` (share viewer, `share-password-form.tsx:57`, `shared-files.tsx:139`).
  - Flip animation 200-250ms with `ease-out-quart`.
  - The `list-in` stagger only on first load, not on filter changes.
  - Verify there is no stagger on long lists (over 20 items), for performance.
- **Deps:** none.

**DS-6 · Iconography** — P3 · Low · Visual polish · Observed
- **Rules:**
  - Pin icon for pin, Star for favourite.
  - Primary uses a "Badge" or "CircleDot" icon, not a Star (Bank and Contact "Make primary" use Star).
  - Eye or EyeOff per SHELL-3.
- **Deps:** none.

**DS-7 · Copy style guide** — P2 · Low · Visual polish · Observed
- **Rules:**
  - Sentence case for every label, button, heading and nav item.
  - Plain words: "money you owe", not "liability"; "credit balance", not "surplus".
  - One verb per action: "Delete" (not "Remove" or "Clear"), except for "Remove file from document".
  - Consistent toast patterns (FEAT-1).
- **Deps:** none.

**DOCS-1 · Retire stale docs** — P2 · Low · Process · Observed
- **Problem:** `docs/design/CURRENT_DESIGN_SYSTEM.md`, `docs/product/*` and `docs/dashboard/*` describe an earlier app: Geist Sans, a hero gradient, `src/design-system`, unused `getExpiringItems`, no biometrics.
- **Change:** move them into `docs/archive/`, or add a banner pointing to this file and CLAUDE.md, so implementing agents aren't misled.
- **Deps:** none (docs only).

---

## 9. Responsive Design & Accessibility

### 9.1 What's already good
- Skip link and focus moved to `main` on route change.
- `aria-current` in navigation, and `aria-pressed` on toggles.
- Live regions: search result count, sync failures, carousel "X of Y", category reorder.
- A global `prefers-reduced-motion` override (`app/globals.css:455-467`).
- `max-md:min-h-11` on Button variants.
- 44px inputs on mobile (`h-11 md:h-9`).
- Dialogs become drawers on mobile through `FormOverlay` and `DetailOverlay`.
- Toasts are offset above the tab bar.

### 9.2 Touch targets below 44px (fix all, P1 · Low)

| Element | File:line | Now |
|---|---|---|
| Sidebar and mobile sheet nav links | `components/layout/sidebar-nav.tsx:31` | 36px |
| Sync pill (mobile) | `components/layout/sync-status.tsx:141` | 40px |
| MaskedValue reveal and copy | `components/common/masked-value.tsx:87,99` | 40px |
| CopyField copy | `components/common/copy-field.tsx:37,48` | 40px |
| Credential row ⋯ | `components/passwords/credential-row-menu.tsx:35` | 40px |
| Username picker | `components/passwords/username-field.tsx:149` | 40px |
| "Link item" and link-picker chips | `components/relations/related-items-section.tsx:59`, `link-items-picker.tsx:170` | 40px |
| Contact detail menu items | `components/contacts/contact-detail.tsx:116,121` | 40px |
| Document preview Download, Replace, Delete | `components/documents/document-preview.tsx:132,159,170` | 40px |
| Share sheet Copy and Revoke | `components/documents/share-document-sheet.tsx:141,150` | 40px |
| Share row Copy | `components/shared/copy-link-button.tsx:20` | 40px |
| Shared tabs and Retry | `components/shared/shared-view.tsx:130,159` | 40px |
| Vehicle carousel previous/next | `components/vehicles/vehicle-slider.tsx:90` | 40px |
| "Link from Documents" | `components/vehicles/vehicle-documents.tsx:238` | 40px |
| Note card star and pin | `components/notes/note-card.tsx:284,296,306` | 40px |
| Session refresh and device remove | `components/account/sessions-panel.tsx:152-162`, `devices-list.tsx:179-199` | 40px |
| Share viewer reveal, copy and Download | `app/s/[token]/_components/shared-value.tsx:32,43`, `shared-files.tsx:54,135` | 40px |

- **Pattern:** `size-11 md:size-8` (or `h-11 md:h-8`).
- **Alternative:** where layout is tight, keep the visual size and extend the hit area with `after:absolute after:-inset-1`, as `balance-input.tsx:162` already does.

### 9.3 Hover-only and pointer-only affordances
- **Note card star and pin at `md` and up** (NOTE-1).
- **Related-items Unlink button:** `md:opacity-0 group-hover` (`related-items-section.tsx:134`). It has a focus fallback, but it is invisible on touch tablets. Show it at low emphasis, or move it into the ⋯ menu.
- **Sync tooltip** (SHELL-4).
- **Bill card `title` text** (DASH-5).
- **Collapsed sidebar expand icon** appears only on hover (`app-sidebar.tsx:85-91`). Keep it, but add a visible chevron on focus *and* at all times when collapsed.
- **Rule:** wrap hover reveals in `@media (hover: hover)`, so touch devices always see the control.

### 9.4 Screen-reader semantics
- **Dynamic labels:** PrivacyToggle and AmountsToggle labels must describe the action and match their state (SHELL-3).
- **More tab:** add `aria-expanded` and `aria-haspopup="dialog"`.
- **Lock screen countdown:** announce once per second through `aria-live="polite"` (LOCK-2).
- **Card back:** cells are buttons labelled "Copy CVV" and so on. Once PIN has a second reveal (DEBIT-1), label it "Show PIN".
- **Carousel cards:** the selected card's flip state should be announced ("Card details shown"), for example through `aria-live` on the panel.
- **Utilisation and expiry meters:** use `role="meter"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax` and a text alternative. `strength-meter.tsx` already does this correctly; copy the pattern.

### 9.5 Contrast (needs runtime verification)
- `text-muted-foreground` on `bg-subtle`, in the dashed EmptyState boxes.
- `text-face-foreground/70` on coloured card faces, at 10px label size (`back-cell.tsx:20`). This is the most likely AA failure.
- Category tints on `/10` backgrounds, for example the money hero `bg-cat-bank/10` with muted text.
- Warning text on the `bg-warning/12` bill cards.
- Action: run the `web-design-guidelines` skill and an axe pass at 375, 768 and 1280, in light and dark.

### 9.6 Responsive layout checks (by breakpoint)

**375px**
- Documents toolbar crowding (DOC-4).
- Share expiry 5-column grid (SHARE-5).
- Bank Overview's 3-column action grid with long labels.
- The Passwords form length.
- Credit-card Mark paid and Add bill full-width stacking (fine).
- Long emails in mono (CONTACT-1).
- Account numbers wrapping on the card back.

**768px (md)**
- Hover-only actions become invisible on touch tablets.
- Header Add buttons appear while the FAB disappears: confirm the switch point is consistent (`useIsDesktop` = 768px, `lib/use-media-query.ts:17-18`).
- The sidebar is hidden until `lg`, so tablet users get a hamburger. That's fine.

**1280px**
- Home two-column layout `[1fr_22rem]`.
- Money sections could use 2 columns for Bank and Cards.
- The carousel-only Bank, Debit and Credit pages waste width (BANK-4 list mode).
- The Documents rail works well.

---

## 10. User Journey Improvements

**J1 · "Something's due. What is it?" (daily)**
- **Today:**
  1. Home says "2 items to renew".
  2. The user guesses where to look: Documents? Vehicles? Bills?
  3. They scan the category groups.
- **Proposed:**
  1. Home attention list (DASH-1) → tap the row.
  2. The item opens with its renewal banner → "Update" → a focused renewal form (VEH-2).
- **Steps saved:** 3–5 taps, plus the guessing.

**J2 · Card bill paid**
- **Today:**
  1. Home carousel → icon-only "Mark paid".
  2. The bank balance is unchanged unless the user updates it separately.
- **Proposed:**
  1. A labelled "Mark paid" (DASH-5).
  2. Optional "Paid from HDFC ••1234" (DATES-3, also used for card bills). This posts a transaction, so the bank balance and Total money update together, with undo.
- **Dependency:** DATES-3 data model.

**J3 · Salary day**
- **Today:** this works well (Mark as received → PF confirm → credit).
- **Improve:**
  - After confirming, show a one-line result: "₹85,000 added to HDFC · PF +₹3,600 · Total money ₹5,37,300", with Undo.
  - Offer "Update other balances" → Quick update.

**J4 · Renewing vehicle insurance**
- **Today:**
  1. /vehicle → scroll past the documents.
  2. NeedsAttention → the full vehicle form → find the insurance date.
  3. Separately, attach the paper in the documents slot.
- **Proposed:** a renewals strip (VEH-1) → "Renew insurance" focused form (date, policy number, file) → done. A notification next year (DOC-7).

**J5 · Sharing an ID with a bank officer**
- **Today:**
  1. Document → Share.
  2. Choose files, expiry and password.
  3. Copy the link, then remember the password separately; it's cleared after creation.
- **Proposed:**
  1. Result screen with "Copy link" and "Copy password" as separate buttons, plus a QR code for in-person use (SHARE-5).
  2. The recipient sees an "Expired" tone if the ID has expired (VIEW-2).
  3. A reload doesn't burn their single view (VIEW-1).

**J6 · Updating all balances at month-end**
- **Today:** Quick update works, but the −/+ icons are ambiguous and the summary label is wrong.
- **Proposed:**
  - Labelled modes (MONEY-3) and the corrected bar (UPD-1).
  - Afterwards, show "Net worth +₹12,400 since last month" (DATA-1) as positive reinforcement.

**J7 · First week with the app**
- **Today:** an empty Home with a module grid and an empty Money page with ₹0 tiles.
- **Proposed:** a "Set up your vault" checklist (DASH-7), a first-run Money setup (MONEY-8), and a backup nudge after the first 20 items (DATA-6).

**J8 · Locked out**
- **Today:**
  - The lock screen has "Forgot master password?" (good).
  - The login page has no help (AUTH-1).
- **Proposed:**
  - A "Trouble signing in?" disclosure.
  - A printable recovery key at setup (LOCK-1).
  - A Home nudge when no recovery key exists (LOCK-3).

**J9 · Finding a password fast**
- **Today:** Ctrl/Cmd+K → type → "Copy password" action in results. Excellent.
- **Improve:**
  - On mobile, make the search icon more prominent; it's the fastest path.
  - Recent items in the empty palette state already exist. Make sure they include passwords copied recently (last-used tracking is in place).

---

## 11. Quick Wins

High impact, Low complexity, no backend work. Each item is under half a day.

| # | Change | Ref | Priority |
|---|---|---|---|
| 1 | Make the money tiles honour `moneyExcluded`, or mark excluded tiles "Not in total" | MONEY-1 | P0 |
| 2 | Fix the Quick update bar label ("after dues") | UPD-1 | P0 |
| 3 | Remove the duplicate "Total money" tile and hide ₹0 tiles on /money | MONEY-2 (part) | P1 |
| 4 | Make the dashboard status-line clauses links to their screens | DASH-1 (first step) | P1 |
| 5 | Make liabilities neutral unless due within 7 days; use mono figures in KPIs | DASH-2 | P1 |
| 6 | One eye-icon convention; drop the duplicate AmountsToggle on Home | SHELL-3 | P1 |
| 7 | Add Shared links to navigation and command search | SHELL-1 | P1 |
| 8 | Show expiry text on mobile document rows | DOC-3 | P1 |
| 9 | Move vehicle renewals above documents | VEH-1 | P1 |
| 10 | Mark the debit Network field required and move it next to Number | DEBIT-2 | P1 |
| 11 | Add a `?filter=attention` param and a health panel on Passwords | PW-1 | P1 |
| 12 | Add explicit `onClick` commits to the ✓ buttons (MoneyRow, EditableBalance, CardUsage) | MONEY-3 (part) | P1 |
| 13 | Touch-target sweep from the §9.2 table | SHELL-10 | P1 |
| 14 | Fix the skeleton mismatches: Home, Documents, Debit, Contacts, Shared | SHELL-7 | P1 |
| 15 | Show note card actions on touch (no hover-only) | NOTE-1 | P1 |
| 16 | Open the share Activity accordion by default; remove the "View: Allowed" row | SHARE-2 | P2 |
| 17 | Add views, password and limit meta to share rows | SHARE-1 | P2 |
| 18 | Add a scanner type picker | DOC-6 | P1 |
| 19 | Neutral confirm for "Stay unlocked" | FEAT-2 | P2 |
| 20 | Sentence-case sweep; "Sync now"; plain-language money tags | DS-7, MONEY-7 | P2 |
| 21 | Add `motion-safe:` to the share viewer spinners | DS-5 | P3 |
| 22 | Global-error font and theme flash | SHELL-9 | P3 |
| 23 | Rename Settings > Reminders to "Card bill reminders" | SET-3 | P2 |
| 24 | Retire or banner the stale `docs/` design and product audits | DOCS-1 | P2 |

---

## 12. Major Improvements

Medium or High complexity, or work that crosses modules.

| # | Improvement | Refs | Complexity | Priority | Dependencies |
|---|---|---|---|---|---|
| 1 | **Home attention list** that merges bills, reminders, expiries, security and backup | DASH-1, DATA-6, LOCK-3 | Medium | P1 | none |
| 2 | **Money hero equation and consistent figures** across Home, /money and Quick update | MONEY-1, MONEY-2, UPD-1, DASH-2 | Medium | P0/P1 | `lib/money.ts` tests |
| 3 | **Net-worth and account trends** (inline SVG sparklines and a 90-day chart) | DATA-1, DATA-2, DASH-3, BANK-5 | Medium | P1/P2 | dataviz skill; no new dependency |
| 4 | **One expiry engine and real expiry notifications** for documents and vehicles | VEH-3, DOC-7, NEW-2 | Medium | P1 | `lib/reminders/*` planner |
| 5 | **Documents "Needs attention" group and one open gesture** | DOC-1, DOC-2 | Medium | P1 | none |
| 6 | **Credit-card autopay end to end, status chips, portfolio header** | CC-1, CC-2, CC-3 | Medium | P1/P2 | owner decision on network chips (RomOS §8) |
| 7 | **Unified card and account detail actions and list mode** | DS-1, BANK-4 | Medium | P1/P2 | none |
| 8 | **Share lifecycle:** view counting, reshare, extend, QR, separate password copy | VIEW-1, SHARE-3, SHARE-4, SHARE-5 | High | P1/P2 | server API (`lib/sharing/server`), approval, security review |
| 9 | **Pay a bill from an account** | DATES-3 | High | P2 | schema (`Reminder.bill.accountId`), `lib/finance`, shared-contract owner |
| 10 | **Richer recurrence** | DATES-2 | Medium | P2 | `ReminderRepeat` contract, backward compatibility |
| 11 | **IA restructure:** Bills & Dates promoted, Shared in nav, Money Owed in one place | IA-1, IA-3, IA-5, SHELL-1 | Low–Medium | P1/P2 | owner validation of the mobile tab set |
| 12 | **Vehicle papers as first-class documents** | VEH-4 | High | P2 | data migration, sharing bundle contract, approval |
| 13 | **Per-item offline availability** | DOC-8 | Medium | P2 | offline owner |
| 14 | **TOTP (opt-in)** and **breach check (opt-in)** | NEW-3, NEW-4 | High / Medium | P3 | contract and migration; CSP and service-worker rules; security review |

---

## 13. Prioritized Implementation Roadmap

### Immediate (this week): correctness and trust
1. MONEY-1, UPD-1: make all money figures agree. Add `lib/money.ts` tests for exclusions.
2. DASH-2: neutral liabilities, "as of" dates, mono figures.
3. SHELL-3: one privacy and eye convention.
4. DEBIT-1, DEBIT-2: PIN second reveal; required network field visible.
5. SHELL-10 and the §9.2 touch-target table.
6. SHELL-7: skeletons match their screens.
7. DOC-3, VEH-1, NOTE-1: small, visible fixes.
8. DOCS-1: retire stale docs so later work isn't misled.

### Short-term (2–4 weeks): surfacing what's already computed
1. DASH-1: Home attention list (with DATA-6 backup health and LOCK-3).
2. PW-1: password health panel and URL filters.
3. DOC-1, DOC-2, DOC-6: Documents urgency, one open gesture, scanner type picker.
4. CC-1, CC-2, CC-3: autopay, status chips, portfolio header. Get the owner's decision on RomOS §8 network chips.
5. MONEY-2, MONEY-3: hero equation and one balance-update interaction.
6. SHELL-1, IA-1, IA-3: navigation fixes.
7. BANK-1, BANK-2, BANK-3: safe share, cascade warning, hide empty fields.
8. FEAT-1, FEAT-2, DS-3, DS-7: consistency sweep (undo, confirms, colour, copy).
9. AUTH-1, LOCK-1: recovery discoverability and a printable key.

### Medium-term (1–3 months): trends, renewals and flows
1. DATA-1, DATA-2, DASH-3, BANK-5: trends and sparklines (inline SVG).
2. VEH-3, DOC-7: one expiry engine and expiry notifications. NEW-2: renewal timeline.
3. DATES-1: time buckets, month strip and bill totals. DATA-5: bills against cash.
4. DS-1, BANK-4: unified detail actions and list mode.
5. SHARE-1 to SHARE-5, VIEW-2: sharing UX. VIEW-1 once the server change is approved.
6. MONEY-4 to MONEY-8, DATA-3: investments, debts, history and cash flow.
7. SET-2, SET-3, SET-5, SET-7: Settings restructure.
8. DASH-7, MONEY-8: first-run checklists. NEW-7: monthly check-up.

### Long-term: product opportunities
1. DATES-3: pay bills from accounts (schema).
2. DATES-2: richer recurrence (contract).
3. VEH-4: vehicle papers as documents (migration).
4. DOC-8: per-item offline. SHELL-6: sync review inbox.
5. NEW-1: essentials sheet. NEW-5: statement attachments.
6. NEW-3, NEW-4: TOTP and breach check (opt-in, after a security review).
7. NEW-6: SMS spending insights (only after DATA-3 proves reliable).

**Process for every wave (from CLAUDE.md):**
- Load `frontend-design` (and `dataviz` for charts).
- Run typecheck, lint and tests.
- Check visually at 375, 768 and 1280 in light and dark.
- Contract changes (`lib/types.ts`, sync and backup lists, migrations) go through the foundation-architect owner.
- Anything touching offline files goes through the offline owner.

---

## 14. Final Product Vision

**Calm on the surface.** Home becomes a quiet briefing:
- One greeting and one line of status.
- A short attention list that appears only when something needs action.
- Three honest money figures with direction: "₹5.4L · +₹12k this month".
- A vault-health row that says "Backed up 3 days ago · Recovery key set · Passwords healthy".

When nothing needs attention, Home says so and gets out of the way.

**Every number explains itself.**
- Money reads like a short equation, not a dashboard puzzle. Totals, tiles, bars and widgets come from one `getFinancialSummary`, honour the same exclusions and say "as of".
- Trends are small sparklines, not charts for their own sake.
- Red means "act now" and nothing else.

**Renewals manage themselves.**
- One expiry engine covers IDs, vehicle papers, cards and recharges. It feeds one timeline, one set of notifications and one "Needs attention" group in Documents.
- Renewing takes a focused two-field form plus the new file, and next year's reminder is scheduled automatically.

**Money flows connect.**
- Salary credits the account and the PF.
- Paying a bill can debit an account.
- Settling a debt records a repayment.
- Every change is one undoable ledger entry, so the bank balance, card dues and net worth always agree.

**One design language across item types.**
- Bank accounts, debit cards, credit cards, wallets and documents share one detail template: the same header actions, section order and flip and reveal rules (PIN always behind a second reveal).
- They also share the same empty, loading and no-results states.
- Lists are consistent: every row opens its detail; ⋯ holds secondary actions; deletes are immediate with Undo; confirms appear only for irreversible actions.

**Sharing that's safe and kind to recipients.**
- Links are easy to create, show who viewed them, can be refreshed when the document changes, and don't lock out recipients after a reload.
- Recipients see a clean, encrypted page with clear status, including whether a document has expired.

**Still zero-knowledge.**
- Every enhancement here is computed on the device from decrypted state.
- The few features that touch the network (breach check, view grants) are opt-in, minimal and documented.

**The result** keeps the core promise in CLAUDE.md, "find anything in seconds, feel safe doing it", and adds a second one: *know what needs you, and trust every number you see.*
