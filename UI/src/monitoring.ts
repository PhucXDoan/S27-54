// FoalWatch UI helpers: formatting, range status, and badge tones.
//
// Simple data types + procedures. No classes, no abstractions.



///////////////////////////////////////////////////////////////////////////////////
//
// Types.
//



export type Status_Badge_Tone = 'positive' | 'warning' | 'critical' | 'info' | 'neutral';

export type Range_Status = 'within' | 'buffer' | 'above' | 'below' | 'unavailable';

export type Trend_Direction = 'up' | 'down' | 'stable';

export type Vital_Kind = 'heart_rate' | 'respiration_rate';

export interface Vital_Range {
    min: number;
    max: number;
    buffer: number;
}



///////////////////////////////////////////////////////////////////////////////////
//
// Formatters.
//



type Date_Input = string | number | Date;

const to_date = (value: Date_Input): Date => (value instanceof Date ? value : new Date(value));

const is_valid_date = (value: Date): boolean => !Number.isNaN(value.getTime());

export const format_exact_time = (value: Date_Input | null | undefined): string => {
    if (value === null || value === undefined) return 'Time unavailable';
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Time unavailable';
    return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    }).format(date);
};

export const format_exact_date_time = (value: Date_Input | null | undefined): string => {
    if (value === null || value === undefined) return 'Time unavailable';
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Time unavailable';
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    }).format(date);
};

export const format_exact_date = (value: Date_Input | null | undefined): string => {
    if (value === null || value === undefined) return 'Date unavailable';
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Date unavailable';
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(date);
};

export const format_relative_time = (value: Date_Input, now: Date_Input = Date.now()): string => {
    const date = to_date(value);
    const reference = to_date(now);
    if (!is_valid_date(date) || !is_valid_date(reference)) return 'Time unavailable';

    const difference_seconds = Math.round((date.getTime() - reference.getTime()) / 1_000);
    const absolute_seconds = Math.abs(difference_seconds);

    if (absolute_seconds < 5) return 'just now';

    const units: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
        { unit: 'year', seconds: 365 * 24 * 60 * 60 },
        { unit: 'month', seconds: 30 * 24 * 60 * 60 },
        { unit: 'day', seconds: 24 * 60 * 60 },
        { unit: 'hour', seconds: 60 * 60 },
        { unit: 'minute', seconds: 60 },
        { unit: 'second', seconds: 1 },
    ];
    const selected = units.find(({ seconds }) => absolute_seconds >= seconds) ?? units[units.length - 1];
    if (!selected) return 'just now';
    const amount = Math.round(difference_seconds / selected.seconds);
    return new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(amount, selected.unit);
};

export const format_age_days = (age_days: number): string => {
    if (age_days < 1) return '< 1 day old';
    if (age_days === 1) return '1 day old';
    return `${age_days} days old`;
};



///////////////////////////////////////////////////////////////////////////////////
//
// Range status.
//



// Compare a value against a configured range (min/max with optional buffer).
export const get_range_status = (
    value: number | null,
    range: Pick<Vital_Range, 'min' | 'max'> & { buffer?: number },
): Range_Status => {
    if (value === null || !Number.isFinite(value)) return 'unavailable';
    if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min >= range.max) return 'unavailable';
    const buffer = range.buffer ?? 0;
    if (value < range.min - buffer) return 'below';
    if (value > range.max + buffer) return 'above';
    if (value < range.min || value > range.max) return 'buffer';
    return 'within';
};



///////////////////////////////////////////////////////////////////////////////////
//
// Badge labels and tones.
//



export const range_status_labels: Record<Range_Status, string> = {
    within      : 'Within range',
    buffer      : 'Outside range, within buffer',
    above       : 'Above limit',
    below       : 'Below limit',
    unavailable : 'Unavailable',
};

export const range_status_tones: Record<Range_Status, Status_Badge_Tone> = {
    within      : 'positive',
    buffer      : 'warning',
    above       : 'critical',
    below       : 'critical',
    unavailable : 'neutral',
};

export const severity_labels: Record<string, string> = {
    critical : 'Critical',
    warning  : 'Warning',
    info     : 'Info',
};

export const severity_tones: Record<string, Status_Badge_Tone> = {
    critical : 'critical',
    warning  : 'warning',
    info     : 'info',
};

export const connection_labels: Record<string, string> = {
    online  : 'Online',
    stale   : 'Stale',
    offline : 'Offline',
};

export const connection_tones: Record<string, Status_Badge_Tone> = {
    online  : 'positive',
    stale   : 'warning',
    offline : 'critical',
};
