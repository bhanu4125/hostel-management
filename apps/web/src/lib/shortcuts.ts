export interface ShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

/**
 * Check if a keyboard event matches a primary modifier + key (e.g. Cmd/Ctrl+K).
 */
export function isPrimaryShortcut(event: ShortcutEventLike, targetKey: string): boolean {
  return Boolean(event.ctrlKey || event.metaKey) && event.key.toLowerCase() === targetKey.toLowerCase();
}
