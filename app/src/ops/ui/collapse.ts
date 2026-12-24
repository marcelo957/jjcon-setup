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

export type MatView = 'items' | 'truck' | 'pallet' | 'box';

/** How a person looks at material lists (by item, or by truck, pallet or box), remembered on this device for them. */
export function useMatView(personId: string): [MatView, (v: MatView) => void] {
  const key = `jjcon.matview.${personId}`;
  const [view, setView] = useState<MatView>(() => {
    try { const v = localStorage.getItem(key); return v === 'truck' || v === 'pallet' || v === 'box' ? v : 'items'; } catch { return 'items'; }
  });
  const set = useCallback((v: MatView) => {
    setView(v);
    try { localStorage.setItem(key, v); } catch { /* still works for this visit */ }
  }, [key]);
  return [view, set];
}
