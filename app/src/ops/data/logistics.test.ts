import { blockState, contentPrint } from './content';
import { byLogistics, logisticsLabel, sortTrucks, truckLabel } from './logistics';
import { OpsStore } from './store';
import type { MatRow } from './types';

const line = (item: string, more: Partial<MatRow> = {}) => ({ row: { id: item, item, qty: 1, checked: false, ...more } });

describe('Packing details on material lines', () => {
  it('labels box, pallet and truck, and reads empty as not assigned', () => {
    expect(logisticsLabel('box', '12')).toBe('Box 12');
    expect(logisticsLabel('pallet', ' 3 ')).toBe('Pallet 3');
    const trucks = [{ id: 'tr-a', number: 1 }, { id: 'tr-b', number: 2, color: 'Red' }];
    expect(logisticsLabel('truck', 'tr-a', trucks)).toBe('T1');
    expect(logisticsLabel('truck', 'tr-b', trucks)).toBe('T2 · Red');
    expect(logisticsLabel('truck', 'tr-gone', trucks)).toBeNull();
    expect(logisticsLabel('box', '')).toBeNull();
  });

  it('groups lines by truck in load order, by box in number order, unassigned last', () => {
    const trucks = [{ id: 'tr-blue', number: 2, color: 'Blue' }, { id: 'tr-red', number: 1, color: 'Red' }];
    const lines = [line('a', { truck: 'tr-blue' }), line('b'), line('c', { truck: 'tr-red' }), line('d', { truck: 'tr-blue' }), line('e', { truck: 'tr-removed' })];
    expect(byLogistics(lines, 'truck', trucks).map((b) => [b.name, b.lines.map((l) => l.row.id).join('')])).toEqual([['T1 · Red', 'c'], ['T2 · Blue', 'ad'], ['Not assigned yet', 'be']]);
    const boxes = [line('x', { box: '10' }), line('y', { box: '2' }), line('z', { box: '2A' })];
    expect(byLogistics(boxes, 'box').map((b) => b.name)).toEqual(['Box 2', 'Box 2A', 'Box 10']);
  });

  it("doesn't count as content: status, \"last edited by\" and final lists are unaffected", () => {
    const st = new OpsStore(localStorage);
    const s = structuredClone(st.sector('pod-jjc')!);
    const print = contentPrint(s, 'mainMat');
    const state = blockState(s.blocks, 'mainMat');
    s.blocks.mainMat.rows.forEach((r, i) => { r.box = `${i + 1}`; r.pallet = '1'; r.truck = 'tr-red'; });
    expect(contentPrint(s, 'mainMat')).toBe(print);
    expect(blockState(s.blocks, 'mainMat')).toEqual(state);
    // pod-jjc's main list is final in the demo: packing details still save, and nothing else changes
    expect(st.sector('pod-jjc')!.blocks.mainMat.final).toBeTruthy();
    st.saveSector('pod-jjc', (x) => { x.blocks.mainMat.rows[0].box = '7'; }, 'p-marcelo');
    expect(st.sector('pod-jjc')!.blocks.mainMat.rows[0].box).toBe('7');
  });

  it('keeps one shared truck list: numbered in load order, colour added later, removing clears its lines', () => {
    const st = new OpsStore(localStorage);
    const t1 = st.addTruck();
    const t2 = st.addTruck();
    expect(sortTrucks(st.get().trucks).map(truckLabel)).toEqual(['T1', 'T2']);
    st.saveSector('customer', (x) => { x.blocks.mainMat.rows[0].truck = t2; x.blocks.netMat.rows[0] && (x.blocks.netMat.rows[0].truck = t2); }, 'p-marcelo');
    st.updateTruck(t2, { color: ' Red ', note: 'Plate ABC-123' });
    st.updateTruck(t1, { number: 3 });
    st.updateTruck(t1, { number: 0 }); // not a number a truck can have: ignored
    expect(sortTrucks(st.get().trucks).map(truckLabel)).toEqual(['T2 · Red', 'T3']);
    expect(st.get().trucks!.find((t) => t.id === t2)!.note).toBe('Plate ABC-123');
    st.updateTruck(t2, { color: '' });
    expect(st.get().trucks!.find((t) => t.id === t2)!.color).toBeUndefined();
    expect(st.addTruck() && sortTrucks(st.get().trucks).at(-1)!.number).toBe(4);
    st.removeTruck(t2);
    expect(st.get().trucks!.some((t) => t.id === t2)).toBe(false);
    expect(st.get().sectors.every((s) => [...s.blocks.mainMat.rows, ...s.blocks.netMat.rows].every((r) => r.truck !== t2))).toBe(true);
  });
});
