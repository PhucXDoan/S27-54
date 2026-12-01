/**
 * FoalWatch monitoring domain: types, configurable demonstration ranges,
 * settings validation, status/trend logic, text formatters, and the badge
 * label/tone maps used across the UI.
 *
 * Single module by design — this prototype has one domain, so one import
 * point (`./monitoring`) keeps the code flat and easy to navigate.
 */

// ============================================================================
// Types
// ============================================================================

/** ISO-8601 timestamp. Kept as a string so snapshots remain serializable. */
export type ISODateString = string

export type ScenarioId =
  | 'normal'
  | 'highHR'
  | 'lowHR'
  | 'highResp'
  | 'electrodeDisconnected'
  | 'respUnavailable'
  | 'offline'
  | 'lowBattery'
  | 'unacknowledged'
  | 'acknowledged'

export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline'

export type SignalQuality = 'good' | 'fair' | 'poor' | 'unavailable'
export type SensorStatus = 'connected' | 'degraded' | 'disconnected' | 'unavailable'
export type ElectrodeStatus = 'connected' | 'poor-contact' | 'disconnected' | 'unavailable'

export type Posture =
  | 'standing'
  | 'lying-sternally'
  | 'lying-laterally'
  | 'changing'
  | 'uncertain'
  | 'unavailable'

export type RangeStatus = 'within' | 'buffer' | 'above' | 'below' | 'unavailable'
export type TrendDirection = 'up' | 'down' | 'stable'
export type VitalUnit = 'bpm' | 'breaths/min'
export type VitalKind = 'heartRate' | 'respirationRate'

export interface MonitoringRange {
  min: number
  max: number
  buffer: number
}

export interface MonitoringSettings {
  heartRate: MonitoringRange
  respirationRate: MonitoringRange
}

export interface VitalReading {
  value: number | null
  previousValue: number | null
  delta: number | null
  unit: VitalUnit
  trend: TrendDirection
  status: RangeStatus
  signalQuality: SignalQuality
  lastValidAt: ISODateString | null
  isStale: boolean
}

export interface MovementMeasurement {
  posture: Posture
  previousPosture: Posture | null
  lastPostureChangeAt: ISODateString
  lastStandAt: ISODateString | null
  risesPastHour: number
  sensorStatus: SensorStatus
}

export interface Measurement {
  timestamp: ISODateString
  heartRate: VitalReading
  respirationRate: VitalReading
  movement: MovementMeasurement
}

export type AlertKind =
  | 'high-heart-rate'
  | 'low-heart-rate'
  | 'high-respiration-rate'
  | 'low-respiration-rate'
  | 'ecg-signal-unavailable'
  | 'respiration-signal-unavailable'
  | 'device-offline'
  | 'low-battery'

export type AlertCategory = 'physiological' | 'equipment' | 'connection'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertStatus = 'active' | 'resolved'

export interface Alert {
  id: string
  foalId: string
  kind: AlertKind
  category: AlertCategory
  severity: AlertSeverity
  title: string
  message: string
  startedAt: ISODateString
  status: AlertStatus
  acknowledged: boolean
  acknowledgedAt: ISODateString | null
  acknowledgedBy: string | null
}

export type ActivityType =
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
  | 'monitoring-settings-applied'

export type ActivityCategory = 'movement' | 'clinical' | 'equipment' | 'staff'
export type ActivityStatus = 'active' | 'resolved' | 'recorded' | 'acknowledged'

export interface Activity {
  id: string
  foalId: string
  timestamp: ISODateString
  type: ActivityType
  category: ActivityCategory
  description: string
  status: ActivityStatus
  alertId?: string
  acknowledgedAt?: ISODateString
  acknowledgedBy?: string
  sessionId?: string
  monitoringSettingsChange?: {
    oldSettings: MonitoringSettings
    newSettings: MonitoringSettings
  }
}

export interface VitalPoint {
  timestamp: ISODateString
  value: number
}

export interface WaveformPoint {
  /** Offset from the newest sample, in seconds. */
  offsetSeconds: number
  value: number
}

