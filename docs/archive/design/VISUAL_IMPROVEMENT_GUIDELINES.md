> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Visual Improvement Guidelines **[P]**

Scoped to concrete gaps; the visual language itself (calm indigo, hairline cards) is sound and should not be redesigned.

1. **Urgency is the only loud color.** Reserve `destructive`/`warning` for overdue/expiring items. On the dashboard this means the attention list is the single high-contrast element.
2. **Numbers.** Geist Mono + `tabular-nums` for amounts, card/account numbers and counts in KPI tiles. Verify balance tiles and `Amount` component do this.
3. **KPI tiles:** one number, one label, one actionable sub-line. Replace `Balance 72%` with an amount (maskable) and a short status.
4. **Detail views:** show a "Related" group at the bottom of every entity (cards, contacts, documents) with category-tinted icons — consistent with `components/relations`.
5. **Status chips:** unify expired/expiring/valid chips (`ExpiryStatus` tone) across Documents, Vehicles, Cards.
6. **Hero gradient discipline:** limit to the FAB and card art; do not extend to tiles (matches "no flashy gradients").
7. **Empty states:** every list should answer "what goes here" + one primary Add button (dashboard already does).
8. **Dark mode:** verify `--cat-*` contrast on `card` in dark (only light values were read for categories; dark values assumed to exist).
9. **Motion:** keep to 150–250 ms; confirm `prefers-reduced-motion` handling in `motion` usages (not audited).
10. **Density on desktop:** lists should use the right rail (detail) pattern at `lg`; Settings already does.

Validate everything above in a logged-in browser at 375/768/1280 before implementing.
