import type { MatRow, Truck } from './types';

/**
 * Packing details on material-list lines: the box an item is packed in, the pallet that box sits on,
 * and the truck that pallet is loaded on. All optional; an empty one means not assigned yet. They
 * are reference information, not the list's content: they never change whether a list counts as
 * filled in, or the sector's status.
 *
 * Trucks come from the event's shared truck list: a line holds the truck's id, and the truck is
 * shown as "T1", or "T1 · Red" once its colour is known.
 */

export type LogisticsField = 'box' | 'pallet' | 'truck';
export const LOGISTICS: { key: LogisticsField; label: string }[] = [
  { key: 'box', label: 'Box' }, { key: 'pallet', label: 'Pallet' }, { key: 'truck', label: 'Truck' }
];

/** Colours to pick from for a truck; anything else can be typed. */
export const TRUCK_COLORS: { name: string; hex: string }[] = [
  { name: 'Red', hex: '#d32f2f' }, { name: 'Blue', hex: '#1e5bb8' }, { name: 'Green', hex: '#2e7d32' }, { name: 'Yellow', hex: '#f2c200' },
  { name: 'Orange', hex: '#ef6c00' }, { name: 'Purple', hex: '#7b3fa6' }, { name: 'White', hex: '#ffffff' }, { name: 'Black', hex: '#222222' },
  { name: 'Gray', hex: '#8a8a8a' }, { name: 'Silver', hex: '#c0c4c8' }, { name: 'Brown', hex: '#7a4a24' }
];

/** The dot colour for a truck's colour: one from the list, or any colour name the browser knows. */
export function colorHex(color?: string): string | undefined {
  const c = color?.trim();
  if (!c) return undefined;
  const known = TRUCK_COLORS.find((x) => x.name.toLowerCase() === c.toLowerCase());
  if (known) return known.hex;
  return typeof CSS !== 'undefined' && CSS.supports?.('color', c) ? c : undefined;
}

export const sortTrucks = (trucks: Truck[] = []) => [...trucks].sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
export const truckLabel = (t: Truck) => `T${t.number}${t.color?.trim() ? ` · ${t.color.trim()}` : ''}`;
export const findTruck = (trucks: Truck[] | undefined, id?: string) => (id ? trucks?.find((t) => t.id === id) : undefined);

/** "Box 12", "Pallet 3", "T1 · Red"; null when not assigned (or the truck is no longer on the list). */
export function logisticsLabel(field: LogisticsField, value?: string, trucks: Truck[] = []): string | null {
  const v = value?.trim();
  if (!v) return null;
  if (field === 'truck') { const t = findTruck(trucks, v); return t ? truckLabel(t) : null; }
  return `${field === 'box' ? 'Box' : 'Pallet'} ${v}`;
}

export const NOT_ASSIGNED = 'Not assigned yet';

/** Lines bucketed by one packing field (e.g. what's on each truck), trucks in load order, others in number order, unassigned last. */
export function byLogistics<T extends { row: MatRow }>(lines: T[], field: LogisticsField, trucks: Truck[] = []): { key: string | null; name: string; lines: T[] }[] {
  const buckets = new Map<string, T[]>();
  const none: T[] = [];
  lines.forEach((l) => {
    const v = l.row[field]?.trim();
    if (!v || (field === 'truck' && !findTruck(trucks, v))) { none.push(l); return; }
    if (!buckets.has(v)) buckets.set(v, []);
    buckets.get(v)!.push(l);
  });
  const keys = [...buckets.keys()].sort(field === 'truck'
    ? (a, b) => findTruck(trucks, a)!.number - findTruck(trucks, b)!.number
    : (a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const out: { key: string | null; name: string; lines: T[] }[] = keys.map((k) => ({ key: k, name: logisticsLabel(field, k, trucks)!, lines: buckets.get(k)! }));
  if (none.length) out.push({ key: null, name: NOT_ASSIGNED, lines: none });
  return out;
}
