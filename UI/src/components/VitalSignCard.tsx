import { Activity, Clock3 } from 'lucide-react';

import type { Vital_Range, Range_Status, Trend_Direction } from '../monitoring';
import { format_exact_time, range_status_labels, range_status_tones } from '../monitoring';
import { StatusBadge } from './StatusBadge';
import { TrendArrow } from './TrendArrow';

import './VitalSignCard.css';

export interface VitalSignCardProps {
    label: string;
    value: number | null;
    unit: string;
    range: Vital_Range;
    trend: Trend_Direction;
    delta: number | null;
    lastReadingTs: string | null;
    isStale: boolean;
    className?: string;
}

///////////////////////////////////////////////////////////////////////////////////
//
// A single vital sign: value, range status, trend, and freshness.
//


export function VitalSignCard({
    label,
    value,
    unit,
    range,
    trend,
    delta,
    lastReadingTs,
    isStale,
    className = '',
}: VitalSignCardProps) {
    const status: Range_Status = value === null ? 'unavailable' : get_status_for_value(value, range);
    const statusLabel = isStale && value !== null ? 'Stale reading' : range_status_labels[status];
    const headingId = `vital-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

    return (
        <article
            className={`monitor-vital-card ${isStale ? 'monitor-vital-card--stale' : ''} ${value === null ? 'monitor-vital-card--unavailable' : ''} ${className}`.trim()}
            aria-labelledby={headingId}
        >
            <div className="monitor-vital-card__header">
                <h2 id={headingId}>{label}</h2>
                <StatusBadge tone={range_status_tones[status]}>{statusLabel}</StatusBadge>
            </div>

            {value === null ? (
                <div className="monitor-vital-card__missing" role="status">
                    <Activity aria-hidden="true" />
                    <div>
                        <strong>{label} unavailable</strong>
                        <p>No reading received.</p>
                    </div>
                </div>
            ) : (
                <div className="monitor-vital-card__measurement">
                    <div className="monitor-vital-card__value-group">
                        <span className="monitor-vital-card__value">{Math.round(value)}</span>
                        <span className="monitor-vital-card__unit">{unit}</span>
                    </div>
                    <TrendArrow
                        direction={trend}
                        status={status}
                        delta={delta}
                        deltaUnit={unit}
                        accessibleLabel={`${label} ${trend} by ${Math.abs(delta ?? 0)} ${unit}`}
                    />
                </div>
            )}

            {isStale && value !== null && (
                <div className="monitor-vital-card__stale" role="status">
                    <Clock3 aria-hidden="true" />
                    <span>Previous reading — stale</span>
                </div>
            )}

            {lastReadingTs && (
                <div className="monitor-vital-card__time">
                    <time dateTime={lastReadingTs}>{format_exact_time(lastReadingTs)}</time>
                </div>
            )}
        </article>
    );
}

// Local helper to avoid circular import.
function get_status_for_value(value: number, range: Vital_Range): Range_Status {
    if (value < range.min - range.buffer) return 'below';
    if (value > range.max + range.buffer) return 'above';
    if (value < range.min || value > range.max) return 'buffer';
    return 'within';
}
