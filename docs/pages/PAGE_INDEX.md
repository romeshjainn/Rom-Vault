# Page Index

All routes found under `app/` **[V]**. Auth: everything except `/login`, `/s/*`, `/api/health`, `/api/shares/access`, `/api/cron/*`, `/ota/manifest.json` requires a Supabase session (`lib/auth/routes.ts`), and the app shell additionally requires the vault to be unlocked with the master password (`components/lock/vault-gate.tsx`).

| Page | Route | Purpose | Doc |
|---|---|---|---|
| Dashboard | `/` | Attention summary: bills, security, balance, recents | [dashboard](dashboard.md) |
| Documents | `/documents` | IDs, certificates, files with expiry and sharing | [documents](documents.md) |
| Bills & Dates | `/notes/dates` | Reminders, bills, birthdays, repeating dates | [bills-dates](bills-dates.md) |
| Vehicles | `/vehicle` | Garage: RC, insurance, PUC, service, papers | [vehicles](vehicles.md) |
| Shared Documents | `/shared` | Manage outgoing share links and activity | [shared](shared.md) |
| Notes | `/notes` | Notes, links, checklists, quick capture | [notes](notes.md) |
| Money | `/money` | Net worth: banks, wallets, cash, investments, cards | [money](money.md) |
| Quick update | `/money/update` | Fast balance update list | [money-update](money-update.md) |
| Investments & wallets | `/investments-wallets` | Legacy redirect to `/money` | [investments-wallets](investments-wallets.md) |
| Bank Accounts | `/bank-accounts` | Account details, linked debit cards | [bank-accounts](bank-accounts.md) |
| Debit Cards | `/debit-cards` | Debit cards tied to accounts | [debit-cards](debit-cards.md) |
| Credit Cards | `/credit-cards` | Cards, limits, statements, bills | [credit-cards](credit-cards.md) |
| Passwords | `/passwords` | Credentials, generator, health | [passwords](passwords.md) |
| Emails & Mobile | `/emails-mobile` | Emails and phone numbers directory | [emails-mobile](emails-mobile.md) |
| Settings | `/settings`, `/settings/[section]` | Profile, security, privacy, reminders, appearance, backup, offline, about | [settings](settings.md) |
| Login | `/login` | Owner sign-in / first-time setup | [login](login.md) |
| Share viewer | `/s/[token]` | Public recipient view of a shared item | [share-viewer](share-viewer.md) |

**Not documented as pages:** `/s/zz-cc-harness`, `/s/zz-docs-harness` (internal test harnesses; see PRODUCT_AUDIT #8). API routes (`/api/health`, `/api/shares*`, `/api/cron/cleanup`, `/ota/manifest.json`) are covered in `archive/architecture/EXISTING_ARCHITECTURE.md` (archived, outdated).

**Inaccessible to runtime inspection:** all except `/login` (no credentials provided). Docs are source-based.
