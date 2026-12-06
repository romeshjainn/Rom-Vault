# Responsiveness Audit

**Not browser-verified.** Findings are from code (`bottom-tab-bar.tsx`, `dashboard-view.tsx`, toolbars).

## Verified in code **[V]**
- Mobile bottom tab bar: Home, Documents, Cards, Passwords, centered Add FAB (`size-14`), Menu sheet → rest of navigation. Tabs `min-h-14`.
- Desktop: `app-sidebar` with grouped nav (`navGroups`), top bar with command search, quick add, privacy toggle, sync status, theme, account.
- Touch-target pattern `h-11 md:h-9` in toolbars/buttons (≥44px mobile, compact desktop).
- Dashboard grid: 1 column → `lg` two columns (`minmax(0,1fr) 20rem`, `xl` 22rem).
- Android back-button handling (`android-back-handler`), safe theme-color sync.
- Overlays: Sheets/Drawers for detail and forms.

## Risks to check in a browser **[I]**
| Area | Concern |
|---|---|
| Bottom bar | Money, Bills & Dates, Vehicles, Notes, Shared hidden behind Menu; two taps to reach bills |
| Carousels (cards, bank, vehicle) | Horizontal swipe vs vertical scroll; page-level horizontal overflow |
| Long values | Account numbers, URLs (share links), emails truncation at 375px |
| Documents toolbar | Chips + sort + select mode crowding |
| Date pickers | Should open as drawers on mobile |
| Keyboard | Notes editor and Quick update inputs may be hidden by the on-screen keyboard |
| Share viewer | Public page on recipient devices |

## Test matrix (to run once logged in)
375×812, 768×1024, 1280×800 · light & dark · empty / loaded / loading · reduced motion.
