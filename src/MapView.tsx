/// <reference types="@arcgis/map-components/types/react" />
/// <reference types="@arcgis/charts-components/types/react" />
import React, { useEffect, useMemo, useRef, useState } from 'react';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import FeatureTemplate from '@arcgis/core/layers/support/FeatureTemplate.js';
import CodedValueDomain from '@arcgis/core/layers/support/CodedValueDomain.js';
import FormTemplate from '@arcgis/core/form/FormTemplate.js';
import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
import TextContent from '@arcgis/core/popup/content/TextContent.js';
import CustomContent from '@arcgis/core/popup/content/CustomContent.js';
import AttachmentsContent from '@arcgis/core/popup/content/AttachmentsContent.js';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer.js';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js';
import TimeExtent from '@arcgis/core/time/TimeExtent.js';
import { watch } from '@arcgis/core/core/reactiveUtils.js';
import esriConfig from '@arcgis/core/config.js';
import { createModel } from '@arcgis/charts-components/model/shared/setup-utils';
import '@arcgis/charts-components/components/arcgis-chart';

type CategoryChartModel = Awaited<ReturnType<typeof createModel<'pieChart'>>>;
import { useTranslation, translate, Language } from './i18n';
import Hilfe from './Hilfe';
import Ortssuche, { Treffer } from './Ortssuche';
import { zipSync, strToU8 } from 'fflate';
import { findeKanton } from './kanton';
import { debugAktiv, protokolliere } from './debug';
import DebugPanel from './DebugPanel';

// These imports register the custom HTML elements used in the TSX below.
import '@arcgis/map-components/components/arcgis-map';
import '@arcgis/map-components/components/arcgis-zoom';
import '@arcgis/map-components/components/arcgis-home';
import '@arcgis/map-components/components/arcgis-locate';
import '@arcgis/map-components/components/arcgis-expand';
import '@arcgis/map-components/components/arcgis-legend';
import '@arcgis/map-components/components/arcgis-editor';
import '@arcgis/map-components/components/arcgis-popup';
import '@arcgis/map-components/components/arcgis-time-bar';
import '@arcgis/map-components/components/arcgis-time-bar-slider';
import type { ArcgisMap } from '@arcgis/map-components/components/arcgis-map';
import type { ArcgisEditor } from '@arcgis/map-components/components/arcgis-editor';
import type { ArcgisExpand } from '@arcgis/map-components/components/arcgis-expand';
import type { ArcgisTimeBar } from '@arcgis/map-components/components/arcgis-time-bar';

// =====================================================================
// DATENMODELL
// Feldnamen ("name") müssen genau den Feldnamen im ArcGIS-Online-Layer
// entsprechen. Texte ("labelKey") stehen in src/translations.json.
// Gespeichert wird immer "value", angezeigt wird der übersetzte Text.
// =====================================================================

type Typ = 'brutstaette' | 'eifalle' | 'mueckenfalle';
type Option = { value: string; labelKey?: string; label?: string };

const options: Record<string, Option[]> = {
    typ: [
        { value: 'brutstaette', labelKey: 'typBrutstaette' },
        { value: 'eifalle', labelKey: 'typEifalle' },
        { value: 'mueckenfalle', labelKey: 'typMueckenfalle' },
    ],
    jaNein: [
        { value: 'ja', labelKey: 'ja' },
        { value: 'nein', labelKey: 'nein' },
    ],
    massnahme: [
        { value: 'ja', labelKey: 'ja' },
        { value: 'nein', labelKey: 'nein' },
        { value: 'nicht_moeglich', labelKey: 'nichtMoeglich' },
    ],
    brutTyp: [
        { value: 'blumentopf', labelKey: 'brutBlumentopf' },
        { value: 'regentonne', labelKey: 'brutRegentonne' },
        { value: 'vogelbad_giesskanne', labelKey: 'brutVogelbad' },
        { value: 'dachrinne', labelKey: 'brutDachrinne' },
        { value: 'becher_reifen', labelKey: 'brutBecherReifen' },
        { value: 'abfluss_schacht', labelKey: 'brutAbfluss' },
        { value: 'mauerloch', labelKey: 'brutMauerloch' },
        { value: 'plane_abdeckung', labelKey: 'brutPlane' },
    ],
    zustand: [
        { value: 'in_ordnung', labelKey: 'zustandOk' },
        { value: 'ausgetrocknet', labelKey: 'zustandAusgetrocknet' },
        { value: 'umgekippt', labelKey: 'zustandUmgekippt' },
        { value: 'verschwunden', labelKey: 'zustandVerschwunden' },
        { value: 'sonstiges', labelKey: 'zustandSonstiges' },
    ],
    kanton: [
        ['AG', 'Aargau'],
        ['AI', 'Appenzell Innerrhoden'],
        ['AR', 'Appenzell Ausserrhoden'],
        ['BE', 'Bern'],
        ['BL', 'Basel-Landschaft'],
        ['BS', 'Basel-Stadt'],
        ['FR', 'Fribourg / Freiburg'],
        ['GE', 'Genève'],
        ['GL', 'Glarus'],
        ['GR', 'Graubünden'],
        ['JU', 'Jura'],
        ['LU', 'Luzern'],
        ['NE', 'Neuchâtel'],
        ['NW', 'Nidwalden'],
        ['OW', 'Obwalden'],
        ['SG', 'St. Gallen'],
        ['SH', 'Schaffhausen'],
        ['SO', 'Solothurn'],
        ['SZ', 'Schwyz'],
        ['TG', 'Thurgau'],
        ['TI', 'Ticino'],
        ['UR', 'Uri'],
        ['VD', 'Vaud'],
        ['VS', 'Valais / Wallis'],
        ['ZG', 'Zug'],
        ['ZH', 'Zürich'],
    ].map(([value, name]) => ({ value, label: `${name} (${value})` })),
};

// Kontrolltermine. Für jeden Termin braucht der Layer die Felder k1_…, k2_…, k3_…
const kontrollen = [
    { nr: 1, tage: 5 },
    { nr: 2, tage: 10 },
    { nr: 3, tage: 15 },
];

// Koreanische Buschmücke ("evtl. später"): Das Feld existiert im Layer schon,
// wird aber erst angezeigt, wenn du das hier auf true stellst.
const zeigeKoreicus = false;

type FieldDef = {
    name: string;
    labelKey: string;
    hintKey?: string;
    options?: Option[];
    required?: boolean;
    // Nur bei diesen Typen anzeigen.
    typ?: Typ[];
    // Nur anzeigen, wenn dieses andere Feld den Wert "ja" hat.
    wennJa?: string;
    datum?: boolean;
};

const fallen: Typ[] = ['eifalle', 'mueckenfalle'];

const grundFelder: FieldDef[] = [
    {
        name: 'typ',
        labelKey: 'typ',
        options: options.typ,
        required: true,
    },
    { name: 'name', labelKey: 'name', hintKey: 'nameHint', required: true },
    {
        name: 'datum',
        labelKey: 'datum',
        hintKey: 'datumHint',
        datum: true,
    },
    {
        name: 'kanton',
        labelKey: 'kanton',
        hintKey: 'kantonHint',
        options: options.kanton,
    },
    { name: 'kommentar', labelKey: 'kommentar' },
];

const brutFelder: FieldDef[] = [
    {
        name: 'brut_typ',
        labelKey: 'brutTyp',
        options: options.brutTyp,
        required: true,
        typ: ['brutstaette'],
    },
    {
        name: 'massnahme',
        labelKey: 'massnahme',
        options: options.massnahme,
        typ: ['brutstaette'],
    },
];

function kontrollFelder(nr: number): FieldDef[] {
    const k = `k${nr}_`;
    return [
        {
            name: `${k}datum`,
            labelKey: 'kDatum',
            hintKey: 'kDatumHint',
            datum: true,
        },
        {
            name: `${k}massnahme`,
            labelKey: 'massnahme',
            options: options.massnahme,
            typ: ['brutstaette'],
        },
        {
            name: `${k}zustand`,
            labelKey: 'zustand',
            hintKey: 'zustandHint',
            options: options.zustand,
            typ: fallen,
        },
        {
            name: `${k}gefunden`,
            labelKey: 'gefunden',
            options: options.jaNein,
            typ: fallen,
        },
        {
            name: `${k}eier_aedes`,
            labelKey: 'eierAedes',
            hintKey: 'eierAedesHint',
            typ: ['eifalle'],
            wennJa: `${k}gefunden`,
        },
        {
            name: `${k}eier_andere`,
            labelKey: 'eierAndere',
            hintKey: 'eierAndereHint',
            typ: ['eifalle'],
            wennJa: `${k}gefunden`,
        },
        {
            name: `${k}albopictus`,
            labelKey: 'albopictus',
            typ: ['mueckenfalle'],
            wennJa: `${k}gefunden`,
        },
        {
            name: `${k}japonicus`,
            labelKey: 'japonicus',
            typ: ['mueckenfalle'],
            wennJa: `${k}gefunden`,
        },
        ...(zeigeKoreicus
            ? [
                  {
                      name: `${k}koreicus`,
                      labelKey: 'koreicus',
                      typ: ['mueckenfalle'] as Typ[],
                      wennJa: `${k}gefunden`,
                  },
              ]
            : []),
    ];
}

const alleFelder = [
    ...grundFelder,
    ...brutFelder,
    ...kontrollen.flatMap((k) => kontrollFelder(k.nr)),
];

