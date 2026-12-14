@AGENTS.md

# Vault — Project Guide

## What this is
**Vault** is a personal digital vault and organizer. One place to store and quickly access personal documents, identity cards, vehicle documents, bank accounts, debit/credit cards, passwords, emails, mobile numbers and other important info. Single user, personal use. Core value: **find anything in seconds, feel safe doing it.**

## Current state (read this first)
- **A working app with real user data, not a mock-up.** Supabase (auth, database, storage), client-side encryption behind a master password, offline sync, encrypted backup, share links, a PWA and an Android shell (Capacitor, loading the deployed web app). There is no iOS project.
- **Protect behaviour and data.** Don't change auth, encryption, sync, database schemas, API contracts, routes or deep links, or Capacitor plugins without approval.
- **Offline matters.** The service worker caches app files only after they've been used, so think twice before lazy-loading UI that must work offline.
- **No overengineering.** No new state libraries, data layers or "for later" abstractions.

## Tech stack (check package.json before assuming versions)
- **Next.js 16** App Router (Turbopack, `cacheComponents`). APIs differ from older Next — read `node_modules/next/dist/docs/` before using an unfamiliar API. The React Compiler is not enabled.
- **React 19.3**, **TypeScript 6**
- **Tailwind CSS v4** — CSS-first config in `app/globals.css` (`@theme inline`). There is **no** `tailwind.config.*`.
- **shadcn/ui** (`radix-nova` style, `radix-ui` primitives, CSS variables). Add components with `npx shadcn@latest add <name>`.
- **lucide-react** icons · **tw-animate-css** and CSS transitions · **next-themes** · **cva** + `cn` from `@/lib/utils` · **sonner** toasts · **vaul** drawers · **zod**
- **Supabase** · **Capacitor 9** (Android) · **vitest** with jsdom

## Project structure
```
app/(app)/               signed-in screens and the app shell
app/(auth)/              sign-in
app/s/[token]/           public share viewer (the zz-* harness routes are development only)
app/api/                 route handlers
components/ui/           shadcn primitives — generated, edit sparingly
components/common/       shared pieces (form overlay, masked value, filter chip, empty state)
components/<feature>/    feature components
lib/vault-store.tsx      useVault(): all vault items and actions
lib/vault/ lib/crypto/   lock session and encryption
lib/sync/ lib/pwa/       offline sync and service worker rules
lib/types.ts             shared domain types
supabase/migrations/     database schema
native-shell/ android/   Android app
tests/                   vitest suite
```
`public/sw.js` mirrors `lib/pwa/sw-rules.ts`; change them together.

## Commands
- `npm run dev` (needs `.env.local`, see `.env.example`)
- `npx next typegen` once on a fresh checkout, then `npm run typecheck`
- `npm run lint` · `npm test` · `npm run build`

## Coding conventions
- Server Components by default; add `"use client"` only where state or events need it.
- Pages/layouts: use the global `PageProps<'/route'>` / `LayoutProps<'/route'>` helpers; `params`/`searchParams` are **async**.
- Named exports for components; one component per file; kebab-case filenames.
- Props typed with `type`, no `any`. Import domain types from `@/lib/types`.
- Style with Tailwind utilities and theme tokens (`bg-card`, `text-muted-foreground`). No hex or arbitrary colors in components, no inline styles, no CSS modules.
- Variants via `cva`, class merging via `cn()`.
- Do only what's asked. No comments or logging unless requested. Keep the test suite passing and update tests when behaviour changes.

## Interaction rules
- **Deletes happen at once with an Undo toast** (`toastWithUndo`). Keep a confirm dialog only where Undo can't reverse it: files, share links, security and account actions, unsaved changes.
- **Sensitive values** use `MaskedValue`. Numbers follow the privacy setting; CVV and passwords always need a reveal. Copy through `lib/use-copy`, which clears the clipboard.
- **Money amounts** share one show/hide state (`useShowAmounts`, `AmountsToggle`).
- **Forms** use `FormOverlay` and `FormField`: validate a field when the user leaves it and everything on save, and put optional fields under "More details" (except the password form, which shows every field at once).

## Design principles
Calm, minimal and trustworthy.
- Cool neutral surfaces, one restrained accent. No gradients, glows, glassmorphism or decorative blobs.
- **Manrope** for UI, **Geist Mono** (`tabular-nums`) for numbers and codes. Page title above section headings; weight and color before size.
- Cards and panels: 1px border, `rounded-xl`, `shadow-card`. Card faces may be rounder.
- Each item type gets a muted tint and a lucide icon. Strong color means urgency.
- Motion is functional only (150–250ms); respect `prefers-reduced-motion`.
- Light and dark mode both meet AA contrast.
- Every list has empty, loading and no-results states.

## Responsive requirements
- **Mobile-first**: design at 375px, then `md` (768) and `lg` (1024+).
- Bottom tab bar on mobile, collapsible sidebar on desktop.
- Touch targets ≥ 44px, no horizontal page scroll.
- Dialogs become bottom drawers on mobile.

## RomOS work
- Requirements: `docs/ROMOS_SCREEN_REQUIREMENTS.md` (source of truth). Plan, requirement IDs, contracts, file ownership and waves: `docs/romos/IMPLEMENTATION_PLAN.md`.
- Specialist agents live in `.claude/agents/`. Each edits only the files it owns (plan §6); shared contracts (`lib/types.ts`, vault store, sync/backup lists, migrations) belong to `foundation-architect`.
- All money movement goes through `lib/finance` (`postTransaction`/`commit`); all totals come from `getFinancialSummary`.
- Waves follow the requirement phases; each wave ends with typecheck, lint, tests and a 375/768/1280 light/dark check before the next starts.

## Skills
Before changing UI, load the skills that apply, then check the result at 375/768/1280 in light and dark.

| When you're… | Load |
|---|---|
| Changing a screen or its look | `frontend-design` |
| Researching palette, type or UX patterns | `ui-ux-pro-max` |
| Reviewing finished UI or accessibility | `web-design-guidelines` |
| Checking it in a real browser | `webapp-testing` |
| Working on React or Next.js performance | `vercel-react-best-practices` |
| Drawing any chart | `dataviz` |
