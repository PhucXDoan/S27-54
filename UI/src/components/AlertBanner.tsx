import { Check, CircleAlert, Clock3 } from 'lucide-react';

import type { Foal_Alert } from '../foals_data';
import { format_exact_time, severity_labels, severity_tones } from '../monitoring';
import { StatusBadge } from './StatusBadge';

import './AlertBanner.css';

export interface AlertBannerProps {
    alert: Foal_Alert;
    onAcknowledge?: (alertId: string) => void;
    className?: string;
}

///////////////////////////////////////////////////////////////////////////////////
//
// One alert row. Shows severity, message, time, and acknowledgement state.
//


export function AlertBanner({ alert, onAcknowledge, className = '' }: AlertBannerProps) {
    const tone = severity_tones[alert.severity] ?? 'info';
    const label = severity_labels[alert.severity] ?? alert.severity;

    return (
        <article
            className={`monitor-alert monitor-alert--${alert.severity} ${alert.acknowledged ? 'monitor-alert--acknowledged' : ''} ${className}`.trim()}
            aria-labelledby={`alert-${alert.id}-title`}
            role={alert.acknowledged ? 'status' : 'alert'}
        >
            <div className="monitor-alert__icon" aria-hidden="true">
                <CircleAlert />
            </div>

            <div className="monitor-alert__body">
                <div className="monitor-alert__labels">
                    <StatusBadge tone={tone} icon={<CircleAlert aria-hidden="true" />}>
                        {label}
                    </StatusBadge>
                    {alert.acknowledged && (
                        <StatusBadge tone="info" icon={<Check aria-hidden="true" />}>
                            Acknowledged
                        </StatusBadge>
                    )}
                </div>

                <h3 id={`alert-${alert.id}-title`}>{alert.message}</h3>

                <div className="monitor-alert__time">
                    <Clock3 aria-hidden="true" />
                    <span>Triggered</span>
                    <time dateTime={alert.ts}>{format_exact_time(alert.ts)}</time>
                </div>

                {alert.acknowledged && alert.acknowledged_by && (
                    <p className="monitor-alert__acknowledgement">
                        Acknowledged by {alert.acknowledged_by}
                        {alert.acknowledged_at ? ` at ${format_exact_time(alert.acknowledged_at)}` : ''}.
                    </p>
                )}
            </div>

            <div className="monitor-alert__actions">
                {onAcknowledge && !alert.acknowledged && (
                    <button
                        type="button"
                        className="monitor-alert__button monitor-alert__button--primary"
                        onClick={() => onAcknowledge(alert.id)}
                    >
                        <Check aria-hidden="true" />
                        Acknowledge
                    </button>
                )}
            </div>
        </article>
    );
}
