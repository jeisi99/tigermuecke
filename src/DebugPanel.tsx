import React, { useEffect, useState } from 'react';
import { abonniere, debugAktiv } from './debug';

// Zeigt das Protokoll des Fehlersuch-Modus an (nur mit "?debug" in der Adresse).
export default function DebugPanel() {
    const [zeilen, setZeilen] = useState<string[]>([]);
    const [kopiert, setKopiert] = useState(false);
    useEffect(() => (debugAktiv ? abonniere(setZeilen) : undefined), []);
    if (!debugAktiv) return null;
    const text = zeilen.join('\n');
    return (
        <div className="debug-panel">
            <div className="debug-kopf">
                <strong>Fehlersuche</strong>
                <button
                    type="button"
                    onClick={() => {
                        void navigator.clipboard?.writeText(text).then(() => {
                            setKopiert(true);
                            setTimeout(() => setKopiert(false), 1500);
                        });
                    }}
                >
                    {kopiert ? 'Kopiert' : 'Kopieren'}
                </button>
            </div>
            <pre>{text}</pre>
        </div>
    );
}
