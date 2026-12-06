# Notes — `/notes`

**Purpose:** Free-form notes, saved links and checklists.
**Source:** `notes-view.tsx` (325 lines), `lib/notes.ts` **[V/I]**.

## Current functionality
- `NoteItem`: type note|link, title, content, url + siteName, tags, pinned, archived, favorite, checklist, category, `links` **[V types]**.
- Tabs, toolbar with filter groups, quick capture, rich editor with save status, **conflict banner** (sync conflict handling), link preview, linked text, suggestion chips **[I]**.
- Share inbox (`share-inbox-sync`): receives content shared into the app from Android **[I; `lib/share-inbox`]**.

## Strengths
Conflict-aware editing; link capture; checklists.

## Problems
Notes are plain stored text inside the encrypted envelope; with no secret-note flag, users may paste secrets (PINs) into regular notes **[V: no field found]**.

## Missing
"Secret" note masking, convert-checklist-item-to-reminder, attach files.

## Recommendations
Add per-note `masked` flag using existing mask UI; link note → entity via existing `links` UI (already a field).

## Visual
`cat-note` tint; pinned strip like Passwords' `pinned-strip` for consistency.

## Mobile
Quick capture is the right primary action; confirm keyboard doesn't cover editor toolbar **[I]**.

## Priority / complexity
P2 · S–M.
