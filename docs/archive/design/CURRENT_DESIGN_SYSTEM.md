> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Current Design System

Source: `app/globals.css`, `components/ui/*`, `lib/nav.ts`, `CLAUDE.md` **[V]**. No screenshots were taken (auth-gated).

## Foundations
- **Tailwind v4**, CSS-first tokens (`@theme inline`), shadcn `radix-nova`, `cva` + `cn`.
- **Fonts:** Geist Sans (`--font-sans`, headings) and Geist Mono (`--font-mono`) via `next/font/google`.
- **Radius:** base `--radius: 0.625rem`, scale sm → 4xl.
- **Color (oklch):**
  - Light: background `0.982 0.004 255` (cool near-white), card white, **primary indigo** `0.47 0.18 277`, destructive `0.53 0.2 27`, success `0.48 0.12 155`, warning `0.5 0.12 78`.
  - Dark: background `0.16 0.01 260`, card `0.205`, primary lightened to `0.8 0.11 280`.
  - **Hero gradient** `--hero-from/--hero-to` (indigo → violet) used on the mobile Add FAB and card art.
  - **Category tints** (`--cat-*`): identity, vehicle, bank, card, password, contact, document, note, bill, medical, insurance.
  - `--card-shadow` soft two-layer shadow.
- **Themes:** `next-themes` light/dark/system (+ `theme-color-sync` for the mobile browser bar).

## Components
shadcn primitives: accordion, alert-dialog, avatar, badge, button, calendar, card, command, dialog, drawer (vaul), dropdown-menu, input, input-group, label, popover, progress, select, separator, sheet, skeleton, slider, sonner, switch, tabs, textarea, toggle(-group), tooltip.
Shared: `components/common/*` (EmptyState, date-picker…), `components/layout/*` (sidebar, top bar, bottom tab bar, command search, quick add), `components/cards/*` (payment card art, network/bank marks).

## Patterns
- Section tint via `text-cat-*`; icons from lucide.
- Overlay pattern: dialog on desktop, drawer/sheet on mobile.
- Toasts with sonner; copy with 30 s clipboard clear.
- Sensitive values masked by default; global `maskByDefault` preference and a top-bar `privacy-toggle`.
- `press` utility class for press feedback; `min-h-14`, `h-11 md:h-9` pattern for 44px touch targets **[V]**.

## Inconsistencies to check **[I]**
- `src/design-system` and `src/design-data` exist beside `components/`; relationship unknown.
- `CLAUDE.md` forbids arbitrary colors; spot-check `components/` for `[#…]` / inline styles (not done).
