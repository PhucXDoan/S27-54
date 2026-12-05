import { useNavigate } from 'react-router-dom';

import type { Foal } from '../foals_data';
import { ConnectionBar } from '../components/ConnectionBar';
import { format_exact_time, format_relative_time } from '../monitoring';

import './HistoryPage.css';

interface HistoryPageProps {
    foal: Foal;
}

const get_latest = (foal: Foal) =>
    foal.readings.length > 0 ? foal.readings[foal.readings.length - 1] : null;

const get_connection = (ts: string | null, now: Date): 'online' | 'stale' | 'offline' => {
    if (!ts) return 'offline';
    const age = now.getTime() - Date.parse(ts);
    if (age > 120_000) return 'offline';
    if (age > 30_000) return 'stale';
    return 'online';
};

///////////////////////////////////////////////////////////////////////////////////
//
// Full reading history for a single foal.
//


export function HistoryPage({ foal }: HistoryPageProps) {
    const navigate = useNavigate();
    const now = new Date();
    const latest = get_latest(foal);
    const connection = get_connection(latest?.ts ?? null, now);

    // Show readings in reverse chronological order (newest first).
    const readings = [...foal.readings].reverse();

    return (
        <main className="history-page">
            <ConnectionBar
                connection={connection}
                batteryPct={latest?.battery_pct ?? 0}
                lastReadingTs={latest?.ts ?? null}
                onBack={() => navigate(`/foals/${foal.id}`)}
                backLabel="Back to monitor"
                title={`${foal.name} / Reading history`}
            />

            <section className="history-page__content" aria-labelledby="history-title">
                <div className="section-heading">
                    <div>
                        <h2 id="history-title">Reading history</h2>
                        <p>
                            {foal.device_id} · {foal.stall} · {readings.length} readings
                        </p>
                    </div>
                </div>

                {readings.length === 0 ? (
                    <p className="history-page__empty">No readings recorded.</p>
                ) : (
                    <div className="history-page__table-wrap">
                        <table className="history-page__table">
                            <thead>
                                <tr>
                                    <th scope="col">Time</th>
                                    <th scope="col">Heart rate (bpm)</th>
                                    <th scope="col">Respiration (breaths/min)</th>
                                    <th scope="col">Battery (%)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {readings.map((reading) => (
                                    <tr key={reading.ts}>
                                        <td>
                                            <time dateTime={reading.ts}>
                                                {format_exact_time(reading.ts)}
                                            </time>
                                            <small> {format_relative_time(reading.ts, now)}</small>
                                        </td>
                                        <td>{reading.heart_rate_bpm}</td>
                                        <td>{reading.respiration_bpm}</td>
                                        <td>{reading.battery_pct}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}
