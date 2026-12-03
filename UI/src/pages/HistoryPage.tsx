import { useNavigate } from 'react-router-dom';

import { HistoryTable } from '../components/HistoryTable';
import { ConnectionBar } from '../components/ConnectionBar';
import type { Foal } from '../monitoring';
import { format_exact_time, format_relative_time } from '../monitoring';

import './HistoryPage.css';

interface HistoryPageProps {
    foal: Foal;
    now?: Date;
}

export function HistoryPage({ foal, now = new Date() }: HistoryPageProps) {
    const navigate = useNavigate();

    return (
        <main className="history-page">
            <ConnectionBar
                status={foal.connectionStatus}
                batteryPercentage={foal.batteryPercentage}
                lastValidUpdate={foal.lastValidUpdate}
                lastUpdateLabel={`${format_exact_time(foal.lastValidUpdate)} · ${format_relative_time(
                    foal.lastValidUpdate,
                    now,
                )}`}
                onBack={() => navigate(`/foals/${foal.id}`)}
                backLabel="Back to monitor"
                title={`${foal.name} / Full history`}
            />
            <HistoryTable
                events={foal.activity}
                title={`${foal.name} event history`}
                description={`Patient ${foal.patientId} · ${foal.stall}. Movement, clinical, equipment, connection, and staff events.`}
            />
        </main>
    );
}
