// A live mock of the monitoring service. It owns the in-memory snapshot of
// foals, ticks the simulated measurements on a timer, applies demonstration
// scenarios, and reconciles alerts and activity as values move.



import {
    clone_monitoring_settings,
    DEMONSTRATION_RANGES,
    get_range_for_vital,
    get_range_status,
    get_reading_range_status,
    get_trend_direction,
    validate_monitoring_settings,
} from './monitoring';
import type {
    Activity,
    Activity_Type,
    Alert,
    Alert_Kind,
    Alert_Severity,
    Foal,
    Monitoring_Listener,
    Monitoring_Snapshot,
    Monitoring_Settings,
    Range_Status,
    Scenario,
    Scenario_Id,
    Signal_Quality,
    Vital_Kind,
    Vital_Reading,
    Vital_Unit,
} from './monitoring';
import {
    create_clinical_series,
    create_initial_foals,
    DEFAULT_SCENARIO_BY_FOAL_ID,
    MOCK_SCENARIOS,
} from './mock_foals';



///////////////////////////////////////////////////////////////////////////////////
//
// Options and the small helpers that drive the simulation.
//



export interface Mock_Foal_Service_Options {
    initial_foals?: Foal[];
    initial_scenarios?: Record<string, Scenario_Id>;
    update_interval_ms?: number;
    now?: () => Date;
    start_on_subscribe?: boolean;
    storage?: Monitoring_Settings_Storage | null;
}

const NORMAL_TARGETS: Record<string, { heartRate: number; respirationRate: number }> = {
    luna  : { heartRate: 84, respirationRate: 30 },
    maple : { heartRate: 92, respirationRate: 34 },
    orion : { heartRate: 78, respirationRate: 26 },
};

const midpoint = (min: number, max: number): number => Math.round((min + max) / 2);

const normal_targets_for = (foalId: string) =>
    NORMAL_TARGETS[foalId] ?? {
        heartRate: midpoint(DEMONSTRATION_RANGES.heartRate.min, DEMONSTRATION_RANGES.heartRate.max),
        respirationRate: midpoint(DEMONSTRATION_RANGES.respirationRate.min, DEMONSTRATION_RANGES.respirationRate.max),
    };

const clone_foals = (foals: Foal[]): Foal[] => structuredClone(foals);

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const step_toward = (current: number, target: number, maximumStep: number): number => {
    const difference = target - current;
    if (Math.abs(difference) <= maximumStep) return target;
    return current + Math.sign(difference) * maximumStep;
};

const build_reading = (
    kind: Vital_Kind,
    value: number,
    previousValue: number | null,
    timestamp: string,
    signalQuality: Signal_Quality = 'good',
): Vital_Reading => {
    const stable_delta = DEMONSTRATION_RANGES.trendStableDelta[kind];
    const unit: Vital_Unit = kind === 'heartRate' ? 'bpm' : 'breaths/min';
    return {
        value,
        previousValue,
        delta: previousValue === null ? 0 : value - previousValue,
        unit,
        trend: get_trend_direction(value, previousValue, stable_delta),
        status: get_range_status(value, get_range_for_vital(kind)),
        signalQuality,
        lastValidAt: timestamp,
        isStale: false,
    };
};

const unavailable_reading = (
    existing: Vital_Reading,
    signalQuality: Signal_Quality = 'unavailable',
): Vital_Reading => ({
    ...existing,
    value: null,
    previousValue: existing.value ?? existing.previousValue,
    delta: null,
    trend: 'stable',
    status: 'unavailable',
    signalQuality,
    isStale: true,
});

const ALERT_METADATA: Record<
    Alert_Kind,
    {
        category: Alert['category'];
        severity: Alert_Severity;
        title: string;
        message: string;
    }
