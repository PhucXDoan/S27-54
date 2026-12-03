import { useEffect, useState } from 'react';

import './ServerTelemetryPanel.css';

interface TelemetrySample {
    device_id: string;
    timestamp: string;
    sequence: number;
    value: number;
}

const WINDOW_MS = 10_000;
const CHART_WIDTH = 600;
const CHART_HEIGHT = 180;
const CHART_PADDING = 14;

function isTelemetrySample(value: unknown): value is TelemetrySample {
    if (typeof value !== 'object' || value === null) return false;
    const sample = value as Partial<TelemetrySample>;
    return (
        typeof sample.device_id === 'string' &&
        typeof sample.timestamp === 'string' &&
        Number.isFinite(Date.parse(sample.timestamp)) &&
        typeof sample.sequence === 'number' &&
        Number.isFinite(sample.sequence) &&
        typeof sample.value === 'number' &&
        Number.isFinite(sample.value)
    );
}

function getChartPoints(samples: TelemetrySample[]): string {
    const latest = samples[samples.length - 1];
    if (!latest) return '';

    const t1 = Date.parse(latest.timestamp);
    const t0 = t1 - WINDOW_MS;
    const visible = samples.filter((s) => Date.parse(s.timestamp) >= t0);
    if (visible.length < 2) return '';

    const values = visible.map((s) => s.value);
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const span = Math.max(maximum - minimum, 10);
    const low = minimum - span * 0.1;
    const high = maximum + span * 0.1;
    const plotWidth = CHART_WIDTH - CHART_PADDING * 2;
    const plotHeight = CHART_HEIGHT - CHART_PADDING * 2;

    return visible
        .map((s) => {
            const x = CHART_PADDING + ((Date.parse(s.timestamp) - t0) / WINDOW_MS) * plotWidth;
            const y = CHART_HEIGHT - CHART_PADDING - ((s.value - low) / (high - low)) * plotHeight;
            return x.toFixed(1) + ',' + y.toFixed(1);
        })
        .join(' ');
}

export function ServerTelemetryPanel() {
    const [connected, setConnected] = useState(false);
    const [sample, setSample] = useState<TelemetrySample | null>(null);
    const [samples, setSamples] = useState<TelemetrySample[]>([]);
    const [alerted, setAlerted] = useState(false);

    useEffect(() => {
        if (typeof EventSource === 'undefined') return;
        const stream = new EventSource('/api/telemetry/stream');
        stream.onopen = () => setConnected(true);
        stream.onerror = () => setConnected(false);
        stream.onmessage = (event) => {
            try {
                const incoming = JSON.parse(event.data) as { alert: boolean; batch: unknown[] };
                if (!Array.isArray(incoming.batch)) return;
                const batch = incoming.batch.filter(isTelemetrySample);
                const latest = batch[batch.length - 1];
                if (!latest) return;
                setConnected(true);
                setSample(latest);
                setSamples((previous) => {
                    const next = [...previous, ...batch];
                    const newest = next[next.length - 1];
                    if (!newest) return previous;
                    const cutoff = Date.parse(newest.timestamp) - WINDOW_MS;
                    return next.filter((s) => Date.parse(s.timestamp) >= cutoff);
                });
                if (incoming.alert) {
                    setAlerted(true);
                    setTimeout(() => setAlerted(false), 2000);
                }
            } catch {
                // Ignore malformed events and leave the last valid reading visible.
            }
        };

        return () => stream.close();
    }, []);

    const chartPoints = getChartPoints(samples);

    return (
        <section className="server-telemetry panel" aria-labelledby="server-telemetry-title">
            <div className="server-telemetry__details">
                <p className="eyebrow">Live server feed</p>
                <h2 id="server-telemetry-title">Telemetry stream</h2>
                <p className="server-telemetry__description">Values are sent from Express to this page in real time.</p>
                <div className="server-telemetry__reading" aria-live="polite">
                    <strong>{sample ? sample.value.toFixed(1) : '—'}</strong>
                    <span>demo units</span>
                </div>
                <div className="server-telemetry__meta">
                    <span className={'server-telemetry__connection ' + (connected ? 'is-connected' : 'is-waiting')}>
                        <span aria-hidden="true" />
                        {connected ? 'Connected' : 'Connecting'}
                    </span>
                    {sample && (
                        <>
                            <span className="server-telemetry__source">{sample.device_id}</span>
                            <time dateTime={sample.timestamp}>{new Date(sample.timestamp).toLocaleTimeString()}</time>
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
                        <polyline
                            points={chartPoints}
                            className={'server-telemetry__wave' + (alerted ? ' is-alerted' : '')}
                        />
                    ) : (
                        <text x="50%" y="50%" textAnchor="middle" className="server-telemetry__empty">
                            Waiting for data…
                        </text>
                    )}
                </svg>
            </div>
        </section>
    );
}
