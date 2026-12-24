import { PLAN_KINDS } from './meta';
import { chunkRows, fieldLists, fieldProgress, fieldTabs, packetPages, type PacketRow } from './packet';
import { opsStore } from './store';

const sector = (id: string) => structuredClone(opsStore().sector(id)!);

describe('Field content', () => {
  it('gives a sector one tab per kind of thing it has', () => {
    expect(fieldTabs(sector('customer')).map((t) => t.id)).toEqual(['floorplan', 'materials', 'steps']);
    const s = sector('customer');
    s.blocks.mainMat.on = false; s.blocks.netMat.on = false;
    s.blocks.info.on = true;
    expect(fieldTabs(s).map((t) => t.label)).toEqual(['Floorplan', 'Information', 'Instructions']);
  });

  it('shows whatever is written, and says so when a list is empty', () => {
    const s = sector('customer');
    s.blocks.mainMat.rows = [];
    const [main, net] = fieldLists(s, 'Diego');
    expect(main.rows).toBeNull();
    expect(main.notice?.title).toBe('No material list yet');
    expect(net.rows?.length).toBeGreaterThan(0);
    expect(fieldProgress(s, 'Diego')!.total).toBe(net.rows!.length);
  });
});

describe('Packet pages', () => {
  it('prints every plan page, the material list and the instructions', () => {
    const s = sector('customer');
    const pages = packetPages(s, "D'Andre");
    expect(pages.map((p) => p.kind)).toEqual(['plan', 'plan', 'plan', 'rows', 'steps']);
    const mat = pages[3];
    expect(mat.kind === 'rows' && mat.sign && !mat.notice).toBe(true);
  });

  it('prints a notice in place of anything missing', () => {
    const s = sector('customer');
    const key = PLAN_KINDS.find((k) => s.plans[k.key].required)!;
    delete s.plans[key.key].file;
    s.blocks.instr.steps = [];
    const pages = packetPages(s, 'Diego');
    const plan = pages.find((p) => p.kind === 'plan' && p.sheet === key.name);
    expect(plan?.kind === 'plan' && plan.notice?.title).toMatch(/^No PDF uploaded/);
    const steps = pages.find((p) => p.kind === 'steps');
    expect(steps?.kind === 'steps' && steps.notice?.title).toBe('No instructions yet');
  });

  it('marks written pages not final until the block is locked', () => {
    const s = sector('customer');
    delete s.blocks.instr.final;
    const steps = () => packetPages(s, 'Diego').find((p) => p.kind === 'steps');
    expect(steps()?.kind === 'steps' && steps()!.notFinal).toBe(true);
    s.blocks.instr.final = { by: 'p-marcelo', at: '2026-10-20T10:00:00.000Z' };
    expect(steps()?.kind === 'steps' && steps()!.notFinal).toBe(false);
  });

  it('still gives an empty sector one page', () => {
    const s = sector('customer');
    (Object.keys(s.plans) as (keyof typeof s.plans)[]).forEach((k) => { s.plans[k].required = false; });
    Object.values(s.blocks).forEach((b) => { b.on = false; });
    s.custom = [];
    expect(packetPages(s, 'Diego')).toEqual([{ kind: 'empty', sheet: 'Packet' }]);
  });

  it('never leaves a group heading alone at the foot of a page', () => {
    const rows: PacketRow[] = [];
    for (let g = 0; g < 3; g++) {
      rows.push({ group: true, item: `Group ${g}` });
      for (let i = 0; i < 6; i++) rows.push({ group: false, item: `Item ${g}.${i}`, qty: '1' });
    }
    const pages = chunkRows(rows, 300);
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((p) => expect(p[p.length - 1].group).toBe(false));
    expect(pages.flat()).toHaveLength(rows.length);
  });
});

