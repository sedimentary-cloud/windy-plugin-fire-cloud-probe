/**
 * Leaflet overlay for the sampled section line.
 *
 * `L` is a Windy page global; the caller passes the map instance so this module
 * stays free of `@windy/map` imports.
 */

import type { LinePoint } from '../lib/crossSection';

let lineLayer: L.Polyline | null = null;
let originMarker: L.CircleMarker | null = null;
let pointLayers: L.Layer[] = [];

export const drawMapLine = (map: L.LeafletGlMap, points: LinePoint[]): void => {
    lineLayer?.remove();
    originMarker?.remove();
    for (const layer of pointLayers) {
        layer.remove();
    }
    pointLayers = [];

    const coords: Array<[number, number]> = points.map(point => [point.lat, point.lon]);
    lineLayer = L.polyline(coords, {
        color: '#ffcf87',
        weight: 2,
        opacity: 0.9,
        dashArray: '5 4',
    }).addTo(map);

    if (points[0]) {
        originMarker = L.circleMarker([points[0].lat, points[0].lon], {
            radius: 5,
            color: '#ffffff',
            weight: 2,
            fillColor: '#ffcf87',
            fillOpacity: 1,
        }).addTo(map);
    }

    for (const point of points) {
        const marker = L.circleMarker([point.lat, point.lon], {
            radius: 2.2,
            color: '#ffcf87',
            weight: 1,
            fillColor: '#ffcf87',
            fillOpacity: 0.65,
        }).addTo(map);
        pointLayers.push(marker);
    }
};

export const removeMapLine = (): void => {
    lineLayer?.remove();
    lineLayer = null;
    originMarker?.remove();
    originMarker = null;
    for (const layer of pointLayers) {
        layer.remove();
    }
    pointLayers = [];
};