> = {
    'high-heart-rate'              : {
        category : 'physiological',
        severity : 'critical',
        title    : 'Heart rate beyond upper alert limit',
        message  : 'Heart rate is above the configured range and alert buffer.',
    },
    'low-heart-rate'               : {
        category : 'physiological',
        severity : 'critical',
        title    : 'Heart rate beyond lower alert limit',
        message  : 'Heart rate is below the configured range and alert buffer.',
    },
    'high-respiration-rate'        : {
        category : 'physiological',
        severity : 'critical',
        title    : 'Respiration beyond upper alert limit',
        message  : 'Respiration is above the configured range and alert buffer.',
    },
    'low-respiration-rate'         : {
        category : 'physiological',
        severity : 'critical',
        title    : 'Respiration beyond lower alert limit',
        message  : 'Respiration is below the configured range and alert buffer.',
    },
    'ecg-signal-unavailable'       : {
        category : 'equipment',
        severity : 'warning',
        title    : 'ECG signal unavailable',
        message  : 'ECG signal unavailable. Check electrode contact.',
    },
    'respiration-signal-unavailable' : {
        category : 'equipment',
        severity : 'warning',
        title    : 'Respiration signal unavailable',
        message  : 'Respiration signal unavailable. Check sensor placement.',
    },
    'device-offline'               : {
        category : 'connection',
        severity : 'critical',
        title    : 'Device offline',
        message  : 'No current device updates. Previous measurements are marked stale.',
    },
    'low-battery'                  : {
        category : 'equipment',
        severity : 'warning',
        title    : 'Device battery low',
        message  : 'Battery is below the configured demonstration threshold.',
    },
};



///////////////////////////////////////////////////////////////////////////////////
//
// Alert and activity bookkeeping.
//



const create_alert = (foal: Foal, kind: Alert_Kind, startedAt: string, acknowledged = false): Alert => ({
    id: `scenario-${foal.id}-${kind}`,
    foalId: foal.id,
    kind,
    ...ALERT_METADATA[kind],
    startedAt,
    status: 'active',
    acknowledged,
    acknowledgedAt: acknowledged ? startedAt : null,
    acknowledgedBy: acknowledged ? 'Demo clinician' : null,
});

const activity_type_for_alert: Record<Alert_Kind, Activity_Type> = {
    'high-heart-rate'              : 'high-heart-rate-alert',
    'low-heart-rate'               : 'low-heart-rate-alert',
    'high-respiration-rate'        : 'high-respiration-alert',
    'low-respiration-rate'         : 'low-respiration-alert',
    'ecg-signal-unavailable'       : 'electrode-disconnected',
    'respiration-signal-unavailable' : 'respiration-sensor-unavailable',
    'device-offline'               : 'device-offline',
    'low-battery'                  : 'low-battery',
};

const activity_category_for_alert = (alert: Alert): Activity['category'] => {
    if (alert.category === 'physiological') return 'clinical';
    return 'equipment';
};

const prepend_activity = (foal: Foal, item: Activity): Foal => ({
    ...foal,
    activity: [item, ...foal.activity].slice(0, DEMONSTRATION_RANGES.historyLimit),
});

const mark_related_activity_acknowledged = (
    foal: Foal,
    alertId: string,
    acknowledgedAt: string,
    acknowledgedBy: string,
): Foal => ({
    ...foal,
    activity: foal.activity.map((item) =>
        item.alertId === alertId
            ? {
                  ...item,
                  status: 'acknowledged',
                  acknowledgedAt,
                  acknowledgedBy,
              }
            : item,
    ),
});

const resolve_related_alert_activities = (foal: Foal): Foal => {
    const active_alert_ids = new Set(foal.alerts.filter((alert) => alert.status === 'active').map((alert) => alert.id));
    if (active_alert_ids.size === 0) return foal;

    return {
        ...foal,
        activity: foal.activity.map((item) =>
            item.alertId && active_alert_ids.has(item.alertId) ? { ...item, status: 'resolved' } : item,
        ),
    };
};

// Acknowledge an active alert and record the staff action in activity history.
const record_acknowledgement = (foal: Foal, alert: Alert, timestamp: string, acknowledgedBy: string): Foal => {
    const acknowledgement = make_activity(
        foal,
        timestamp,
        'alert-acknowledged',
        'staff',
        `${alert.title} acknowledged by ${acknowledgedBy}; the condition remains active.`,
        'acknowledged',
        alert.id,
    );
    acknowledgement.acknowledgedAt = timestamp;
    acknowledgement.acknowledgedBy = acknowledgedBy;
    return prepend_activity(
        mark_related_activity_acknowledged(foal, alert.id, timestamp, acknowledgedBy),
        acknowledgement,
    );
};

