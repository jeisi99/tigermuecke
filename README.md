# Tigermücken-Monitoring

Webapp für Schulklassen: Brutstätten und Fallen für Tigermücken auf einer Karte erfassen, Kontrollen
nachtragen und die Daten auswerten. Gebaut mit React 19, TypeScript und ArcGIS Maps SDK 5.2.11 auf der
Grundstruktur von GLOBE Schweiz. Die Daten liegen in ArcGIS Online.

App: https://jeisi99.github.io/tigermuecke/

## Lokal starten

Voraussetzung: Node.js 22 oder neuer.

```sh
npm install
npm start
```

Die Anwendung öffnet sich unter http://localhost:8080.

Auch lokal schreibt die App in den echten Layer. Testpunkte erscheinen sofort bei allen.

## Funktionen

-   Neuen Punkt erfassen: Stift-Knopf → Typ wählen → auf die Karte tippen, oder am eigenen Standort mit „+ GPS“. Pro Erfassung entsteht ein Punkt, Fotos lassen sich direkt anhängen.
-   Drei Typen: Brutstätte, Eifalle, Falle für adulte Mücken. Das Formular zeigt je nach Typ nur die passenden Felder. Ein Datum in der Zukunft ist nicht möglich.
-   Der Kanton wird aus dem Standort ermittelt (Grenzen in `src/kantone.json`, BFS/swisstopo 2024 über das npm-Paket swiss-maps).
-   Kontrollen nach ca. 5, 10 und 15 Tagen: Punkt antippen → „Bearbeiten / Kontrolle erfassen“. Das Kontrolldatum liegt zwischen dem Datum des Punkts und heute.
-   Popup mit Expositions- bzw. Fangdauer pro Kontrolle und Fotos.
-   Suche nach Strassen und Orten (swisstopo, api3.geo.admin.ch).
-   Zeitschieber und Schulfilter für Karte, Diagramm und Export.
-   Diagramm mit wählbarer Aufteilung; die Punkte auf der Karte haben dieselben Farben. Auf dem Handy ist es ausgeblendet.
-   Export als CSV oder als ZIP mit Fotos und `daten.csv`.
-   Bestimmungshilfe (Knopf „?“) für Eier und adulte Mücken (Bilder in `public/hilfe/`).

## Layer in ArcGIS Online

Die App braucht einen Feature-Layer mit genau diesen Feldern (Vorlage: `tigermuecke_monitoring_gdb.zip`, nicht im Repository):

-   Grunddaten: `typ`, `name`, `datum` (Datum mit Uhrzeit), `kanton`, `kommentar`
-   Brutstätte: `brut_typ`, `massnahme`
-   Kontrollen 1–3 (`k1_`, `k2_`, `k3_`): `datum`, `massnahme`, `zustand`, `gefunden`,
    `eier_aedes`, `eier_andere`, `albopictus`, `japonicus`, `koreicus`

Einstellungen: öffentlich freigeben, Bearbeitung mit „Hinzufügen“ und „Aktualisieren“, Anlagen aktivieren.
Fehlt ein Feld, nennt die App es beim Start als Fehler.

## Konfiguration

Alle Karteneinstellungen stehen direkt oben in `src/MapView.tsx`:

-   `featureLayerItemId`: Item-ID des Feature-Layers aus der ArcGIS-Online-URL.
-   `layerId`: Layernummer innerhalb des Items, meist `0`.
-   `center`, `zoom`, `basemap`: Kartenausschnitt und Hintergrundkarte.
    Koordinaten als `[Längengrad, Breitengrad]` angeben.
-   Datenmodell (Felder, Auswahllisten, Kontrolltermine) oben in `src/MapView.tsx`.
-   `zeigeKoreicus`: Koreanische Buschmücke im Formular einblenden.
-   `categoryRenderer`: Farben der drei Typen; `palette`: Farben der übrigen Aufteilungen.
-   `diagrammFelder`: Auswahl bei „Aufteilen nach“.
-   `showTimeBar`: Zeitschieber einblenden.

Feldnamen müssen den tatsächlichen Namen im Layer entsprechen, nicht den Aliasnamen.

Der Layer muss öffentlich freigegeben sein. Eine Anmeldung ist nicht eingebaut: Jede Person
mit dem Link kann Punkte erfassen und bestehende ändern. Löschen ist nur möglich, wenn der
Layer es erlaubt.

