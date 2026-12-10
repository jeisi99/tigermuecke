// Fehlersuch-Modus: App mit "?debug" am Ende der Adresse öffnen,
// z. B. http://localhost:8080/?debug. Dann zeigt ein Feld unten links,
// was beim Erfassen passiert (Werte, Absenden, Fehler).

export const debugAktiv =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('debug');

type Hoerer = (zeilen: string[]) => void;
const zeilen: string[] = [];
const hoerer = new Set<Hoerer>();

function alsText(wert: unknown): string {
    if (wert instanceof Error || (wert && typeof wert === 'object')) {
        const fehler = wert as {
            name?: string;
            message?: string;
            details?: unknown;
        };
        // Sammelfehler (AggregateError): die einzelnen Gründe mit ausgeben.
        const einzeln = (wert as { errors?: unknown[] }).errors;
        if (Array.isArray(einzeln) && einzeln.length)
            return `${fehler.name ?? ''} ${fehler.message ?? ''} → ${einzeln
                .slice(0, 3)
                .map(alsText)
                .join(' | ')}`;
        if (fehler.message) {
            let details = '';
            try {
                details = fehler.details
                    ? ' ' + JSON.stringify(fehler.details).slice(0, 300)
                    : '';
            } catch {
                details = '';
            }
            return `${fehler.name ?? ''} ${fehler.message}${details}`.trim();
        }
        try {
            return JSON.stringify(wert).slice(0, 300);
        } catch {
            return String(wert);
        }
    }
    return String(wert);
}

export function protokolliere(text: string) {
    if (!debugAktiv) return;
    const zeit = new Date().toLocaleTimeString('de-CH');
    zeilen.push(`${zeit}  ${text}`);
    if (zeilen.length > 80) zeilen.shift();
    hoerer.forEach((h) => h([...zeilen]));
}

export function abonniere(h: Hoerer) {
    hoerer.add(h);
    h([...zeilen]);
    return () => {
        hoerer.delete(h);
    };
}

if (debugAktiv) {
    const error = console.error.bind(console);
    const warn = console.warn.bind(console);
    console.error = (...werte: unknown[]) => {
        protokolliere('FEHLER ' + werte.map(alsText).join(' '));
        error(...werte);
    };
    console.warn = (...werte: unknown[]) => {
        const text = werte.map(alsText).join(' ');
        // Calcite-Hinweise zu veralteten Eigenschaften sind hier nur Lärm.
        if (!text.includes('deprecated')) protokolliere('Warnung ' + text);
        warn(...werte);
    };
    window.addEventListener('error', (event) => {
        // Harmlose Browsermeldung beim Ändern der Fenstergrösse.
        if (event.message?.includes('ResizeObserver')) return;
        protokolliere('FEHLER ' + (event.message || alsText(event.error)));
    });
    window.addEventListener('unhandledrejection', (event) =>
        protokolliere('FEHLER ' + alsText(event.reason))
    );
    protokolliere('Fehlersuch-Modus aktiv');
}
