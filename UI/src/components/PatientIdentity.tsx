import { MapPin } from 'lucide-react';

import type { Foal } from '../foals_data';

import './PatientIdentity.css';

export interface PatientIdentityProps {
    foal: Foal;
    className?: string;
}

///////////////////////////////////////////////////////////////////////////////////
//
// Compact patient identification block for the monitor rail.
//


export function PatientIdentity({ foal, className = '' }: PatientIdentityProps) {
    const initial = foal.name.charAt(0).toUpperCase();

    return (
        <aside className={`monitor-patient ${className}`.trim()} aria-labelledby="monitor-patient-name">
            <div className="monitor-patient__photo">
                <span className="monitor-patient__avatar" aria-hidden="true">
                    {initial}
                </span>
            </div>

            <div className="monitor-patient__content">
                <span className="monitor-patient__eyebrow">Patient</span>
                <h2 id="monitor-patient-name">{foal.name}</h2>

                <dl>
                    <div>
                        <dt>
                            <MapPin aria-hidden="true" />
                            Stall
                        </dt>
                        <dd>{foal.stall}</dd>
                    </div>
                </dl>
            </div>
        </aside>
    );
}
