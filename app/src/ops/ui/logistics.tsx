import { useState } from 'react';
import { Button } from '../../ds/Button';
import { colorHex, findTruck, LOGISTICS, sortTrucks, truckLabel, type LogisticsField } from '../data/logistics';
import { useOps } from '../data/store';
import type { MatRow } from '../data/types';
import type { MatView } from './collapse';

/** An empty box, pallet or truck: not assigned yet, not missing. */
export const Dash = () => <span title="Not assigned yet" aria-label="Not assigned yet" style={{ color: 'var(--color-neutral-gray-300)' }}>–</span>;

/** A truck from the event's list: "T1", or a colour dot and "T1 · Red" once its colour is known. */
export function TruckTag({ id }: { id?: string }) {
  const { trucks } = useOps();
  const t = findTruck(trucks, id);
  if (!t) return <Dash />;
  const hex = colorHex(t.color);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }} title={t.note || undefined}>
      {hex && <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 999, background: hex, border: '1px solid rgba(0,0,0,.35)', flex: '0 0 10px' }} />}
      {truckLabel(t)}
    </span>
  );
}

export const packingValue = (r: MatRow, f: LogisticsField) => (f === 'truck' ? <TruckTag id={r.truck} /> : r[f]?.trim() ? r[f] : <Dash />);

const VIEWS: { id: MatView; label: string }[] = [{ id: 'items', label: 'Items' }, { id: 'truck', label: 'Truck' }, { id: 'pallet', label: 'Pallet' }, { id: 'box', label: 'Box' }];

/** Look at the material list by item (as written), or by truck, pallet or box. */
export function ViewBySwitch({ value, onChange, big }: { value: MatView; onChange: (v: MatView) => void; big?: boolean }) {
  return (
    <div role="group" aria-label="View material by" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span className="muted" style={{ fontSize: big ? 14 : 13 }}>View by</span>
      <span style={{ display: 'inline-flex', border: '1px solid var(--border-divider)', borderRadius: 6, overflow: 'hidden' }}>
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={value === v.id} onClick={() => onChange(v.id)}
            style={{ minHeight: big ? 40 : 30, padding: big ? '0 14px' : '0 10px', border: 0, borderRight: '1px solid var(--border-divider)', background: value === v.id ? 'var(--brand-primary)' : 'var(--color-neutral-white)', color: value === v.id ? '#fff' : 'var(--text-primary)', fontFamily: 'Inter, sans-serif', fontSize: big ? 15 : 13, cursor: 'pointer' }}>
            {v.label}
          </button>
        ))}
      </span>
    </div>
  );
}

/** A truck picker from the event's truck list, in load order; "–" for not assigned. */
export function TruckSelect({ value, onChange, label, keepLabel }: { value: string; onChange: (v: string) => void; label: string; keepLabel?: string }) {
  const trucks = sortTrucks(useOps().trucks);
  const known = trucks.some((t) => t.id === value);
  return (
    <select className="input input--sm" aria-label={label} value={known ? value : ''} onChange={(e) => onChange(e.target.value)} style={{ minWidth: 0 }}
      title={trucks.length ? undefined : 'No trucks yet: an admin adds them under Settings → Trucks'}>
      <option value="">{keepLabel ?? '–'}</option>
      {trucks.map((t) => <option key={t.id} value={t.id}>{truckLabel(t)}</option>)}
      {!trucks.length && <option value="" disabled>No trucks yet (Settings → Trucks)</option>}
    </select>
  );
}

/** The three packing inputs for one line. */
export function PackingInputs({ row, name, set }: { row: MatRow; name: string; set: (f: LogisticsField, v: string) => void }) {
  return (
    <>
      <input className="input input--sm input--mono" aria-label={`Box for ${name}`} placeholder="–" maxLength={24} value={row.box ?? ''} onChange={(e) => set('box', e.target.value)} style={{ minWidth: 0 }} />
      <input className="input input--sm input--mono" aria-label={`Pallet for ${name}`} placeholder="–" maxLength={24} value={row.pallet ?? ''} onChange={(e) => set('pallet', e.target.value)} style={{ minWidth: 0 }} />
      <TruckSelect label={`Truck for ${name}`} value={row.truck ?? ''} onChange={(v) => set('truck', v)} />
    </>
  );
}

/** Set a packing field on a line; empty clears it. */
export function setPacking(r: MatRow, f: LogisticsField, v: string) {
  if (v.trim()) r[f] = v; else delete r[f];
}

/**
 * Fill box, pallet or truck once and apply it to every selected line. Only the fields filled in here are
 * applied; the rest of each line stays as it is.
 */
export function BulkPacking({ count, apply, clear }: { count: number; apply: (v: Partial<Record<LogisticsField, string>>) => void; clear: () => void }) {
  const [v, setV] = useState<Record<LogisticsField, string>>({ box: '', pallet: '', truck: '' });
  const filled = LOGISTICS.filter((f) => v[f.key].trim());
  return (
    <div role="group" aria-label="Apply box, pallet or truck to selected lines"
      style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '8px 0', padding: '8px 10px', borderRadius: 6, background: 'var(--color-neutral-surface-100)', fontSize: 13 }}>
      <span style={{ minWidth: 92 }}>{count ? `${count} selected` : 'Select lines to fill several at once'}</span>
      <input className="input input--sm input--mono" style={{ width: 80 }} aria-label="Box for selected" placeholder="Box" maxLength={24} value={v.box} onChange={(e) => setV({ ...v, box: e.target.value })} />
      <input className="input input--sm input--mono" style={{ width: 80 }} aria-label="Pallet for selected" placeholder="Pallet" maxLength={24} value={v.pallet} onChange={(e) => setV({ ...v, pallet: e.target.value })} />
      <span style={{ width: 130 }}><TruckSelect label="Truck for selected" keepLabel="Truck" value={v.truck} onChange={(t) => setV({ ...v, truck: t })} /></span>
      <Button size="small" variant="neutral" outlined disabled={!count || !filled.length}
        onClick={() => { apply(Object.fromEntries(filled.map((f) => [f.key, v[f.key].trim()]))); setV({ box: '', pallet: '', truck: '' }); }}>
        Apply to selected
      </Button>
      {count > 0 && <Button size="small" variant="neutral" ghost onClick={clear}>Clear selection</Button>}
    </div>
  );
}
