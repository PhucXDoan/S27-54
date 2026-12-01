import type {
  Alert,
  ConnectionStatus,
  ElectrodeStatus,
  RangeStatus,
  SensorStatus,
  SignalQuality,
  TrendDirection,
  VitalReading,
} from '../../types/monitoring'
import { isReadingUsable } from '../../utils/monitoringStatus'
import type { StatusBadgeTone } from './StatusBadge'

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

export const alertSeverityTones: Record<
  Alert['severity'],
  StatusBadgeTone
> = {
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
