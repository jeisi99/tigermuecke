# GLOBE ArcGIS Boilerplate

Einfache Kartenanwendung mit React 19, TypeScript und ArcGIS Maps SDK 5.2.11: Popups, Legende,
Zeitschieber, Editor und Standortsuche. Die Daten liegen in ArcGIS Online.

## Lokal starten

Voraussetzung: Node.js 22 oder neuer.

```sh
npm install
npm start
```

Die Anwendung öffnet sich unter http://localhost:8080.

## Funktionen

-   Neuen Punkt erfassen: auf der Karte setzen (Stift-Knopf) oder am eigenen Standort (Knopf „+ GPS“).
-   Drei Typen: Brutstätte, Eifalle, Falle für adulte Mücken. Das Formular zeigt je nach Typ nur die passenden Felder.
-   Der Kanton wird beim Erfassen aus dem Standort ermittelt (Grenzen in `src/kantone.json`, BFS/swisstopo 2024 über das npm-Paket swiss-maps).
-   Kontrollen nach ca. 5, 10 und 15 Tagen: Punkt antippen → „Bearbeiten / Kontrolle erfassen“.
-   Popup mit Expositions- bzw. Fangdauer pro Kontrolle, Fotos als Anlagen.
-   Bestimmungshilfe (Knopf „?“) mit Fotohilfe für Eier und adulte Mücken (Bilder in `public/hilfe/`).

## Layer in ArcGIS Online

Die App braucht einen Feature-Layer mit genau diesen Feldern (Vorlage: `tigermuecke_monitoring_gdb.zip`):

-   Grunddaten: `typ`, `name`, `datum` (Datum mit Uhrzeit), `kanton`, `kommentar`
-   Brutstätte: `brut_typ`, `massnahme`
-   Kontrollen 1–3 (`k1_`, `k2_`, `k3_`): `datum`, `massnahme`, `zustand`, `gefunden`,
    `eier_aedes`, `eier_andere`, `albopictus`, `japonicus`, `koreicus`

Einstellungen: öffentlich freigeben, Bearbeitung mit „Hinzufügen“ und „Aktualisieren“, Anlagen aktivieren.
Fehlt ein Feld, nennt die App es in der Statuszeile.

## Konfiguration

Alle Karteneinstellungen stehen direkt oben in `src/MapView.tsx`:

-   `featureLayerItemId`: Item-ID des Feature-Layers aus der ArcGIS-Online-URL.
-   `layerId`: Layernummer innerhalb des Items, meist `0`.
-   `center`, `zoom`, `basemap`: Kartenausschnitt und Hintergrundkarte.
    Koordinaten als `[Längengrad, Breitengrad]` angeben.
-   Datenmodell (Felder, Auswahllisten, Kontrolltermine) oben in `src/MapView.tsx`.
-   `zeigeKoreicus`: Koreanische Buschmücke im Formular einblenden.
-   `categoryRenderer`: Farben der Punkte nach `typ`.
-   `showTimeBar`: Zeitschieber einblenden.

Feldnamen müssen den tatsächlichen Namen im Layer entsprechen, nicht den Aliasnamen.

Der Layer muss öffentlich freigegeben sein. Der Editor (Stiftsymbol oben rechts)
speichert direkt in ArcGIS Online. Bearbeiten und Löschen sind nur gemäss den
Layer-Berechtigungen möglich. Eine Anmeldung ist nicht eingebaut.

Der Zeitschieber nutzt das Feld `datum`. Die App aktiviert die Zeit selbst,
auch wenn sie im Layer nicht eingestellt ist.

## Sprachen

Die Sprachauswahl oben rechts bietet Deutsch, Englisch, Französisch und Italienisch.
Die Auswahl wird lokal gespeichert; beim ersten Besuch gilt die Browsersprache
(sonst Englisch). Kartenausschnitt und Datumsfilter bleiben beim Sprachwechsel erhalten.
Die Kartenkomponenten folgen der Sprache der Seite. Laufende Editor-Eingaben
vor einem Sprachwechsel speichern.

Alle Texte stehen in `src/translations.json`. Jeder Schlüssel enthält die
Übersetzungen für `en`, `de`, `fr` und `it`, zum Beispiel:

```json
{
    "title": {
        "en": "Watercourses",
        "de": "Fliessgewässer",
        "fr": "Cours d'eau",
        "it": "Corsi d'acqua"
    }
}
```

Im Code:

```tsx
const { t } = useTranslation(); // aus ./i18n importieren
return <p>{t('instructions')}</p>;
```

Die `labelKey`-Einträge in `src/MapView.tsx` verweisen auf diese Schlüssel.
ArcGIS übersetzt seine Bedienelemente selbst; gespeicherte Daten und Feldnamen
werden nicht übersetzt. Weitere Sprachen in `src/i18n.tsx` registrieren.

## Wichtige Dateien

```text
src/MapView.tsx      Einstellungen, Layer und Kartenkomponenten in TSX
src/App.tsx          Seitenaufbau
src/styles.css      Gestaltung
src/index.tsx       Einstiegspunkt
webpack.config.js   Build und Entwicklungsserver
```

## Kartenkomponenten in TSX

Die Bedienelemente stehen als Web Components direkt im JSX, zum Beispiel
`<arcgis-zoom />`, `<arcgis-editor />` und `<arcgis-legend />` innerhalb von
`<arcgis-map>`. React 19 unterstützt diese Elemente ohne React-Wrapper.
Die Imports am Anfang der Datei registrieren die verwendeten Komponenten.

Der Zeitschieber verwendet die neue **Time Bar** aus SDK 5.2 statt des veralteten
TimeSlider-Widgets. Das Popup verwendet die neue Popup-Komponente (laut Esri noch Beta).
ArcGIS-Pakete sind auf 5.2.11 festgelegt, damit Aktualisierungen bewusst erfolgen.

## Kreisdiagramm

Unten rechts zeigt die ArcGIS-Chart-Komponente die Verteilung von `category`
mit den Kartenfarben. Eine Auswahl im Editor (Punkt, Rechteck oder Lasso)
filtert das Diagramm auf die ausgewählten Beobachtungen. Ohne Auswahl zeigt es
alle Beobachtungen im aktuellen Datumsfilter. Die Auswahl wird über den
ArcGIS SelectionManager geteilt; die Aggregation übernimmt ArcGIS Charts.

## Prüfen und bauen

```sh
npm run typecheck
npm run lint
npm run build
```

`npm run format` formatiert den Code. Der Build erzeugt:

```text
dist/
├── index.html
└── assets/          JavaScript, Bilder, Schriften und ArcGIS-Dateien
```

Den gesamten Inhalt von `dist/` auf einen statischen HTTPS-Webserver hochladen.
Die Anwendung funktioniert auch in einem Unterordner.

## GitHub Pages

1. Code ins GitHub-Repository auf den Branch `main` pushen.
2. Unter **Settings → Pages → Source** die Option **GitHub Actions** wählen.
3. Unter **Actions → Deploy to GitHub Pages** den Workflow bei Bedarf erneut starten.

Der Workflow veröffentlicht jeden Push auf `main` automatisch. Die Adresse lautet
normalerweise `https://BENUTZERNAME.github.io/REPOSITORY/`.

## Lizenz

Apache 2.0, siehe [LICENSE](LICENSE). Für ArcGIS und Hintergrundkarten gelten
die jeweiligen Nutzungsbedingungen und Quellenangaben.
