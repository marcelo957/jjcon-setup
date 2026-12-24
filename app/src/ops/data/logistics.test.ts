import { blockState, contentPrint } from './content';
import { byLogistics, logisticsLabel } from './logistics';
import { OpsStore } from './store';
import type { MatRow } from './types';

const line = (item: string, more: Partial<MatRow> = {}) => ({ row: { id: item, item, qty: 1, checked: false, ...more } });

describe('Packing details on material lines', () => {
  it('labels box, pallet and truck, and reads empty as not assigned', () => {
    expect(logisticsLabel('box', '12')).toBe('Box 12');
    expect(logisticsLabel('pallet', ' 3 ')).toBe('Pallet 3');
    expect(logisticsLabel('truck', 'T Red')).toBe('T Red');
    expect(logisticsLabel('box', '')).toBeNull();
  });

  it('groups lines by truck in the colour order, by box in number order, unassigned last', () => {
    const lines = [line('a', { truck: 'T Blue' }), line('b'), line('c', { truck: 'T Red' }), line('d', { truck: 'T Blue' })];
    expect(byLogistics(lines, 'truck').map((b) => [b.name, b.lines.map((l) => l.row.id).join('')])).toEqual([['T Red', 'c'], ['T Blue', 'ad'], ['Not assigned yet', 'b']]);
    const boxes = [line('x', { box: '10' }), line('y', { box: '2' }), line('z', { box: '2A' })];
    expect(byLogistics(boxes, 'box').map((b) => b.name)).toEqual(['Box 2', 'Box 2A', 'Box 10']);
  });

  it("doesn't count as content: status, \"last edited by\" and final lists are unaffected", () => {
    const st = new OpsStore(localStorage);
    const s = structuredClone(st.sector('pod-jjc')!);
    const print = contentPrint(s, 'mainMat');
    const state = blockState(s.blocks, 'mainMat');
    s.blocks.mainMat.rows.forEach((r, i) => { r.box = `${i + 1}`; r.pallet = '1'; r.truck = 'T Red'; });
    expect(contentPrint(s, 'mainMat')).toBe(print);
    expect(blockState(s.blocks, 'mainMat')).toEqual(state);
    // pod-jjc's main list is final in the demo: packing details still save, and nothing else changes
    expect(st.sector('pod-jjc')!.blocks.mainMat.final).toBeTruthy();
    st.saveSector('pod-jjc', (x) => { x.blocks.mainMat.rows[0].box = '7'; }, 'p-marcelo');
    expect(st.sector('pod-jjc')!.blocks.mainMat.rows[0].box).toBe('7');
  });
});
