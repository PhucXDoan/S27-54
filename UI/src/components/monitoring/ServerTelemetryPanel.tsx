import { useEffect, useState } from 'react'

import './ServerTelemetryPanel.css'

interface TelemetrySample {
  device_id: string
  timestamp: string
  sequence: number
  value: number
}

const MAX_POINTS = 72
const CHART_WIDTH = 600
const CHART_HEIGHT = 180
const CHART_PADDING = 14

function isTelemetrySample(value: unknown): value is TelemetrySample {
  if (typeof value !== 'object' || value === null) return false
  const sample = value as Partial<TelemetrySample>
  return (
    typeof sample.device_id === 'string' &&
    typeof sample.timestamp === 'string' &&
    Number.isFinite(Date.parse(sample.timestamp)) &&
    typeof sample.sequence === 'number' &&
    Number.isFinite(sample.sequence) &&
    typeof sample.value === 'number' &&
    Number.isFinite(sample.value)
  )
}

function getChartPoints(values: number[]): string {
  if (values.length < 2) return ''

  const minimum = Math.min(...values)
  const maximum = Math.max(...values)
  const span = Math.max(maximum - minimum, 10)
  const low = minimum - span * 0.1
  const high = maximum + span * 0.1
  const plotWidth = CHART_WIDTH - CHART_PADDING * 2
  const plotHeight = CHART_HEIGHT - CHART_PADDING * 2

  return values
    .map((value, index) => {
      const x = CHART_PADDING + (index / (values.length - 1)) * plotWidth
      const y = CHART_HEIGHT - CHART_PADDING - ((value - low) / (high - low)) * plotHeight
      return x.toFixed(1) + ',' + y.toFixed(1)
    })
    .join(' ')
}

export function ServerTelemetryPanel() {
  const [connected, setConnected] = useState(false)
  const [sample, setSample] = useState<TelemetrySample | null>(null)
  const [values, setValues] = useState<number[]>([])

  useEffect(() => {
    if (typeof EventSource === 'undefined') return
    const stream = new EventSource('/api/telemetry/stream')
    stream.onopen = () => setConnected(true)
    stream.onerror = () => setConnected(false)
    stream.onmessage = (event) => {
      try {
        const incoming: unknown = JSON.parse(event.data)
        if (!isTelemetrySample(incoming)) return
        setConnected(true)
        setSample(incoming)
        setValues((previous) => [...previous, incoming.value].slice(-MAX_POINTS))
      } catch {
        // Ignore malformed events and leave the last valid reading visible.
      }
    }

    return () => stream.close()
  }, [])

  const chartPoints = getChartPoints(values)

  return (
    <section className="server-telemetry panel" aria-labelledby="server-telemetry-title">
      <div className="server-telemetry__details">
        <p className="eyebrow">Live server feed</p>
        <h2 id="server-telemetry-title">Telemetry stream</h2>
        <p className="server-telemetry__description">
          Values are sent from Express to this page in real time.
        </p>
        <div className="server-telemetry__reading" aria-live="polite">
          <strong>{sample ? sample.value.toFixed(1) : '—'}</strong>
          <span>demo units</span>
        </div>
        <div className="server-telemetry__meta">
          <span
            className={'server-telemetry__connection ' + (connected ? 'is-connected' : 'is-waiting')}
          >
            <span aria-hidden="true" />
            {connected ? 'Connected' : 'Connecting'}
          </span>
          {sample && (
            <>
              <span className="server-telemetry__source">
                {sample.device_id}
              </span>
              <time dateTime={sample.timestamp}>
                {new Date(sample.timestamp).toLocaleTimeString()}
              </time>
            </>
          )}
        </div>
      </div>

      <div className="server-telemetry__chart">
        <div className="server-telemetry__chart-heading">
          <span>Signal value</span>
          {sample && <span>Sequence {sample.sequence}</span>}
        </div>
        <svg
          viewBox={'0 0 ' + CHART_WIDTH + ' ' + CHART_HEIGHT}
          role="img"
          aria-label="Live signal waveform"
          preserveAspectRatio="none"
        >
          {[0.25, 0.5, 0.75].map((fraction) => (
            <line
              key={fraction}
              x1={CHART_PADDING}
              x2={CHART_WIDTH - CHART_PADDING}
              y1={CHART_PADDING + fraction * (CHART_HEIGHT - CHART_PADDING * 2)}
              y2={CHART_PADDING + fraction * (CHART_HEIGHT - CHART_PADDING * 2)}
              className="server-telemetry__gridline"
            />
          ))}
          {chartPoints ? (
            <polyline points={chartPoints} className="server-telemetry__wave" />
          ) : (
            <text x="50%" y="50%" textAnchor="middle" className="server-telemetry__empty">
              Waiting for data…
            </text>
          )}
        </svg>
      </div>
    </section>
  )
}