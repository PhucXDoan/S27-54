import { useSyncExternalStore } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';

import { AppHeader } from './components/AppHeader';
import type { Foal_Settings } from './foals_data';
import { get_data, subscribe } from './foals_data';
import { HistoryPage } from './pages/HistoryPage';
import { MonitorPage } from './pages/MonitorPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OverviewPage } from './pages/OverviewPage';

// Server-side write operations.
const acknowledge_alert = async (foalId: string, alertId: string): Promise<void> => {
    await fetch(`/api/foals/${foalId}/alerts/${alertId}/acknowledge`, { method: 'POST' });
};

const apply_settings = async (foalId: string, settings: Foal_Settings): Promise<void> => {
    await fetch(`/api/foals/${foalId}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
    });
};

function PatientRoute({ view }: { view: 'monitor' | 'history' }) {
    const { foalId } = useParams();
    const data = useSyncExternalStore(subscribe, get_data, get_data);
    const foal = data?.foals.find((f) => f.id === foalId);

    if (!foal) return <NotFoundPage />;

    if (view === 'history') return <HistoryPage foal={foal} />;

    return (
        <MonitorPage
            foal={foal}
            onAcknowledgeAlert={(fid, alertId) => void acknowledge_alert(fid, alertId)}
            onApplySettings={(fid, settings) => void apply_settings(fid, settings)}
        />
    );
}

function ApplicationRoutes() {
    const data = useSyncExternalStore(subscribe, get_data, get_data);

    if (!data) {
        return (
            <main className="page-shell">
                <p>Loading patient data…</p>
            </main>
        );
    }

    return (
        <Routes>
            <Route path="/" element={<OverviewPage foals={data.foals} />} />
            <Route path="/foals/:foalId" element={<PatientRoute view="monitor" />} />
            <Route path="/foals/:foalId/history" element={<PatientRoute view="history" />} />
            <Route path="/not-found" element={<NotFoundPage />} />
            <Route path="*" element={<Navigate to="/not-found" replace />} />
        </Routes>
    );
}

export function App() {
    return (
        <div className="app-shell">
            <AppHeader />
            <ApplicationRoutes />
        </div>
    );
}
