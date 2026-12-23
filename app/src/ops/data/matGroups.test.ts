import { blockState } from './content';
import { addGroup, editSection, matSections, moveGroup, moveRow, placeGroup, placeRow, removeGroup, renameGroup } from './matGroups';
import type { Blocks, MatBlock } from './types';

const row = (id: string, group?: string) => ({ id, item: `Item ${id}`, qty: 1, checked: false, ...(group ? { group } : {}) });
const list = (): MatBlock => ({ on: true, rows: [row('a'), row('b'), row('c')] });
const ids = (b: MatBlock) => matSections(b).map((s) => [s.name, s.rows.map((r) => r.id).join('')]);

describe('Material list groups', () => {
  it('leaves a list without groups exactly as a flat list', () => {
    const b = list();
    expect(matSections(b)).toEqual([{ id: null, name: '', rows: b.rows }]);
    editSection(b, null, (rows) => { rows.push(row('d')); });
    expect(b.rows.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(b.groups).toBeUndefined();
    expect(b.rows.every((r) => !('group' in r))).toBe(true);
  });

  it('adds, fills, renames and reorders groups; the list\'s own lines stay first', () => {
    const b = list();
    addGroup(b, { id: 'g1', name: 'Mat Area' });
    addGroup(b, { id: 'g2', name: 'Scoring Table' });
    expect(ids(b)).toEqual([['', 'abc'], ['Mat Area', ''], ['Scoring Table', '']]);
    moveRow(b, 'b', 'g2');
    editSection(b, 'g1', (rows) => { rows.push(row('d')); });
    expect(ids(b)).toEqual([['', 'ac'], ['Mat Area', 'd'], ['Scoring Table', 'b']]);
    renameGroup(b, 'g2', 'Scoring');
    moveGroup(b, 'g2', -1);
    expect(ids(b)).toEqual([['', 'ac'], ['Scoring', 'b'], ['Mat Area', 'd']]);
    expect(b.rows.map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('never deletes lines with a group: they move to another group or back to the list itself', () => {
    const b = list();
    addGroup(b, { id: 'g1', name: 'Mat Area' });
    addGroup(b, { id: 'g2', name: 'Warm-up' });
    moveRow(b, 'a', 'g1'); moveRow(b, 'b', 'g1');
    removeGroup(b, 'g1', 'g2');
    expect(ids(b)).toEqual([['', 'c'], ['Warm-up', 'ab']]);
    removeGroup(b, 'g2', null);
    expect(b.groups).toBeUndefined();
    expect(ids(b)).toEqual([['', 'cab']]); // moved lines join the end of the list
  });

  it('counts lines, not groups, toward the block having content', () => {
    const blocks = { mainMat: { on: true, rows: [], groups: [{ id: 'g1', name: 'Empty group' }] } } as unknown as Blocks;
    expect(blockState(blocks, 'mainMat').empty).toBe(true);
    editSection(blocks.mainMat, 'g1', (rows) => { rows.push(row('a')); });
    expect(blockState(blocks, 'mainMat')).toMatchObject({ empty: false, count: 1 });
    editSection(blocks.mainMat, 'g1', (rows) => { rows.splice(0, 1); });
    expect(blockState(blocks, 'mainMat').empty).toBe(true);
  });
});

describe('Reordering material lines and groups', () => {
  const grouped = () => {
    const b = list();
    addGroup(b, { id: 'g1', name: 'Mat Area' });
    addGroup(b, { id: 'g2', name: 'Scoring' });
    moveRow(b, 'b', 'g1'); moveRow(b, 'c', 'g2');
    editSection(b, 'g1', (rows) => { rows.push(row('d')); });
    return b; // list: a · Mat Area: b, d · Scoring: c
  };

  it('moves a line within its section, before another line or to the end', () => {
    const b = list();
    placeRow(b, 'c', null, 'a');
    expect(b.rows.map((r) => r.id)).toEqual(['c', 'a', 'b']);
    placeRow(b, 'c', null, null);
    expect(b.rows.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(b.groups).toBeUndefined();
  });

  it('moves a line into another group, out to the list, and keeps each section in order', () => {
    const b = grouped();
    placeRow(b, 'd', 'g2', 'c');
    expect(ids(b)).toEqual([['', 'a'], ['Mat Area', 'b'], ['Scoring', 'dc']]);
    placeRow(b, 'c', null, 'a');
    expect(ids(b)).toEqual([['', 'ca'], ['Mat Area', 'b'], ['Scoring', 'd']]);
    placeRow(b, 'a', 'g1', null);
    expect(ids(b)).toEqual([['', 'c'], ['Mat Area', 'ba'], ['Scoring', 'd']]);
  });

  it('moves a whole group with its lines', () => {
    const b = grouped();
    placeGroup(b, 'g2', 'g1');
    expect(ids(b)).toEqual([['', 'a'], ['Scoring', 'c'], ['Mat Area', 'bd']]);
    expect(b.rows.map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
    placeGroup(b, 'g2', null);
    expect(ids(b)).toEqual([['', 'a'], ['Mat Area', 'bd'], ['Scoring', 'c']]);
  });

  it('leaves a copy that lacks the line or group untouched', () => {
    const b = grouped();
    const before = JSON.stringify(b);
    placeRow(b, 'zzz', 'g1', null);
    placeRow(b, 'a', 'not-saved-yet', null);
    placeGroup(b, 'not-saved-yet', null);
    expect(JSON.stringify(b)).toBe(before);
  });
});