const mapConfig = {
    // START HERE: Item-ID des Feature-Layers aus der ArcGIS-Online-Adresse
    // (.../home/item.html?id=DIESE_ID).
    featureLayerItemId: 'a2fad85ebaf740d8a593a39a78dd37af',
    layerId: 0,
    layerTitleKey: 'layerTitle',

    // Startansicht: ganze Schweiz. Längengrad zuerst, dann Breitengrad.
    center: [8.2, 46.8],
    zoom: 8,
    basemap: 'topo',

    // Farben der Punkte nach Typ (farbenblind-taugliche Palette).
    categoryRenderer: {
        field: 'typ',
        values: [
            {
                value: 'brutstaette',
                labelKey: 'typBrutstaette',
                color: '#E69F00',
            },
            { value: 'eifalle', labelKey: 'typEifalle', color: '#0072B2' },
            {
                value: 'mueckenfalle',
                labelKey: 'typMueckenfalle',
                color: '#CC79A7',
            },
        ],
        defaultColor: '#808080',
        defaultLabelKey: 'otherCategory',
    },

    dateField: 'datum',
    // Wonach das Diagramm aufteilen kann (Auswahlliste über dem Diagramm).
    diagrammFelder: [
        { field: 'typ', labelKey: 'dTyp' },
        { field: 'k1_gefunden', labelKey: 'dGefunden' },
        { field: 'k1_zustand', labelKey: 'dZustand' },
        { field: 'brut_typ', labelKey: 'dBrutTyp' },
        { field: 'massnahme', labelKey: 'dMassnahme' },
        { field: 'name', labelKey: 'dName' },
    ],
    showEditor: true,
    showTimeBar: true,
};

// =====================================================================
// Hilfsfunktionen
// =====================================================================

function escapeHtml(text: string) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Arcade-Bedingung, wann ein Feld sichtbar ist.
function bedingung(field: FieldDef): string | null {
    const teile: string[] = [];
    if (field.typ)
        teile.push(`Includes(${JSON.stringify(field.typ)}, $feature.typ)`);
    if (field.wennJa) teile.push(`$feature.${field.wennJa} == "ja"`);
    return teile.length ? teile.join(' && ') : null;
}

// Sammelt Arcade-Ausdrücke und vergibt eindeutige Namen.
function createExpressionRegistry() {
    const names = new Map<string, string>();
    return {
        name(expression: string) {
            if (!names.has(expression))
                names.set(expression, `ausdruck_${names.size + 1}`);
            return names.get(expression) as string;
        },
        infos() {
            return [...names].map(([expression, name]) => ({
                name,
                expression,
                returnType: 'boolean' as const,
            }));
        },
    };
}

function optionLabel(option: Option | undefined, t: (key: string) => string) {
    if (!option) return undefined;
    return option.label ?? t(option.labelKey ?? option.value);
}

// =====================================================================
// Karte, Formular und Popup an die Sprache anpassen
// =====================================================================

// Wird vom Knopf "Bearbeiten" im Popup aufgerufen (setzt die Komponente).
let bearbeitePunkt: ((punkt: Graphic) => void) | null = null;

function updateLayerLabels(layer: FeatureLayer, language: Language) {
    const t = (key: string) => translate(language, key);
    const formatDate = (value: unknown) =>
        new Intl.DateTimeFormat(language, {
            dateStyle: 'short',
            timeStyle: 'short',
        }).format(new Date(value as number));
    const formatValue = (field: FieldDef, value: unknown) => {
        if (value === null || value === undefined || value === '') return '';
        if (field.datum) return formatDate(value);
        if (field.options) {
            const label = optionLabel(
                field.options.find((option) => option.value === value),
                t
            );
            if (label) return label;
        }
        return String(value);
    };
    const passt = (field: FieldDef, attributes: Record<string, unknown>) =>
        (!field.typ || field.typ.includes(attributes.typ as Typ)) &&
        (!field.wennJa || attributes[field.wennJa] === 'ja');

    layer.title = t(mapConfig.layerTitleKey);

    // Auswahllisten als Domains am geladenen Layer: Diagramm und Tabellen
    // zeigen so "Eifalle" statt "eifalle".
    for (const field of alleFelder) {
        const layerField = layer.loaded ? layer.getField(field.name) : null;
        if (layerField && field.options)
            layerField.domain = new CodedValueDomain({
                name: field.name,
                codedValues: field.options.map((option) => ({
                    code: option.value,
                    name: optionLabel(option, t) as string,
                })),
            });
    }

    // Vorlagen: beim Erfassen auf der Karte zuerst den Typ wählen.
    layer.templates = options.typ.map(
        (option) =>
            new FeatureTemplate({
                name: optionLabel(option, t),
                drawingTool: 'point',
                prototype: {
                    attributes: { typ: option.value, datum: Date.now() },
                },
            })
    );

    // ---------- Popup ----------
    layer.popupTemplate = new PopupTemplate({
        outFields: ['*'],
        title: (event) => {
            const a = event.graphic.attributes ?? {};
            const typ = formatValue(grundFelder[0], a.typ);
            return (
                [typ, a.name].filter(Boolean).join(' – ') ||
                t(mapConfig.layerTitleKey)
            );
        },
        content: (event) => {
            const a: Record<string, unknown> = event.graphic.attributes ?? {};
            const zeile = (label: string, value: string) =>
                `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(
                    value
                )}</td></tr>`;
            const grund = [...grundFelder, ...brutFelder]
                .filter((field) => field.name !== 'typ' && passt(field, a))
                .map((field) => [
                    t(field.labelKey),
                    formatValue(field, a[field.name]),
                ])
                .filter(([, value]) => value !== '')
                .map(([label, value]) => zeile(label, value))
                .join('');

            // Kontrollen: ein kompakter Block pro Kontrolle (passt aufs Handy).
            let vorher = a.datum as number | null;
            const dauerKey =
                a.typ === 'eifalle'
                    ? 'exposition'
                    : a.typ === 'mueckenfalle'
                    ? 'fangdauer'
                    : null;
            const bloecke = kontrollen
                .filter((k) => a[`k${k.nr}_datum`])
                .map((k) => {
                    const datum = a[`k${k.nr}_datum`] as number;
                    const tage =
                        vorher != null
                            ? Math.round((datum - vorher) / 86400000)
                            : null;
                    vorher = datum;
                    const titel = `${t('kontrolle')} ${k.nr}: ${formatDate(
                        datum
                    )}`;
                    const zeilen = [
                        dauerKey && tage != null
                            ? zeile(t(dauerKey), String(tage))
                            : '',
                        ...kontrollFelder(k.nr)
                            .filter((field) => !field.datum && passt(field, a))
                            .map((field) => [
                                t(field.labelKey),
                                formatValue(field, a[field.name]),
                            ])
                            .filter(([, value]) => value !== '')
                            .map(([label, value]) => zeile(label, value)),
                    ].join('');
                    return `<h4>${escapeHtml(
                        titel
                    )}</h4><table class="esri-widget__table">${zeilen}</table>`;
                });
            const kontrollTabelle = bloecke.length
                ? bloecke.join('')
                : `<p>${escapeHtml(t('keineKontrolle'))}</p>`;

            return [
                // Gut sichtbarer Knopf zum Bearbeiten.
                new CustomContent({
                    creator: () => {
                        const knopf = document.createElement('button');
                        knopf.type = 'button';
                        knopf.textContent = t('bearbeiten');
                        knopf.style.cssText =
                            'width:100%;min-height:44px;padding:8px;border:0;' +
                            'background:#0072b2;color:#fff;cursor:pointer;' +
                            'font:bold 14px Arial,sans-serif';
                        knopf.onclick = () => bearbeitePunkt?.(event.graphic);
                        return knopf;
                    },
                }),
                new TextContent({
                    text: `<table class="esri-widget__table">${grund}</table>
                        <h3>${escapeHtml(t('kontrollen'))}</h3>
                        ${kontrollTabelle}`,
                }),
                new AttachmentsContent({ displayType: 'preview' }),
            ];
        },
    });

    setzeFormular(layer, language, false);
}

// Formular: beim Erfassen nur Grunddaten und Fotos, beim Bearbeiten
// zusätzlich die Kontrollen.
// punktDatum: Datum des Punkts; Kontrollen sind erst ab diesem Tag möglich.
function setzeFormular(
    layer: FeatureLayer,
    language: Language,
    neu: boolean,
    punktDatum?: number | null
) {
    const t = (key: string) => translate(language, key);
    const ausdruecke = createExpressionRegistry();
    const immer = ausdruecke.name('true');
    const fieldElement = (field: FieldDef) => {
        const sichtbar = bedingung(field);
        const sichtbarName = sichtbar ? ausdruecke.name(sichtbar) : undefined;
        return {
            type: 'field' as const,
            fieldName: field.name,
            label: t(field.labelKey),
            hint: field.hintKey ? t(field.hintKey) : undefined,
            // Datum mit Uhrzeit, höchstens heute (keine Daten in der Zukunft).
            input: field.datum
                ? {
                      type: 'datetime-picker' as const,
                      includeTime: true,
                      min: istKontrolldatum(field.name)
                          ? tagesbeginn(punktDatum)
                          : undefined,
                      max: endeHeute(),
                  }
                : undefined,
            visibilityExpression: sichtbarName,
            requiredExpression: field.required
                ? sichtbarName ?? immer
                : undefined,
            domain: field.options
                ? {
                      type: 'coded-value' as const,
                      name: field.name,
                      codedValues: field.options.map((option) => ({
                          code: option.value,
                          name: optionLabel(option, t) as string,
                      })),
                  }
                : undefined,
        };
    };
    const nurBrut = ausdruecke.name(
        `Includes(${JSON.stringify(['brutstaette'])}, $feature.typ)`
    );

    layer.formTemplate = new FormTemplate({
        title: t(mapConfig.layerTitleKey),
        elements: [
            {
                type: 'group',
                label: t('grunddaten'),
                initialState: 'expanded',
                elements: grundFelder.map(fieldElement),
            },
            {
                type: 'group',
                label: t('typBrutstaette'),
                visibilityExpression: nurBrut,
                initialState: 'expanded',
                elements: brutFelder.map(fieldElement),
            },
            ...(neu ? [] : kontrollen).map((k) => ({
                type: 'group' as const,
                label: t('kontrolleTitel')
                    .replace('{nr}', String(k.nr))
                    .replace('{tage}', String(k.tage)),
                // Ohne Sichtbarkeits-Bedingung: Diese liess sich in manchen
                // Umgebungen nicht auswerten und blockierte das Speichern.
                initialState: 'collapsed' as const,
                elements: kontrollFelder(k.nr).map(fieldElement),
            })),
            {
                type: 'attachment',
                label: t('fotos'),
                description: t('fotosHinweis'),
                input: {
                    type: 'attachment',
                    attachmentAssociationType: 'any',
                    inputTypes: [{ type: 'image' }],
                },
            },
        ],
        supportsAttachmentElements: true,
        expressionInfos: ausdruecke.infos(),
    });
}

