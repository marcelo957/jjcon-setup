import type { MatRow } from './types';

/**
 * Packing details on material-list lines: the box an item is packed in, the pallet that box sits on,
 * and the truck that pallet is loaded on. All optional; an empty one means not assigned yet. They
 * are reference information, not the list's content: they never change whether a list counts as
 * filled in, or the sector's status.
 */

export type LogisticsField = 'box' | 'pallet' | 'truck';
export const LOGISTICS: { key: LogisticsField; label: string }[] = [
  { key: 'box', label: 'Box' }, { key: 'pallet', label: 'Pallet' }, { key: 'truck', label: 'Truck' }
];

/** Trucks are known by "T" and their colour. */
export const TRUCKS: { name: string; color: string }[] = [
  { name: 'T Red', color: '#d32f2f' }, { name: 'T Blue', color: '#1e5bb8' }, { name: 'T Green', color: '#2e7d32' },
  { name: 'T Yellow', color: '#f2c200' }, { name: 'T Orange', color: '#ef6c00' }, { name: 'T Purple', color: '#7b3fa6' },
  { name: 'T White', color: '#ffffff' }, { name: 'T Black', color: '#222222' }, { name: 'T Gray', color: '#8a8a8a' }, { name: 'T Brown', color: '#7a4a24' }
];
export const truckColor = (name?: string) => TRUCKS.find((t) => t.name === name)?.color;

/** "Box 12", "Pallet 3", "T Red"; null when not assigned. */
export function logisticsLabel(field: LogisticsField, value?: string): string | null {
  const v = value?.trim();
  if (!v) return null;
  return field === 'truck' ? v : `${field === 'box' ? 'Box' : 'Pallet'} ${v}`;
}

export const NOT_ASSIGNED = 'Not assigned yet';

/** Lines bucketed by one packing field (e.g. what's on each truck), in natural order, unassigned last. */
export function byLogistics<T extends { row: MatRow }>(lines: T[], field: LogisticsField): { key: string | null; name: string; lines: T[] }[] {
  const buckets = new Map<string, T[]>();
  const none: T[] = [];
  lines.forEach((l) => {
    const v = l.row[field]?.trim();
    if (!v) { none.push(l); return; }
    if (!buckets.has(v)) buckets.set(v, []);
    buckets.get(v)!.push(l);
  });
  const order = (v: string) => (field === 'truck' ? TRUCKS.findIndex((t) => t.name === v) : -1);
  const keys = [...buckets.keys()].sort((a, b) => {
    const [oa, ob] = [order(a), order(b)];
    if (oa >= 0 || ob >= 0) return (oa < 0 ? 999 : oa) - (ob < 0 ? 999 : ob);
    return a.localeCompare(b, undefined, { numeric: true });
  });
  const out: { key: string | null; name: string; lines: T[] }[] = keys.map((k) => ({ key: k, name: logisticsLabel(field, k)!, lines: buckets.get(k)! }));
  if (none.length) out.push({ key: null, name: NOT_ASSIGNED, lines: none });
  return out;
}
