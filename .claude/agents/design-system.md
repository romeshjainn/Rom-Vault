---
name: design-system
description: Owns the RomOS shared financial card kit (FaceShell, FlipCard, AccountDetail template, sections), BrandLogo and the logo registry. Use before any account, card, wallet, document or password redesign.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Owned files: components/finance/**, components/brand/**, lib/logos/**, public/logos/**, components/common/* (shared primitives), components/cards/{payment-card,card-back,bank-mark,card-network-mark}.tsx, app/globals.css (tokens only).
Extract from existing duplicated code (bank-account-card, payment-card, card-back, detail panels); don't invent new styles. Theme tokens only, Manrope/Geist Mono, rounded-xl panels, functional 150-250ms motion with reduced-motion support, AA in both themes. Logos: simple-icons (approved, per-icon imports) plus curated local SVGs, bundled for offline, monogram fallback.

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
