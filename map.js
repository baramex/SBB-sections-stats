import { LeafletMap, TileLayer, Polyline } from 'leaflet';
import { computeSectionsStats } from './data_compute.js';

const map = new LeafletMap('map').setView([46.80111, 8.22667], 9);
new TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

const SECTION_STYLE = {
    color: 'red',
    weight: 4,
    opacity: 0.7
};

function renderSections(sectionsStats) {
    for (const section of Object.values(sectionsStats)) {
        if (!section.geo_points) continue;
        const ln = new Polyline(section.geo_points, SECTION_STYLE).addTo(map);

        ln.bindPopup(`
            <b>${section.line_name}</b><br>
            ${section.from_name} - ${section.to_name}<br>
            Length: ${section.length.toFixed(2)} km<br>
            `);

        ln.on("pointerover", function (e) {
            this.setStyle({ color: 'orange', weight: 6, opacity: 1 });
        });
        ln.on("pointerout", function (e) {
            this.setStyle(SECTION_STYLE);
        });
    }
}

computeSectionsStats().then(renderSections);