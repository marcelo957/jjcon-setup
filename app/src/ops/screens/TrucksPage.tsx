import { useEffect, useState } from 'react';
import { Button } from '../../ds/Button';
import { colorHex, sortTrucks, TRUCK_COLORS, truckLabel } from '../data/logistics';
import { opsStore, useOps } from '../data/store';
import type { OpsData, Truck } from '../data/types';
import { PageHead } from '../ui/bits';

/** How many material lines, across every sector, are packed on this truck. */
export function truckLineCount(data: OpsData, id: string): number {
  let n = 0;
  for (const s of data.sectors) for (const b of [s.blocks.mainMat, s.blocks.netMat]) n += b?.rows.filter((r) => r.truck === id).length ?? 0;
  return n;
}

const field: React.CSSProperties = {
  minHeight: 36, padding: '0 10px', border: '1px solid var(--border-divider)', borderRadius: 8,
  background: 'var(--color-neutral-white)', font: 'var(--ib-text-body-small)', boxSizing: 'border-box'
};

/** A text box that saves when you leave it (or press Enter), not on every key. */
function Commit({ label, value, onSave, width, type = 'text', list, placeholder }: {
  label: string; value: string; onSave: (v: string) => void; width: number | string; type?: string; list?: string; placeholder?: string;
}) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const save = () => { if (v !== value) onSave(v); };
  return (
    <input aria-label={label} type={type} value={v} list={list} placeholder={placeholder} min={type === 'number' ? 1 : undefined}
      onChange={(e) => setV(e.target.value)} onBlur={save}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setV(value); }}
      style={{ ...field, width }} />
  );
}

function TruckRow({ t, lines }: { t: Truck; lines: number }) {
  const [confirm, setConfirm] = useState(false);
  const store = opsStore();
  const hex = colorHex(t.color);
  const name = truckLabel(t);
  return (
    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
      <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: "'Roboto Mono', monospace", fontWeight: 600 }}>T</span>
          <Commit label={`Number for ${name}`} type="number" width={72} value={String(t.number)}
            onSave={(v) => { const n = Math.round(Number(v)); if (n > 0) store.updateTruck(t.id, { number: n }); }} />
        </span>
      </td>
      <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 999, flex: '0 0 14px', background: hex ?? 'transparent', border: hex ? '1px solid rgba(0,0,0,.35)' : '1px dashed var(--color-neutral-gray-300)' }} />
          <Commit label={`Colour for ${name}`} width={150} list="truck-colors" placeholder="Not known yet" value={t.color ?? ''}
            onSave={(v) => store.updateTruck(t.id, { color: v })} />
        </span>
      </td>
      <td style={{ padding: '8px 16px', width: '100%' }}>
        <Commit label={`Note for ${name}`} width="100%" placeholder="Plate, driver, company…" value={t.note ?? ''}
          onSave={(v) => store.updateTruck(t.id, { note: v })} />
      </td>
      <td style={{ padding: '8px 16px', textAlign: 'right', fontFamily: "'Roboto Mono', monospace", color: lines ? 'var(--text-primary)' : 'var(--color-neutral-gray-300)' }}>{lines}</td>
      <td style={{ padding: '8px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
        {confirm ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ font: 'var(--ib-text-body-small)', color: 'var(--feedback-danger-text)' }}>{lines} line{lines === 1 ? '' : 's'} will show no truck.</span>
            <Button size="small" variant="danger" onClick={() => store.removeTruck(t.id)}>Remove</Button>
            <Button size="small" variant="neutral" outlined onClick={() => setConfirm(false)}>Cancel</Button>
          </span>
        ) : (
          <Button size="small" variant="neutral" outlined icon="trash" aria-label={`Remove ${name}`}
            onClick={() => (lines ? setConfirm(true) : store.removeTruck(t.id))}>Remove</Button>
        )}
      </td>
    </tr>
  );
}

/** The event's trucks, numbered in the order they are loaded. Admin only. Every material line picks its truck from here. */
export function TrucksPage() {
  const data = useOps();
  const trucks = sortTrucks(data.trucks);
  return (
    <div>
      <PageHead overline="Settings · logistics" title="Trucks"
        lead="Number the trucks in the order they are loaded. Add the colour and a note when you know them. Every material line picks its truck from this list, so a change here shows on every line."
        actions={<Button icon="plus" onClick={() => opsStore().addTruck()}>Add truck</Button>} />
      <datalist id="truck-colors">{TRUCK_COLORS.map((c) => <option key={c.name} value={c.name} />)}</datalist>
      {trucks.length === 0 ? (
        <div className="card" style={{ padding: 24, color: 'var(--text-secondary)' }}>No trucks yet. Press <b>Add truck</b> for each truck you hire. T1 is loaded first.</div>
      ) : (
        <div className="card table-wrap">
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-divider)', background: 'var(--color-neutral-surface-50)' }}>
                {['Truck', 'Colour', 'Note'].map((h) => <th key={h} style={{ textAlign: 'left', padding: '10px 16px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', font: 'var(--ib-text-subtitle-2)' }}>{h}</th>)}
                <th style={{ textAlign: 'right', padding: '10px 16px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', font: 'var(--ib-text-subtitle-2)' }}>Lines</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>{trucks.map((t) => <TruckRow key={t.id} t={t} lines={truckLineCount(data, t.id)} />)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
