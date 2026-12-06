# Shared Documents — `/shared`

**Purpose:** Manage outgoing share links: see status, activity, revoke.
**Source:** `shared-view.tsx` (238 lines) **[V]**.

## Current functionality
- Tabs **Active / History**, search by recipient, URL or document title **[V]**.
- Stats (`share-stats`), rows, detail sheet, revoke dialog, copy-link button, expiry meter, status badge, empty state **[V names]**.
- Server state with retry (`useShareViews`: `serverState`, `serverError`, `refresh`, `revoke`); offline/error banner (CloudOff, RotateCw) **[V]**.
- Share model: link (url, createdAt, expiresAt, allowDownload, views, recipient), documentIds, fileIds, status active/expired/revoked, activity created/viewed/downloaded with device & location **[V types]**.
- Server API: `POST /api/shares`, `/api/shares/[id]/revoke`, `/api/shares/access` (public) **[V]**.

## Strengths
Real revocation and activity; offline-aware.

## Problems
Creating a share happens elsewhere (Documents), so this page is read/manage only; user can't create from here **[I]**.

## Missing
"Expiring soon" signal, share-all-active-count on dashboard, extend expiry.

## Recommendations
Add Extend / Re-share action on History rows; show active-share count in dashboard Vault-health tile.

## Visual
Status badge + expiry meter are good; keep neutral tint (`cat-identity`).

## Mobile
Detail as bottom sheet (present). Check URL truncation at 375px.

## Priority / complexity
P2 · S–M.
