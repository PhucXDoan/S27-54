import { DEMONSTRATION_RANGES, type DemonstrationRange } from '../config/demonstrationRanges'
import type {
  Alert,
  Foal,
  RangeStatus,
  TrendDirection,
  VitalKind,
  VitalReading,
} from '../types/monitoring'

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
