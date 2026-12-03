// FoalWatch monitoring domain: types, configurable demonstration ranges,
// settings validation, status/trend logic, text formatters, and the badge
// label/tone maps used across the UI.
//
// Single module by design — this prototype has one domain, so one import
// point (`./monitoring`) keeps the code flat and easy to navigate.



///////////////////////////////////////////////////////////////////////////////////
//
// Types.
//



// ISO-8601 timestamp. Kept as a string so snapshots remain serializable.
export type ISO_Date_String = string;

export type Scenario_Id =
    | 'normal'
    | 'highHR'
    | 'lowHR'
    | 'highResp'
    | 'electrodeDisconnected'
    | 'respUnavailable'
    | 'offline'
    | 'lowBattery'
    | 'unacknowledged'
    | 'acknowledged';

export type Connection_Status = 'connected' | 'reconnecting' | 'offline';

export type Signal_Quality = 'good' | 'fair' | 'poor' | 'unavailable';
export type Sensor_Status = 'connected' | 'degraded' | 'disconnected' | 'unavailable';
export type Electrode_Status = 'connected' | 'poor-contact' | 'disconnected' | 'unavailable';

export type Posture = 'standing' | 'lying-sternally' | 'lying-laterally' | 'changing' | 'uncertain' | 'unavailable';

export type Range_Status = 'within' | 'buffer' | 'above' | 'below' | 'unavailable';
export type Trend_Direction = 'up' | 'down' | 'stable';
export type Vital_Unit = 'bpm' | 'breaths/min';
export type Vital_Kind = 'heartRate' | 'respirationRate';

export interface Monitoring_Range {
    min: number;
    max: number;
    buffer: number;
}

export interface Monitoring_Settings {
    heartRate: Monitoring_Range;
    respirationRate: Monitoring_Range;
}

export interface Vital_Reading {
    value: number | null;
    previousValue: number | null;
    delta: number | null;
    unit: Vital_Unit;
    trend: Trend_Direction;
    status: Range_Status;
    signalQuality: Signal_Quality;
    lastValidAt: ISO_Date_String | null;
    isStale: boolean;
}

export interface Movement_Measurement {
    posture: Posture;
    previousPosture: Posture | null;
    lastPostureChangeAt: ISO_Date_String;
    lastStandAt: ISO_Date_String | null;
    risesPastHour: number;
    sensorStatus: Sensor_Status;
}

export interface Measurement {
    timestamp: ISO_Date_String;
    heartRate: Vital_Reading;
    respirationRate: Vital_Reading;
    movement: Movement_Measurement;
}

export type Alert_Kind =
    | 'high-heart-rate'
    | 'low-heart-rate'
    | 'high-respiration-rate'
    | 'low-respiration-rate'
    | 'ecg-signal-unavailable'
    | 'respiration-signal-unavailable'
    | 'device-offline'
    | 'low-battery';

export type Alert_Category = 'physiological' | 'equipment' | 'connection';
export type Alert_Severity = 'critical' | 'warning' | 'info';
export type Alert_Status = 'active' | 'resolved';

export interface Alert {
    id: string;
    foalId: string;
    kind: Alert_Kind;
    category: Alert_Category;
    severity: Alert_Severity;
    title: string;
    message: string;
    startedAt: ISO_Date_String;
    status: Alert_Status;
    acknowledged: boolean;
    acknowledgedAt: ISO_Date_String | null;
    acknowledgedBy: string | null;
}

export type Activity_Type =
    | 'stood-up'
    | 'lay-down'
    | 'posture-changed'
    | 'repeated-rising-threshold'
    | 'high-heart-rate-alert'
    | 'low-heart-rate-alert'
    | 'high-respiration-alert'
    | 'low-respiration-alert'
    | 'electrode-disconnected'
    | 'respiration-sensor-unavailable'
    | 'sensor-restored'
    | 'device-offline'
    | 'device-reconnected'
    | 'low-battery'
    | 'alert-acknowledged'
    | 'patient-checked'
    | 'staff-note'
    | 'monitoring-settings-applied';

export type Activity_Category = 'movement' | 'clinical' | 'equipment' | 'staff';
export type Activity_Status = 'active' | 'resolved' | 'recorded' | 'acknowledged';