const make_activity = (
    foal: Foal,
    timestamp: string,
    type: Activity_Type,
    category: Activity['category'],
    description: string,
    status: Activity['status'] = 'recorded',
    alertId?: string,
): Activity => ({
    id: `activity-${foal.id}-${timestamp}-${type}`,
    foalId: foal.id,
    timestamp,
    type,
    category,
    description,
    status,
    ...(alertId ? { alertId } : {}),
});



///////////////////////////////////////////////////////////////////////////////////
//
// Per-foal monitoring: status, alerts, and trends.
//



// Re-evaluate the existing readings; settings never drive simulated measurements.
const evaluate_foal_monitoring = (
    foal: Foal,
    timestamp: string,
    source: 'measurement' | 'settings' = 'measurement',
    acknowledge_new = false,
): Foal => {
    const status_for = (kind: Vital_Kind): Range_Status => {
        const sensor_unavailable =
            kind === 'heartRate'
                ? foal.electrodeStatus !== 'connected'
                : foal.respirationSensorStatus === 'disconnected' || foal.respirationSensorStatus === 'unavailable';
        if (foal.connectionStatus === 'offline' || sensor_unavailable) return 'unavailable';
        return get_reading_range_status(foal.measurement[kind], foal.monitoringSettings[kind]);
    };
    const heart_status = status_for('heartRate');
    const respiration_status = status_for('respirationRate');
    const desired_kinds = new Set<Alert_Kind>();
    if (heart_status === 'above') desired_kinds.add('high-heart-rate');
    if (heart_status === 'below') desired_kinds.add('low-heart-rate');
    if (respiration_status === 'above') desired_kinds.add('high-respiration-rate');
    if (respiration_status === 'below') desired_kinds.add('low-respiration-rate');

    const removed_ids = new Set(
        foal.alerts
            .filter((item) => item.category === 'physiological' && !desired_kinds.has(item.kind))
            .map((item) => item.id),
    );
    let next: Foal = {
        ...foal,
        measurement: {
            ...foal.measurement,
            heartRate: { ...foal.measurement.heartRate, status: heart_status },
            respirationRate: { ...foal.measurement.respirationRate, status: respiration_status },
        },
        alerts: foal.alerts.filter((item) => !removed_ids.has(item.id)),
        activity: foal.activity.map((item) =>
            item.alertId && removed_ids.has(item.alertId)
                ? {
                      ...item,
                      status: 'resolved',
                      description:
                          source === 'settings'
                              ? `${item.description} Alert eligibility cleared by updated monitoring settings; no new measurement was taken.`
                              : item.description,
                  }
                : item,
        ),
    };

    for (const kind of desired_kinds) {
        if (next.alerts.some((item) => item.kind === kind && item.status === 'active')) continue;
        const new_alert = create_alert(next, kind, timestamp, acknowledge_new);
        new_alert.id = `${new_alert.id}-${timestamp}`;
        next = { ...next, alerts: [...next.alerts, new_alert] };
        next = prepend_activity(
            next,
            make_activity(
                next,
                timestamp,
                activity_type_for_alert[kind],
                'clinical',
                source === 'settings'
                    ? `Updated monitoring settings make the existing reading eligible for a simulated alert. ${new_alert.message} No new measurement was taken.`
                    : new_alert.message,
                'active',
                new_alert.id,
            ),
        );
        if (acknowledge_new) {
            next = record_acknowledgement(next, new_alert, timestamp, 'Demo clinician');
        }
    }
    return next;
};

const append_trend_point = (
    points: Foal['clinicalSeries']['heartRateTrend'],
    timestamp: string,
    value: number | null,
) => {
    if (value === null) return points;
    return [...points, { timestamp, value }].slice(-DEMONSTRATION_RANGES.trendPointLimit);
};

