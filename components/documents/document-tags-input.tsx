"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { canAddTag, normalizeTag, TEXT_LIMITS } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inputClass } from "@/components/common/form-field";

type DocumentTagsInputProps = {
  id: string;
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
  error?: string | null;
};

export function DocumentTagsInput({ id, tags, suggestions, onChange, error }: DocumentTagsInputProps) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const message = draftError ?? error ?? null;
  const offered = suggestions.filter((tag) => !tags.includes(tag)).slice(0, 8);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function add(value: string) {
    if (!value.trim()) return;
    const problem = canAddTag(tags, value);
    if (problem) {
      setDraftError(problem);
      return;
    }
    onChange([...tags, normalizeTag(value)]);
    setDraft("");
    setDraftError(null);
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        Tags <span className="font-normal text-muted-foreground"> · optional</span>
      </label>

      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Added tags">
          {tags.map((tag) => (
            <li key={tag} className="flex h-11 items-center gap-0.5 rounded-md border bg-subtle pl-2.5 text-sm md:h-8">
              <span className="max-w-48 truncate">#{tag}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-md text-muted-foreground md:size-8"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((item) => item !== tag))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setDraftError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add(draft);
            }
          }}
          onBlur={() => {
            if (draft.trim() && !canAddTag(tags, draft)) add(draft);
          }}
          placeholder={tags.length ? "Add another tag" : "e.g. travel, family"}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={TEXT_LIMITS.tag + 2}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? errorId : hintId}
          className={inputClass}
        />
        <Button type="button" variant="outline" className="h-11 shrink-0 bg-card md:h-9" onClick={() => add(draft)} disabled={!draft.trim()}>
          <Plus aria-hidden />
          Add
        </Button>
      </div>

      {message ? (
        <p id={errorId} className="text-xs text-destructive">
          {message}
        </p>
      ) : (
        <p id={hintId} className="text-xs text-muted-foreground">
          Group documents across types. Press Enter to add. Up to {TEXT_LIMITS.tags}.
        </p>
      )}

      {offered.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Used before:</span>
          {offered.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => add(tag)}
              className="flex h-11 items-center rounded-md border border-dashed px-2.5 text-xs text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-7"
              aria-label={`Add tag ${tag}`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