export interface Activity {
    id: string;
    foalId: string;
    timestamp: ISO_Date_String;
    type: Activity_Type;
    category: Activity_Category;
    description: string;
    status: Activity_Status;
    alertId?: string;
    acknowledgedAt?: ISO_Date_String;
    acknowledgedBy?: string;
    sessionId?: string;
    monitoringSettingsChange?: {
        old_settings: Monitoring_Settings;
        new_settings: Monitoring_Settings;
    };
}

export interface Vital_Point {
    timestamp: ISO_Date_String;
    value: number;
}

export interface Waveform_Point {
// Offset from the newest sample, in seconds.
    offsetSeconds: number;
    value: number;
}

export interface Clinical_Series {
    ecg: Waveform_Point[];
    respiration: Waveform_Point[];
    heartRateTrend: Vital_Point[];
    respirationTrend: Vital_Point[];
}

export interface Foal {
    id: string;
    sessionId: string;
    monitoringSettings: Monitoring_Settings;
    monitoringSettingsDraft: Monitoring_Settings | null;
    patientId: string;
    name: string;
    mareName: string;
    stall: string;
    photoUrl: string;
    dateOfBirth: ISO_Date_String;
    measurement: Measurement;
    connectionStatus: Connection_Status;
    batteryPercentage: number;
    lastValidUpdate: ISO_Date_String;
    electrodeStatus: Electrode_Status;
    respirationSensorStatus: Sensor_Status;
    alerts: Alert[];
    activity: Activity[];
    clinicalSeries: Clinical_Series;
}

export interface Scenario {
    id: Scenario_Id;
    label: string;
    description: string;
}

export interface Monitoring_Snapshot {
    foals: Foal[];
    scenarioByFoalId: Record<string, Scenario_Id>;
    updatedAt: ISO_Date_String;
    tick: number;
}

export type Monitoring_Listener = () => void;



///////////////////////////////////////////////////////////////////////////////////
//
// Demonstration ranges.
//



export interface Demonstration_Range {
    min: number;
    max: number;
    unit: Vital_Unit;
    label: string;
}

// CONFIGURABLE DEMONSTRATION RANGES ONLY.
//
// These placeholder values exist to exercise the prototype UI. They have not
// been clinically validated or approved. A future settings/API layer should
// replace this object without changing presentation components.
export const DEMONSTRATION_RANGES = {
    heartRate            : {
        min    : 60,
        max    : 120,
        unit   : 'bpm',
        label  : 'Configured demonstration range',
    },
    respirationRate      : {
        min    : 20,
        max    : 50,
        unit   : 'breaths/min',
        label  : 'Configured demonstration range',
    },
    lowBatteryPercentage : 20,
    trendStableDelta     : {
        heartRate      : 1,
        respirationRate: 1,
    },
    staleAfterMs         : 12_000,
    updateIntervalMs     : 4_000,
    historyLimit         : 100,
    trendPointLimit      : 60,
} as const satisfies {
    heartRate            : Demonstration_Range;
    respirationRate      : Demonstration_Range;
    lowBatteryPercentage : number;
    trendStableDelta     : Record<'heartRate' | 'respirationRate', number>;
    staleAfterMs         : number;
    updateIntervalMs     : number;
    historyLimit         : number;
    trendPointLimit      : number;
};

export const DEMONSTRATION_RANGE_DISCLAIMER =
    'Prototype demonstration ranges are configurable and are not clinically validated.';



///////////////////////////////////////////////////////////////////////////////////
//
// Monitoring settings.
//



// Prototype UI bounds only; these are not clinically validated adjustment limits.
export const MONITORING_UI_BOUNDS = {
    heartRate       : { min: 0, max: 240, step: 1, bufferMax: 100 },
    respirationRate : { min: 0, max: 120, step: 1, bufferMax: 60 },
} as const;

export type Monitoring_Settings_Errors = Partial<Record<`${Vital_Kind}.${'min' | 'max' | 'buffer'}`, string>>;