const advance_clinical_series = (
    foal: Foal,
    timestamp: string,
    include: { ecg: boolean; respiration: boolean },
): Foal => {
    const fresh = create_clinical_series(
        new Date(timestamp),
        foal.measurement.heartRate.value ?? 0,
        foal.measurement.respirationRate.value ?? 0,
    );
    return {
        ...foal,
        clinicalSeries: {
            ecg: include.ecg ? fresh.ecg : foal.clinicalSeries.ecg,
            respiration: include.respiration ? fresh.respiration : foal.clinicalSeries.respiration,
            heartRateTrend: append_trend_point(
                foal.clinicalSeries.heartRateTrend,
                timestamp,
                foal.measurement.heartRate.value,
            ),
            respirationTrend: append_trend_point(
                foal.clinicalSeries.respirationTrend,
                timestamp,
                foal.measurement.respirationRate.value,
            ),
        },
    };
};



///////////////////////////////////////////////////////////////////////////////////
//
// Applying a demonstration scenario to a foal.
//



const active_alert_for_scenario = (scenario: Scenario_Id): Alert_Kind | null => {
    const kinds: Partial<Record<Scenario_Id, Alert_Kind>> = {
        highHR                  : 'high-heart-rate',
        lowHR                   : 'low-heart-rate',
        highResp                : 'high-respiration-rate',
        electrodeDisconnected : 'ecg-signal-unavailable',
        respUnavailable         : 'respiration-signal-unavailable',
        offline                 : 'device-offline',
        lowBattery              : 'low-battery',
        unacknowledged          : 'high-respiration-rate',
        acknowledged            : 'high-respiration-rate',
    };
    return kinds[scenario] ?? null;
};

const values_for_scenario = (foal: Foal, scenario: Scenario_Id): { heartRate: number; respirationRate: number } => {
    const normal = normal_targets_for(foal.id);
    switch (scenario) {
        case 'highHR':
            return { ...normal, heartRate: DEMONSTRATION_RANGES.heartRate.max + 8 };
        case 'lowHR':
            return { ...normal, heartRate: DEMONSTRATION_RANGES.heartRate.min - 8 };
        case 'highResp':
        case 'unacknowledged':
        case 'acknowledged':
            return { ...normal, respirationRate: DEMONSTRATION_RANGES.respirationRate.max + 8 };
        default:
            return normal;
    }
};

const apply_scenario = (foal: Foal, scenario: Scenario_Id, timestamp: string): Foal => {
    const foal_with_resolved_history = resolve_related_alert_activities(foal);
    const targets = values_for_scenario(foal, scenario);
    const previous_connection = foal.connectionStatus;
    const previous_electrode = foal.electrodeStatus;
    const previous_respiration_sensor = foal.respirationSensorStatus;
    const previous_heart = foal.measurement.heartRate.value ?? foal.measurement.heartRate.previousValue;
    const previous_respiration =
        foal.measurement.respirationRate.value ?? foal.measurement.respirationRate.previousValue;

    let next: Foal = {
        ...foal_with_resolved_history,
        connectionStatus: 'connected',
        batteryPercentage:
            foal.batteryPercentage <= DEMONSTRATION_RANGES.lowBatteryPercentage ? 68 : foal.batteryPercentage,
        lastValidUpdate: timestamp,
        electrodeStatus: 'connected',
        respirationSensorStatus: 'connected',
        alerts: [],
        measurement: {
            ...foal.measurement,
            timestamp,
            heartRate: build_reading('heartRate', targets.heartRate, previous_heart, timestamp),
            respirationRate: build_reading('respirationRate', targets.respirationRate, previous_respiration, timestamp),
            movement: {
                ...foal.measurement.movement,
                posture:
                    foal.measurement.movement.posture === 'unavailable'
                        ? 'standing'
                        : foal.measurement.movement.posture,
                sensorStatus: 'connected',
            },
        },
    };

    if (scenario === 'electrodeDisconnected') {
        next = {
            ...next,
            connectionStatus: 'reconnecting',
            electrodeStatus: 'disconnected',
            measurement: {
                ...next.measurement,
                heartRate: unavailable_reading(foal.measurement.heartRate),
            },
        };
    } else if (scenario === 'respUnavailable') {
        next = {
            ...next,
            respirationSensorStatus: 'unavailable',
            measurement: {
                ...next.measurement,
                respirationRate: unavailable_reading(foal.measurement.respirationRate),
            },
        };
    } else if (scenario === 'offline') {
        next = {
            ...next,
            connectionStatus: 'offline',
            lastValidUpdate: foal.lastValidUpdate,
            measurement: {
                ...foal.measurement,
                heartRate: { ...foal.measurement.heartRate, isStale: true },
                respirationRate: { ...foal.measurement.respirationRate, isStale: true },
            },
            clinicalSeries: foal.clinicalSeries,
        };
    } else if (scenario === 'lowBattery') {
        next = { ...next, batteryPercentage: Math.max(5, DEMONSTRATION_RANGES.lowBatteryPercentage - 6) };
    }

    const alert_kind = active_alert_for_scenario(scenario);
    // Physiological eligibility follows the active settings, not the scenario name.
    if (alert_kind && ALERT_METADATA[alert_kind].category !== 'physiological') {
        const scenario_alert = create_alert(next, alert_kind, timestamp);
        next = { ...next, alerts: [scenario_alert] };
        next = prepend_activity(
            next,
            make_activity(
                next,
                timestamp,
                activity_type_for_alert[alert_kind],
                activity_category_for_alert(scenario_alert),
                scenario_alert.message,
                'active',
                scenario_alert.id,
            ),
        );
    }

    if (previous_connection === 'offline' && scenario !== 'offline') {
        next = prepend_activity(
            next,
            make_activity(
                next,
                timestamp,
                'device-reconnected',
                'equipment',
                'Device reconnected and current monitoring resumed.',
                'resolved',
            ),
        );
    }

    if (
        (previous_electrode === 'disconnected' && scenario !== 'electrodeDisconnected') ||
        (previous_respiration_sensor === 'unavailable' && scenario !== 'respUnavailable')
    ) {
        next = prepend_activity(
            next,
            make_activity(
                next,
                timestamp,
                'sensor-restored',
                'equipment',
                'Sensor signal restored and current monitoring resumed.',
                'resolved',
            ),
        );
    }

    if (scenario !== 'offline') {
        next = advance_clinical_series(next, timestamp, {
            ecg: scenario !== 'electrodeDisconnected',
            respiration: scenario !== 'respUnavailable',
        });
    }

    return evaluate_foal_monitoring(next, timestamp, 'measurement', scenario === 'acknowledged');
};

