# Documents — `/documents`

**Purpose:** Store identity, vehicle, medical, insurance and other documents with numbers, expiry and attached files.
**Source:** `documents-view.tsx` (500 lines), `document-toolbar.tsx` **[V]**; other components **[I]** from names.

## Current functionality
- Search; filter chips: all, favorites, expired, attention, incomplete + per-type chips (shown only when count > 0) **[V]**.
- Sort via select (`documentSortLabels`) **[V]**.
- Multi-select with selection bar; share sheet (`share-document-sheet`); detail sheet; preview; dropzone; tags input; links field; groups/sets (`document.set`) **[I]**.
- Document model: type with per-type field specs, holder, number, issuer, issued/expires, custom fields, files (PDF/image, encrypted), tags, favorite, `reminderDays`, `links` **[V types]**.
- Deep links: `?new=1`, `?id=` **[V pattern]**.

## Strengths
Smart filters (`expired`, `attention`, `incomplete`) are exactly the right triage; per-document reminder window.

## Problems
- Expiry is flagged on this page only; it never reaches the dashboard.
- Vehicle papers live in a separate store (`vehicle.documents`).
- 500-line view: hard to maintain **[V]**.

## Missing
Bulk expiry-date entry, "documents expiring next 90 days" saved view, linking back from a document to its vehicle/account in the list row.

## Recommendations
Surface `attention` count on dashboard; show linked entities as chips on `document-card`; offer "add vehicle papers here" bridge.

## Visual
Document "face" art exists (`document-face.tsx`): ensure masked numbers by default in the thumbnail.

## Mobile
Selection bar and toolbar must stay thumb-reachable; filter chips horizontally scroll **[I]**.

## Priority / complexity
P2 · M (relations), P1 · S (dashboard link).