export const create_default_monitoring_settings = (): Monitoring_Settings => ({
    heartRate: { min: DEMONSTRATION_RANGES.heartRate.min, max: DEMONSTRATION_RANGES.heartRate.max, buffer: 0 },
    respirationRate: {
        min: DEMONSTRATION_RANGES.respirationRate.min,
        max: DEMONSTRATION_RANGES.respirationRate.max,
        buffer: 0,
    },
});

export const clone_monitoring_settings = (settings: Monitoring_Settings): Monitoring_Settings => ({
    heartRate: { ...settings.heartRate },
    respirationRate: { ...settings.respirationRate },
});

export const validate_monitoring_settings = (settings: unknown): Monitoring_Settings_Errors => {
    const errors: Monitoring_Settings_Errors = {};
    const candidate = settings as Partial<Monitoring_Settings> | null;
    for (const kind of ['heartRate', 'respirationRate'] as const) {
        const range = candidate?.[kind];
        const bounds = MONITORING_UI_BOUNDS[kind];
        for (const field of ['min', 'max', 'buffer'] as const) {
            const value = range?.[field];
            const minimum = field === 'buffer' ? 0 : bounds.min;
            const maximum = field === 'buffer' ? bounds.bufferMax : bounds.max;
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                errors[`${kind}.${field}`] = 'Enter a number.';
            } else if (value < minimum || value > maximum) {
                errors[`${kind}.${field}`] = `Enter a value from ${minimum} to ${maximum}.`;
            } else if (!Number.isInteger((value - minimum) / bounds.step)) {
                errors[`${kind}.${field}`] = `Use steps of ${bounds.step}.`;
            }
        }
        if (range && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min >= range.max) {
            errors[`${kind}.min`] = 'Lower limit must be smaller than upper limit.';
            errors[`${kind}.max`] = 'Upper limit must be greater than lower limit.';
        }
    }
    return errors;
};



///////////////////////////////////////////////////////////////////////////////////
//
// Status and trend logic.
//



export const get_range_status = (
    value: number | null,
    range: Pick<Demonstration_Range, 'min' | 'max'> & { buffer?: number },
): Range_Status => {
    if (value === null || !Number.isFinite(value) || value < 0) return 'unavailable';
    const buffer = range.buffer ?? 0;
    if (
        !Number.isFinite(range.min) ||
        !Number.isFinite(range.max) ||
        range.min >= range.max ||
        !Number.isFinite(buffer) ||
        buffer < 0
    )
        return 'unavailable';
    if (value < range.min - buffer) return 'below';
    if (value > range.max + buffer) return 'above';
    if (value < range.min || value > range.max) return 'buffer';
    return 'within';
};

// A stale or unreliable reading must not receive a physiological status.
export const is_reading_usable = (reading: Pick<Vital_Reading, 'isStale' | 'signalQuality'>): boolean =>
    !reading.isStale && reading.signalQuality !== 'poor' && reading.signalQuality !== 'unavailable';

export const get_reading_range_status = (
    reading: Vital_Reading,
    range: Pick<Demonstration_Range, 'min' | 'max'> & { buffer?: number },
): Range_Status => (is_reading_usable(reading) ? get_range_status(reading.value, range) : 'unavailable');

export const get_range_for_vital = (kind: Vital_Kind): Demonstration_Range =>
    kind === 'heartRate' ? DEMONSTRATION_RANGES.heartRate : DEMONSTRATION_RANGES.respirationRate;

export const get_trend_direction = (
    current: number | null,
    previous: number | null,
    stable_delta = 1,
): Trend_Direction => {
    if (current === null || previous === null) return 'stable';
    const delta = current - previous;
    if (Math.abs(delta) <= stable_delta) return 'stable';
    return delta > 0 ? 'up' : 'down';
};

export const get_active_alerts = (alerts: readonly Alert[]): Alert[] =>
    alerts.filter((item) => item.status === 'active');

export interface Patient_Board_State {
    label: string;
    detail: string;
    tone: 'normal' | 'warning' | 'critical' | 'offline';
// Higher means more urgent.
    priority: number;
}