const advance_movement = (foal: Foal, tick: number, timestamp: string): Foal => {
    const one_hour_ago = Date.parse(timestamp) - 60 * 60 * 1_000;
    const recent_rises = foal.activity.filter(
        (item) =>
            item.type === 'stood-up' &&
            Number.isFinite(Date.parse(item.timestamp)) &&
            Date.parse(item.timestamp) >= one_hour_ago,
    ).length;
    const with_current_rise_count: Foal =
        recent_rises === foal.measurement.movement.risesPastHour
            ? foal
            : {
                  ...foal,
                  measurement: {
                      ...foal.measurement,
                      movement: {
                          ...foal.measurement.movement,
                          risesPastHour: recent_rises,
                      },
                  },
              };

    if (with_current_rise_count.measurement.movement.sensorStatus !== 'connected' || tick % 15 !== 0) {
        return with_current_rise_count;
    }
    const current = with_current_rise_count.measurement.movement.posture;
    const next_posture = current === 'standing' ? 'lying-sternally' : 'standing';
    const stood_up = next_posture === 'standing';
    const next: Foal = {
        ...with_current_rise_count,
        measurement: {
            ...with_current_rise_count.measurement,
            movement: {
                ...with_current_rise_count.measurement.movement,
                previousPosture: current,
                posture: next_posture,
                lastPostureChangeAt: timestamp,
                lastStandAt: stood_up ? timestamp : with_current_rise_count.measurement.movement.lastStandAt,
                risesPastHour: recent_rises + (stood_up ? 1 : 0),
            },
        },
    };
    return prepend_activity(
        next,
        make_activity(
            next,
            timestamp,
            stood_up ? 'stood-up' : 'lay-down',
            'movement',
            stood_up ? 'Stood up from a resting posture.' : 'Lay down sternally.',
        ),
    );
};

