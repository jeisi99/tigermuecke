// Ermittelt den Kanton zu einem Standort (Längengrad, Breitengrad).
// Grenzen: generalisierte Kantonsgrenzen 2024 des BFS / swisstopo
// (npm-Paket swiss-maps), vereinfacht auf ca. 20 m.
import kantone from './kantone.json';

type Ring = number[][];
type Polygon = Ring[];

const flaechen = Object.entries(kantone as Record<string, Polygon[]>).map(
    ([code, polygone]) => {
        let minX = Infinity,
            minY = Infinity,
            maxX = -Infinity,
            maxY = -Infinity;
        for (const polygon of polygone)
            for (const [x, y] of polygon[0]) {
                minX = Math.min(minX, x);
                maxX = Math.max(maxX, x);
                minY = Math.min(minY, y);
                maxY = Math.max(maxY, y);
            }
        return { code, polygone, box: [minX, minY, maxX, maxY] };
    }
);

// Strahlverfahren: liegt der Punkt innerhalb des Rings?
function imRing(x: number, y: number, ring: Ring) {
    let innen = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
            innen = !innen;
    }
    return innen;
}

// Gibt das Kürzel (z. B. "ZH") zurück oder null ausserhalb der Schweiz.
export function findeKanton(lon: number, lat: number): string | null {
    for (const { code, polygone, box } of flaechen) {
        if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3])
            continue;
        for (const [aussen, ...loecher] of polygone)
            if (
                imRing(lon, lat, aussen) &&
                !loecher.some((loch) => imRing(lon, lat, loch))
            )
                return code;
    }
    return null;
}
