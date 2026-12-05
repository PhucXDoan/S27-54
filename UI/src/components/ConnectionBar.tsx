import type { ReactNode } from 'react';
import { ArrowLeft, Battery, BatteryLow, Wifi, WifiOff } from 'lucide-react';

import { format_exact_time, connection_labels, connection_tones } from '../monitoring';
import { StatusBadge } from './StatusBadge';

import './ConnectionBar.css';

export interface ConnectionBarProps {
    connection: 'online' | 'stale' | 'offline';
    batteryPct: number;
    lastReadingTs: string | null;
    onBack?: () => void;
    backLabel?: string;
    title?: string;
    actions?: ReactNode;
    className?: string;
}

///////////////////////////////////////////////////////////////////////////////////
//
// Monitor header: navigation, connection freshness, and battery.
//


export function ConnectionBar({
    connection,
    batteryPct,
    lastReadingTs,
    onBack,
    backLabel = 'All foals',
    title = 'Patient monitor',
    actions,
    className = '',
}: ConnectionBarProps) {
    const battery = Math.min(100, Math.max(0, Math.round(batteryPct)));
    const batteryTone = battery <= 10 ? 'critical' : battery <= 20 ? 'warning' : 'positive';
    const BatteryIcon = battery <= 20 ? BatteryLow : Battery;

    return (
        <header
            className={`monitor-connection-bar monitor-connection-bar--${connection} ${className}`.trim()}
            aria-label="Monitor connection and device status"
        >
            <div className="monitor-connection-bar__nav">
                {onBack && (
                    <button type="button" onClick={onBack} className="monitor-connection-bar__back">
                        <ArrowLeft aria-hidden="true" />
                        <span>{backLabel}</span>
                    </button>
                )}
                <span className="monitor-connection-bar__title">{title}</span>
            </div>

            <div className="monitor-connection-bar__statuses">
                <StatusBadge
                    tone={connection_tones[connection] ?? 'neutral'}
                    icon={connection === 'offline' ? <WifiOff aria-hidden="true" /> : <Wifi aria-hidden="true" />}
                    ariaLabel={`Device status: ${connection_labels[connection] ?? connection}`}
                >
                    {connection_labels[connection] ?? connection}
                </StatusBadge>

                <div className="monitor-connection-bar__update">
                    <span>Last reading</span>
                    <strong>
                        {lastReadingTs ? (
                            <time dateTime={lastReadingTs}>{format_exact_time(lastReadingTs)}</time>
                        ) : (
                            'Unavailable'
                        )}
                    </strong>
                </div>

                <StatusBadge
                    tone={batteryTone}
                    icon={<BatteryIcon aria-hidden="true" />}
                    ariaLabel={`Device battery: ${battery} percent`}
                >
                    {battery}%
                </StatusBadge>

                {actions}
            </div>
        </header>
    );
}