const advance_foal = (foal: Foal, scenario: Scenario_Id, tick: number, timestamp: string): Foal => {
    if (scenario === 'offline') {
        return evaluate_foal_monitoring(
            {
                ...foal,
                connectionStatus: 'offline',
                measurement: {
                    ...foal.measurement,
                    heartRate: { ...foal.measurement.heartRate, isStale: true },
                    respirationRate: { ...foal.measurement.respirationRate, isStale: true },
                },
            },
            timestamp,
        );
    }

    const targets = values_for_scenario(foal, scenario);
    const heart_available = scenario !== 'electrodeDisconnected';
    const respiration_available = scenario !== 'respUnavailable';
    const current_heart = foal.measurement.heartRate.value ?? targets.heartRate;
    const current_respiration = foal.measurement.respirationRate.value ?? targets.respirationRate;
    const heart_wobble = Math.round(Math.sin((tick + foal.name.length) / 3));
    const respiration_wobble = Math.round(Math.sin((tick + foal.id.length) / 4));
    const next_heart = step_toward(current_heart, targets.heartRate + heart_wobble, 2);
    const next_respiration = step_toward(current_respiration, targets.respirationRate + respiration_wobble, 1);

    let next: Foal = {
        ...foal,
        lastValidUpdate: timestamp,
        batteryPercentage:
            scenario === 'lowBattery'
                ? foal.batteryPercentage
                : clamp(foal.batteryPercentage - (tick % 45 === 0 ? 1 : 0), 0, 100),
        measurement: {
            ...foal.measurement,
            timestamp,
            heartRate: heart_available
                ? build_reading('heartRate', next_heart, foal.measurement.heartRate.value, timestamp)
                : unavailable_reading(foal.measurement.heartRate),
            respirationRate: respiration_available
                ? build_reading('respirationRate', next_respiration, foal.measurement.respirationRate.value, timestamp)
                : unavailable_reading(foal.measurement.respirationRate),
        },
    };

    next = advance_clinical_series(next, timestamp, {
        ecg: heart_available,
        respiration: respiration_available,
    });

    return evaluate_foal_monitoring(advance_movement(next, tick, timestamp), timestamp);
};



///////////////////////////////////////////////////////////////////////////////////
//
// The live mock service.
//



export class Mock_Foal_Service {
    private snapshot: Monitoring_Snapshot;
    private readonly listeners = new Set<Monitoring_Listener>();
    private timer: ReturnType<typeof setInterval> | null = null;
    private readonly now: () => Date;
    private readonly update_interval_ms: number;
    private readonly start_on_subscribe: boolean;
    private readonly settings_store: Monitoring_Settings_Store;

    constructor(options: Mock_Foal_Service_Options = {}) {
        this.now = options.now ?? (() => new Date());
        this.update_interval_ms = options.update_interval_ms ?? DEMONSTRATION_RANGES.updateIntervalMs;
        this.start_on_subscribe = options.start_on_subscribe ?? true;
        this.settings_store = new Monitoring_Settings_Store(options.storage);
        const created_at = this.now();
        this.snapshot = {
            foals: clone_foals(options.initial_foals ?? create_initial_foals(created_at)).map((foal) =>
                evaluate_foal_monitoring(this.settings_store.load(foal), created_at.toISOString(), 'settings'),
            ),
            scenarioByFoalId: {
                ...DEFAULT_SCENARIO_BY_FOAL_ID,
                ...options.initial_scenarios,
            },
            updatedAt: created_at.toISOString(),
            tick: 0,
        };
    }

// Stable function reference designed for React's useSyncExternalStore.
    get_snapshot = (): Monitoring_Snapshot => this.snapshot;

    get_server_snapshot = (): Monitoring_Snapshot => this.snapshot;

    subscribe = (listener: Monitoring_Listener): (() => void) => {
        this.listeners.add(listener);
        if (this.start_on_subscribe) this.start();
        return () => {
            this.listeners.delete(listener);
        };
    };

    start = (): void => {
        if (this.timer !== null) return;
        this.timer = setInterval(this.advance, this.update_interval_ms);
    };

    stop = (): void => {
        if (this.timer === null) return;
        clearInterval(this.timer);
        this.timer = null;
    };

    get_scenario = (foalId: string): Scenario_Id => this.snapshot.scenarioByFoalId[foalId] ?? 'normal';

    get_scenarios = (): readonly Scenario[] => MOCK_SCENARIOS;

    get_settings_persistence_status = (): 'available' | 'unavailable' => this.settings_store.get_status();

