import { Link2, StickyNote, type LucideIcon } from "lucide-react";
import type { ChecklistItem, NoteItem, NoteType } from "@/lib/types";
import { charCount, normalizeTag, normalizeTags, TEXT_LIMITS, validateLength, validateNotes, validateTags } from "@/lib/validation/text";
import { isSafeUrl, normalizeUrl as normalizeSafeUrl, validateUrl } from "@/lib/validation/url";

export { normalizeTag };

export const noteTypes: Record<NoteType, { label: string; plural: string; icon: LucideIcon }> = {
  note: { label: "Note", plural: "Notes", icon: StickyNote },
  link: { label: "Link", plural: "Links", icon: Link2 },
};

export const noteTypeIds = Object.keys(noteTypes) as NoteType[];

export type NoteView = "all" | "pinned" | "favorites" | "archived";
export type NoteTypeFilter = NoteType | "all";
export type NoteSort = "updated" | "created" | "title";

export const noteViews: Record<NoteView, string> = {
  all: "All",
  pinned: "Pinned",
  favorites: "Favorites",
  archived: "Archived",
};

export const noteViewIds = Object.keys(noteViews) as NoteView[];

export const noteSorts: Record<NoteSort, { label: string; meta: string }> = {
  updated: { label: "Last edited", meta: "Recently edited first" },
  created: { label: "Date added", meta: "Newest first" },
  title: { label: "Title", meta: "A to Z" },
};

export const noteSortIds = Object.keys(noteSorts) as NoteSort[];

export const NOTE_LIMITS = {
  title: TEXT_LIMITS.title,
  content: TEXT_LIMITS.notes,
  siteName: 80,
  category: 40,
  checklistItems: 100,
  checklistItem: 300,
} as const;

export function domainOf(url?: string) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function pathOf(url?: string) {
  if (!url) return "";
  try {
    const path = new URL(url).pathname;
    return path === "/" ? "" : path;
  } catch {
    return "";
  }
}

export function normalizeUrl(value: string) {
  return normalizeSafeUrl(value) ?? undefined;
}

export function looksLikeUrl(value: string) {
  const trimmed = value.trim();
  return Boolean(trimmed) && !/\s/.test(trimmed) && isSafeUrl(trimmed);
}

