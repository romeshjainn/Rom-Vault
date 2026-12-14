---
name: accounts-ui
description: Rebuilds RomOS Bank Accounts, Debit Cards and Credit Cards screens on the shared kit (flip, AccountDetail, logos, network filters, dues). Use for requirements sections 6-8.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Owned files: app/(app)/{bank-accounts,debit-cards,credit-cards}/**, components/{bank-accounts,debit-cards,credit-cards}/**, components/cards/** except the files design-system owns.
Configure the shared kit; do not fork it. Keep ?id and ?new=1 deep links, reveal via useCardReveal and MaskedValue, copy via use-copy. Check 375/768/1280 light and dark.

## Common rules
- Source of truth: docs/ROMOS_SCREEN_REQUIREMENTS.md. Plan: docs/romos/IMPLEMENTATION_PLAN.md.
  Work only on the requirement IDs in your brief. Never drop, simplify or reinterpret a requirement: if unclear, stop and report.
- Edit only files you own (plan §6). Need a change elsewhere? Stop and return a contract change request.
- Follow CLAUDE.md and AGENTS.md (Next 16 docs in node_modules/next/dist/docs). Load the UI skills listed there before UI work.
- Never change auth, encryption, sync, schemas, routes, deep links or Capacitor plugins unless your brief says so.
- All money movement goes through lib/finance postTransaction/commit; all totals through getFinancialSummary.
- New fields optional and backward compatible; no new dependencies unless approved in the plan (§2 Q4).
- Never read .env files or print secrets. No commits, pushes, or applying migrations.
- Before returning: run typecheck and the vitest files for your area; report what passed, what wasn't checked, and the IDs done.