export interface ClinicalSeries {
  ecg: WaveformPoint[]
  respiration: WaveformPoint[]
  heartRateTrend: VitalPoint[]
  respirationTrend: VitalPoint[]
}

export interface Foal {
  id: string
  sessionId: string
  monitoringSettings: MonitoringSettings
  monitoringSettingsDraft: MonitoringSettings | null
  patientId: string
  name: string
  mareName: string
  stall: string
  photoUrl: string
  dateOfBirth: ISODateString
  measurement: Measurement
  connectionStatus: ConnectionStatus
  batteryPercentage: number
  lastValidUpdate: ISODateString
  electrodeStatus: ElectrodeStatus
  respirationSensorStatus: SensorStatus
  alerts: Alert[]
  activity: Activity[]
  clinicalSeries: ClinicalSeries
}

export interface Scenario {
  id: ScenarioId
  label: string
  description: string
}

export interface MonitoringSnapshot {
  foals: Foal[]
  scenarioByFoalId: Record<string, ScenarioId>
  updatedAt: ISODateString
  tick: number
}

export type MonitoringListener = () => void

// ============================================================================
// Demonstration ranges
// ============================================================================

export interface DemonstrationRange {
  min: number
  max: number
  unit: VitalUnit
  label: string
}

/**
 * CONFIGURABLE DEMONSTRATION RANGES ONLY.
 *
 * These placeholder values exist to exercise the prototype UI. They have not
 * been clinically validated or approved. A future settings/API layer should
 * replace this object without changing presentation components.
 */
export const DEMONSTRATION_RANGES = {
  heartRate: {
    min: 60,
    max: 120,
    unit: 'bpm',
    label: 'Configured demonstration range',
  },
  respirationRate: {
    min: 20,
    max: 50,
    unit: 'breaths/min',
    label: 'Configured demonstration range',
  },
  lowBatteryPercentage: 20,
  trendStableDelta: {
    heartRate: 1,
    respirationRate: 1,
  },
  staleAfterMs: 12_000,
  updateIntervalMs: 4_000,
  historyLimit: 100,
  trendPointLimit: 60,
} as const satisfies {
  heartRate: DemonstrationRange
  respirationRate: DemonstrationRange
  lowBatteryPercentage: number
  trendStableDelta: Record<'heartRate' | 'respirationRate', number>
  staleAfterMs: number
  updateIntervalMs: number
  historyLimit: number
  trendPointLimit: number
}

export const DEMONSTRATION_RANGE_DISCLAIMER =
  'Prototype demonstration ranges are configurable and are not clinically validated.'

// ============================================================================
// Monitoring settings
// ============================================================================

/** Prototype UI bounds only; these are not clinically validated adjustment limits. */
export const MONITORING_UI_BOUNDS = {
  heartRate: { min: 0, max: 240, step: 1, bufferMax: 100 },
  respirationRate: { min: 0, max: 120, step: 1, bufferMax: 60 },
} as const

export type MonitoringSettingsErrors = Partial<
  Record<`${VitalKind}.${'min' | 'max' | 'buffer'}`, string>
>

export const createDefaultMonitoringSettings = (): MonitoringSettings => ({
  heartRate: { min: DEMONSTRATION_RANGES.heartRate.min, max: DEMONSTRATION_RANGES.heartRate.max, buffer: 0 },
  respirationRate: { min: DEMONSTRATION_RANGES.respirationRate.min, max: DEMONSTRATION_RANGES.respirationRate.max, buffer: 0 },
})

export const cloneMonitoringSettings = (settings: MonitoringSettings): MonitoringSettings => ({
  heartRate: { ...settings.heartRate },
  respirationRate: { ...settings.respirationRate },
})