// Farbpalette für Punkte und Diagramm (gut unterscheidbar, farbenblind-tauglich).
const palette = [
    '#0072B2',
    '#E69F00',
    '#009E73',
    '#CC79A7',
    '#56B4E9',
    '#D55E00',
    '#F0E442',
    '#332288',
    '#999933',
    '#882255',
    '#44AA99',
    '#000000',
];

// Punkte nach dem Feld einfärben, das im Diagramm gewählt ist. So haben
// Karte, Legende und Diagramm dieselben Farben.
function setzeRenderer(
    layer: FeatureLayer,
    feld: string,
    language: Language,
    schulen: string[]
) {
    const t = (key: string) => translate(language, key);
    const typ = mapConfig.categoryRenderer;
    let werte: { value: string; label: string; color: string }[];
    if (feld === typ.field) {
        werte = typ.values.map((v) => ({
            value: v.value,
            label: t(v.labelKey),
            color: v.color,
        }));
    } else {
        const def = alleFelder.find((f) => f.name === feld);
        const liste = def?.options
            ? def.options.map((o) => ({
                  value: o.value,
                  label: optionLabel(o, t) as string,
              }))
            : schulen.map((name) => ({ value: name, label: name }));
        werte = liste.map((w, i) => ({
            ...w,
            color: palette[i % palette.length],
        }));
    }
    layer.renderer = new UniqueValueRenderer({
        field: feld,
        defaultLabel: t('ohneWert'),
        defaultSymbol: new SimpleMarkerSymbol({
            color: [160, 160, 160, 0.6],
            size: 7,
            outline: { color: 'white', width: 0.5 },
        }),
        uniqueValueInfos: werte.map((w) => ({
            value: w.value,
            label: w.label,
            symbol: new SimpleMarkerSymbol({
                color: w.color,
                size: 11,
                outline: { color: 'white', width: 1 },
            }),
        })),
    });
}

// Farbe für das Diagramm, voll deckend: [r, g, b, 255].
function deckendeFarbe(
    farbe: { r: number; g: number; b: number } | null | undefined
): [number, number, number, number] {
    return farbe ? [farbe.r, farbe.g, farbe.b, 255] : [160, 160, 160, 255];
}

// Gewähltes Datum im Zeitschieber, z. B. "28.8.2026".
function datumKurz(datum: Date, language: Language) {
    return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
    }).format(datum);
}

// Liegt ein Datum im Zeitraum des Zeitschiebers? Ohne Zeitraum: immer ja.
function imZeitraum(
    datum: unknown,
    zeitraum: { start: Date; end: Date } | null
) {
    if (!zeitraum) return true;
    if (datum == null || datum === '') return false;
    const zeit = new Date(datum as number).getTime();
    return zeit >= zeitraum.start.getTime() && zeit <= zeitraum.end.getTime();
}

// Beginn des Tages, an dem der Punkt aufgestellt bzw. gefunden wurde:
// früheste erlaubte Zeit für Kontrollen.
function tagesbeginn(datum: unknown) {
    if (datum == null || datum === '') return undefined;
    const tag = new Date(datum as number);
    tag.setHours(0, 0, 0, 0);
    return tag;
}
function setzeKontrollMinimum(layer: FeatureLayer, punktDatum: unknown) {
    for (const gruppe of layer.formTemplate?.elements ?? []) {
        if (gruppe.type !== 'group') continue;
        for (const element of gruppe.elements ?? []) {
            if (
                element.type === 'field' &&
                istKontrolldatum(element.fieldName) &&
                element.input?.type === 'datetime-picker'
            )
                element.input.min = tagesbeginn(punktDatum);
        }
    }
}
function istKontrolldatum(feldname: string | null | undefined) {
    return kontrollen.some((k) => feldname === `k${k.nr}_datum`);
}

// ArcGIS nennt die ungültigen Felder nicht immer: fehlende Pflichtfelder und
// Daten ausserhalb des erlaubten Bereichs selbst suchen.
function ungueltigeFelder(werte: Record<string, unknown>) {
    const leer = (name: string) => werte[name] == null || werte[name] === '';
    const frueh = tagesbeginn(werte[mapConfig.dateField])?.getTime();
    const spaet = endeHeute().getTime();
    return alleFelder
        .filter((feld) => {
            if (feld.typ && !feld.typ.includes(werte.typ as Typ)) return false;
            if (leer(feld.name)) return !!feld.required;
            if (!feld.datum) return false;
            const zeit = new Date(werte[feld.name] as number).getTime();
            return (
                zeit > spaet ||
                (istKontrolldatum(feld.name) && frueh != null && zeit < frueh)
            );
        })
        .map((feld) => feld.name);
}

// Ende des heutigen Tages: späteste erlaubte Zeit für Datumsfelder.
function endeHeute() {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d;
}

// Aktiviert die Zeit über das Datumsfeld, auch wenn das in ArcGIS Online
// nicht eingestellt ist. Gibt einen Statusschlüssel zurück, falls es nicht geht.
async function ensureTimeInfo(
    layer: FeatureLayer,
    signal: AbortSignal
): Promise<string | null> {
    if (layer.timeInfo?.fullTimeExtent?.start) return null;
    const field = layer.getField(mapConfig.dateField);
    if (!field) return 'timeFieldMissing';
    if (!['date', 'date-only', 'timestamp-offset'].includes(field.type))
        return 'timeFieldNotDate';
    const query = layer.createQuery();
    query.outStatistics = [
        {
            statisticType: 'min',
            onStatisticField: field.name,
            outStatisticFieldName: 'minDatum',
        },
        {
            statisticType: 'max',
            onStatisticField: field.name,
            outStatisticFieldName: 'maxDatum',
        },
    ];
    const result = await layer.queryFeatures(query, { signal });
    const stats = result.features[0]?.attributes ?? {};
    if (stats.minDatum == null || stats.maxDatum == null) return null;
    layer.timeInfo = {
        startField: field.name,
        fullTimeExtent: {
            start: new Date(stats.minDatum),
            end: new Date(stats.maxDatum),
        },
    };
    return null;
}

// Antworten von ArcGIS Online beim Speichern abfangen, damit Erfolg und
// Fehler in der Statuszeile sichtbar werden (nicht nur in der Konsole).
type SpeicherMeldung = (ok: boolean, text?: string) => void;
let meldeSpeichern: SpeicherMeldung | null = null;
type EditResult = {
    success?: boolean;
    error?: { code?: number; description?: string };
};
type EditsEreignis = {
    addedFeatures: { error?: unknown }[];
    updatedFeatures: { error?: unknown }[];
};
// Neue Punkte vor dem Senden ergänzen: fehlt das Datum, gilt "jetzt";
// fehlt der Kanton, wird er aus dem Standort bestimmt. So muss das
// Formular während des Ausfüllens nicht verändert werden.
type NeuerPunkt = {
    attributes?: Record<string, unknown>;
    geometry?: {
        x?: number;
        y?: number;
        spatialReference?: { wkid?: number; latestWkid?: number };
    };
};
function ergaenzePunkt(punkt: NeuerPunkt) {
    const attribute = (punkt.attributes ??= {});
    if (attribute.datum == null) attribute.datum = Date.now();
    const { x, y } = punkt.geometry ?? {};
    if (!attribute.kanton && x != null && y != null) {
        // Web Mercator (Meter) oder bereits Längen-/Breitengrad?
        const wgs84 = Math.abs(x) <= 180 && Math.abs(y) <= 90;
        const lon = wgs84 ? x : (x / 6378137) * (180 / Math.PI);
        const lat = wgs84
            ? y
            : (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) *
              (180 / Math.PI);
        const kanton = findeKanton(lon, lat);
        if (kanton) attribute.kanton = kanton;
    }
}
function ergaenzeAnfrage(query: Record<string, unknown> | undefined) {
    if (!query) return;
    if (typeof query.adds === 'string') {
        const adds = JSON.parse(query.adds) as NeuerPunkt[];
        adds.forEach(ergaenzePunkt);
        query.adds = JSON.stringify(adds);
    }
    if (typeof query.edits === 'string') {
        const edits = JSON.parse(query.edits) as { adds?: NeuerPunkt[] }[];
        edits.forEach((edit) => edit.adds?.forEach(ergaenzePunkt));
        query.edits = JSON.stringify(edits);
    }
}

