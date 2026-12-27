import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from './i18n';

// Suche nach Adressen, Strassen und Ortschaften in der Schweiz.
// Dienst: swisstopo / geo.admin.ch (frei nutzbar, ohne Schlüssel).
const SUCHDIENST =
    'https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&sr=4326&limit=8&searchText=';

export type Treffer = {
    text: string;
    lon: number;
    lat: number;
    zoom: number;
};

type Antwort = {
    results?: {
        attrs?: {
            label?: string;
            lon?: number;
            lat?: number;
            origin?: string;
        };
    }[];
};

// Zoomstufe je nach Art des Treffers.
function zoomFuer(origin = '') {
    if (origin === 'address') return 18;
    if (origin === 'gg25') return 13; // Gemeinde
    if (origin === 'kantone') return 10;
    if (origin === 'district') return 11;
    if (origin === 'zipcode') return 14;
    return 16;
}

function ohneHtml(text: string) {
    const div = document.createElement('div');
    div.innerHTML = text;
    return (div.textContent ?? '').trim();
}

export default function Ortssuche({
    onTreffer,
}: {
    onTreffer: (treffer: Treffer) => void;
}) {
    const { t } = useTranslation();
    const [eingabe, setEingabe] = useState('');
    const [treffer, setTreffer] = useState<Treffer[]>([]);
    const [fehler, setFehler] = useState(false);
    const anfrage = useRef<AbortController | null>(null);

    // Vorschläge laden, kurz nachdem nicht mehr getippt wird.
    useEffect(() => {
        const text = eingabe.trim();
        if (text.length < 2) {
            setTreffer([]);
            return;
        }
        const timer = setTimeout(async () => {
            anfrage.current?.abort();
            const controller = new AbortController();
            anfrage.current = controller;
            try {
                const antwort = await fetch(
                    SUCHDIENST + encodeURIComponent(text),
                    { signal: controller.signal }
                );
                const daten = (await antwort.json()) as Antwort;
                setFehler(false);
                setTreffer(
                    (daten.results ?? [])
                        .map((r) => r.attrs)
                        .filter(
                            (a): a is NonNullable<typeof a> =>
                                a?.lon != null && a?.lat != null
                        )
                        .map((a) => ({
                            text: ohneHtml(a.label ?? ''),
                            lon: a.lon as number,
                            lat: a.lat as number,
                            zoom: zoomFuer(a.origin),
                        }))
                );
            } catch (cause) {
                if (controller.signal.aborted) return;
                console.error('Ortssuche fehlgeschlagen:', cause);
                setFehler(true);
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [eingabe]);

    function waehle(eintrag: Treffer) {
        setEingabe(eintrag.text);
        setTreffer([]);
        onTreffer(eintrag);
    }

    return (
        <form
            className="ortssuche"
            role="search"
            onSubmit={(event) => {
                event.preventDefault();
                if (treffer[0]) waehle(treffer[0]);
            }}
        >
            <input
                type="search"
                value={eingabe}
                onChange={(event) => setEingabe(event.target.value)}
                placeholder={t('sucheHinweis')}
                aria-label={t('suche')}
                autoComplete="off"
            />
            {fehler && <p className="ortssuche-fehler">{t('sucheFehler')}</p>}
            {treffer.length > 0 && (
                <ul>
                    {treffer.map((eintrag) => (
                        <li
                            key={`${eintrag.lon},${eintrag.lat},${eintrag.text}`}
                        >
                            <button
                                type="button"
                                onClick={() => waehle(eintrag)}
                            >
                                {eintrag.text}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </form>
    );
}
