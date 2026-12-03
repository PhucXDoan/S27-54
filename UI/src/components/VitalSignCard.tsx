import { Activity, Clock3, Radio } from 'lucide-react';

import type { Vital_Reading } from '../monitoring';
import { format_exact_time, format_signal_quality } from '../monitoring';
import { StatusBadge } from './StatusBadge';
import { TrendArrow } from './TrendArrow';
import {
    create_trend_accessible_label,
    get_displayed_status,
    range_status_labels,
    range_status_tones,
    signal_quality_tones,
} from '../monitoring';

import './VitalSignCard.css';

export interface VitalSignCardProps {
    label: string;
    reading: Vital_Reading;
    // E.g. “ECG signal” or “Respiration signal”.
    signalLabel: string;
    latestReadingLabel?: string;
    unavailableMessage?: string;
    unavailableHint?: string;
    staleMessage?: string;
    trendAccessibleLabel?: string;
    className?: string;
}


///////////////////////////////////////////////////////////////////////////////////
//
// Current calculated vital value with trend, range, signal, and freshness context.
//


export function VitalSignCard({
    label,
    reading,
    signalLabel,
    latestReadingLabel,
    unavailableMessage = `${label} unavailable`,
    unavailableHint = 'Check the sensor connection.',
    staleMessage = 'Previous value — stale',
    trendAccessibleLabel,
    className = '',
}: VitalSignCardProps) {
    const status = get_displayed_status(reading);
    const hasNumericValue = reading.value !== null && Number.isFinite(reading.value);
    // A finite retained value remains visible, but never receives a live range status.
    const isUnavailable = !hasNumericValue || (!reading.isStale && status === 'unavailable');
    const statusLabel =
        reading.isStale && hasNumericValue
            ? 'Stale reading'
            : reading.signalQuality === 'poor'
              ? 'Poor signal'
              : range_status_labels[status];
    const headingId = `vital-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const lastReadingText = latestReadingLabel ?? format_exact_time(reading.lastValidAt);
    const accessibleTrend =
        (status !== 'unavailable' ? trendAccessibleLabel : undefined) ??
        create_trend_accessible_label(label, reading.trend, reading.delta, reading.unit, status);

    return (
        <article
            className={`monitor-vital-card ${reading.isStale ? 'monitor-vital-card--stale' : ''} ${isUnavailable ? 'monitor-vital-card--unavailable' : ''} ${className}`.trim()}
            aria-labelledby={headingId}
        >
            <div className="monitor-vital-card__header">
                <h2 id={headingId}>{label}</h2>
                <StatusBadge tone={range_status_tones[status]}>{statusLabel}</StatusBadge>
            </div>

            {isUnavailable ? (
                <div className="monitor-vital-card__missing" role="status">
                    <Activity aria-hidden="true" />
                    <div>
                        <strong>{unavailableMessage}</strong>
                        <p>{unavailableHint}</p>
                    </div>
                </div>
            ) : (
                <div className="monitor-vital-card__measurement">
                    <div className="monitor-vital-card__value-group">
                        <span className="monitor-vital-card__value">{reading.value}</span>
                        <span className="monitor-vital-card__unit">{reading.unit}</span>
                    </div>
                    <TrendArrow
                        direction={reading.trend}
                        status={status}
                        delta={reading.delta}
                        deltaUnit={reading.unit}
                        accessibleLabel={accessibleTrend}
                    />
                </div>
            )}

            {reading.isStale && (
                <div className="monitor-vital-card__stale" role="status">
                    <Clock3 aria-hidden="true" />
                    <strong>{staleMessage}</strong>
                </div>
            )}

            <dl className="monitor-vital-card__meta">
                <div>
                    <dt>
                        <Radio aria-hidden="true" />
                        {signalLabel}
                    </dt>
                    <dd>
                        <StatusBadge tone={signal_quality_tones[reading.signalQuality]}>
                            {format_signal_quality(reading.signalQuality)}
                        </StatusBadge>
                    </dd>
                </div>
                <div>
                    <dt>
                        <Clock3 aria-hidden="true" />
                        Latest valid reading
                    </dt>
                    <dd>
                        {reading.lastValidAt ? (
                            <time dateTime={reading.lastValidAt}>{lastReadingText}</time>
                        ) : (
                            'Unavailable'
                        )}
                    </dd>
                </div>
            </dl>
        </article>
    );
}
