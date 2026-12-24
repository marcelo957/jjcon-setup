import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../../App';
import { AuthProvider } from '../../auth/AuthContext';
import { MockAuthService } from '../../auth/mockAuthService';
import { saveSession } from '../../auth/session';
import type { Role } from '../../auth/types';
import { opsStore } from '../data/store';
import { taskRows, toIsoDay } from '../data/tasks';

const PEOPLE: Record<Role, { personId: string; name: string; email: string }> = {
  admin: { personId: 'p-marcelo', name: 'Marcelo', email: 'marcelo@ibjjf.com' },
  editor: { personId: 'p-diego', name: 'Diego', email: 'diego@ibjjf.com' },
  crew: { personId: 'p-dandre', name: "D'Andre", email: 'jackson@ibjjf.com' }
};

async function renderAs(role: Role, path: string) {
  saveSession({ ...PEOPLE[role], role, keep: true, expiresAt: '2099-01-01T00:00:00.000Z' });
  render(
    <AuthProvider service={new MockAuthService({ latencyMs: 0 })}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
  await waitFor(() => expect(screen.queryByText('Loading JJCON SetUp…')).not.toBeInTheDocument());
  return userEvent.setup();
}

describe('Prep dashboard', () => {
  it('lists active sectors by group with their rollups', async () => {
    const user = await renderAs('admin', '/prep');
    expect(screen.getByRole('heading', { name: 'Prep dashboard' })).toBeInTheDocument();
    expect(screen.getByText('25 of 25 sectors shown')).toBeInTheDocument();
    expect(screen.queryByText('Empty Crate Return')).not.toBeInTheDocument();
    const row = screen.getByRole('button', { name: 'Podium World Master' }).closest('tr')!;
    const late = taskRows(opsStore().get(), toIsoDay(new Date())).filter((r) => r.sectorId === 'pod-wm' && r.late).length;
    expect(late).toBeGreaterThan(0);
    expect(within(row).getByText(`${late} late`)).toBeInTheDocument();
    expect(row).toHaveClass('row--late');
    await user.click(within(row).getByTitle(/2 of 4 required plans uploaded/));
    expect(screen.getByText('Required floorplans · Podium World Master')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Edit plan' })).toHaveLength(4);
  });

  it('leads with what is late, and filters to those sectors on click', async () => {
    const user = await renderAs('admin', '/prep');
    const rows = taskRows(opsStore().get(), toIsoDay(new Date()));
    const late = rows.filter((r) => r.late).length;
    const bar = screen.getByRole('region', { name: 'Deadlines' });
    await user.click(within(bar).getByRole('button', { name: new RegExp(`^${late} late`) }));
    const lateSectors = new Set(rows.filter((r) => r.late).map((r) => r.sectorId)).size;
    expect(screen.getByText(`${lateSectors} of 25 sectors shown`)).toBeInTheDocument();
  });

  it('filters to incomplete sectors', async () => {
    const user = await renderAs('admin', '/prep');
    await user.click(screen.getByRole('button', { name: 'Incomplete only' }));
    expect(screen.queryByRole('button', { name: 'Carpet' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'IBJJF Store' })).toBeInTheDocument();
  });

  it('shows what written blocks hold, with no status to set', async () => {
    await renderAs('admin', '/prep');
    expect(screen.queryByRole('button', { name: 'Mark ready' })).not.toBeInTheDocument();
    const s = opsStore().sector('rooms')!;
    const row = screen.getByRole('button', { name: 'Rooms' }).closest('tr')!;
    expect(within(row).getByText(`${s.blocks.mainMat.rows.length} items`)).toBeInTheDocument();
  });

  it('leaves Add sector and bulk actions out for crew', async () => {
    await renderAs('crew', '/prep');
    expect(screen.queryByRole('button', { name: 'Add sector' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark ready' })).not.toBeInTheDocument();
  });
});

describe('Sectors index', () => {
  it('archives a sector and restores it from the Archived tab', async () => {
    const user = await renderAs('admin', '/sectors');
    await user.click(screen.getByRole('button', { name: 'Archive Square' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive sector' }));
    expect(screen.getByRole('tab', { name: 'Archived 3' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getAllByRole('button', { name: 'Restore' })[2]);
    expect(screen.getByRole('tab', { name: 'Archived 2' })).toBeInTheDocument();
  });

  it('needs the sector name typed before deleting one with content', async () => {
    const user = await renderAs('admin', '/sectors');
    await user.click(screen.getByRole('button', { name: 'Delete Rooms' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('6 instruction steps')).toBeInTheDocument();
    const del = within(dialog).getByRole('button', { name: 'Delete permanently' });
    expect(del).toBeDisabled();
    await user.type(within(dialog).getByPlaceholderText('Rooms'), 'Rooms');
    await user.click(del);
    expect(opsStore().sector('rooms')).toBeUndefined();
  });
});

describe('Sector form', () => {
  it('creates a sector with the group’s default blocks', async () => {
    const user = await renderAs('admin', '/sectors/new');
    expect(screen.getByRole('button', { name: 'Create sector' })).toBeDisabled();
    await user.type(screen.getByLabelText('Sector name'), 'Warm-up Area');
    await user.click(screen.getByRole('switch', { name: /General Layout/ }));
    await user.click(screen.getByRole('button', { name: 'Create sector' }));
    expect(await screen.findByRole('heading', { name: 'Warm-up Area' })).toBeInTheDocument();
    expect(screen.getByText('No PDF uploaded · General Layout')).toBeInTheDocument();
  });

  it('warns before turning off a block that holds content, and keeps it', async () => {
    const user = await renderAs('admin', '/sectors/truss/edit');
    await user.click(screen.getByRole('switch', { name: /Instructions/ }));
    const dialog = screen.getByRole('dialog', { name: 'Turn off Instructions?' });
    expect(dialog).toHaveTextContent('already holds 7 numbered steps');
    await user.click(within(dialog).getByRole('button', { name: 'Turn off block' }));
    expect(screen.getByRole('switch', { name: /Instructions/ })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Content kept')).toBeInTheDocument();
  });

  it('adds a custom block while editing', async () => {
    const user = await renderAs('admin', '/sectors/square/edit');
    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /Text section/ }));
    await user.type(within(dialog).getByLabelText('Block name'), 'Shutdown plan');
    await user.click(within(dialog).getByRole('button', { name: 'Add block' }));
    expect(screen.getByText('New')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('heading', { name: 'Square' })).toBeInTheDocument();
    expect(opsStore().sector('square')!.custom.map((c) => c.name)).toEqual(['Shutdown plan']);
  });

  it('sends crew back to the sector page', async () => {
    await renderAs('crew', '/sectors/truss/edit');
    expect(screen.getByRole('heading', { name: 'Truss' })).toBeInTheDocument();
  });
});

describe('Sector page', () => {
  it('checks material off directly from desktop', async () => {
    const user = await renderAs('crew', '/sectors/rooms');
    expect(screen.getByText('/ 10 confirmed on site')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Confirm Water stations' }));
    expect(opsStore().sector('rooms')!.blocks.mainMat.rows.find((r) => r.item === 'Water stations')!.checked).toBe(true);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('lets an editor edit only the sectors they lead', async () => {
    await renderAs('editor', '/sectors/store');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sector actions' })).not.toBeInTheDocument();
  });

  it('hides Edit from an editor who does not lead the sector', async () => {
    await renderAs('editor', '/sectors/carpet');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('edits material rows and steps, then saves, recording who edited', async () => {
    opsStore().unlockFinal('crates', 'mainMat', 'p-marcelo');
    opsStore().unlockFinal('crates', 'instr', 'p-marcelo');
    const user = await renderAs('admin', '/sectors/crates');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const qty = screen.getAllByLabelText('Quantity 1')[0];
    await user.clear(qty);
    await user.type(qty, '10');
    expect(screen.getByText(/Unsaved changes/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    await user.type(screen.getAllByLabelText(/^Step \d+$/).at(-1)!, 'Sweep the dock.');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const s = opsStore().sector('crates')!;
    expect(s.blocks.mainMat.rows[0].qty).toBe(10);
    expect(s.blocks.instr.steps.map((x) => x.text)).toContain('Sweep the dock.');
    expect(screen.getByText('Sweep the dock.')).toBeInTheDocument();
    expect(s.blocks.instr.edited?.by).toBe('p-marcelo');
  });

  it('locks a block marked final until someone unlocks it', async () => {
    opsStore().unlockFinal('rooms', 'mainMat', 'p-marcelo');
    const user = await renderAs('admin', '/sectors/rooms');
    await user.click(screen.getAllByRole('button', { name: 'Mark final' })[0]);
    expect(opsStore().sector('rooms')!.blocks.mainMat.final?.by).toBe('p-marcelo');
    expect(screen.getAllByText(/^Final · Marcelo/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getAllByText('Final. Unlock it to edit.').length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button', { name: 'Unlock to edit' })[0]);
    expect(opsStore().sector('rooms')!.blocks.mainMat.final).toBeUndefined();
    expect(screen.getAllByLabelText('Quantity 1').length).toBeGreaterThan(0);
  });

  it('cancel discards edits', async () => {
    const user = await renderAs('admin', '/sectors/crates?edit=1');
    await user.click(screen.getAllByRole('button', { name: /Remove/ })[0]);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(opsStore().sector('crates')!.blocks.mainMat.rows).toHaveLength(3);
  });

  it('opens plans at 100% and keeps a chosen zoom while switching plans', async () => {
    const user = await renderAs('admin', '/sectors/customer');
    expect(await screen.findByRole('button', { name: '100%', pressed: true })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fit page' }));
    const tabs = screen.getAllByRole('tab');
    await user.click(tabs.find((t) => t.getAttribute('aria-selected') === 'false' && !t.hasAttribute('disabled'))!);
    expect(screen.getByRole('button', { name: 'Fit page', pressed: true })).toBeInTheDocument();
    expect(screen.getByText('Download PDF')).toBeInTheDocument();
  });

  it('turns a plan a quarter clockwise per click, for everyone, without touching the file', async () => {
    const user = await renderAs('crew', '/sectors/customer');
    const plan = () => opsStore().sector('customer')!.plans.A.file!;
    const id = plan().id;
    await user.click(screen.getAllByRole('tab').find((t) => t.textContent?.includes('Tables'))!);
    const turns = [];
    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByRole('button', { name: /^Rotate clockwise/ }));
      turns.push(plan().rotation ?? 0);
    }
    expect(turns).toEqual([90, 180, 270, 0]);
    expect(plan().id).toBe(id);
    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();
    expect(screen.getByText('Download PDF')).toBeInTheDocument();
  });

  it('puts PDF blocks right below the floorplans, in the order added, and leaves every other card where it was', async () => {
    opsStore().saveSector('pod-jjc', (x) => {
      x.custom = [
        { id: 'cb-list', kind: 'checklist', name: 'Spare parts', on: true, rows: [] },
        { id: 'cb-pdf1', kind: 'pdf', name: 'Rigging sheet', on: true },
        { id: 'cb-pdf2', kind: 'pdf', name: 'Fire plan', on: true }
      ];
    });
    await renderAs('admin', '/sectors/pod-jjc');
    const order = [...document.querySelectorAll('[id^="block-"], #material, #steps, #install')].map((el) => el.id);
    expect(order).toEqual(['block-plans', 'block-cb-pdf1', 'block-cb-pdf2', 'material', 'steps', 'block-cb-list']);
  });

  it('shows material list groups with their own counts, collapsible for the person viewing', async () => {
    opsStore().saveSector('customer', (x) => {
      x.blocks.mainMat.groups = [{ id: 'g-desk', name: 'Service desk' }];
      x.blocks.mainMat.rows[0].group = 'g-desk';
    });
    const user = await renderAs('admin', '/sectors/customer');
    const head = screen.getByRole('button', { name: /Service desk/ });
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(within(head).getByText(/\/ 1 checked/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ungrouped/ })).not.toBeInTheDocument();
    // The list's own lines come before the group's heading.
    const own = opsStore().sector('customer')!.blocks.mainMat.rows.find((r) => !r.group)!;
    expect(screen.getByRole('checkbox', { name: `Confirm ${own.item}` }).compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const first = opsStore().sector('customer')!.blocks.mainMat.rows[0].item;
    expect(screen.getByRole('checkbox', { name: `Confirm ${first}` })).toBeInTheDocument();
    await user.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('checkbox', { name: `Confirm ${first}` })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('jjcon.collapsed.p-marcelo')!)).toEqual(['customer:mainMat:g-desk']);
  });

  it('adds a group in edit mode, moves a line into it, and removes it without losing the line', async () => {
    const user = await renderAs('admin', '/sectors/goodie-booth?edit=1');
    const before = opsStore().sector('goodie-booth')!.blocks.mainMat.rows.map((r) => r.id);
    await user.click(screen.getAllByRole('button', { name: 'Add group' })[0]);
    await user.type(screen.getByRole('textbox', { name: 'Group 1 name' }), 'Bag table');
    const firstItem = opsStore().sector('goodie-booth')!.blocks.mainMat.rows[0].item;
    await user.selectOptions(screen.getByRole('combobox', { name: `Group for ${firstItem}` }), 'Bag table');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    let m = opsStore().sector('goodie-booth')!.blocks.mainMat;
    expect(m.groups).toEqual([{ id: expect.any(String), name: 'Bag table' }]);
    expect(m.rows.find((r) => r.item === firstItem)!.group).toBe(m.groups![0].id);

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Remove group Bag table' }));
    expect(screen.getByRole('combobox', { name: 'Where its items go' })).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Remove group' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    m = opsStore().sector('goodie-booth')!.blocks.mainMat;
    expect(m.groups).toBeUndefined();
    expect(m.rows.map((r) => r.id).sort()).toEqual([...before].sort());
  });

  it('reorders material lines by dragging their grip in edit mode, saved at once without counting as an edit', async () => {
    await renderAs('admin', '/sectors/goodie-booth?edit=1');
    const before = opsStore().sector('goodie-booth')!.blocks.mainMat;
    const [a, , c] = before.rows;
    const dt = { setData: () => {}, setDragImage: () => {}, effectAllowed: '', dropEffect: '' };
    const handle = (item: string) => screen.getByRole('button', { name: `Move ${item}` });
    fireEvent.dragStart(handle(c.item), { dataTransfer: dt });
    const target = handle(a.item).parentElement!;
    fireEvent.dragOver(target, { dataTransfer: dt, clientY: 0 });
    expect(target.previousElementSibling).toHaveAttribute('aria-hidden', 'true'); // the drop line
    fireEvent.drop(target, { dataTransfer: dt });
    const after = opsStore().sector('goodie-booth')!.blocks.mainMat;
    expect(after.rows.map((r) => r.id).slice(0, 3)).toEqual([c.id, a.id, before.rows[1].id]);
    expect(after.edited).toEqual(before.edited);
    expect(screen.queryByText(/Unsaved changes/)).not.toBeInTheDocument();
  });

  it('moves a line with the arrow keys on its grip, and shows no grips outside edit mode', async () => {
    const user = await renderAs('admin', '/sectors/goodie-booth?edit=1');
    const [a, b] = opsStore().sector('goodie-booth')!.blocks.mainMat.rows;
    screen.getByRole('button', { name: `Move ${b.item}` }).focus();
    await user.keyboard('{ArrowUp}');
    expect(opsStore().sector('goodie-booth')!.blocks.mainMat.rows.slice(0, 2).map((r) => r.id)).toEqual([b.id, a.id]);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: /^Move / })).not.toBeInTheDocument();
    // The new order stays: it was saved on the move, not with the edit.
    expect(opsStore().sector('goodie-booth')!.blocks.mainMat.rows[0].id).toBe(b.id);
  });

  it('shows material lists as a table with ITEM · QTY · BOX · PALLET · TRUCK, and can show them by truck', async () => {
    const st = opsStore();
    const blue = st.addTruck();
    const red = st.addTruck();
    st.updateTruck(blue, { color: 'Blue', number: 2 });
    st.updateTruck(red, { color: 'Red', number: 1 });
    st.saveSector('customer', (x) => {
      const [a, b] = x.blocks.mainMat.rows;
      Object.assign(a, { box: '12', pallet: '3', truck: red });
      Object.assign(b, { truck: blue });
    });
    const user = await renderAs('admin', '/sectors/customer');
    const card = document.getElementById('material')!;
    expect(within(card).getAllByRole('columnheader').map((h) => h.textContent).filter(Boolean).slice(0, 5)).toEqual(['Item', 'Qty', 'Box', 'Pallet', 'Truck']);
    expect(within(card).getAllByLabelText('Not assigned yet').length).toBeGreaterThan(0);
    await user.click(within(card).getByRole('button', { name: 'Truck' }));
    const heads = within(card).getAllByRole('button', { expanded: true }).map((b) => b.textContent);
    expect(heads[0]).toMatch(/^T1 · Red/);
    expect(heads[1]).toMatch(/^T2 · Blue/);
    expect(heads.at(-1)).toMatch(/^Not assigned yet/);
    // Ticking works in this view too
    const first = opsStore().sector('customer')!.blocks.mainMat.rows[0];
    await user.click(within(card).getByRole('checkbox', { name: `Confirm ${first.item}` }));
    expect(opsStore().sector('customer')!.blocks.mainMat.rows[0].checked).toBe(!first.checked);
    expect(localStorage.getItem('jjcon.matview.p-marcelo')).toBe('truck');
  });

  it('fills box, pallet or truck on several lines at once, without counting as an edit of the list', async () => {
    opsStore().addTruck();
    const blue = opsStore().addTruck();
    opsStore().updateTruck(blue, { color: 'Blue' });
    const user = await renderAs('admin', '/sectors/goodie-booth?edit=1');
    const before = opsStore().sector('goodie-booth')!.blocks.mainMat;
    const [a, b] = before.rows;
    await user.click(screen.getByRole('checkbox', { name: `Select ${a.item}` }));
    await user.click(screen.getByRole('checkbox', { name: `Select ${b.item}` }));
    const bar = screen.getAllByRole('group', { name: 'Apply box, pallet or truck to selected lines' })[0];
    expect(within(bar).getByText('2 selected')).toBeInTheDocument();
    await user.type(within(bar).getByRole('textbox', { name: 'Box for selected' }), '12');
    await user.selectOptions(within(bar).getByRole('combobox', { name: 'Truck for selected' }), 'T2 · Blue');
    await user.click(within(bar).getByRole('button', { name: 'Apply to selected' }));
    await user.type(screen.getByRole('textbox', { name: `Pallet for ${a.item}` }), '4');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const after = opsStore().sector('goodie-booth')!.blocks.mainMat;
    expect(after.rows[0]).toMatchObject({ box: '12', truck: blue, pallet: '4' });
    expect(after.rows[1]).toMatchObject({ box: '12', truck: blue });
    expect(after.rows[1].pallet).toBeUndefined();
    expect(after.rows.slice(2).every((r) => !r.box && !r.truck)).toBe(true);
    expect(after.edited).toEqual(before.edited);
  });

  it('lets packing be filled in on a list marked final, and nothing else', async () => {
    const user = await renderAs('admin', '/sectors/pod-jjc?edit=1');
    const m = opsStore().sector('pod-jjc')!.blocks.mainMat;
    expect(m.final).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: `Box for ${m.rows[0].item}` }), '7');
    expect(screen.queryByRole('textbox', { name: 'Item 1' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(opsStore().sector('pod-jjc')!.blocks.mainMat.rows[0].box).toBe('7');
  });

  it('shows the missing-PDF notice for a required plan with no file', async () => {
    await renderAs('admin', '/sectors/store?plan=D');
    expect(screen.getByText('No PDF uploaded · Power Drops & Extension Cords')).toBeInTheDocument();
    expect(screen.getByText('Owner Diego has to upload this plan before load-in.')).toBeInTheDocument();
  });

  it('links the goodie bag booth and assembly line to each other', async () => {
    const user = await renderAs('admin', '/sectors/goodie-booth');
    await user.click(screen.getByRole('link', { name: 'Goodie Bag Assembly Line' }));
    expect(screen.getByRole('heading', { name: 'Goodie Bag Assembly Line' })).toBeInTheDocument();
  });
});

describe('Trucks', () => {
  it('lets an admin number trucks in load order, add a colour and a note later, and every line shows it', async () => {
    const user = await renderAs('admin', '/trucks');
    expect(await screen.findByText(/No trucks yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add truck' }));
    await user.click(screen.getByRole('button', { name: 'Add truck' }));
    expect(screen.getByRole('link', { name: 'Trucks · 2' })).toBeInTheDocument();
    const [t1, t2] = opsStore().get().trucks!;
    opsStore().saveSector('customer', (x) => { x.blocks.mainMat.rows[0].truck = t1.id; x.blocks.mainMat.rows[1].truck = t1.id; });
    const colour = screen.getByRole('combobox', { name: 'Colour for T1' });
    await user.type(colour, 'Red{Enter}');
    expect(opsStore().get().trucks!.find((t) => t.id === t1.id)!.color).toBe('Red');
    await user.type(screen.getByRole('textbox', { name: 'Note for T1 · Red' }), 'Plate 7XY{Tab}');
    expect(opsStore().get().trucks!.find((t) => t.id === t1.id)!.note).toBe('Plate 7XY');
    // T1 is unloaded second after all: swap the numbers
    const n2 = screen.getByRole('spinbutton', { name: 'Number for T2' });
    await user.clear(n2); await user.type(n2, '5{Enter}');
    expect(opsStore().get().trucks!.find((t) => t.id === t2.id)!.number).toBe(5);
    const row = screen.getByRole('combobox', { name: 'Colour for T1 · Red' }).closest('tr')!;
    expect(row).toHaveTextContent('2'); // two lines on it
    await user.click(within(row).getByRole('button', { name: 'Remove T1 · Red' }));
    expect(within(row).getByText('2 lines will show no truck.')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Remove' }));
    expect(opsStore().get().trucks!.map((t) => t.id)).toEqual([t2.id]);
    expect(opsStore().sector('customer')!.blocks.mainMat.rows.slice(0, 2).every((r) => !r.truck)).toBe(true);
  });

  it('is left out for anyone but an admin', async () => {
    await renderAs('editor', '/trucks');
    expect(await screen.findByRole('heading', { name: 'Prep dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Trucks/ })).not.toBeInTheDocument();
  });
});
