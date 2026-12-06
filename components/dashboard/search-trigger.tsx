"use client";

export function openSearch() {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
}

export function SearchTrigger({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-label="Search your vault" className={className} onClick={openSearch}>
      {children}
    </button>
  );
}
