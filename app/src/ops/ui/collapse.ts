import { useCallback, useState } from 'react';

/**
 * Which material-list groups a person has collapsed, remembered in this browser for that person only.
 * Nobody else's view changes. Keys look like "<sector>:<list>:<group>".
 */
const keyFor = (personId: string) => `jjcon.collapsed.${personId}`;

function load(personId: string): Set<string> {
  try {
    const raw = localStorage.getItem(keyFor(personId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function useCollapsed(personId: string) {
  const [closed, setClosed] = useState(() => load(personId));
  const toggle = useCallback((key: string) => {
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      try { localStorage.setItem(keyFor(personId), JSON.stringify([...next])); } catch { /* still works for this visit */ }
      return next;
    });
  }, [personId]);
  return { isCollapsed: (key: string) => closed.has(key), toggle };
}
