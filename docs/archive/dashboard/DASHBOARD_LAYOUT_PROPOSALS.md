> **Archived and outdated.** Describes an earlier version of the app; see `CLAUDE.md` and `recommendation.md` instead.

# Dashboard Layout Proposals **[P]**

Three compositions, each built only from data in `DASHBOARD_STATISTICS.md`. Sketches are structural, not visual design.

## A — "Attention first" (single prioritized feed)
```
[ Greeting · privacy toggle ]
[ NEEDS ATTENTION  — merged list: overdue bills, bills ≤7d, expiries ≤30d ]
[ Quick actions: Add password · Add document · Mark bill paid ]
[ Net position | Security | Vault health ]   (compact tiles)
[ Recent ]
```
+ Answers "what do I do now?" in one scan; scales to empty ("All clear"). Calm.
− Merging bills and expiries needs a shared row type (new code); loses at-a-glance module breakdown.

## B — "Status board" (today's layout, enriched)
```
[ Bills due | Expiring | Security | Net ]  4 KPI tiles
[ Bills list + Due dates ]   [ Category list rail ]
[ Recent ]
```
+ Smallest change from current; familiar; cheap.
− More tiles = more noise; Category list stays redundant with nav; expiries get only a count unless a list is also added.

## C — "Sections by time horizon"
```
[ Overdue / Today ]
[ This week ]
[ This month: expiries ]
[ Vault health & Recent ] (collapsed)
```
+ Mirrors how people think about deadlines.
− Mostly empty for users with few dated items; hides money and security; most new UI.

## Comparison
| | A | B | C |
|---|---|---|---|
| New code | Medium | Small | Large |
| Empty-state quality | Excellent | Fair | Poor |
| Mobile (375px) fit | Excellent (one column) | Good (tiles wrap 2×2) | Good |
| Covers money + security | Yes, compact | Yes | Weak |
| Risk | Low | Lowest | Medium |

See `DASHBOARD_RECOMMENDATION.md`.