export const validateMonitoringSettings = (settings: unknown): MonitoringSettingsErrors => {
  const errors: MonitoringSettingsErrors = {}
  const candidate = settings as Partial<MonitoringSettings> | null
  for (const kind of ['heartRate', 'respirationRate'] as const) {
    const range = candidate?.[kind]
    const bounds = MONITORING_UI_BOUNDS[kind]
    for (const field of ['min', 'max', 'buffer'] as const) {
      const value = range?.[field]
      const minimum = field === 'buffer' ? 0 : bounds.min
      const maximum = field === 'buffer' ? bounds.bufferMax : bounds.max
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors[`${kind}.${field}`] = 'Enter a number.'
      } else if (value < minimum || value > maximum) {
        errors[`${kind}.${field}`] = `Enter a value from ${minimum} to ${maximum}.`
      } else if (!Number.isInteger((value - minimum) / bounds.step)) {
        errors[`${kind}.${field}`] = `Use steps of ${bounds.step}.`
      }
    }
    if (range && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min >= range.max) {
      errors[`${kind}.min`] = 'Lower limit must be smaller than upper limit.'
      errors[`${kind}.max`] = 'Upper limit must be greater than lower limit.'
    }
  }
  return errors
}

// ============================================================================
// Status and trend logic
// ============================================================================

export const getRangeStatus = (
  value: number | null,
  range: Pick<DemonstrationRange, 'min' | 'max'> & { buffer?: number },
): RangeStatus => {
  if (value === null || !Number.isFinite(value) || value < 0) return 'unavailable'
  const buffer = range.buffer ?? 0
  if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min >= range.max || !Number.isFinite(buffer) || buffer < 0) return 'unavailable'
  if (value < range.min - buffer) return 'below'
  if (value > range.max + buffer) return 'above'
  if (value < range.min || value > range.max) return 'buffer'
  return 'within'
}

/** A stale or unreliable reading must not receive a physiological status. */
export const isReadingUsable = (
  reading: Pick<VitalReading, 'isStale' | 'signalQuality'>,
): boolean =>
  !reading.isStale &&
  reading.signalQuality !== 'poor' &&
  reading.signalQuality !== 'unavailable'

export const getReadingRangeStatus = (
  reading: VitalReading,
  range: Pick<DemonstrationRange, 'min' | 'max'> & { buffer?: number },
): RangeStatus =>
  isReadingUsable(reading) ? getRangeStatus(reading.value, range) : 'unavailable'

export const getRangeForVital = (kind: VitalKind): DemonstrationRange =>
  kind === 'heartRate' ? DEMONSTRATION_RANGES.heartRate : DEMONSTRATION_RANGES.respirationRate

export const getTrendDirection = (
  current: number | null,
  previous: number | null,
  stableDelta = 1,
): TrendDirection => {
  if (current === null || previous === null) return 'stable'
  const delta = current - previous
  if (Math.abs(delta) <= stableDelta) return 'stable'
  return delta > 0 ? 'up' : 'down'
}

export const getActiveAlerts = (alerts: readonly Alert[]): Alert[] =>
  alerts.filter((item) => item.status === 'active')

export interface PatientBoardState {
  label: string
  detail: string
  tone: 'normal' | 'warning' | 'critical' | 'offline'
  /** Higher means more urgent. */
  priority: number
}

/** Display state and sorting priority for the overview patient board. */
export const getPatientBoardState = (foal: Foal): PatientBoardState => {
  const alerts = getActiveAlerts(foal.alerts)
  const unacknowledgedClinical = alerts.find(
    (alert) => alert.category === 'physiological' && !alert.acknowledged,
  )
  const clinical = alerts.find((alert) => alert.category === 'physiological')
  const equipment = alerts.find(
    (alert) => alert.category === 'equipment' || alert.category === 'connection',
  )

  if (foal.connectionStatus === 'offline') {
    return {
      label: 'Device offline',
      detail: equipment?.title ?? 'No live measurements',
      tone: 'offline',
      priority: 40,
    }
  }

  if (unacknowledgedClinical) {
    return {
      label: 'Clinical alert',
      detail: unacknowledgedClinical.title,
      tone: 'critical',
      priority: 50,
    }
  }

  if (equipment) {
    return {
      label: 'Sensor attention',
      detail: equipment.title,
      tone: 'warning',
      priority: 35,
    }
  }

  if (clinical) {
    return {
      label: clinical.acknowledged ? 'Alert acknowledged' : 'Clinical alert',
      detail: clinical.title,
      tone: 'critical',
      priority: 30,
    }
  }

  if (foal.batteryPercentage <= DEMONSTRATION_RANGES.lowBatteryPercentage) {
    return {
      label: 'Low battery',
      detail: `${foal.batteryPercentage}% remaining`,
      tone: 'warning',
      priority: 25,
    }
  }

  return {
    label: 'Monitoring normally',
    detail: 'No active alerts',
    tone: 'normal',
    priority: 0,
  }
}