// Display state and sorting priority for the overview patient board.
export const get_patient_board_state = (foal: Foal): Patient_Board_State => {
    const alerts = get_active_alerts(foal.alerts);
    const unacknowledged_clinical = alerts.find((alert) => alert.category === 'physiological' && !alert.acknowledged);
    const clinical = alerts.find((alert) => alert.category === 'physiological');
    const equipment = alerts.find((alert) => alert.category === 'equipment' || alert.category === 'connection');

    if (foal.connectionStatus === 'offline') {
        return {
            label: 'Device offline',
            detail: equipment?.title ?? 'No live measurements',
            tone: 'offline',
            priority: 40,
        };
    }

    if (unacknowledged_clinical) {
        return {
            label: 'Clinical alert',
            detail: unacknowledged_clinical.title,
            tone: 'critical',
            priority: 50,
        };
    }

    if (equipment) {
        return {
            label: 'Sensor attention',
            detail: equipment.title,
            tone: 'warning',
            priority: 35,
        };
    }

    if (clinical) {
        return {
            label: clinical.acknowledged ? 'Alert acknowledged' : 'Clinical alert',
            detail: clinical.title,
            tone: 'critical',
            priority: 30,
        };
    }

    if (foal.batteryPercentage <= DEMONSTRATION_RANGES.lowBatteryPercentage) {
        return {
            label: 'Low battery',
            detail: `${foal.batteryPercentage}% remaining`,
            tone: 'warning',
            priority: 25,
        };
    }

    return {
        label: 'Monitoring normally',
        detail: 'No active alerts',
        tone: 'normal',
        priority: 0,
    };
};

// Stable sort for the patient board: most urgent first, original order preserved for ties.
export const sort_foals_by_priority = (foals: readonly Foal[]): Foal[] =>
    foals
        .map((foal, index) => ({ foal, index }))
        .sort(
            (left, right) =>
                get_patient_board_state(right.foal).priority - get_patient_board_state(left.foal).priority ||
                left.index - right.index,
        )
        .map(({ foal }) => foal);



///////////////////////////////////////////////////////////////////////////////////
//
// Formatters.
//



export type Date_Input = string | number | Date;

const to_date = (value: Date_Input): Date => (value instanceof Date ? value : new Date(value));

const is_valid_date = (value: Date): boolean => !Number.isNaN(value.getTime());

export const format_exact_time = (value: Date_Input | null | undefined, locale = 'en-US'): string => {
    if (value === null || value === undefined) return 'Time unavailable';
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Time unavailable';
    return new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    }).format(date);
};

export const format_exact_date_time = (value: Date_Input, locale = 'en-US'): string => {
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Time unavailable';
    return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    }).format(date);
};

// Date only. UTC by default so an ISO date string keeps its calendar day.
export const format_exact_date = (value: Date_Input, locale = 'en-US', timeZone = 'UTC'): string => {
    const date = to_date(value);
    if (!is_valid_date(date)) return 'Date unavailable';
    return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone,
    }).format(date);
};

// 'high-heart-rate-alert' -> 'High heart rate alert'.
export const format_event_title = (type: string): string =>
    type.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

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

export const format_vital_value = (
    value: number | null,
    unit: Vital_Unit,
    unavailable_label = 'Unavailable',
): string => (value === null || !Number.isFinite(value) ? unavailable_label : `${Math.round(value)} ${unit}`);

