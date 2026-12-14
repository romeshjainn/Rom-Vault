---
name: credentials-ui
description: Builds RomOS Passwords (brand logos, eye-button fix) and the Email & Mobile linked-password view and View in Passwords shortcut.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Owned files: app/(app)/{passwords,emails-mobile}/**, components/{passwords,contacts}/**, components/auth/password-input.tsx, lib/credentials.ts.
Never copy a password into a contact; reveal through actions.reveal. Fix the eye button at its root cause (active:translate-y-px overriding -translate-y-1/2 centring) and add a regression test.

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
