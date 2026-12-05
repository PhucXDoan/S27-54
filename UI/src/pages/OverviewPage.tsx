import {
    Activity,
    AlertTriangle,
    ArrowRight,
    BatteryLow,
    CircleCheck,
    HeartPulse,
    MapPin,
    ShieldAlert,
    WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import type { Foal, Foal_Reading } from '../foals_data';
import { format_relative_time, get_range_status, severity_tones } from '../monitoring';

import './OverviewPage.css';

interface OverviewPageProps {
    foals: Foal[];
    now?: Date;
}

const stateIcons = {
    normal: CircleCheck,
    warning: ShieldAlert,
    critical: AlertTriangle,
    offline: WifiOff,
} as const;

// How old a reading must be before the device is considered stale/offline.
const STALE_MS = 30_000;
const OFFLINE_MS = 120_000;

const get_latest_reading = (foal: Foal): Foal_Reading | null =>
    foal.readings.length > 0 ? foal.readings[foal.readings.length - 1] : null;

const get_connection = (reading: Foal_Reading | null, now: Date): 'online' | 'stale' | 'offline' => {
    if (!reading) return 'offline';
    const age = now.getTime() - Date.parse(reading.ts);
    if (age > OFFLINE_MS) return 'offline';
    if (age > STALE_MS) return 'stale';
    return 'online';
};

interface Board_State {
    label: string;
    detail: string;
    tone: 'normal' | 'warning' | 'critical' | 'offline';
    priority: number;
}

const get_board_state = (foal: Foal, now: Date): Board_State => {
    const connection = get_connection(get_latest_reading(foal), now);
    if (connection === 'offline') {
        return { label: 'Device offline', detail: 'No recent readings', tone: 'offline', priority: 40 };
    }

    const unacknowledged = foal.alerts.filter((a) => !a.acknowledged);
    if (unacknowledged.length > 0) {
        const top = unacknowledged[0];
        return { label: 'Unacknowledged alert', detail: top.message, tone: 'critical', priority: 50 };
    }

    const latest = get_latest_reading(foal);
    if (latest) {
        const hrStatus = get_range_status(latest.heart_rate_bpm, foal.settings.heart_rate);
        const respStatus = get_range_status(latest.respiration_bpm, foal.settings.respiration_rate);
        if (hrStatus === 'above' || hrStatus === 'below' || respStatus === 'above' || respStatus === 'below') {
            return { label: 'Out of range', detail: 'Vitals outside configured limits', tone: 'critical', priority: 30 };
        }
    }

    if (connection === 'stale') {
        return { label: 'Stale readings', detail: 'No recent data from device', tone: 'warning', priority: 20 };
    }

    return { label: 'Normal', detail: 'Within range', tone: 'normal', priority: 0 };
};

const sort_foals = (foals: Foal[], now: Date): Foal[] =>
    foals
        .map((foal, index) => ({ foal, index, priority: get_board_state(foal, now).priority }))
        .sort((a, b) => b.priority - a.priority || a.index - b.index)
        .map(({ foal }) => foal);

///////////////////////////////////////////////////////////////////////////////////
//
// Patient board: all foals sorted by urgency.
//


export function OverviewPage({ foals, now = new Date() }: OverviewPageProps) {
    const sortedFoals = sort_foals(foals, now);
    const alertCount = foals.reduce(
        (count, foal) => count + foal.alerts.filter((a) => !a.acknowledged).length,
        0,
    );
    const onlineCount = foals.filter((foal) => get_connection(get_latest_reading(foal), now) === 'online').length;

    return (
        <main className="page-shell overview-page">
            <div className="page-title-row">
                <div>
                    <h1 className="page-title">Patient board</h1>
                </div>
                <div className="overview-page__timestamp">
                    <span>Board updated</span>
                    <strong>
                        {new Intl.DateTimeFormat(undefined, {
                            hour: 'numeric',
                            minute: '2-digit',
                            second: '2-digit',
                        }).format(now)}
                    </strong>
                </div>
            </div>

            <div className="overview-summary" aria-label="Monitoring summary">
                <article>
                    <span className="overview-summary__icon overview-summary__icon--teal">
                        <HeartPulse aria-hidden="true" />
                    </span>
                    <div>
                        <strong>{foals.length}</strong>
                        <span>Foals monitored</span>
                    </div>
                    <small>{onlineCount} online</small>
                </article>
                <article>
                    <span className="overview-summary__icon overview-summary__icon--red">
                        <AlertTriangle aria-hidden="true" />
                    </span>
                    <div>
                        <strong>{alertCount}</strong>
                        <span>Unacknowledged alerts</span>
                    </div>
                    <small>{alertCount === 0 ? 'All clear' : 'Review needed'}</small>
                </article>
            </div>

            <section className="patient-board" aria-labelledby="patient-board-title">
                <div className="section-heading">
                    <div>
                        <h2 id="patient-board-title">Monitored foals</h2>
                        <p>Unacknowledged alerts and out-of-range vitals appear first.</p>
                    </div>
                </div>

                <div className="patient-list">
                    {sortedFoals.map((foal) => {
                        const state = get_board_state(foal, now);
                        const StateIcon = stateIcons[state.tone];
                        const latest = get_latest_reading(foal);
                        const connection = get_connection(latest, now);
                        const lastTs = latest?.ts ?? null;

                        return (
                            <Link
                                className={`patient-row patient-row--${state.tone}`}
                                to={`/foals/${foal.id}`}
                                key={foal.id}
                            >
                                <span className="sr-only">Open monitor for {foal.name}. </span>
                                <span className="patient-row__severity" aria-hidden="true" />

                                <div className="patient-row__identity">
                                    <div className="patient-row__name-line">
                                        <h3>{foal.name}</h3>
                                        <span>{foal.device_id}</span>
                                    </div>
                                    <p>
                                        <MapPin aria-hidden="true" /> {foal.stall}
                                    </p>
                                </div>

                                <dl className="patient-row__measurements">
                                    <div>
                                        <dt>
                                            <HeartPulse aria-hidden="true" /> Heart rate
                                        </dt>
                                        <dd>
                                            {latest ? (
                                                <>
                                                    <strong>{latest.heart_rate_bpm}</strong>
                                                    <span>bpm</span>
                                                </>
                                            ) : (
                                                <span className="patient-row__unavailable">No data</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>
                                            <Activity aria-hidden="true" /> Respiration
                                        </dt>
                                        <dd>
                                            {latest ? (
                                                <>
                                                    <strong>{latest.respiration_bpm}</strong>
                                                    <span>breaths/min</span>
                                                </>
                                            ) : (
                                                <span className="patient-row__unavailable">No data</span>
                                            )}
                                        </dd>
                                    </div>
                                </dl>

                                <div className="patient-row__status">
                                    <span
                                        className={`patient-row__status-pill patient-row__status-pill--${state.tone}`}
                                    >
                                        <StateIcon aria-hidden="true" /> {state.label}
                                    </span>
                                    <small>
                                        {lastTs ? format_relative_time(lastTs, now) : 'No readings'}
                                    </small>
                                    {latest && latest.battery_pct <= 20 && (
                                        <small className="patient-row__battery">
                                            <BatteryLow aria-hidden="true" /> {latest.battery_pct}% battery
                                        </small>
                                    )}
                                </div>

                                <span className="patient-row__open" aria-hidden="true">
                                    <ArrowRight />
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </section>
        </main>
    );
}