describe('PDF blocks travel with the floorplans', () => {
  const file = (name: string, pages = 1) => ({ id: `f-${name}`, name: `${name}.pdf`, size: 1, pages, uploadedAt: '2026-12-01T00:00:00.000Z' });
  // Podium Jiu-Jitsu Con: plans G, A, C, a material list and instructions. Add a checklist, then two PDF blocks.
  const withBlocks = () => {
    const s = sector('pod-jjc');
    s.custom = [
      { id: 'cb-list', kind: 'checklist', name: 'Spare parts', on: true, rows: [{ id: 'r', item: 'Bolts', qty: 4, checked: false }] },
      { id: 'cb-pdf1', kind: 'pdf', name: 'Rigging sheet', on: true, file: file('rigging', 2) },
      { id: 'cb-pdf2', kind: 'pdf', name: 'Fire plan', on: true }
    ];
    return s;
  };

  it('prints PDF blocks right after the plans, in the order they were added, before the lists and steps', () => {
    const sheets = packetPages(withBlocks(), 'D’Andre').map((p) => p.sheet);
    const firstOf = (name: string) => sheets.indexOf(name);
    const lastPlan = sheets.lastIndexOf('Sign Banners');
    expect(sheets.slice(lastPlan + 1, lastPlan + 4)).toEqual(['Rigging sheet', 'Rigging sheet', 'Fire plan']);
    expect(firstOf('Fire plan')).toBeLessThan(firstOf('Material list'));
    expect(firstOf('Material list')).toBeLessThan(firstOf('Setup instructions'));
    expect(firstOf('Setup instructions')).toBeLessThan(firstOf('Spare parts'));
  });

  it('shows PDF blocks on the phone’s Floorplan tab, not under Information', () => {
    const s = withBlocks();
    s.blocks.info.on = false; s.blocks.link.on = false;
    expect(fieldTabs(s).map((t) => t.id)).toEqual(['floorplan', 'materials', 'steps']);
    // A sector with no floorplans but a PDF block still gets the Floorplan tab for it.
    Object.values(s.plans).forEach((p) => { p.required = false; });
    s.noFloorplans = true;
    expect(fieldTabs(s)[0].id).toBe('floorplan');
  });
});

describe('Material list groups in the packet', () => {
  const line = (n: number) => ({ group: false as const, item: `Item ${n}`, qty: '1' });
  const lines = (from: number, count: number) => Array.from({ length: count }, (_, i) => line(from + i));

  it('prints the list\'s own lines first, then each group under its heading, empty groups left out', () => {
    const s = sector('customer');
    const m = s.blocks.mainMat;
    m.groups = [{ id: 'g1', name: 'Service desk' }, { id: 'g2', name: 'Empty one' }];
    m.rows[0].group = 'g1';
    const page = packetPages(s, 'Marcelo').find((p) => p.kind === 'rows' && p.sheet === 'Material list')!;
    const headings = page.kind === 'rows' ? page.rows.filter((r) => r.group).map((r) => `${'sub' in r && r.sub ? '  ' : ''}${r.item}`) : [];
    expect(headings).toEqual(['Main materials', '  Service desk', 'Computers & network']);
    const rows = page.kind === 'rows' ? page.rows : [];
    const desk = rows.findIndex((r) => r.item === 'Service desk');
    expect(rows.slice(1, desk).every((r) => !r.group)).toBe(true);
    expect(rows[desk + 1].item).toBe(m.rows[0].item);
  });

  it('moves a group whole to the next page when it fits there, instead of splitting it', () => {
    const rows: PacketRow[] = [{ group: true, item: 'Main materials' }, { group: true, sub: true, item: 'A' }, ...lines(1, 10), { group: true, sub: true, item: 'B' }, ...lines(11, 5)];
    const pages = chunkRows(rows, 500);
    expect(pages).toHaveLength(2);
    expect(pages[1][0]).toEqual({ group: true, sub: true, item: 'B' });
    expect(pages[1]).toHaveLength(6);
  });

  it('still splits a group that is longer than a page', () => {
    const rows: PacketRow[] = [{ group: true, sub: true, item: 'Huge' }, ...lines(1, 20)];
    const pages = chunkRows(rows, 500);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flat().filter((r) => !r.group)).toHaveLength(20);
  });
});

describe('Packing columns in the packet', () => {
  it('prints box, pallet and truck on material list pages only', () => {
    const s = sector('bagline');
    s.blocks.mainMat.on = true;
    s.blocks.mainMat.rows = [{ id: 'r1', item: 'Folding table', qty: 2, checked: false, box: '12', pallet: '3', truck: 'T Red' }, { id: 'r2', item: 'Chairs', qty: 8, checked: false }];
    const pages = packetPages(s, 'Diego');
    const mat = pages.find((p) => p.kind === 'rows' && p.sheet === 'Material list')!;
    expect(mat).toMatchObject({ packing: true, sign: true, rows: expect.arrayContaining([expect.objectContaining({ item: 'Folding table', box: '12', pallet: '3', truck: 'T Red' })]) });
    const list = pages.find((p) => p.kind === 'rows' && p.sheet === 'Bag contents')!;
    expect(list).not.toHaveProperty('packing');
  });
});
