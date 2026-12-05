import { Pencil, Check, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import type { Foal_Settings, Vital_Range } from '../foals_data';
import type { Vital_Kind } from '../monitoring';

import './MonitoringRangeCard.css';

export interface MonitoringRangeCardProps {
    foalName: string;
    settings: Foal_Settings;
    onApply: (settings: Foal_Settings) => void;
}

const VITALS: Array<{ kind: Vital_Kind; label: string; unit: string }> = [
    { kind: 'heart_rate', label: 'Heart rate', unit: 'bpm' },
    { kind: 'respiration_rate', label: 'Respiration', unit: 'breaths/min' },
];

///////////////////////////////////////////////////////////////////////////////////
//
// Editable nominal ranges for each vital. Simple number inputs, apply on submit.
//


export function MonitoringRangeCard({ foalName, settings, onApply }: MonitoringRangeCardProps) {
    const [editing, setEditing] = useState(false);
    const [values, setValues] = useState<Record<Vital_Kind, { min: string; max: string; buffer: string }>>(() =>
        to_editable(settings),
    );
    const [error, setError] = useState('');

    function to_editable(s: Foal_Settings): Record<Vital_Kind, { min: string; max: string; buffer: string }> {
        return {
            heart_rate: { min: String(s.heart_rate.min), max: String(s.heart_rate.max), buffer: String(s.heart_rate.buffer) },
            respiration_rate: { min: String(s.respiration_rate.min), max: String(s.respiration_rate.max), buffer: String(s.respiration_rate.buffer) },
        };
    }

    function start_editing() {
        setValues(to_editable(settings));
        setError('');
        setEditing(true);
    }

    function cancel() {
        setEditing(false);
        setError('');
    }

    function handle_apply(event: FormEvent) {
        event.preventDefault();

        const parsed: Partial<Record<Vital_Kind, Vital_Range>> = {};
        for (const kind of ['heart_rate', 'respiration_rate'] as Vital_Kind[]) {
            const min = Number(values[kind].min);
            const max = Number(values[kind].max);
            const buffer = Number(values[kind].buffer);

            if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(buffer)) {
                setError(`Enter valid numbers for ${kind}.`);
                return;
            }
            if (min >= max) {
                setError(`${kind}: min must be less than max.`);
                return;
            }
            if (buffer < 0) {
                setError(`${kind}: buffer must be >= 0.`);
                return;
            }
            parsed[kind] = { min, max, buffer };
        }

        if (parsed.heart_rate && parsed.respiration_rate) {
            onApply({ heart_rate: parsed.heart_rate, respiration_rate: parsed.respiration_rate });
            setEditing(false);
            setError('');
        }
    }

    return (
        <section className="monitoring-range-card panel" aria-labelledby="monitoring-ranges-title">
            <div className="monitoring-range-card__heading">
                <div>
                    <p className="eyebrow">Nominal ranges</p>
                    <h2 id="monitoring-ranges-title">{foalName}</h2>
                </div>
                {!editing && (
                    <button type="button" className="monitoring-range-card__edit" onClick={start_editing}>
                        <Pencil aria-hidden="true" /> Edit
                    </button>
                )}
            </div>

            {!editing ? (
                <dl className="monitoring-range-card__values">
                    {VITALS.map(({ kind, label, unit }) => (
                        <div key={kind}>
                            <dt>{label}</dt>
                            <dd>
                                {settings[kind].min}–{settings[kind].max} {unit}
                                {settings[kind].buffer > 0 && <small> (±{settings[kind].buffer} buffer)</small>}
                            </dd>
                        </div>
                    ))}
                </dl>
            ) : (
                <form className="monitoring-range-card__form" onSubmit={handle_apply}>
                    {VITALS.map(({ kind, label, unit }) => (
                        <fieldset key={kind} className="monitoring-range-card__field">
                            <legend>{label} ({unit})</legend>
                            <label>
                                Min
                                <input
                                    type="number"
                                    value={values[kind].min}
                                    onChange={(e) => setValues((v) => ({ ...v, [kind]: { ...v[kind], min: e.target.value } }))}
                                />
                            </label>
                            <label>
                                Max
                                <input
                                    type="number"
                                    value={values[kind].max}
                                    onChange={(e) => setValues((v) => ({ ...v, [kind]: { ...v[kind], max: e.target.value } }))}
                                />
                            </label>
                            <label>
                                Buffer
                                <input
                                    type="number"
                                    value={values[kind].buffer}
                                    onChange={(e) => setValues((v) => ({ ...v, [kind]: { ...v[kind], buffer: e.target.value } }))}
                                />
                            </label>
                        </fieldset>
                    ))}

                    {error && <p className="monitoring-range-card__error" role="alert">{error}</p>}

                    <div className="monitoring-range-card__actions">
                        <button type="submit" className="monitoring-range-card__apply">
                            <Check aria-hidden="true" /> Apply
                        </button>
                        <button type="button" onClick={cancel}>
                            <X aria-hidden="true" /> Cancel
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}