    save_monitoring_settings_draft = (foalId: string, settings: Monitoring_Settings): boolean => {
        if (Object.keys(validate_monitoring_settings(settings)).length > 0) return false;
        const index = this.snapshot.foals.findIndex((foal) => foal.id === foalId);
        const current = this.snapshot.foals[index];
        if (!current) return false;
        const next: Foal = { ...current, monitoringSettingsDraft: clone_monitoring_settings(settings) };
        this.settings_store.save(next);
        const foals = [...this.snapshot.foals];
        foals[index] = next;
        this.commit({ ...this.snapshot, foals, updatedAt: this.now().toISOString() });
        return true;
    };

    apply_monitoring_settings = (foalId: string, settings: Monitoring_Settings): boolean => {
        if (Object.keys(validate_monitoring_settings(settings)).length > 0) return false;
        const index = this.snapshot.foals.findIndex((foal) => foal.id === foalId);
        const current = this.snapshot.foals[index];
        if (!current) return false;
        const timestamp = this.now().toISOString();
        const old_settings = clone_monitoring_settings(current.monitoringSettings);
        const new_settings = clone_monitoring_settings(settings);
        let next = evaluate_foal_monitoring(
            {
                ...current,
                monitoringSettings: new_settings,
                monitoringSettingsDraft: null,
            },
            timestamp,
            'settings',
        );
        const summary = (values: Monitoring_Settings): string =>
            `heart rate ${values.heartRate.min}–${values.heartRate.max} bpm (buffer ${values.heartRate.buffer} bpm); respiration ${values.respirationRate.min}–${values.respirationRate.max} breaths/min (buffer ${values.respirationRate.buffer} breaths/min)`;
        const event = make_activity(
            next,
            timestamp,
            'monitoring-settings-applied',
            'staff',
            `Monitoring settings applied for ${current.name}, session ${current.sessionId}. Previous: ${summary(old_settings)}. Active: ${summary(new_settings)}. This records a settings change; no new measurement was taken.`,
        );
        event.sessionId = current.sessionId;
        event.monitoringSettingsChange = { old_settings, new_settings: clone_monitoring_settings(new_settings) };
        next = prepend_activity(next, event);
        this.settings_store.save(next);
        const foals = [...this.snapshot.foals];
        foals[index] = next;
        this.commit({ ...this.snapshot, foals, updatedAt: timestamp });
        return true;
    };

// Runs one deterministic update immediately; also useful for fake-clock tests.
    advance = (): void => {
        const now = this.now();
        const timestamp = now.toISOString();
        const tick = this.snapshot.tick + 1;
        const foals = this.snapshot.foals.map((foal) =>
            advance_foal(foal, this.get_scenario(foal.id), tick, timestamp),
        );
        this.commit({ ...this.snapshot, foals, updatedAt: timestamp, tick });
    };

    set_scenario = (foalId: string, scenario: Scenario_Id): boolean => {
        if (!MOCK_SCENARIOS.some((item) => item.id === scenario)) return false;
        const index = this.snapshot.foals.findIndex((foal) => foal.id === foalId);
        if (index < 0) return false;
        if (this.get_scenario(foalId) === scenario) return true;

        const timestamp = this.now().toISOString();
        const foals = [...this.snapshot.foals];
        const foal = foals[index];
        if (!foal) return false;
        foals[index] = apply_scenario(foal, scenario, timestamp);
        this.commit({
            ...this.snapshot,
            foals,
            scenarioByFoalId: { ...this.snapshot.scenarioByFoalId, [foalId]: scenario },
            updatedAt: timestamp,
        });
        return true;
    };

    acknowledge_alert = (foalId: string, alertId: string, acknowledgedBy = 'Clinical staff'): boolean => {
        const index = this.snapshot.foals.findIndex((foal) => foal.id === foalId);
        const current = this.snapshot.foals[index];
        if (index < 0 || !current) return false;
        const target = current.alerts.find(
            (item) => item.id === alertId && item.status === 'active' && !item.acknowledged,
        );
        if (!target) return false;

        const timestamp = this.now().toISOString();
        let next: Foal = {
            ...current,
            alerts: current.alerts.map((item) =>
                item.id === alertId
                    ? {
                          ...item,
                          acknowledged: true,
                          acknowledgedAt: timestamp,
                          acknowledgedBy,
                      }
                    : item,
            ),
        };
        next = record_acknowledgement(next, target, timestamp, acknowledgedBy);

        const foals = [...this.snapshot.foals];
        foals[index] = next;
        this.commit({ ...this.snapshot, foals, updatedAt: timestamp });
        return true;
    };