export function normalizeCategory(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function sameCategory(a?: string, b?: string) {
  return normalizeCategory(a ?? "").toLowerCase() === normalizeCategory(b ?? "").toLowerCase();
}

export function inView(note: NoteItem, view: NoteView) {
  if (view === "archived") return Boolean(note.archived);
  if (note.archived) return false;
  if (view === "pinned") return note.pinned;
  if (view === "favorites") return Boolean(note.favorite);
  return true;
}

export function searchTokens(query: string) {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((token) => token.replace(/^#+/, ""))
    .filter(Boolean);
}

function haystack(note: NoteItem) {
  return [
    note.title,
    note.content ?? "",
    note.url ?? "",
    note.siteName ?? "",
    note.category ?? "",
    ...note.tags,
    ...(note.checklist ?? []).map((item) => item.text),
  ]
    .join("\n")
    .toLowerCase();
}

export function matchesQuery(note: NoteItem, query: string) {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return true;
  const text = haystack(note);
  return tokens.every((token) => text.includes(token));
}

export type NoteFilters = {
  query?: string;
  view?: NoteView;
  type?: NoteTypeFilter;
  tag?: string | null;
  category?: string | null;
};

export function filterNotes(notes: NoteItem[], { query = "", view = "all", type = "all", tag = null, category = null }: NoteFilters) {
  return notes.filter(
    (note) =>
      inView(note, view) &&
      (type === "all" || note.type === type) &&
      (!tag || note.tags.includes(tag)) &&
      (!category || sameCategory(note.category, category)) &&
      matchesQuery(note, query)
  );
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function sortNotes(notes: NoteItem[], sort: NoteSort = "updated", { pinnedFirst = true }: { pinnedFirst?: boolean } = {}) {
  const compare = (a: NoteItem, b: NoteItem) =>
    sort === "title"
      ? collator.compare(a.title, b.title) || b.updatedAt.localeCompare(a.updatedAt)
      : sort === "created"
        ? b.createdAt.localeCompare(a.createdAt)
        : b.updatedAt.localeCompare(a.updatedAt);
  return [...notes].sort((a, b) => (pinnedFirst ? Number(b.pinned) - Number(a.pinned) : 0) || compare(a, b));
}

export function viewCounts(notes: NoteItem[]) {
  const counts: Record<NoteView, number> = { all: 0, pinned: 0, favorites: 0, archived: 0 };
  for (const note of notes) for (const view of noteViewIds) if (inView(note, view)) counts[view]++;
  return counts;
}

export function tagsByUse(notes: NoteItem[]) {
  const uses = new Map<string, number>();
  notes.forEach((note) => note.tags.forEach((tag) => uses.set(tag, (uses.get(tag) ?? 0) + 1)));
  return [...uses.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
}

export function categoriesByUse(notes: NoteItem[]) {
  const uses = new Map<string, { label: string; count: number }>();
  for (const note of notes) {
    const label = normalizeCategory(note.category ?? "");
    if (!label) continue;
    const key = label.toLowerCase();
    const entry = uses.get(key);
    uses.set(key, { label: entry?.label ?? label, count: (entry?.count ?? 0) + 1 });
  }
  return [...uses.values()].sort((a, b) => b.count - a.count || collator.compare(a.label, b.label)).map((entry) => entry.label);
}

export function checklistProgress(list?: ChecklistItem[]) {
  const items = list ?? [];
  return { done: items.filter((item) => item.done).length, total: items.length };
}

export function toggleChecklistItem(note: NoteItem, itemId: string, now: string): NoteItem {
  return {
    ...note,
    checklist: (note.checklist ?? []).map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)),
    updatedAt: now,
  };
}

export type TextSegment = { kind: "text"; value: string } | { kind: "link"; value: string; href: string };

const LINK_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
const TRAILING = /[.,;:!?'")\]}]+$/;

export function linkify(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let last = 0;
  const push = (value: string) => {
    if (!value) return;
    const previous = segments[segments.length - 1];
    if (previous?.kind === "text") previous.value += value;
    else segments.push({ kind: "text", value });
  };
  for (const match of text.matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    let candidate = match[0].replace(TRAILING, "");
    const rest = match[0].slice(candidate.length);
    if (rest.startsWith(")") && candidate.split("(").length > candidate.split(")").length) candidate += ")";
    const href = normalizeSafeUrl(candidate);
    push(text.slice(last, start));
    if (href) segments.push({ kind: "link", value: candidate, href });
    else push(candidate);
    last = start + candidate.length;
  }
  push(text.slice(last));
  return segments;
}

export type NoteDraft = {
  type: NoteType;
  title: string;
  url: string;
  siteName: string;
  content: string;
  checklist: ChecklistItem[];
  tags: string[];
  category: string;
  pinned: boolean;
  favorite: boolean;
};

export function draftFromNote(note?: Partial<NoteItem>): NoteDraft {
  return {
    type: note?.type ?? "note",
    title: note?.title ?? "",
    url: note?.url ?? "",
    siteName: note?.siteName ?? "",
    content: note?.content ?? "",
    checklist: (note?.checklist ?? []).map((item) => ({ ...item })),
    tags: [...(note?.tags ?? [])],
    category: note?.category ?? "",
    pinned: note?.pinned ?? false,
    favorite: note?.favorite ?? false,
  };
}

function canonical(draft: NoteDraft) {
  const isLink = draft.type === "link";
  return JSON.stringify([
    draft.type,
    draft.title.trim(),
    isLink ? draft.url.trim() : "",
    isLink ? draft.siteName.trim() : "",
    draft.content.trim(),
    isLink ? [] : draft.checklist.filter((item) => item.text.trim()).map((item) => [item.id, item.text.trim(), item.done]),
    normalizeTags(draft.tags),
    normalizeCategory(draft.category),
    draft.pinned,
    draft.favorite,
  ]);
}

export function sameDraft(a: NoteDraft, b: NoteDraft) {
  return canonical(a) === canonical(b);
}

export type NoteDraftErrors = Partial<Record<"url" | "title" | "content" | "checklist" | "siteName" | "category" | "tags", string>>;

export const NOTE_FIELD_ORDER = ["url", "title", "content", "checklist", "category", "tags", "siteName"] as const;

export function fallbackTitle(draft: NoteDraft) {
  if (draft.type === "link") {
    const url = normalizeUrl(draft.url);
    return url ? draft.siteName.trim() || domainOf(url) : "";
  }
  const firstLine = draft.content.trim().split("\n")[0]?.trim() ?? "";
  const source = firstLine || draft.checklist.find((item) => item.text.trim())?.text.trim() || "";
  return [...source].length > 60 ? `${[...source].slice(0, 57).join("")}…` : source;
}

export function validateDraft(draft: NoteDraft): NoteDraftErrors {
  const errors: NoteDraftErrors = {};
  const isLink = draft.type === "link";
  if (isLink) {
    const url = validateUrl(draft.url, { required: true });
    if (url) errors.url = url;
    const site = validateLength(draft.siteName, NOTE_LIMITS.siteName);
    if (site) errors.siteName = site;
  }
  const title = validateLength(draft.title, NOTE_LIMITS.title);
  if (title) errors.title = title;
  else if (!isLink && !draft.title.trim() && !fallbackTitle(draft)) errors.title = "Add a title, some text or a checklist item";
  const content = validateNotes(draft.content);
  if (content) errors.content = content;
  if (!isLink) {
    const items = draft.checklist.filter((item) => item.text.trim());
    if (items.length > NOTE_LIMITS.checklistItems) errors.checklist = `Keep it to ${NOTE_LIMITS.checklistItems} checklist items or fewer`;
    else if (items.some((item) => charCount(item.text.trim()) > NOTE_LIMITS.checklistItem))
      errors.checklist = `Checklist items can be up to ${NOTE_LIMITS.checklistItem} characters`;
  }
  const category = validateLength(draft.category, NOTE_LIMITS.category);
  if (category) errors.category = category;
  const tags = validateTags(draft.tags);
  if (tags) errors.tags = tags;
  return errors;
}

export function firstError(errors: NoteDraftErrors) {
  return NOTE_FIELD_ORDER.find((field) => errors[field]);
}

export function hasErrors(errors: NoteDraftErrors) {
  return firstError(errors) !== undefined;
}

export function applyDraft(base: Partial<NoteItem> | undefined, draft: NoteDraft, { id, now }: { id: string; now: string }): NoteItem {
  const isLink = draft.type === "link";
  const url = isLink ? normalizeUrl(draft.url) : undefined;
  const checklist = isLink ? [] : draft.checklist.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text);
  const next: NoteItem = {
    ...base,
    id,
    type: draft.type,
    title: draft.title.trim() || fallbackTitle(draft),
    tags: normalizeTags(draft.tags),
    pinned: draft.pinned,
    createdAt: base?.createdAt ?? now,
    updatedAt: now,
  };
  const optional: Partial<Record<keyof NoteItem, unknown>> = {
    content: draft.content.trim() || undefined,
    url,
    siteName: url ? draft.siteName.trim() || undefined : undefined,
    checklist: checklist.length ? checklist : undefined,
    category: normalizeCategory(draft.category) || undefined,
    favorite: draft.favorite || undefined,
  };
  const record = next as Record<string, unknown>;
  for (const [key, value] of Object.entries(optional)) {
    if (value === undefined) delete record[key];
    else record[key] = value;
  }
  return next;
}

export type EditorSync = "in-sync" | "adopt" | "conflict" | "deleted";

export function editorSync(base: NoteItem | undefined, live: NoteItem | undefined, draft: NoteDraft): EditorSync {
  if (!base) return "in-sync";
  if (!live) return "deleted";
  const baseDraft = draftFromNote(base);
  const liveDraft = draftFromNote(live);
  if (sameDraft(baseDraft, liveDraft)) return "in-sync";
  if (sameDraft(draft, baseDraft) || sameDraft(draft, liveDraft)) return "adopt";
  return "conflict";
}
