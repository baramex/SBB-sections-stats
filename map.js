import { LeafletMap, TileLayer, Polyline } from 'leaflet';
import { computeSectionsStats } from './data_compute.js';

const map = new LeafletMap('map').setView([46.80111, 8.22667], 8);
new TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

function renderSections(sectionsStats) {
    for (const section of Object.values(sectionsStats)) {
        if (!section.geo_points) continue;
        new Polyline(section.geo_points, { color: 'red', weight: 4, opacity: 0.7 }).addTo(map);
    }
}

computeSectionsStats().then(renderSections);