esriConfig.request.interceptors?.push({
    urls: /\/(applyEdits|addFeatures|updateFeatures|addAttachment)\b/,
    before: (params) => {
        protokolliere(`Sende an ArcGIS Online: ${params.url.split('/').pop()}`);
        try {
            ergaenzeAnfrage(
                params.requestOptions?.query as
                    | Record<string, unknown>
                    | undefined
            );
        } catch (cause) {
            console.error('Ergänzen von Datum/Kanton fehlgeschlagen:', cause);
        }
    },
    after: (response) => {
        const data = response.data as
            | {
                  error?: { message?: string; details?: string[] };
                  addResults?: EditResult[];
                  updateResults?: EditResult[];
              }
            | EditResult[]
            | undefined;
        const ergebnisse: EditResult[] = Array.isArray(data)
            ? data.flatMap(
                  (layerResult) =>
                      [
                          ...((layerResult as { addResults?: EditResult[] })
                              .addResults ?? []),
                          ...((layerResult as { updateResults?: EditResult[] })
                              .updateResults ?? []),
                      ] as EditResult[]
              )
            : [...(data?.addResults ?? []), ...(data?.updateResults ?? [])];
        const serverFehler = !Array.isArray(data) ? data?.error : undefined;
        const fehlgeschlagen = ergebnisse.find((r) => r.success === false);
        const fehler = serverFehler
            ? [serverFehler.message, ...(serverFehler.details ?? [])].join(' ')
            : fehlgeschlagen
            ? `${fehlgeschlagen.error?.description ?? ''} (Code ${
                  fehlgeschlagen.error?.code ?? '?'
              })`
            : null;
        if (fehler) console.error('Speichern fehlgeschlagen:', fehler);
        else protokolliere('Antwort von ArcGIS Online: gespeichert');
        meldeSpeichern?.(!fehler, fehler ?? undefined);
    },
    error: (error) => {
        console.error('Speichern fehlgeschlagen:', error);
        meldeSpeichern?.(false, String(error?.message ?? error));
    },
});

// SQL-Bedingung für eine Schule / Organisation (Apostrophe verdoppeln).
function schulBedingung(name: string) {
    return `name = '${name.replace(/'/g, "''")}'`;
}

// Name als Teil eines Dateinamens (ohne Umlaute und Sonderzeichen).
function dateiTeil(name: string) {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
}

// =====================================================================
// Export als CSV (öffnet sich direkt in Excel)
// =====================================================================

async function alleDatenpunkte(layer: FeatureLayer, where = '1=1') {
    const punkte: Graphic[] = [];
    const seite = 1000;
    for (let start = 0; ; start += seite) {
        const query = layer.createQuery();
        query.where = where;
        query.outFields = ['*'];
        query.returnGeometry = true;
        query.outSpatialReference = { wkid: 4326 };
        query.orderByFields = [layer.objectIdField];
        query.start = start;
        query.num = seite;
        const result = await layer.queryFeatures(query);
        punkte.push(...result.features);
        if (!result.exceededTransferLimit && result.features.length < seite)
            return punkte;
        if (!result.features.length) return punkte;
    }
}

function datumText(wert: unknown) {
    if (wert == null || wert === '') return '';
    const d = new Date(wert as number);
    const zwei = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(
        d.getDate()
    )} ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

