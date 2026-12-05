import { Activity, ArrowUpRight, FileClock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import type { Foal, Foal_Reading, Foal_Settings } from '../foals_data';
import { AlertList } from '../components/AlertList';
import { ConnectionBar } from '../components/ConnectionBar';
import { MonitoringRangeCard } from '../components/MonitoringRangeCard';
import { PatientIdentity } from '../components/PatientIdentity';
import { VitalSignCard } from '../components/VitalSignCard';
import { get_range_status } from '../monitoring';
import type { Trend_Direction } from '../monitoring';

import './MonitorPage.css';

interface MonitorPageProps {
    foal: Foal;
    onAcknowledgeAlert: (foalId: string, alertId: string) => void;
    onApplySettings: (foalId: string, settings: Foal_Settings) => void;
}

const STALE_MS = 30_000;

const get_latest = (foal: Foal): Foal_Reading | null =>
    foal.readings.length > 0 ? foal.readings[foal.readings.length - 1] : null;

const get_previous = (foal: Foal): Foal_Reading | null =>
    foal.readings.length > 1 ? foal.readings[foal.readings.length - 2] : null;

const get_connection = (reading: Foal_Reading | null, now: Date): 'online' | 'stale' | 'offline' => {
    if (!reading) return 'offline';
    const age = now.getTime() - Date.parse(reading.ts);
    if (age > 120_000) return 'offline';
    if (age > STALE_MS) return 'stale';
    return 'online';
};

const get_trend = (current: number | null, previous: number | null): { direction: Trend_Direction; delta: number | null } => {
    if (current === null || previous === null) return { direction: 'stable', delta: null };
    const delta = current - previous;
    if (Math.abs(delta) <= 1) return { direction: 'stable', delta };
    return { direction: delta > 0 ? 'up' : 'down', delta };
};

///////////////////////////////////////////////////////////////////////////////////
//
// Live monitor for a single foal: vitals, alerts, and range settings.
//


export function MonitorPage({ foal, onAcknowledgeAlert, onApplySettings }: MonitorPageProps) {
    const navigate = useNavigate();
    const now = new Date();
    const latest = get_latest(foal);
    const previous = get_previous(foal);
    const connection = get_connection(latest, now);
    const isStale = connection !== 'online';

    const hrTrend = get_trend(latest?.heart_rate_bpm ?? null, previous?.heart_rate_bpm ?? null);
    const respTrend = get_trend(latest?.respiration_bpm ?? null, previous?.respiration_bpm ?? null);

    const activeAlerts = foal.alerts.filter((a) => !a.acknowledged);
    const allAlerts = foal.alerts;

    return (
        <main className="monitor-page">
            <ConnectionBar
                connection={connection}
                batteryPct={latest?.battery_pct ?? 0}
                lastReadingTs={latest?.ts ?? null}
                onBack={() => navigate('/')}
                title={`${foal.name} / Live monitor`}
                actions={
                    <button
                        className="monitor-page__history-link"
                        type="button"
                        onClick={() => navigate(`/foals/${foal.id}/history`)}
                    >
                        <FileClock aria-hidden="true" /> History
                    </button>
                }
            />

            {connection === 'offline' && (
                <div className="monitor-page__offline" role="alert">
                    <strong>DEVICE OFFLINE</strong>
                    <span>No recent readings. Values below are the last known readings.</span>
                </div>
            )}

            <div className="monitor-page__grid">
                <div className="monitor-page__primary">
                    <AlertList
                        alerts={allAlerts}
                        title="Alerts"
                        emptyMessage="No alerts"
                        onAcknowledge={(alertId) => onAcknowledgeAlert(foal.id, alertId)}
                    />

                    <section className="monitor-page__vitals" aria-label="Current vital signs">
                        <VitalSignCard
                            label="Heart rate"
                            value={latest?.heart_rate_bpm ?? null}
                            unit="bpm"
                            range={foal.settings.heart_rate}
                            trend={hrTrend.direction}
                            delta={hrTrend.delta}
                            lastReadingTs={latest?.ts ?? null}
                            isStale={isStale}
                        />
                        <VitalSignCard
                            label="Respiration rate"
                            value={latest?.respiration_bpm ?? null}
                            unit="breaths/min"
                            range={foal.settings.respiration_rate}
                            trend={respTrend.direction}
                            delta={respTrend.delta}
                            lastReadingTs={latest?.ts ?? null}
                            isStale={isStale}
                        />
                    </section>

                    <button
                        className="clinical-details-cta"
                        type="button"
                        onClick={() => navigate(`/foals/${foal.id}/history`)}
                    >
                        <span className="clinical-details-cta__icon">
                            <Activity aria-hidden="true" />
                        </span>
                        <span>
                            <strong>View reading history</strong>
                            <small>All readings from the device</small>
                        </span>
                        <ArrowUpRight aria-hidden="true" />
                    </button>
                </div>

                <aside className="monitor-page__rail" aria-label="Patient details and settings">
                    <PatientIdentity foal={foal} />

                    <MonitoringRangeCard
                        foalName={foal.name}
                        settings={foal.settings}
                        onApply={(settings) => onApplySettings(foal.id, settings)}
                    />
                </aside>
            </div>
        </main>
    );
}
