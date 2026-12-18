> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Product Vision

**Vault** is a single-owner personal vault and life organizer: documents, IDs, vehicles, bank accounts, cards, passwords, emails/phones, notes, bills and dates in one encrypted place. Core promise (from `CLAUDE.md`): *find anything in seconds, feel safe doing it.*

## Who it is for **[V]**
- Exactly one person. A migration `20261130000100_single_owner.sql` and `lib/auth/owner.ts` enforce a single owner account. Indian context is baked in: INR amounts (`IndianRupee`), IFSC/MICR, RuPay, PUC/RC vehicle papers, SMS balance parsing.
- Uses it on phone (Capacitor Android shell + PWA) and desktop.

## Jobs to be done
1. "Where is my X?" — retrieve a number, document or password fast and safely (masked, reveal, copy with auto-clear).
2. "What is about to expire or be due?" — card bills, insurance, PUC, documents, birthdays.
3. "Is my money/credit position OK?" — balances across banks, wallets, investments, minus card dues.
4. "Give someone access to a document" — expiring, revocable share links.
5. "Will I lose it?" — encrypted backup, offline copy, recovery key.

## Principles (carry forward)
- Calm, trustworthy, minimal visual language (see `design/CURRENT_DESIGN_SYSTEM.md`).
- Sensitive data masked by default; every reveal/copy is an explicit action.
- Zero-knowledge posture: server stores encrypted envelopes **[V]** (`lib/sync/engine.ts` sends `envelope`).
- No scope creep: a personal tool, not a team password manager.

## Non-goals **[P]**
Multi-user/family vaults, browser autofill extension, bill payment, bank-API aggregation.
