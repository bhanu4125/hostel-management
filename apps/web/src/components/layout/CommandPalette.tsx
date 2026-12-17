"use client";

import { useEffect, useMemo, useState } from "react";

export interface CommandPaletteItem {
  label: string;
  href: string;
}

export interface CommandPaletteProps {
  items: CommandPaletteItem[];
  onNavigate: (href: string) => void;
}

/**
 * Cmd/Ctrl+K command palette over the role-filtered navigation: fuzzy-free
 * substring filter, arrow-key selection, Enter to go, Escape to close.
 */
export function CommandPalette({ items, onNavigate }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) || item.href.toLowerCase().includes(needle),
    );
  }, [items, query]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
        setQuery("");
        setActiveIndex(0);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  function choose(href: string): void {
    setOpen(false);
    setQuery("");
    onNavigate(href);
  }

  function handleInputKeyDown(event: React.KeyboardEvent): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[activeIndex] ?? filtered[0];
      if (target) choose(target.href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setQuery("");
          setActiveIndex(0);
        }}
        className="rounded-sm border border-hairline px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent"
      >
        Search <kbd className="font-mono text-xs">⌘K</kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-24"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-lg rounded-md border border-hairline bg-surface shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Jump to a section…"
              aria-label="Search commands"
              className="w-full border-b border-hairline bg-transparent px-4 py-3 text-sm placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-accent"
            />
            {filtered.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-ink-muted">No matching sections.</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto py-1.5">
                {filtered.map((item, index) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => choose(item.href)}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={`block w-full px-4 py-2 text-left text-sm ${
                        index === activeIndex ? "bg-surface-secondary font-medium" : ""
                      }`}
                    >
                      {item.label}
                      <span className="ml-2 font-mono text-xs text-ink-muted">{item.href}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
