import { useSyncExternalStore } from 'react';
import { Navigate, Route, Routes, useMatch, useNavigate, useParams } from 'react-router-dom';

import { ClinicalDetails } from './components/ClinicalDetails';
import { DevScenarioPanel } from './components/DevScenarioPanel';
import { AppHeader } from './components/AppHeader';
import { type Mock_Foal_Service, mock_foal_service, select_foal_by_id } from './mock_foal_service';
import type { Scenario_Id } from './monitoring';
import { HistoryPage } from './pages/HistoryPage';
import { MonitorPage } from './pages/MonitorPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OverviewPage } from './pages/OverviewPage';

interface AppProps {
    service?: Mock_Foal_Service;
}

const DEMO_TOOLS_ENABLED =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1');

interface PatientRouteProps {
    service: Mock_Foal_Service;
    view: 'monitor' | 'history' | 'clinical';
}

function PatientRoute({ service, view }: PatientRouteProps) {
    const { foalId } = useParams();
    const navigate = useNavigate();
    const snapshot = useSyncExternalStore(service.subscribe, service.get_snapshot, service.get_server_snapshot);
    const foal = select_foal_by_id(snapshot, foalId);

    if (!foal) return <NotFoundPage />;

    if (view === 'history') return <HistoryPage foal={foal} />;
    if (view === 'clinical') {
        return (
            <ClinicalDetails
                foal={foal}
                onBack={() => navigate(`/foals/${foal.id}`)}
                onOverview={() => navigate('/')}
            />
        );
    }

    return (
        <MonitorPage
            foal={foal}
            onAcknowledgeAlert={(alertId) => service.acknowledge_alert(foal.id, alertId)}
            onApplyMonitoringSettings={(settings) => service.apply_monitoring_settings(foal.id, settings)}
            onSaveMonitoringSettingsDraft={(settings) => service.save_monitoring_settings_draft(foal.id, settings)}
            settingsPersistenceAvailable={service.get_settings_persistence_status() === 'available'}
        />
    );
}

function ApplicationRoutes({ service }: { service: Mock_Foal_Service }) {
    const snapshot = useSyncExternalStore(service.subscribe, service.get_snapshot, service.get_server_snapshot);

    return (
        <Routes>
            <Route path="/" element={<OverviewPage foals={snapshot.foals} />} />
            <Route path="/foals/:foalId" element={<PatientRoute service={service} view="monitor" />} />
            <Route path="/foals/:foalId/history" element={<PatientRoute service={service} view="history" />} />
            <Route path="/foals/:foalId/clinical" element={<PatientRoute service={service} view="clinical" />} />
            <Route path="/not-found" element={<NotFoundPage />} />
            <Route path="*" element={<Navigate to="/not-found" replace />} />
        </Routes>
    );
}

function DemoControls({ service }: { service: Mock_Foal_Service }) {
    const snapshot = useSyncExternalStore(service.subscribe, service.get_snapshot, service.get_server_snapshot);
    const routeMatch = useMatch('/foals/:foalId/*');
    const routeFoalId = routeMatch?.params.foalId;
    if (!DEMO_TOOLS_ENABLED) return null;

    return (
        <DevScenarioPanel
            key={routeFoalId ?? 'overview'}
            foals={snapshot.foals}
            scenarios={service.get_scenarios()}
            scenarioByFoalId={snapshot.scenarioByFoalId}
            routeFoalId={routeFoalId}
            onSetScenario={(foalId, scenario) => service.set_scenario(foalId, scenario as Scenario_Id)}
            onReset={service.reset}
        />
    );
}

export function App({ service = mock_foal_service }: AppProps) {
    return (
        <div className="app-shell">
            <AppHeader />
            <ApplicationRoutes service={service} />
            <DemoControls service={service} />
        </div>
    );
}