function csvZelle(wert: unknown) {
    const text = wert == null ? '' : String(wert);
    return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Eine Zeile pro Datenpunkt; Kontrollen nebeneinander (k1_…, k2_…, k3_…),
// dazu die Tage seit dem Aufstellen bzw. der letzten Kontrolle.
function erstelleCsv(
    punkte: Graphic[],
    language: Language,
    fotos?: Map<number, string[]>
) {
    const t = (key: string) => translate(language, key);
    const text = (field: FieldDef, wert: unknown) => {
        if (wert == null || wert === '') return '';
        if (field.datum) return datumText(wert);
        if (field.options) {
            const option = field.options.find((o) => o.value === wert);
            if (option?.label) return option.value; // Kanton als Kürzel
            if (option) return optionLabel(option, t);
        }
        return wert;
    };
    const spalten: {
        kopf: string;
        wert: (a: Record<string, unknown>, g: Graphic) => unknown;
    }[] = [];
    for (const field of [...grundFelder, ...brutFelder])
        spalten.push({
            kopf: field.name,
            wert: (a) => text(field, a[field.name]),
        });
    for (const k of kontrollen) {
        for (const field of kontrollFelder(k.nr)) {
            spalten.push({
                kopf: field.name,
                wert: (a) => text(field, a[field.name]),
            });
            if (field.datum)
                spalten.push({
                    kopf: `k${k.nr}_tage`,
                    wert: (a) => {
                        const jetzt = a[`k${k.nr}_datum`] as number | null;
                        const davor = [
                            a.datum,
                            ...kontrollen
                                .filter((x) => x.nr < k.nr)
                                .map((x) => a[`k${x.nr}_datum`]),
                        ]
                            .filter((x) => x != null && x !== '')
                            .pop() as number | undefined;
                        return jetzt != null && davor != null
                            ? Math.round((jetzt - davor) / 86400000)
                            : '';
                    },
                });
        }
    }
    spalten.push(
        {
            kopf: 'laengengrad',
            wert: (_, g) =>
                g.geometry?.type === 'point'
                    ? (g.geometry as Point).longitude?.toFixed(6)
                    : '',
        },
        {
            kopf: 'breitengrad',
            wert: (_, g) =>
                g.geometry?.type === 'point'
                    ? (g.geometry as Point).latitude?.toFixed(6)
                    : '',
        }
    );
    if (fotos)
        spalten.push({
            kopf: 'fotos',
            wert: (_, g) =>
                (fotos.get(g.getObjectId() as number) ?? []).join(', '),
        });
    const zeilen = [
        spalten.map((s) => s.kopf).join(';'),
        ...punkte.map((g) =>
            spalten
                .map((s) => csvZelle(s.wert(g.attributes ?? {}, g)))
                .join(';')
        ),
    ];
    // BOM, damit Excel Umlaute richtig anzeigt.
    return '\ufeff' + zeilen.join('\r\n');
}

// =====================================================================
// Komponente
// =====================================================================

export default function MapView() {
    const { language, t } = useTranslation();
    const mapElement = useRef<ArcgisMap>(null);
    const editorElement = useRef<ArcgisEditor>(null);
    const editorExpand = useRef<ArcgisExpand>(null);
    const request = useRef<AbortController | null>(null);
    const selectionHandle = useRef<{ remove(): void } | null>(null);
    const editorHandle = useRef<{ remove(): void } | null>(null);
    const kantonHandle = useRef<{ remove(): void } | null>(null);
    const [vorbelegt] = useState(() => new WeakSet<object>());
    const [gemerkt] = useState(() => new WeakSet<object>());
    const [beobachtet] = useState(() => new WeakSet<object>());
    const letzterAblauf = useRef('');
    const [chartModel, setChartModel] = useState<CategoryChartModel>();
    const [diagrammFeld, setDiagrammFeld] = useState('typ');
    // Filter nach Schule / Organisation ('' = alle).
    const [schule, setSchule] = useState('');
    const [schulen, setSchulen] = useState<string[]>([]);
    const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
    const selectedCount = selectedIds.length;
    // One-way native query filter: chart updates must not clear the Editor selection.
    const chartFilter = useMemo(
        () => ({
            objectIds: selectedIds.length ? selectedIds : undefined,
            // Punkte ohne Wert (z. B. Fallen bei "Art der Brutstätte") weglassen.
            where: [
                `${diagrammFeld} IS NOT NULL AND ${diagrammFeld} <> ''`,
                schule ? schulBedingung(schule) : '',
            ]
                .filter(Boolean)
                .join(' AND '),
        }),
        [selectedIds, diagrammFeld, schule]
    );
    const [chartError, setChartError] = useState(false);
    const diagrammAnfrage = useRef(0);
    const ladeSchulenRef = useRef<(() => void) | null>(null);
    const [exportLaeuft, setExportLaeuft] = useState(false);
    const sucheExpand = useRef<ArcgisExpand>(null);
    // Läuft im Editor gerade eine Erfassung oder Bearbeitung? Sonst zeigt das
    // Fenster nur die drei Knöpfe zum Erfassen.
    // "setzen": Typ ist gewählt, der Punkt fehlt noch auf der Karte.
    const [ablauf, setAblauf] = useState<
        'setzen' | 'neu' | 'bearbeiten' | null
    >(null);
    const ablaufHandle = useRef<{ remove(): void } | null>(null);
    const kopfBeobachter = useRef<MutationObserver | null>(null);
    const sprache = useRef(language);
    useEffect(() => {
        sprache.current = language;
    }, [language]);
    // Wurde im Formular etwas geändert? (für die Rückfrage beim Schliessen)
    const geaendert = useRef(false);
    const editsHandle = useRef<{ remove(): void } | null>(null);
    // Auswertungsfenster: offen/zu und verschoben um (x, y) Pixel.
    const [auswertungOffen, setAuswertungOffen] = useState(true);
    const [fensterPos, setFensterPos] = useState({ x: 0, y: 0 });
    const ziehen = useRef<{
        px: number;
        py: number;
        x: number;
        y: number;
    } | null>(null);
    // Gewählter Zeitraum des Zeitschiebers.
    const [zeitraum, setZeitraum] = useState<{ start: Date; end: Date } | null>(
        null
    );
    const zeitschieber = useRef<ArcgisTimeBar>(null);
    const [status, setStatus] = useState('loading');
    const [statusDetail, setStatusDetail] = useState('');
    const [error, setError] = useState('');
    const [fullTimeExtent, setFullTimeExtent] = useState<TimeExtent | null>(
        null
    );

    const [layer] = useState(
        () =>
            new FeatureLayer({
                portalItem: { id: mapConfig.featureLayerItemId },
                layerId: mapConfig.layerId,
                outFields: ['*'],
            })
    );

    // Keep this object stable: replacing layerInfos resets the Editor workflow.
    const editorLayers = useMemo(() => [{ layer }], [layer]);
    const timeStops = useMemo(() => ({ count: 50 }), []);

    useEffect(() => {
        updateLayerLabels(layer, language);
    }, [layer, language]);
    // Punktfarben nach dem gewählten Diagramm-Feld (auch bei neuer Sprache
    // oder wenn neue Schulen dazukommen).
    useEffect(() => {
        setzeRenderer(layer, diagrammFeld, language, schulen);
    }, [layer, diagrammFeld, language, schulen]);
    // Diagramm neu aufbauen, wenn sich Beschriftungen oder Schulen ändern:
    // Farben und Namen der Stücke sind im Diagramm fest vorgegeben.
    // Liste unter dem Diagramm: Farbe, Name und Anteil jedes Stücks.
    const [anteile, setAnteile] = useState<
        { id: string; name: string; farbe: string; prozent: number }[]
    >([]);
    const [ohneDaten, setOhneDaten] = useState(false);
    const diagrammRef = useRef<(() => void) | null>(null);
    useEffect(() => {
        if (layer.loaded) diagrammRef.current?.();
    }, [layer, language, schulen]);
    useEffect(() => {
        meldeSpeichern = (ok, text) => {
            if (ok) {
                setError('');
                setStatus('gespeichert');
                ladeSchulenRef.current?.();
            } else {
                setError('speicherFehler');
                setStatusDetail(text ?? '');
            }
        };
        return () => {
            meldeSpeichern = null;
        };
    }, []);
    useEffect(
        () => () => {
            request.current?.abort();
            selectionHandle.current?.remove();
            editorHandle.current?.remove();
            editsHandle.current?.remove();
            ablaufHandle.current?.remove();
            kopfBeobachter.current?.disconnect();
            kopfBeobachter.current = null;
            kantonHandle.current?.remove();
        },
        []
    );

    function updateChartSelection() {
        const ids =
            mapElement.current?.selectionManager.getSelection(layer) ?? [];
        // A single point opens the edit form directly, bypassing the selection list.
        const workflow = editorElement.current?.activeWorkflow;
        const form =
            workflow?.type === 'update'
                ? workflow.data.viewModel.formViewModel
                : undefined;
        const feature =
            form &&
            ('activeFeature' in form ? form.activeFeature : form.feature);
        const id = feature?.getObjectId();
        setSelectedIds(ids.length ? [...ids] : id != null ? [id] : []);
    }

    // Beim Erfassen Datum (jetzt) und Kanton (aus dem Standort) vorausfüllen,
    // auch bei der Vorlage "New Feature" aus ArcGIS Online.
    function watchKanton() {
        kantonHandle.current?.remove();
        kantonHandle.current = watch(
            () => {
                const workflow = editorElement.current?.activeWorkflow;
                if (workflow?.type !== 'create-features') return null;
                const form = workflow.data.viewModel.formViewModel;
                if (!form) return null;
                const feature =
                    'activeFeature' in form ? form.activeFeature : form.feature;
                const geometry = feature?.geometry;
                // Auch neu prüfen, sobald das Formular den Punkt übernimmt.
                const anzahl = 'features' in form ? form.features.length : 1;
                return feature && geometry?.type === 'point'
                    ? { form, feature, point: geometry, anzahl }
                    : null;
            },
            (value) => {
                if (!value) return;
                const { form, feature, point } = value;
                // Nur einmal pro Punkt; eigene Eingaben werden nie überschrieben.
                if (vorbelegt.has(feature)) return;
                let werte: Record<string, unknown> = {
                    ...feature.attributes,
                };
                try {
                    if ('getValues' in form)
                        werte = { ...werte, ...form.getValues(feature) };
                } catch {
                    // Formular hat den Punkt noch nicht übernommen.
                }
                const neu: Record<string, string | number> = {};
                if (werte.datum == null) neu.datum = Date.now();
                if (
                    !werte.kanton &&
                    point.longitude != null &&
                    point.latitude != null
                ) {
                    const kanton = findeKanton(point.longitude, point.latitude);
                    if (kanton) neu.kanton = kanton;
                }
                if (!Object.keys(neu).length) {
                    vorbelegt.add(feature);
                    return;
                }
                // Im Punkt selbst speichern (überlebt ein Neuladen des
                // Formulars) und im Formular anzeigen.
                for (const [feld, wert] of Object.entries(neu)) {
                    feature.setAttribute(feld, wert);
                    if ('setValueForFieldName' in form) {
                        if (form.features.includes(feature))
                            void form.setValueForFieldName(feld, wert, [
                                feature,
                            ]);
                    } else form.setValue(feld, wert);
                }
            },
            { initial: true }
        );
    }

    // Fehlersuch-Modus: Ablauf, Werte und Absenden des Formulars protokollieren.
    function beobachteFormular() {
        if (!debugAktiv) return;
        const workflow = editorElement.current?.activeWorkflow;
        const schluessel = workflow
            ? `${workflow.type}/${String(workflow.stepId ?? '')}`
            : 'kein Ablauf';
        if (schluessel !== letzterAblauf.current) {
            letzterAblauf.current = schluessel;
            protokolliere(`Ablauf: ${schluessel}`);
        }
        const form = workflow?.data.viewModel.formViewModel;
        if (!form || beobachtet.has(form)) return;
        beobachtet.add(form);
        type FormEreignis = {
            fieldName?: string;
            value?: unknown;
            valid?: boolean;
            results?: { invalidFields?: string[] }[];
        };
        const ereignisse = form as unknown as {
            on(name: string, hoerer: (event: FormEreignis) => void): unknown;
        };
        ereignisse.on('value-change', (event) =>
            protokolliere(
                `Wert ${String(event.fieldName)} = ${JSON.stringify(
                    event.value
                )}`
            )
        );
        ereignisse.on('submit', (event) => {
            const ungueltig = [
                ...new Set(
                    (event.results ?? []).flatMap(
                        (result) => result.invalidFields ?? []
                    )
                ),
            ];
            protokolliere(
                `Absenden: gültig=${String(event.valid)}; ungültige Felder: ${
                    ungueltig.join(', ') || 'keine'
                }`
            );
        });
    }

    // Beim Erstellen nur einen Punkt auf einmal zulassen.
    function begrenzeAufEinenPunkt() {
        const workflow = editorElement.current?.activeWorkflow;
        if (workflow?.type !== 'create-features') return;
        const info = workflow.data.creationInfo;
        if (info && info.maxFeatures !== 1)
            workflow.data.creationInfo = { ...info, maxFeatures: 1 };
    }

    // Fenster schliessen und die Erfassung abbrechen. Ist schon ein Punkt
    // gesetzt oder etwas geändert, vorher nachfragen.
    async function schliesseEditor() {
        const editor = editorElement.current;
        const workflow = editor?.activeWorkflow;
        if (editor && workflow) {
            const ungespeichert =
                workflow.type === 'create-features'
                    ? workflow.numPendingFeatures > 0
                    : geaendert.current;
            if (ungespeichert && !window.confirm(t('verwerfenFrage'))) return;
            await editor.cancelWorkflow({ force: true });
        }
        if (editorExpand.current) editorExpand.current.expanded = false;
    }

    // Einen neuen Punkt dieses Typs erfassen: danach auf die Karte tippen.
    async function starteErfassung(typ: string) {
        const editor = await openEditor();
        const nr = options.typ.findIndex((option) => option.value === typ);
        const template = layer.templates?.[nr];
        if (!editor || !template) return;
        setzeFormular(layer, language, true);
        // Datum "jetzt" bei jeder Erfassung frisch setzen.
        template.prototype = { attributes: { typ, datum: Date.now() } };
        await editor.startCreateFeaturesWorkflowAtFeatureCreation({
            layer,
            template,
        });
        begrenzeAufEinenPunkt();
    }

    // Wird das Editor-Fenster geöffnet, die Auswertung einklappen,
    // damit sie nichts verdeckt.
    function handleEditorExpand() {
        if (editorExpand.current?.expanded) setAuswertungOffen(false);
    }

    // Auswertungsfenster mit der Kopfzeile verschieben.
    function startVerschieben(event: React.PointerEvent<HTMLDivElement>) {
        ziehen.current = {
            px: event.clientX,
            py: event.clientY,
            x: fensterPos.x,
            y: fensterPos.y,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    }
    function verschiebe(event: React.PointerEvent<HTMLDivElement>) {
        const start = ziehen.current;
        if (!start) return;
        const x = start.x + event.clientX - start.px;
        const y = start.y + event.clientY - start.py;
        // Im Kartenbereich bleiben.
        setFensterPos({
            x: Math.min(0, Math.max(-(window.innerWidth - 140), x)),
            y: Math.min(0, Math.max(-(window.innerHeight - 160), y)),
        });
    }
    function stoppVerschieben() {
        ziehen.current = null;
    }

    // Treffer der Ortssuche anzeigen.
    function geheZuOrt(treffer: Treffer) {
        void mapElement.current?.goTo({
            center: [treffer.lon, treffer.lat],
            zoom: treffer.zoom,
        });
        if (sucheExpand.current) sucheExpand.current.expanded = false;
    }

    function merkeAenderungen() {
        const form =
            editorElement.current?.activeWorkflow?.data.viewModel.formViewModel;
        if (!form || gemerkt.has(form)) return;
        gemerkt.add(form);
        (
            form as unknown as {
                on(
                    name: string,
                    hoerer: (event: {
                        fieldName?: string;
                        value?: unknown;
                    }) => void
                ): unknown;
            }
        ).on('value-change', (event) => {
            geaendert.current = true;
            setError((alt) => (alt === 'eingabeFehler' ? '' : alt));
            // Neues Punktdatum: Untergrenze der Kontrollen mitziehen.
            if (event.fieldName === mapConfig.dateField)
                setzeKontrollMinimum(layer, event.value);
        });
        (
            form as unknown as {
                on(
                    name: 'submit',
                    hoerer: (event: {
                        valid?: boolean;
                        results?: {
                            invalidFields?: string[];
                            values?: Record<string, unknown>;
                        }[];
                    }) => void
                ): unknown;
            }
        ).on('submit', (event) => {
            if (event.valid !== false) return;
            // Der Fehler kann in einer zugeklappten Kontrolle liegen: Feld nennen.
            const ungueltig = new Set(
                (event.results ?? []).flatMap((r) => [
                    ...(r.invalidFields ?? []),
                    ...ungueltigeFelder(r.values ?? {}),
                ])
            );
            setError('eingabeFehler');
            setStatusDetail([...ungueltig].map(feldBezeichnung).join('; '));
        });
    }

    // Lesbarer Feldname, bei Kontrollen mit Nummer: "Kontrolle 2: Datum".
    function feldBezeichnung(name: string) {
        const def = alleFelder.find((feld) => feld.name === name);
        const text = def ? t(def.labelKey) : name;
        const nr = /^k(\d+)_/.exec(name)?.[1];
        return nr ? `${t('kontrolle')} ${nr}: ${text}` : text;
    }

    // Anzeige des Fensters dem Stand der Erfassung anpassen.
    function beobachteAblauf() {
        ablaufHandle.current?.remove();
        const workflow = editorElement.current?.activeWorkflow;
        if (!workflow) {
            setError((alt) => (alt === 'eingabeFehler' ? '' : alt));
            geaendert.current = false;
            setAblauf(null);
            return;
        }
        if (workflow.type !== 'create-features') {
            setAblauf('bearbeiten');
            return;
        }
        ablaufHandle.current = watch(
            () => workflow.numPendingFeatures,
            (anzahl) => setAblauf(anzahl > 0 ? 'neu' : 'setzen'),
            { initial: true }
        );
    }

    // Die Kopfzeile des Editors ("Features erstellen") ist überflüssig, unser
    // Fenster hat schon einen Titel. In der Foto-Ansicht bleibt sie wegen des
    // Pfeils zurück zum Formular, dort mit dem Titel "Fotos".
    function richteKopfzeileEin() {
        const wurzel = editorElement.current?.shadowRoot;
        if (!wurzel || kopfBeobachter.current) return;
        const anpassen = () => {
            wurzel.querySelectorAll('calcite-flow-item').forEach((ansicht) => {
                const kopf = ansicht.shadowRoot
                    ?.querySelector('calcite-panel')
                    ?.shadowRoot?.querySelector<HTMLElement>('header');
                if (!kopf) return;
                const formular = ansicht.querySelector(
                    'calcite-input-date-picker'
                );
                kopf.style.display = formular ? 'none' : '';
                const titel = translate(sprache.current, 'fotos');
                if (!formular && ansicht.heading !== titel)
                    ansicht.heading = titel;
            });
        };
        let wartend = 0;
        kopfBeobachter.current = new MutationObserver(() => {
            anpassen();
            // Nochmals, falls die Ansicht noch nicht fertig aufgebaut war.
            window.clearTimeout(wartend);
            wartend = window.setTimeout(anpassen, 200);
        });
        kopfBeobachter.current.observe(wurzel, {
            childList: true,
            subtree: true,
        });
        anpassen();
    }

    // Pfeil "<" im Formular (falls sichtbar): wie "Schliessen" (mit Rückfrage). In der
    // Foto-Ansicht führt er wie gewohnt zurück zum Formular.
    function handleEditorKlick(event: React.MouseEvent) {
        const pfad = event.nativeEvent
            .composedPath()
            .filter((n): n is Element => n instanceof Element);
        const zurueck = pfad.some((n) => n.classList.contains('back-button'));
        const ansicht = pfad.find((n) => n.tagName === 'CALCITE-FLOW-ITEM');
        if (!zurueck || !ansicht?.querySelector('calcite-input-date-picker'))
            return;
        event.preventDefault();
        event.stopPropagation();
        void schliesseEditor();
    }

    function handleEditorReady() {
        richteKopfzeileEin();
        beobachteAblauf();
        begrenzeAufEinenPunkt();
        merkeAenderungen();
        watchKanton();
        beobachteFormular();
        editorHandle.current?.remove();
        const workflow = editorElement.current?.activeWorkflow;
        editorHandle.current = watch(
            () => {
                const form =
                    workflow?.type === 'update'
                        ? workflow.data.viewModel.formViewModel
                        : undefined;
                return (
                    form &&
                    ('activeFeature' in form
                        ? form.activeFeature
                        : form.feature)
                );
            },
            updateChartSelection,
            { initial: true }
        );
    }

    // Editor aufklappen und einen laufenden Ablauf abbrechen.
    async function openEditor() {
        const editor = editorElement.current;
        if (!editor) return null;
        await mapElement.current?.closePopup();
        if (editorExpand.current) editorExpand.current.expanded = true;
        if (editor.activeWorkflow) await editor.cancelWorkflow();
        return editor;
    }

    // Popup-Knopf "Bearbeiten / Kontrolle erfassen".
    bearbeitePunkt = async (punkt) => {
        const editor = await openEditor();
        setzeFormular(layer, language, false, punkt.attributes?.datum);
        geaendert.current = false;
        await editor?.startUpdateWorkflowAtFeatureEdit(punkt);
    };

    // Neuen Punkt am aktuellen GPS-Standort erfassen.
    function handleGps() {
        if (!navigator.geolocation) {
            setStatus('gpsFehler');
            return;
        }
        setStatus('gpsSuche');
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const point = new Point({
                    longitude: position.coords.longitude,
                    latitude: position.coords.latitude,
                });
                await mapElement.current?.goTo({ target: point, zoom: 17 });
                const editor = await openEditor();
                setzeFormular(layer, language, true);
                await editor?.startCreateFeaturesWorkflowAtFeatureEdit({
                    initialFeature: new Graphic({
                        geometry: point,
                        attributes: {
                            datum: Date.now(),
                            kanton: findeKanton(
                                position.coords.longitude,
                                position.coords.latitude
                            ),
                        },
                        layer,
                    }),
                });
                begrenzeAufEinenPunkt();
                setStatus('gpsOk');
            },
            () => setStatus('gpsFehler'),
            { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
        );
    }

    // Diagramm für das gewählte Feld (neu) aufbauen.
    async function erstelleDiagramm(feld: string) {
        const nummer = ++diagrammAnfrage.current;
        // Diagramm ganz neu aufbauen, sonst meldet es seine Zahlen nicht erneut.
        setChartModel(undefined);
        try {
            const model = await createModel({ layer, chartType: 'pieChart' });
            model.category = feld;
            model.chartTitleVisibility = false;
            // Nur der Kreis: Die Liste mit Farben und Prozenten steht darunter.
            model.legendVisibility = false;
            model.dataLabelsVisibility = false;
            model.dataLabelsInside = true;
            model.displayPercentageOnDataLabel = true;
            model.decimalPlaces = 0;
            await model.update();
            if (nummer !== diagrammAnfrage.current) return;
            // Genau die Farben der Punkte und der Legende. Mit colorMatch = true
            // zeigt das Diagramm sie nur mit 70 % Deckkraft, also blasser.
            const infos =
                (layer.renderer as UniqueValueRenderer).uniqueValueInfos ?? [];
            model.colorMatch = false;
            model.slices = infos.map((info) => ({
                sliceId: String(info.value),
                originalLabel: String(info.value),
                label: info.label ?? String(info.value),
                fillSymbol: {
                    type: 'esriSFS',
                    style: 'esriSFSSolid',
                    color: deckendeFarbe(info.symbol?.color),
                    outline: {
                        type: 'esriSLS',
                        style: 'esriSLSSolid',
                        color: [255, 255, 255, 255],
                        width: 1,
                    },
                },
            }));
            setChartError(false);
            setAnteile([]);
            setOhneDaten(false);
            setChartModel(model);
        } catch (cause) {
            if (nummer !== diagrammAnfrage.current) return;
            console.error('Could not create the category chart:', cause);
            setChartError(true);
        }
    }

    // Das Diagramm hat gerechnet (auch nach Zeitschieber oder Auswahl).
    function handleDiagrammDaten(event: CustomEvent<unknown>) {
        const daten = event.detail as {
            chartData?: { dataItems?: Record<string, unknown>[] };
        };
        const stuecke = (daten.chartData?.dataItems ?? []).map((item) => {
            const feld = Object.keys(item).find((k) => /^count_/i.test(k));
            return {
                id: String(item.arcgis_charts_slice_id),
                name: String(item.arcgis_charts_x_axis_display_field ?? ''),
                anzahl: Number(feld ? item[feld] : 0),
            };
        });
        setOhneDaten(!stuecke.length);
        const summe = stuecke.reduce((n, stueck) => n + stueck.anzahl, 0);
        const infos =
            (layer.renderer as UniqueValueRenderer).uniqueValueInfos ?? [];
        setAnteile(
            stuecke
                .filter((stueck) => stueck.anzahl > 0)
                .sort((a, b) => b.anzahl - a.anzahl)
                .map(({ id, name, anzahl }) => {
                    const info = infos.find((i) => String(i.value) === id);
                    const [r, g, b] = deckendeFarbe(info?.symbol?.color);
                    return {
                        id,
                        name: info?.label ?? name,
                        farbe: `rgb(${r}, ${g}, ${b})`,
                        prozent: Math.round((anzahl / summe) * 100),
                    };
                })
        );
    }

    diagrammRef.current = () => void erstelleDiagramm(diagrammFeld);

    // Liste der Schulen / Organisationen aus den Daten holen.
    async function ladeSchulen() {
        try {
            const query = layer.createQuery();
            query.where = "name IS NOT NULL AND name <> ''";
            query.outFields = ['name'];
            query.returnDistinctValues = true;
            query.returnGeometry = false;
            const result = await layer.queryFeatures(query);
            setSchulen(
                [
                    ...new Set(
                        result.features
                            .map((f) => String(f.attributes?.name ?? '').trim())
                            .filter(Boolean)
                    ),
                ].sort((a, b) => a.localeCompare(b, 'de'))
            );
        } catch (cause) {
            console.error('Schulen konnten nicht geladen werden:', cause);
        }
    }

    // Nach dem Speichern neue Namen in die Liste aufnehmen (ohne aktiven Filter,
    // sonst enthielte die Liste nur die gewählte Schule).
    ladeSchulenRef.current = () => {
        if (!schule) void ladeSchulen();
    };

    // Karte, Diagramm und Export auf eine Schule beschränken.
    function handleSchule(name: string) {
        setSchule(name);
        layer.definitionExpression = name ? schulBedingung(name) : '';
        void erstelleDiagramm(diagrammFeld);
        if (name) void zoomeAufSchule(name);
    }

    // Karte auf die Punkte der gewählten Schule zoomen.
    async function zoomeAufSchule(name: string) {
        try {
            const query = layer.createQuery();
            query.where = schulBedingung(name);
            const { extent, count } = await layer.queryExtent(query);
            if (!extent || !count) return;
            await mapElement.current?.goTo(
                count > 1
                    ? extent.clone().expand(1.4)
                    : { target: extent.center, zoom: 15 }
            );
        } catch (cause) {
            console.error('Zoomen auf die Schule fehlgeschlagen:', cause);
        }
    }

    function handleDiagrammFeld(feld: string) {
        setzeRenderer(layer, feld, language, schulen);
        setDiagrammFeld(feld);
        void erstelleDiagramm(feld);
    }

    // Datei im Browser herunterladen.
    function herunterladen(inhalt: BlobPart, typ: string, dateiname: string) {
        const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
        const link = document.createElement('a');
        link.href = url;
        link.download = dateiname;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Alle Fotos (der gewählten Schule) als ZIP herunterladen, zusammen mit
    // einer CSV, deren Spalte "fotos" die Dateinamen pro Punkt enthält.
    // Teil des Dateinamens: Schule und Zeitraum, z. B.
    // "Gymnasium_Muster_2026-06-01_bis_2026-08-31_".
    function exportNamensteil() {
        const tag = (datum: Date) => datumText(datum.getTime()).slice(0, 10);
        return [
            schule ? dateiTeil(schule) : '',
            zeitraum ? `${tag(zeitraum.start)}_bis_${tag(zeitraum.end)}` : '',
        ]
            .filter(Boolean)
            .map((teil) => `${teil}_`)
            .join('');
    }

    // Datenpunkte für beide Exporte: gewählte Schule und Zeitraum des
    // Zeitschiebers (Datum des Aufstellens bzw. Fundes), also was die Karte zeigt.
    async function punkteFuerExport() {
        const punkte = await alleDatenpunkte(
            layer,
            schule ? schulBedingung(schule) : '1=1'
        );
        return punkte.filter((p) => imZeitraum(p.attributes?.datum, zeitraum));
    }

    async function handleFotoExport() {
        setExportLaeuft(true);
        setError('');
        setStatus('fotoExportLaeuft');
        setStatusDetail('');
        try {
            const punkte = await punkteFuerExport();
            const ids = punkte.map((p) => p.getObjectId() as number);
            const infos: Record<string, { url?: string; name?: string }[]> = {};
            for (let i = 0; i < ids.length; i += 100) {
                Object.assign(
                    infos,
                    await layer.queryAttachments({
                        objectIds: ids.slice(i, i + 100),
                    })
                );
            }
            const gesamt = Object.values(infos).reduce(
                (n, liste) => n + liste.length,
                0
            );
            if (!gesamt) {
                setStatus('keineFotos');
                return;
            }
            const t = (key: string) => translate(language, key);
            const dateien: Record<string, Uint8Array> = {};
            const fotoNamen = new Map<number, string[]>();
            let geladen = 0;
            for (const punkt of punkte) {
                const id = punkt.getObjectId() as number;
                const a = punkt.attributes ?? {};
                const typText =
                    optionLabel(
                        options.typ.find((o) => o.value === a.typ),
                        t
                    ) ?? '';
                for (const [nr, info] of (infos[id] ?? []).entries()) {
                    if (!info.url) continue;
                    const antwort = await fetch(info.url);
                    const endung =
                        info.name?.split('.').pop()?.toLowerCase() || 'jpg';
                    const name = [
                        id,
                        dateiTeil(typText),
                        dateiTeil(String(a.name ?? '')),
                        datumText(a.datum).slice(0, 10),
                        nr + 1,
                    ]
                        .filter((teil) => teil !== '')
                        .join('_');
                    const datei = `${name}.${endung}`;
                    dateien[`fotos/${datei}`] = new Uint8Array(
                        await antwort.arrayBuffer()
                    );
                    fotoNamen.set(id, [...(fotoNamen.get(id) ?? []), datei]);
                    geladen += 1;
                    setStatusDetail(`${geladen}/${gesamt}`);
                }
            }
            dateien['daten.csv'] = strToU8(
                erstelleCsv(punkte, language, fotoNamen)
            );
            // Fotos sind schon komprimiert: nur verpacken (schneller).
            const zip = zipSync(dateien, { level: 0 });
            const teil = exportNamensteil();
            herunterladen(
                zip,
                'application/zip',
                `tigermuecke_fotos_${teil}${datumText(Date.now()).slice(
                    0,
                    10
                )}.zip`
            );
            setStatus('fotoExportFertig');
            setStatusDetail(String(geladen));
        } catch (cause) {
            console.error('Foto-Export fehlgeschlagen:', cause);
            setError('exportFehler');
        } finally {
            setExportLaeuft(false);
        }
    }

    // Datenpunkte als CSV herunterladen.
    async function handleExport() {
        setExportLaeuft(true);
        setError('');
        setStatus('exportLaeuft');
        setStatusDetail('');
        try {
            const punkte = await punkteFuerExport();
            if (!punkte.length) {
                setStatus('keineDaten');
                return;
            }
            const csv = erstelleCsv(punkte, language);
            const url = URL.createObjectURL(
                new Blob([csv], { type: 'text/csv;charset=utf-8' })
            );
            const link = document.createElement('a');
            link.href = url;
            const teil = exportNamensteil();
            link.download = `tigermuecke_${teil}${datumText(Date.now()).slice(
                0,
                10
            )}.csv`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setError('');
            setStatus('exportFertig');
            setStatusDetail(String(punkte.length));
        } catch (cause) {
            console.error('Export fehlgeschlagen:', cause);
            setError('exportFehler');
        } finally {
            setExportLaeuft(false);
        }
    }

    // React 19 component events use onarcgis… (lowercase "a").
    async function handleViewReady() {
        const element = mapElement.current;
        if (!element?.map || element.map.layers.includes(layer)) return;
        element.map.add(layer);
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        const { signal } = controller;
        try {
            await layer.load({ signal });
            // Leere Standardwerte ("") aus ArcGIS Online entfernen: In Datums-
            // und Zahlenfeldern machen sie das Formular ungültig und lassen
            // alle Bedingungen (Arcade) scheitern. Ohne Standardwert gilt "leer".
            for (const field of layer.fields) {
                if (field.defaultValue === '') field.defaultValue = null;
            }
            // Punkte in jedem Massstab zeigen.
            layer.minScale = 0;
            layer.maxScale = 0;
            // Nach dem Laden nochmals setzen, damit Vorlagen und Formular sicher gelten.
            updateLayerLabels(layer, language);

            // Prüfen, ob der Layer alle Felder hat, die die App braucht.
            const fehlend = [
                ...new Set(alleFelder.map((field) => field.name)),
            ].filter((name) => !layer.getField(name));
            if (fehlend.length) {
                setError('schemaFehler');
                setStatusDetail(fehlend.join(', '));
            }

            // Nach dem Speichern eines Punkts ist die Erfassung fertig.
            editsHandle.current?.remove();
            editsHandle.current = layer.on('edits', (event: EditsEreignis) => {
                const ok = [
                    ...event.addedFeatures,
                    ...event.updatedFeatures,
                ].some((f) => !f.error);
                if (!ok) return;
                setTimeout(async () => {
                    const editor = editorElement.current;
                    if (editor?.activeWorkflow)
                        await editor.cancelWorkflow({ force: true });
                    if (editorExpand.current)
                        editorExpand.current.expanded = false;
                }, 300);
            });

            const manager = element.selectionManager;
            if (!manager.sources.includes(layer)) manager.sources.add(layer);
            selectionHandle.current?.remove();
            selectionHandle.current = manager.on(
                'selection-change',
                updateChartSelection
            );
            updateChartSelection();

            const count = await layer.queryFeatureCount(layer.createQuery(), {
                signal,
            });
            if (signal.aborted) return;
            const timeProblem = mapConfig.showTimeBar
                ? await ensureTimeInfo(layer, signal)
                : null;
            if (signal.aborted) return;
            let extent = layer.timeInfo?.fullTimeExtent;
            // Der Zeitschieber endet immer heute: auch wenn der letzte Punkt älter
            // ist oder ein Punkt irrtümlich ein Datum in der Zukunft hat.
            if (layer.timeInfo && extent?.start) {
                extent = new TimeExtent({
                    start: extent.start,
                    end: endeHeute(),
                });
                layer.timeInfo.fullTimeExtent = extent;
            }
            if (
                mapConfig.showTimeBar &&
                extent?.start &&
                extent?.end &&
                extent.start.getTime() < extent.end.getTime()
            ) {
                setFullTimeExtent(extent.clone());
                setZeitraum({ start: extent.start, end: extent.end });
                setStatus(count === 0 ? 'empty' : 'readyTimeline');
            } else {
                setStatus(
                    count === 0
                        ? 'empty'
                        : mapConfig.showTimeBar
                        ? timeProblem ?? 'noTime'
                        : 'ready'
                );
            }
            void ladeSchulen();
            await erstelleDiagramm(diagrammFeld);
        } catch (cause) {
            if (signal.aborted) return;
            console.error('Could not load the feature layer:', cause);
            setError('loadError');
        }
    }

    return (
        <section className="map-section" aria-label={t('mapLabel')}>
            <arcgis-map
                id="observations-map"
                ref={mapElement}
                basemap={mapConfig.basemap}
                center={mapConfig.center}
                zoom={mapConfig.zoom}
                popupComponentEnabled
                onarcgisViewReadyChange={handleViewReady}
                onarcgisViewReadyError={() => setError('loadError')}
            >
                <arcgis-expand
                    ref={sucheExpand}
                    slot="top-left"
                    expandIcon="search"
                    expandTooltip={t('suche')}
                    collapseTooltip={t('collapse')}
                >
                    <Ortssuche onTreffer={geheZuOrt} />
                </arcgis-expand>
                <arcgis-zoom slot="top-left" />
                <arcgis-home slot="top-left" />
                <arcgis-locate slot="top-left" />
                {mapConfig.showEditor && (
                    <button
                        type="button"
                        slot="top-left"
                        className="gps-button"
                        onClick={handleGps}
                        title={t('gpsErfassen')}
                    >
                        {t('gpsKnopf')}
                    </button>
                )}
                <arcgis-expand
                    slot="top-right"
                    group="top-right"
                    expandIcon="question"
                    expandTooltip={t('hilfe')}
                    collapseTooltip={t('collapse')}
                >
                    <Hilfe />
                </arcgis-expand>
                <arcgis-expand
                    slot="top-right"
                    group="top-right"
                    expandTooltip={t('showLegend')}
                    collapseTooltip={t('collapse')}
                >
                    <arcgis-legend />
                </arcgis-expand>
                {mapConfig.showEditor && (
                    <arcgis-expand
                        ref={editorExpand}
                        mode="floating"
                        slot="top-right"
                        group="top-right"
                        expandIcon="pencil"
                        expandTooltip={t('punktErfassen')}
                        collapseTooltip={t('collapse')}
                        onarcgisPropertyChange={handleEditorExpand}
                    >
                        <div
                            onClickCapture={handleEditorKlick}
                            className={`editor-rahmen${
                                ablauf && ablauf !== 'setzen'
                                    ? ''
                                    : ' nur-start'
                            }`}
                        >
                            <div className="fenster-kopf">
                                <strong>
                                    {t(
                                        ablauf === 'bearbeiten'
                                            ? 'punktBearbeiten'
                                            : 'punktErfassen'
                                    )}
                                </strong>
                                <button
                                    type="button"
                                    onClick={schliesseEditor}
                                    aria-label={t('schliessen')}
                                >
                                    ✕ {t('schliessen')}
                                </button>
                            </div>
                            {ablauf === 'setzen' && (
                                <p className="setzen-hinweis">
                                    {t('setzenHinweis')}
                                </p>
                            )}
                            {!ablauf && (
                                <div className="erfassen-start">
                                    <p>{t('erfassenFrage')}</p>
                                    {mapConfig.categoryRenderer.values.map(
                                        (v) => (
                                            <button
                                                key={v.value}
                                                type="button"
                                                onClick={() =>
                                                    void starteErfassung(
                                                        v.value
                                                    )
                                                }
                                            >
                                                <span
                                                    className="farbpunkt"
                                                    style={{
                                                        background: v.color,
                                                    }}
                                                />
                                                {t(v.labelKey)}
                                            </button>
                                        )
                                    )}
                                    <p className="erfassen-hinweis">
                                        {t('erfassenHinweis')}
                                    </p>
                                </div>
                            )}
                            <arcgis-editor
                                ref={editorElement}
                                className={
                                    ablauf && ablauf !== 'setzen'
                                        ? ''
                                        : 'versteckt'
                                }
                                onarcgisReady={handleEditorReady}
                                onarcgisPropertyChange={handleEditorReady}
                                referenceElement="observations-map"
                                layerInfos={editorLayers}
                                hideSettingsMenu
                                hideEditFeaturesSection
                                hideCreateFeaturesSection
                                hideSelectionToolbar
                                hideUndoRedoButtons
                                hideZoomToButton
                                hideMergeButton
                                hideSplitButton
                                hideLabelsToggle
                                hideTooltipsToggle
                                hideSketch
                            />
                        </div>
                    </arcgis-expand>
                )}
                <aside
                    slot="bottom-right"
                    className={`category-chart${
                        auswertungOffen ? '' : ' eingeklappt'
                    }`}
                    aria-label={t('auswertung')}
                    style={{
                        transform: `translate(${fensterPos.x}px, ${fensterPos.y}px)`,
                    }}
                >
                    <div
                        className="fenster-kopf verschiebbar"
                        onPointerDown={startVerschieben}
                        onPointerMove={verschiebe}
                        onPointerUp={stoppVerschieben}
                        onPointerCancel={stoppVerschieben}
                        title={t('verschieben')}
                    >
                        <strong>⠿ {t('auswertung')}</strong>
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={() =>
                                setAuswertungOffen((offen) => !offen)
                            }
                            aria-expanded={auswertungOffen}
                        >
                            {auswertungOffen
                                ? `– ${t('einklappen')}`
                                : `+ ${t('aufklappen')}`}
                        </button>
                    </div>
                    {auswertungOffen && (
                        <div className="auswertung-inhalt">
                            <label className="diagramm-wahl">
                                {t('schuleFilter')}{' '}
                                <select
                                    value={schule}
                                    onChange={(event) =>
                                        handleSchule(event.target.value)
                                    }
                                >
                                    <option value="">{t('alleSchulen')}</option>
                                    {schulen.map((name) => (
                                        <option key={name} value={name}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <h2>{t('chartTitle')}</h2>
                            <label className="diagramm-wahl">
                                {t('diagrammNach')}{' '}
                                <select
                                    value={diagrammFeld}
                                    onChange={(event) =>
                                        handleDiagrammFeld(event.target.value)
                                    }
                                >
                                    {mapConfig.diagrammFelder.map((option) => (
                                        <option
                                            key={option.field}
                                            value={option.field}
                                        >
                                            {t(option.labelKey)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <p role="status">
                                {selectedCount > 0
                                    ? t('chartSelected').replace(
                                          '{count}',
                                          String(selectedCount)
                                      )
                                    : t('chartAll')}
                            </p>
                            {chartError ? (
                                <p role="alert">{t('chartError')}</p>
                            ) : chartModel ? (
                                <>
                                    <arcgis-chart
                                        model={chartModel}
                                        layer={layer}
                                        referenceElement="observations-map"
                                        syncViewTimeExtent
                                        runtimeDataFilters={chartFilter}
                                        actionMode="none"
                                        legendInteractionsDisabled
                                        onarcgisDataProcessComplete={
                                            handleDiagrammDaten
                                        }
                                        onarcgisBadDataWarningRaise={() => {
                                            setAnteile([]);
                                            setOhneDaten(true);
                                        }}
                                        className={
                                            ohneDaten ? 'ohne-daten' : ''
                                        }
                                    />
                                    <ul className="anteile">
                                        {anteile.map((a) => (
                                            <li key={a.id}>
                                                <span
                                                    className="farbpunkt"
                                                    style={{
                                                        background: a.farbe,
                                                    }}
                                                />
                                                <span className="anteil-name">
                                                    {a.name}
                                                </span>
                                                <strong>{a.prozent} %</strong>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                <p>{t('loading')}</p>
                            )}
                            <button
                                type="button"
                                className="export-button"
                                onClick={handleExport}
                                disabled={exportLaeuft}
                            >
                                {t(
                                    exportLaeuft
                                        ? 'exportLaeuft'
                                        : 'exportKnopf'
                                )}
                            </button>
                            <button
                                type="button"
                                className="export-button export-button-zweit"
                                onClick={handleFotoExport}
                                disabled={exportLaeuft}
                            >
                                {t('fotoExportKnopf')}
                            </button>
                        </div>
                    )}
                </aside>
                {fullTimeExtent && (
                    <arcgis-time-bar
                        ref={zeitschieber}
                        onarcgisPropertyChange={() => {
                            const te = zeitschieber.current?.timeExtent;
                            if (te?.start && te?.end)
                                setZeitraum({ start: te.start, end: te.end });
                        }}
                        slot="bottom-left"
                        mode="time-window"
                        floating
                        fullTimeExtent={fullTimeExtent}
                        timeExtent={fullTimeExtent}
                        stops={timeStops}
                        showTimeExtent
                    >
                        {/* Links und rechts steht der gewählte Zeitraum. */}
                        <arcgis-time-bar-slider
                            slot="time-extent"
                            popoverDisplay="none"
                            showMin
                            showMax
                        >
                            <span slot="min" className="zeit-datum">
                                {zeitraum &&
                                    datumKurz(zeitraum.start, language)}
                            </span>
                            <span slot="max" className="zeit-datum">
                                {zeitraum && datumKurz(zeitraum.end, language)}
                            </span>
                        </arcgis-time-bar-slider>
                    </arcgis-time-bar>
                )}
            </arcgis-map>
            <DebugPanel />
            {/* Nur bei Meldungen sichtbar, nicht im Normalzustand. */}
            {(error || !['ready', 'readyTimeline'].includes(status)) && (
                <p
                    className={`map-status${error ? ' map-status-error' : ''}`}
                    role={error ? 'alert' : 'status'}
                >
                    {t(error || status).replace('{anzahl}', statusDetail)}
                    {error && statusDetail ? ` ${statusDetail}` : ''}
                </p>
            )}
        </section>
    );
}