export const format_vital_delta = (delta: number | null, unit: Vital_Unit): string => {
    if (delta === null || Math.abs(delta) <= 1) return 'No significant change';
    const rounded = Math.round(delta);
    return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ${unit}`;
};

export const format_posture = (posture: Posture): string => {
    const labels: Record<Posture, string> = {
        standing: 'Standing',
        'lying-sternally': 'Lying sternally',
        'lying-laterally': 'Lying laterally',
        changing: 'Changing posture',
        uncertain: 'Classification uncertain',
        unavailable: 'Motion sensor unavailable',
    };
    return labels[posture];
};

export const format_signal_quality = (quality: Signal_Quality): string => {
    const labels: Record<Signal_Quality, string> = {
        good: 'Good',
        fair: 'Fair',
        poor: 'Poor',
        unavailable: 'Unavailable',
    };
    return labels[quality];
};

export const format_age = (dateOfBirth: Date_Input, now: Date_Input = Date.now()): string => {
    const birth = to_date(dateOfBirth);
    const reference = to_date(now);
    if (!is_valid_date(birth) || !is_valid_date(reference)) return 'Age unavailable';
    const hours = Math.max(0, Math.floor((reference.getTime() - birth.getTime()) / 3_600_000));
    if (hours < 48) return `${hours} ${hours === 1 ? 'hour' : 'hours'} old`;
    const days = Math.floor(hours / 24);
    return `${days} ${days === 1 ? 'day' : 'days'} old`;
};



///////////////////////////////////////////////////////////////////////////////////
//
// Presentation (badge labels and tones).
//



export type Status_Badge_Tone = 'positive' | 'warning' | 'critical' | 'info' | 'neutral';

export const range_status_labels: Record<Range_Status, string> = {
    within      : 'Within configured range',
    buffer      : 'Outside range, within alert buffer',
    above       : 'Beyond alert limit',
    below       : 'Beyond alert limit',
    unavailable : 'Signal unavailable',
};

export const range_status_tones: Record<Range_Status, Status_Badge_Tone> = {
    within      : 'positive',
    buffer      : 'warning',
    above       : 'critical',
    below       : 'critical',
    unavailable : 'neutral',
};

export const signal_quality_tones: Record<Signal_Quality, Status_Badge_Tone> = {
    good        : 'positive',
    fair        : 'warning',
    poor        : 'critical',
    unavailable : 'neutral',
};

export const sensor_status_labels: Record<Sensor_Status, string> = {
    connected    : 'Connected',
    degraded     : 'Degraded',
    disconnected : 'Disconnected',
    unavailable  : 'Unavailable',
};

export const sensor_status_tones: Record<Sensor_Status, Status_Badge_Tone> = {
    connected    : 'positive',
    degraded     : 'warning',
    disconnected : 'critical',
    unavailable  : 'neutral',
};

export const electrode_status_labels: Record<Electrode_Status, string> = {
    connected      : 'Connected',
    'poor-contact' : 'Poor contact',
    disconnected   : 'Disconnected',
    unavailable    : 'Unavailable',
};

export const electrode_status_tones: Record<Electrode_Status, Status_Badge_Tone> = {
    connected      : 'positive',
    'poor-contact' : 'warning',
    disconnected   : 'critical',
    unavailable    : 'neutral',
};

export const connection_status_labels: Record<Connection_Status, string> = {
    connected    : 'Connected',
    reconnecting : 'Reconnecting',
    offline      : 'Device offline',
};

export const connection_status_tones: Record<Connection_Status, Status_Badge_Tone> = {
    connected    : 'positive',
    reconnecting : 'warning',
    offline      : 'critical',
};

export const alert_severity_tones: Record<Alert['severity'], Status_Badge_Tone> = {
    critical : 'critical',
    warning  : 'warning',
    info     : 'info',
};

export const alert_category_labels: Record<Alert['category'], string> = {
    physiological : 'Physiological alert',
    equipment     : 'Equipment alert',
    connection    : 'Connection alert',
};

// The status a retained reading may display; unreliable values stay "unavailable".
export function get_displayed_status(reading: Vital_Reading): Range_Status {
    if (!is_reading_usable(reading) || reading.value === null || !Number.isFinite(reading.value) || reading.value < 0) {
        return 'unavailable';
    }

    return reading.status;
}

export function create_trend_accessible_label(
    label: string,
    direction: Trend_Direction,
    delta: number | null,
    unit: string,
    status: Range_Status,
) {
    if (status === 'unavailable') return `${label} trend is unavailable.`;

    const range_phrase: Record<Exclude<Range_Status, 'unavailable'>, string> = {
        within: 'remains within the configured range',
        buffer: 'is outside the configured range, within the alert buffer',
        above: 'is beyond the upper alert limit',
        below: 'is beyond the lower alert limit',
    };

    if (delta === null || !Number.isFinite(delta)) {
        return `${label} change is unavailable and ${range_phrase[status]}.`;
    }

    if (direction === 'stable') {
        return `${label} has no significant change and ${range_phrase[status]}.`;
    }

    const verb = direction === 'up' ? 'increased' : 'decreased';
    return `${label} ${verb} by ${Math.abs(delta)} ${unit} and ${range_phrase[status]}.`;
}
