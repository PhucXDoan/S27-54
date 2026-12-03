import { Activity, ArrowUpRight, CircleDot, FileClock, Gauge, HeartPulse, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { RecentActivity } from '../components/RecentActivity';
import { MonitoringRangeCard } from '../components/MonitoringRangeCard';
import { AlertList } from '../components/AlertList';
import { ConnectionBar } from '../components/ConnectionBar';
import { MovementCard } from '../components/MovementCard';
import { PatientIdentity } from '../components/PatientIdentity';
import { StatusBadge } from '../components/StatusBadge';
import {
    electrode_status_labels,
    electrode_status_tones,
    sensor_status_labels,
    sensor_status_tones,
    signal_quality_tones,
} from '../monitoring';
import { VitalSignCard } from '../components/VitalSignCard';
import type { Foal, Monitoring_Settings } from '../monitoring';
import { format_age, format_exact_time, format_relative_time, format_signal_quality } from '../monitoring';

import './MonitorPage.css';

interface MonitorPageProps {
    foal: Foal;
    onAcknowledgeAlert: (alertId: string) => void;
    onApplyMonitoringSettings: (settings: Monitoring_Settings) => boolean;
    onSaveMonitoringSettingsDraft: (settings: Monitoring_Settings) => boolean;
    settingsPersistenceAvailable: boolean;
    now?: Date;
}

export function MonitorPage({
    foal,
    onAcknowledgeAlert,
    onApplyMonitoringSettings,
    onSaveMonitoringSettingsDraft,
    settingsPersistenceAvailable,
    now = new Date(),
}: MonitorPageProps) {
    const navigate = useNavigate();
    const activeAlerts = foal.alerts.filter((alert) => alert.status === 'active');
    const movementIsStale = foal.connectionStatus === 'offline';

    return (
        <main className="monitor-page">
            <ConnectionBar
                status={foal.connectionStatus}
                batteryPercentage={foal.batteryPercentage}
                lastValidUpdate={foal.lastValidUpdate}
                lastUpdateLabel={`${format_exact_time(foal.lastValidUpdate)} · ${format_relative_time(
                    foal.lastValidUpdate,
                    now,
                )}`}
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

            {foal.connectionStatus === 'offline' && (
                <div className="monitor-page__offline" role="alert">
                    <Radio aria-hidden="true" />
                    <div>
                        <strong>DEVICE OFFLINE</strong>
                        <span>
                            No new measurements are being received. Values below are the last known readings and are
                            marked stale.
                        </span>
                    </div>
                </div>
            )}

            <div className="monitor-page__grid">
                <div className="monitor-page__primary">
                    <AlertList
                        alerts={activeAlerts}
                        getStartTimeLabel={(alert) =>
                            `${format_exact_time(alert.startedAt)} · ${format_relative_time(alert.startedAt, now)}`
                        }
                        getAcknowledgementLabel={(alert) =>
                            alert.acknowledgedAt
                                ? `Acknowledged by ${alert.acknowledgedBy ?? 'staff'} at ${format_exact_time(
                                      alert.acknowledgedAt,
                                  )}. Condition remains active.`
                                : undefined
                        }
                        onAcknowledge={onAcknowledgeAlert}
                        onOpenDetails={() => navigate(`/foals/${foal.id}/clinical`)}
                    />

                    <section className="monitor-page__vitals" aria-label="Current vital signs">
                        <VitalSignCard
                            label="Heart rate"
                            reading={foal.measurement.heartRate}
                            signalLabel="ECG signal"
                            latestReadingLabel={format_exact_time(foal.measurement.heartRate.lastValidAt)}
                            unavailableMessage="Heart rate unavailable"
                            unavailableHint="Check ECG electrode contact."
                            staleMessage="Previous heart rate — stale"
                        />
                        <VitalSignCard
                            label="Respiration rate"
                            reading={foal.measurement.respirationRate}
                            signalLabel="Respiration signal"
                            latestReadingLabel={format_exact_time(foal.measurement.respirationRate.lastValidAt)}
                            unavailableMessage="Respiration unavailable"
                            unavailableHint="Check the respiration sensor connection."
                            staleMessage="Previous respiration rate — stale"
                        />
                    </section>

                    <MovementCard
                        movement={foal.measurement.movement}
                        isStale={movementIsStale}
                        lastPostureChangeLabel={format_relative_time(
                            foal.measurement.movement.lastPostureChangeAt,
                            now,
                        )}
                        lastStandingLabel={
                            foal.measurement.movement.lastStandAt
                                ? `Stood up ${format_relative_time(foal.measurement.movement.lastStandAt, now)}`
                                : undefined
                        }
                    />

                    <button
                        className="clinical-details-cta"
                        type="button"
                        onClick={() => navigate(`/foals/${foal.id}/clinical`)}
                    >
                        <span className="clinical-details-cta__icon">
                            <Activity aria-hidden="true" />
                        </span>
                        <span>
                            <strong>View clinical details and waveforms</strong>
                            <small>ECG, respiration, longer trends, and movement transitions</small>
                        </span>
                        <ArrowUpRight aria-hidden="true" />
                    </button>

                    <RecentActivity
                        events={foal.activity}
                        onViewFullHistory={() => navigate(`/foals/${foal.id}/history`)}
                        maxItems={7}
                    />
                </div>

                <aside className="monitor-page__rail" aria-label="Patient and sensor details">
                    <PatientIdentity foal={foal} ageLabel={format_age(foal.dateOfBirth, now)} />

                    <section className="sensor-summary panel" aria-labelledby="sensor-summary-title">
                        <div className="sensor-summary__heading">
                            <div>
                                <p className="eyebrow">Device health</p>
                                <h2 id="sensor-summary-title">Sensors</h2>
                            </div>
                            <Gauge aria-hidden="true" />
                        </div>
                        <dl>
                            <div>
                                <dt>
                                    <HeartPulse aria-hidden="true" /> ECG electrode
                                </dt>
                                <dd>
                                    <StatusBadge tone={electrode_status_tones[foal.electrodeStatus]}>
                                        {electrode_status_labels[foal.electrodeStatus]}
                                    </StatusBadge>
                                </dd>
                            </div>
                            <div>
                                <dt>
                                    <Activity aria-hidden="true" /> ECG quality
                                </dt>
                                <dd>
                                    <StatusBadge tone={signal_quality_tones[foal.measurement.heartRate.signalQuality]}>
                                        {format_signal_quality(foal.measurement.heartRate.signalQuality)}
                                    </StatusBadge>
                                </dd>
                            </div>
                            <div>
                                <dt>
                                    <Radio aria-hidden="true" /> Respiration
                                </dt>
                                <dd>
                                    <StatusBadge tone={sensor_status_tones[foal.respirationSensorStatus]}>
                                        {sensor_status_labels[foal.respirationSensorStatus]}
                                    </StatusBadge>
                                </dd>
                            </div>
                            <div>
                                <dt>
                                    <CircleDot aria-hidden="true" /> Movement
                                </dt>
                                <dd>
                                    <StatusBadge tone={sensor_status_tones[foal.measurement.movement.sensorStatus]}>
                                        {sensor_status_labels[foal.measurement.movement.sensorStatus]}
                                    </StatusBadge>
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <MonitoringRangeCard
                        key={`${foal.id}:${foal.sessionId}`}
                        foalName={foal.name}
                        active={foal.monitoringSettings}
                        draft={foal.monitoringSettingsDraft}
                        persistenceAvailable={settingsPersistenceAvailable}
                        onApply={onApplyMonitoringSettings}
                        onSaveDraft={onSaveMonitoringSettingsDraft}
                    />
                </aside>
            </div>
        </main>
    );
}