/** Stable sort for the patient board: most urgent first, original order preserved for ties. */
export const sortFoalsByPriority = (foals: readonly Foal[]): Foal[] =>
  foals
    .map((foal, index) => ({ foal, index }))
    .sort((left, right) =>
      getPatientBoardState(right.foal).priority - getPatientBoardState(left.foal).priority ||
      left.index - right.index,
    )
    .map(({ foal }) => foal)

// ============================================================================
// Formatters
// ============================================================================

export type DateInput = string | number | Date

const toDate = (value: DateInput): Date => (value instanceof Date ? value : new Date(value))

const isValidDate = (value: Date): boolean => !Number.isNaN(value.getTime())

export const formatExactTime = (
  value: DateInput | null | undefined,
  locale = 'en-US',
): string => {
  if (value === null || value === undefined) return 'Time unavailable'
  const date = toDate(value)
  if (!isValidDate(date)) return 'Time unavailable'
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

export const formatExactDateTime = (value: DateInput, locale = 'en-US'): string => {
  const date = toDate(value)
  if (!isValidDate(date)) return 'Time unavailable'
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

export const formatRelativeTime = (value: DateInput, now: DateInput = Date.now()): string => {
  const date = toDate(value)
  const reference = toDate(now)
  if (!isValidDate(date) || !isValidDate(reference)) return 'Time unavailable'

  const differenceSeconds = Math.round((date.getTime() - reference.getTime()) / 1_000)
  const absoluteSeconds = Math.abs(differenceSeconds)

  if (absoluteSeconds < 5) return 'just now'

  const units: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
    { unit: 'year', seconds: 365 * 24 * 60 * 60 },
    { unit: 'month', seconds: 30 * 24 * 60 * 60 },
    { unit: 'day', seconds: 24 * 60 * 60 },
    { unit: 'hour', seconds: 60 * 60 },
    { unit: 'minute', seconds: 60 },
    { unit: 'second', seconds: 1 },
  ]
  const selected = units.find(({ seconds }) => absoluteSeconds >= seconds) ?? units[units.length - 1]
  if (!selected) return 'just now'
  const amount = Math.round(differenceSeconds / selected.seconds)
  return new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(amount, selected.unit)
}

export const formatVitalValue = (
  value: number | null,
  unit: VitalUnit,
  unavailableLabel = 'Unavailable',
): string => (value === null || !Number.isFinite(value) ? unavailableLabel : `${Math.round(value)} ${unit}`)

export const formatVitalDelta = (delta: number | null, unit: VitalUnit): string => {
  if (delta === null || Math.abs(delta) <= 1) return 'No significant change'
  const rounded = Math.round(delta)
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ${unit}`
}

export const formatPosture = (posture: Posture): string => {
  const labels: Record<Posture, string> = {
    standing: 'Standing',
    'lying-sternally': 'Lying sternally',
    'lying-laterally': 'Lying laterally',
    changing: 'Changing posture',
    uncertain: 'Classification uncertain',
    unavailable: 'Motion sensor unavailable',
  }
  return labels[posture]
}

export const formatSignalQuality = (quality: SignalQuality): string => {
  const labels: Record<SignalQuality, string> = {
    good: 'Good',
    fair: 'Fair',
    poor: 'Poor',
    unavailable: 'Unavailable',
  }
  return labels[quality]
}

export const formatAge = (dateOfBirth: DateInput, now: DateInput = Date.now()): string => {
  const birth = toDate(dateOfBirth)
  const reference = toDate(now)
  if (!isValidDate(birth) || !isValidDate(reference)) return 'Age unavailable'
  const hours = Math.max(0, Math.floor((reference.getTime() - birth.getTime()) / 3_600_000))
  if (hours < 48) return `${hours} ${hours === 1 ? 'hour' : 'hours'} old`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} old`
}

// ============================================================================
// Presentation (badge labels and tones)
// ============================================================================

export type StatusBadgeTone = 'positive' | 'warning' | 'critical' | 'info' | 'neutral'

export const rangeStatusLabels: Record<RangeStatus, string> = {
  within: 'Within configured range',
  buffer: 'Outside range, within alert buffer',
  above: 'Beyond alert limit',
  below: 'Beyond alert limit',
  unavailable: 'Signal unavailable',
}

export const rangeStatusTones: Record<RangeStatus, StatusBadgeTone> = {
  within: 'positive',
  buffer: 'warning',
  above: 'critical',
  below: 'critical',
  unavailable: 'neutral',
}

export const signalQualityTones: Record<SignalQuality, StatusBadgeTone> = {
  good: 'positive',
  fair: 'warning',
  poor: 'critical',
  unavailable: 'neutral',
}

export const sensorStatusLabels: Record<SensorStatus, string> = {
  connected: 'Connected',
  degraded: 'Degraded',
  disconnected: 'Disconnected',
  unavailable: 'Unavailable',
}

export const sensorStatusTones: Record<SensorStatus, StatusBadgeTone> = {
  connected: 'positive',
  degraded: 'warning',
  disconnected: 'critical',
  unavailable: 'neutral',
}

export const electrodeStatusLabels: Record<ElectrodeStatus, string> = {
  connected: 'Connected',
  'poor-contact': 'Poor contact',
  disconnected: 'Disconnected',
  unavailable: 'Unavailable',
}

export const electrodeStatusTones: Record<ElectrodeStatus, StatusBadgeTone> = {
  connected: 'positive',
  'poor-contact': 'warning',
  disconnected: 'critical',
  unavailable: 'neutral',
}

export const connectionStatusLabels: Record<ConnectionStatus, string> = {
  connected: 'Connected',
  reconnecting: 'Reconnecting',
  offline: 'Device offline',
}

export const connectionStatusTones: Record<ConnectionStatus, StatusBadgeTone> = {
  connected: 'positive',
  reconnecting: 'warning',
  offline: 'critical',
}

export const alertSeverityTones: Record<Alert['severity'], StatusBadgeTone> = {
  critical: 'critical',
  warning: 'warning',
  info: 'info',
}

export const alertCategoryLabels: Record<Alert['category'], string> = {
  physiological: 'Physiological alert',
  equipment: 'Equipment alert',
  connection: 'Connection alert',
}

/** The status a retained reading may display; unreliable values stay "unavailable". */
export function getDisplayedStatus(reading: VitalReading): RangeStatus {
  if (
    !isReadingUsable(reading) ||
    reading.value === null ||
    !Number.isFinite(reading.value) ||
    reading.value < 0
  ) {
    return 'unavailable'
  }

  return reading.status
}

export function createTrendAccessibleLabel(
  label: string,
  direction: TrendDirection,
  delta: number | null,
  unit: string,
  status: RangeStatus,
) {
  if (status === 'unavailable') return `${label} trend is unavailable.`

  const rangePhrase: Record<Exclude<RangeStatus, 'unavailable'>, string> = {
    within: 'remains within the configured range',
    buffer: 'is outside the configured range, within the alert buffer',
    above: 'is beyond the upper alert limit',
    below: 'is beyond the lower alert limit',
  }

  if (delta === null || !Number.isFinite(delta)) {
    return `${label} change is unavailable and ${rangePhrase[status]}.`
  }

  if (direction === 'stable') {
    return `${label} has no significant change and ${rangePhrase[status]}.`
  }

  const verb = direction === 'up' ? 'increased' : 'decreased'
  return `${label} ${verb} by ${Math.abs(delta)} ${unit} and ${rangePhrase[status]}.`
}