    reset = (): void => {
        const now = this.now();
        this.commit({
            foals: create_initial_foals(now).map((foal) =>
                evaluate_foal_monitoring(this.settings_store.load(foal), now.toISOString(), 'settings'),
            ),
            scenarioByFoalId: { ...DEFAULT_SCENARIO_BY_FOAL_ID },
            updatedAt: now.toISOString(),
            tick: 0,
        });
    };

    private commit(next: Monitoring_Snapshot): void {
        this.snapshot = next;
        this.listeners.forEach((listener) => listener());
    }
}



///////////////////////////////////////////////////////////////////////////////////
//
// Persisting monitoring settings.
//



export type Monitoring_Settings_Storage = Pick<Storage, 'getItem' | 'setItem'>;

const monitoring_settings_storage_key = (foalId: string, sessionId: string): string =>
    `foalwatch.monitoring-settings.v1:${encodeURIComponent(foalId)}:${encodeURIComponent(sessionId)}`;

const browser_storage = (): Monitoring_Settings_Storage | null => {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        return null;
    }
};

const read_stored_settings = (value: unknown): Monitoring_Settings | null => {
    if (typeof value !== 'object' || value === null) return null;
    const candidate = value as Partial<Monitoring_Settings>;
    // Older prototype settings without buffers retain their ranges and use zero.
    const normalized = {
        heartRate: {
            ...candidate.heartRate,
            buffer: candidate.heartRate?.buffer === undefined ? 0 : candidate.heartRate.buffer,
        },
        respirationRate: {
            ...candidate.respirationRate,
            buffer: candidate.respirationRate?.buffer === undefined ? 0 : candidate.respirationRate.buffer,
        },
    };
    return Object.keys(validate_monitoring_settings(normalized)).length === 0
        ? clone_monitoring_settings(normalized as Monitoring_Settings)
        : null;
};

// Prototype browser persistence for settings and drafts, scoped to a monitoring session.
export class Monitoring_Settings_Store {
    private readonly storage: Monitoring_Settings_Storage | null;
    private available: boolean;

    constructor(storage?: Monitoring_Settings_Storage | null) {
        this.storage = storage === undefined ? browser_storage() : storage;
        this.available = this.storage !== null;
    }

    get_status = (): 'available' | 'unavailable' => (this.available ? 'available' : 'unavailable');

    load(foal: Foal): Foal {
        if (!this.storage || !this.available) return foal;
        try {
            const raw = this.storage.getItem(monitoring_settings_storage_key(foal.id, foal.sessionId));
            if (!raw) return foal;
            const record: unknown = JSON.parse(raw);
            if (typeof record !== 'object' || record === null) return foal;
            const stored = record as Record<string, unknown>;
            if (stored.version !== 1 || stored.foalId !== foal.id || stored.sessionId !== foal.sessionId) return foal;
            return {
                ...foal,
                monitoringSettings: read_stored_settings(stored.active) ?? foal.monitoringSettings,
                monitoringSettingsDraft: read_stored_settings(stored.draft),
            };
        } catch (error) {
            // Malformed data should not disable otherwise available browser storage.
            if (!(error instanceof SyntaxError)) this.available = false;
            return foal;
        }
    }

    save(foal: Foal): void {
        if (!this.storage || !this.available) return;
        try {
            this.storage.setItem(
                monitoring_settings_storage_key(foal.id, foal.sessionId),
                JSON.stringify({
                    version: 1,
                    foalId: foal.id,
                    sessionId: foal.sessionId,
                    active: foal.monitoringSettings,
                    draft: foal.monitoringSettingsDraft,
                }),
            );
        } catch {
            this.available = false;
        }
    }
}

export const mock_foal_service = new Mock_Foal_Service();

export const select_foal_by_id = (snapshot: Monitoring_Snapshot, foalId: string | undefined): Foal | undefined =>
    snapshot.foals.find((foal) => foal.id === foalId);
