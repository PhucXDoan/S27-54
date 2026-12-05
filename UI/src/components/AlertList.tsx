import type { Foal_Alert } from '../foals_data';
import { AlertBanner } from './AlertBanner';

import './AlertList.css';

export interface AlertListProps {
    alerts: Foal_Alert[];
    title?: string;
    emptyMessage?: string;
    onAcknowledge?: (alertId: string) => void;
    className?: string;
}

///////////////////////////////////////////////////////////////////////////////////
//
// A list of alerts for a single foal.
//


export function AlertList({
    alerts,
    title = 'Alerts',
    emptyMessage = 'No alerts',
    onAcknowledge,
    className = '',
}: AlertListProps) {
    return (
        <section className={`monitor-alert-list ${className}`.trim()} aria-labelledby="monitor-alert-list-title">
            <div className="monitor-alert-list__heading">
                <h2 id="monitor-alert-list-title">{title}</h2>
                {alerts.length > 0 && (
                    <span aria-label={`${alerts.length} ${alerts.length === 1 ? 'alert' : 'alerts'}`}>
                        {alerts.length}
                    </span>
                )}
            </div>

            {alerts.length === 0 ? (
                <p className="monitor-alert-list__empty" role="status">
                    {emptyMessage}
                </p>
            ) : (
                <ul className="monitor-alert-list__items">
                    {alerts.map((alert) => (
                        <li key={alert.id}>
                            <AlertBanner alert={alert} onAcknowledge={onAcknowledge} />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
