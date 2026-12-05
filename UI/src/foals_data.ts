// Polls the server for foal data and provides it to React via useSyncExternalStore.



type Foal_Reading = {
    ts: string;
    heart_rate_bpm: number;
    respiration_bpm: number;
    battery_pct: number;
};

type Foal_Alert = {
    id: string;
    ts: string;
    type: string;
    severity: string;
    message: string;
    acknowledged: boolean;
    acknowledged_at: string | null;
    acknowledged_by: string | null;
};

type Vital_Range = { min: number; max: number; buffer: number };

type Foal_Settings = {
    heart_rate: Vital_Range;
    respiration_rate: Vital_Range;
};

export type Foal = {
    id: string;
    name: string;
    stall: string;
    device_id: string;
    breed: string;
    age_days: number;
    admitted_at: string;
    settings: Foal_Settings;
    readings: Foal_Reading[];
    alerts: Foal_Alert[];
};

export type Foals_Data = {
    foals: Foal[];
};

const POLL_INTERVAL_MS = 2_000;

let current_data: Foals_Data | null = null;
const listeners = new Set<() => void>();
let poll_timer: ReturnType<typeof setInterval> | null = null;

const poll = async (): Promise<void> => {
    try {
        const response = await fetch('/api/foals');
        if (!response.ok) return;
        current_data = (await response.json()) as Foals_Data;
        listeners.forEach((listener) => listener());
    } catch {
        // Server not available yet; keep polling.
    }
};

export const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    if (poll_timer === null) {
        void poll();
        poll_timer = setInterval(() => void poll(), POLL_INTERVAL_MS);
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && poll_timer !== null) {
            clearInterval(poll_timer);
            poll_timer = null;
        }
    };
};

export const get_data = (): Foals_Data | null => current_data;

export const get_server_data = (): Foals_Data | null => current_data;
