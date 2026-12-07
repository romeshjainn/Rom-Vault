"use client";

import type { NoteItem } from "@/lib/types";
import { NoteDetail } from "@/components/notes/note-detail";
import { NoteEditor } from "@/components/notes/note-editor";

export type FormState = { open: boolean; key: number; editingId?: string; seed?: Partial<NoteItem> };

type NotesOverlaysProps = {
  detail: NoteItem | null;
  detailOpen: boolean;
  onDetailOpenChange: (open: boolean) => void;
  onEdit: (id: string) => void;
  onRequestDelete: (note: NoteItem) => void;
  onTogglePin: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onToggleArchive: (id: string) => void;
  onToggleChecklist: (id: string, itemId: string) => void;
  onTagApply: (tag: string, note: NoteItem) => void;
  onCategoryApply: (category: string, note: NoteItem) => void;
  form: FormState;
  editing?: NoteItem;
  allTags: string[];
  allCategories: string[];
  onFormOpenChange: (open: boolean) => void;
  onCreate: (note: NoteItem) => void;
  onUpdate: (note: NoteItem) => void;
};

export function NotesOverlays({
  detail,
  detailOpen,
  onDetailOpenChange,
  onEdit,
  onRequestDelete,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onToggleChecklist,
  onTagApply,
  onCategoryApply,
  form,
  editing,
  allTags,
  allCategories,
  onFormOpenChange,
  onCreate,
  onUpdate,
}: NotesOverlaysProps) {
  return (
    <>
      <NoteDetail
        note={detail}
        open={detailOpen}
        onOpenChange={onDetailOpenChange}
        onEdit={() => detail && onEdit(detail.id)}
        onDelete={() => detail && onRequestDelete(detail)}
        onTogglePin={() => detail && onTogglePin(detail.id)}
        onToggleFavorite={() => detail && onToggleFavorite(detail.id)}
        onToggleArchive={() => detail && onToggleArchive(detail.id)}
        onToggleChecklist={(itemId) => detail && onToggleChecklist(detail.id, itemId)}
        onTagClick={(tag) => detail && onTagApply(tag, detail)}
        onCategoryClick={(category) => detail && onCategoryApply(category, detail)}
      />
      <NoteEditor
        key={form.key}
        open={form.open}
        onOpenChange={onFormOpenChange}
        editingId={form.editingId}
        note={editing}
        seed={form.seed}
        allTags={allTags}
        allCategories={allCategories}
        onCreate={onCreate}
        onUpdate={onUpdate}
      />
    </>
  );
}