Der Zeitschieber nutzt das Feld `datum` und endet immer am heutigen Tag. Die App aktiviert
die Zeit selbst, auch wenn sie im Layer nicht eingestellt ist.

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
    "punktErfassen": {
        "en": "Add a point",
        "de": "Punkt erfassen",
        "fr": "Saisir un point",
        "it": "Aggiungi un punto"
    }
}
```

Im Code:

```tsx
const { t } = useTranslation(); // aus ./i18n importieren
return <p>{t('punktErfassen')}</p>;
```

Die `labelKey`-Einträge in `src/MapView.tsx` verweisen auf diese Schlüssel.
ArcGIS übersetzt seine Bedienelemente selbst; gespeicherte Daten und Feldnamen
werden nicht übersetzt. Weitere Sprachen in `src/i18n.tsx` registrieren.

## Wichtige Dateien

```text
src/MapView.tsx         Einstellungen, Datenmodell, Karte, Formular, Diagramm, Export
src/translations.json   Alle Texte in vier Sprachen
src/styles.css          Gestaltung
src/Ortssuche.tsx       Suche nach Strassen und Orten
src/kanton.ts           Kanton aus dem Standort (Grenzen: kantone.json)
src/Hilfe.tsx           Bestimmungshilfe (Bilder: public/hilfe/)
src/debug.ts            Fehlersuch-Modus (Anzeige: DebugPanel.tsx)
src/i18n.tsx            Sprachwahl
src/App.tsx             Seitenaufbau
src/index.tsx           Einstiegspunkt
webpack.config.js       Build und Entwicklungsserver
```

## Kartenkomponenten in TSX

Die Bedienelemente stehen als Web Components direkt im JSX, zum Beispiel
`<arcgis-zoom />`, `<arcgis-editor />` und `<arcgis-legend />` innerhalb von
`<arcgis-map>`. React 19 unterstützt diese Elemente ohne React-Wrapper.
Die Imports am Anfang der Datei registrieren die verwendeten Komponenten.

Der Zeitschieber verwendet die neue **Time Bar** aus SDK 5.2 statt des veralteten
TimeSlider-Widgets. Das Popup verwendet die neue Popup-Komponente (laut Esri noch Beta).
ArcGIS-Pakete sind auf 5.2.11 festgelegt, damit Aktualisierungen bewusst erfolgen.

## Diagramm und Export

Das Fenster „Auswertung“ unten rechts lässt sich verschieben und einklappen. „Aufteilen nach“
bestimmt die Aufteilung des Kreisdiagramms und die Punktfarben auf der Karte. Der Kreis kommt
von ArcGIS Charts, die Liste mit den Prozenten baut die App selbst.

Beide Exporte enthalten nur Punkte der gewählten Schule, deren `datum` im Zeitraum des
Zeitschiebers liegt. Für eine Sicherung aller Daten „Alle“ Schulen und den ganzen Zeitraum wählen.

## Fehlersuche

Mit `?debug` am Ende der Adresse (http://localhost:8080/?debug) zeigt die App ein Protokoll:
Werte im Formular, Absenden, Antwort von ArcGIS Online und Fehler.

ArcGIS Online kann für leere Felder den Standardwert `""` liefern. In Datums- und Zahlenfeldern
macht er das Formular ungültig. `handleViewReady` in `src/MapView.tsx` entfernt ihn nach dem Laden;
diese Zeilen nicht löschen.

## Prüfen und bauen

```sh
npm run typecheck
npm run lint
npm run build
```

Typprüfung und Lint laufen auch automatisch vor jedem Commit. `npm run format` formatiert den Code. Der Build erzeugt:

```text
dist/
├── index.html
├── hilfe/          Bilder der Bestimmungshilfe
└── assets/          JavaScript, Bilder, Schriften und ArcGIS-Dateien
```

Den gesamten Inhalt von `dist/` auf einen statischen HTTPS-Webserver hochladen.
Die Anwendung funktioniert auch in einem Unterordner.

## GitHub Pages

1. Code ins GitHub-Repository auf den Branch `main` pushen.
2. Unter **Settings → Pages → Source** die Option **GitHub Actions** wählen.
3. Unter **Actions → Deploy to GitHub Pages** den Workflow bei Bedarf erneut starten.

Der Workflow veröffentlicht jeden Push auf `main` automatisch unter
https://jeisi99.github.io/tigermuecke/.

## Lizenz

Apache 2.0, siehe [LICENSE](LICENSE). Für ArcGIS und Hintergrundkarten gelten
die jeweiligen Nutzungsbedingungen und Quellenangaben.