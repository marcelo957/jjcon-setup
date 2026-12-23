import type { MatBlock, MatGroup, MatRow } from './types';

/**
 * Groups within a material list. A list with no groups is one flat set of lines, as it always was.
 * With groups, the lines in no group are still the list itself: they come first, straight under the
 * list's heading, and each group follows under its own heading, in the groups' order. Groups only arrange lines: what counts as content, and so a block's
 * status, is the lines alone, so an empty group counts for nothing.
 */

/** One section of a list: a group, or the list's own lines in no group (id null, no heading). */
export interface MatSection { id: string | null; name: string; rows: MatRow[] }

export const isGrouped = (b: Pick<MatBlock, 'groups'>) => !!b.groups?.length;

/** The list's sections in display order: its own lines first (possibly none), then each group. A flat list is one section. */
export function matSections(b: Pick<MatBlock, 'rows' | 'groups'>): MatSection[] {
  const groups = b.groups ?? [];
  if (!groups.length) return [{ id: null, name: '', rows: b.rows }];
  const known = new Set(groups.map((g) => g.id));
  const loose = b.rows.filter((r) => !r.group || !known.has(r.group));
  return [{ id: null, name: '', rows: loose }, ...groups.map((g) => ({ id: g.id, name: g.name, rows: b.rows.filter((r) => r.group === g.id) }))];
}

/** Lines in display order: the list's own lines, then group by group. Keeps the stored order matching what people see. */
function settle(b: MatBlock) {
  if (!isGrouped(b)) { b.rows.forEach((r) => { delete r.group; }); return; }
  b.rows = matSections(b).flatMap((s) => s.rows);
}

export function addGroup(b: MatBlock, group: MatGroup) {
  b.groups = [...(b.groups ?? []), group];
}

export function renameGroup(b: MatBlock, id: string, name: string) {
  const g = b.groups?.find((x) => x.id === id);
  if (g) g.name = name;
}

export function moveGroup(b: MatBlock, id: string, dir: -1 | 1) {
  const gs = b.groups ?? [];
  const i = gs.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= gs.length) return;
  [gs[i], gs[j]] = [gs[j], gs[i]];
  settle(b);
}

/** Remove a group. Its lines go to `moveTo` (another group's id) or, with null, to the list itself. Never deleted. */
export function removeGroup(b: MatBlock, id: string, moveTo: string | null) {
  b.rows.forEach((r) => {
    if (r.group !== id) return;
    if (moveTo) r.group = moveTo; else delete r.group;
  });
  b.groups = (b.groups ?? []).filter((g) => g.id !== id);
  if (!b.groups.length) delete b.groups;
  settle(b);
}

/** Move one line into a group (or out, with null); it goes to the end of that group. */
export function moveRow(b: MatBlock, rowId: string, to: string | null) {
  const i = b.rows.findIndex((r) => r.id === rowId);
  if (i < 0) return;
  const [r] = b.rows.splice(i, 1);
  if (to) r.group = to; else delete r.group;
  b.rows.push(r);
  settle(b);
}

/** Edit one section's lines with `fn` (add, change, remove, reorder), keeping every other section as it is. */
export function editSection(b: MatBlock, id: string | null, fn: (rows: MatRow[]) => void) {
  const sections = matSections(b);
  const target = sections.find((s) => s.id === id) ?? { id, name: '', rows: [] };
  const rows = [...target.rows];
  fn(rows);
  rows.forEach((r) => { if (id) r.group = id; else delete r.group; });
  const known = sections.some((s) => s.id === id);
  b.rows = [...sections.map((s) => (s.id === id ? rows : s.rows)), ...(known ? [] : [rows])].flat();
  settle(b);
}

/**
 * Put a line in `to` (a group id, or null for the list's own lines), just before line `beforeId`, or
 * at the end of that section when `beforeId` is null or not there. Unknown ids leave the list as it is,
 * so the same move can be applied to a copy that doesn't have a line or group yet.
 */
export function placeRow(b: MatBlock, rowId: string, to: string | null, beforeId: string | null) {
  if (to && !b.groups?.some((g) => g.id === to)) return;
  const from = b.rows.findIndex((r) => r.id === rowId);
  if (from < 0 || rowId === beforeId) return;
  const [r] = b.rows.splice(from, 1);
  if (to) r.group = to; else delete r.group;
  const at = beforeId ? b.rows.findIndex((x) => x.id === beforeId && (x.group ?? null) === to) : -1;
  if (at >= 0) b.rows.splice(at, 0, r); else b.rows.push(r);
  settle(b);
}

/** Put a group just before group `beforeId`, or last when null. Its lines move with it. */
export function placeGroup(b: MatBlock, groupId: string, beforeId: string | null) {
  const gs = b.groups ?? [];
  const from = gs.findIndex((g) => g.id === groupId);
  if (from < 0 || groupId === beforeId) return;
  const [g] = gs.splice(from, 1);
  const at = beforeId ? gs.findIndex((x) => x.id === beforeId) : -1;
  if (at >= 0) gs.splice(at, 0, g); else gs.push(g);
  settle(b);
}
