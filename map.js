import { LeafletMap, TileLayer, Polyline } from 'leaflet';
import { computeSectionsStats, TRAIN_DIRECTIONS, TRAIN_TYPES } from './data_compute.js';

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
const CURRENT_SELECTIONS = {
    direction: TRAIN_DIRECTIONS.BOTH,
    train_type: TRAIN_TYPES.PASSAGER
}

function renderSections(sectionsStats) {
    const statsDiv = document.getElementById('stats');

    for (const section of Object.values(sectionsStats)) {
        if (!section.geo_points) continue;
        const ln = new Polyline(section.geo_points, SECTION_STYLE).addTo(map);

        ln.bindPopup(`
            <b>${section.line_name}</b><br>
            ${section.from_name} - ${section.to_name}<br>
            Length: ${section.length.toFixed(2)} km<br>
            `,);
        ln.bindTooltip(`${section.line_name}: ${section.from_name} - ${section.to_name}`, { sticky: true });
        ln.on("pointerover", function (e) {
            this.setStyle({ color: 'orange', weight: 6, opacity: 1 });
        });
        ln.on("pointerout", function (e) {
            this.setStyle(SECTION_STYLE);
        });

        ln.on("click", function (e) {
            showStats(statsDiv, section.stats);
        });
    }
}

function showStats(statsDiv, stats) {
    const statsPerYear = {};
    for (const stat of stats) {
        if (stat.train_type == CURRENT_SELECTIONS.train_type && (CURRENT_SELECTIONS.direction == TRAIN_DIRECTIONS.BOTH || stat.forward == CURRENT_SELECTIONS.direction)) {
            const curr = statsPerYear[stat.year];
            if (curr) {
                curr.number_of_trains += stat.number_of_trains;
                curr.quantity += stat.quantity;
                curr.electricity_consumption += stat.electricity_consumption;
            }
            else statsPerYear[stat.year] = { number_of_trains: stat.number_of_trains, quantity: stat.quantity, electricity_consumption: stat.electricity_consumption };
        }
    }

    if (Object.keys(statsPerYear).length < 2) return statsDiv.innerHTML = `<p class="text-gray-700 p-4">Not enough data.</p>`;

    const latestYear = Object.keys(statsPerYear).sort()[Object.keys(statsPerYear).length - 1];
    const lastData = statsPerYear[latestYear];
    const preLastData = statsPerYear[Object.keys(statsPerYear).sort()[Object.keys(statsPerYear).length - 2]];

    const evolutions = {
        number_of_trains: (lastData.number_of_trains - preLastData.number_of_trains) / Math.abs(preLastData.number_of_trains),
        quantity: (lastData.quantity - preLastData.quantity) / Math.abs(preLastData.quantity),
        electricity_consumption: (lastData.electricity_consumption - preLastData.electricity_consumption) / Math.abs(preLastData.electricity_consumption)
    }

    const currentDataRender = `<div>
        <h2>Latest data (${latestYear})</h2>
        <dl class="mx-auto grid gap-px bg-gray-900/5 grid-cols-2">
            <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 bg-white px-4 py-4">
                <dt class="font-medium text-gray-500">Daily trains</dt>
                <dd class="font-medium ${evolutions.number_of_trains > 0 ? "text-green-700" : "text-red-700"}">${evolutions.number_of_trains > 0 ? "+" : ""}${(evolutions.number_of_trains * 100).toFixed(2)}%</dd>
                <dd class="w-full flex-none text-3xl/10 font-medium tracking-tight text-gray-900 text-center">${Math.round(lastData.number_of_trains / daysInYear(latestYear))}</dd>
            </div>
            <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 bg-white px-4 py-4">
                <dt class="font-medium text-gray-500">Daily passagers</dt>
                <dd class="font-medium ${evolutions.quantity > 0 ? "text-green-700" : "text-red-700"}">${evolutions.quantity > 0 ? "+" : ""}${(evolutions.quantity * 100).toFixed(2)}%</dd>
                <dd class="w-full flex-none text-3xl/10 font-medium tracking-tight text-gray-900 text-center">${Math.round(lastData.quantity / daysInYear(latestYear))}</dd>
            </div>
            <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 bg-white px-4 py-4 col-span-2">
                <dt class="font-medium text-gray-500">Energy consumption</dt>
                <dd class="font-medium ${evolutions.electricity_consumption < 0 ? "text-green-700" : "text-red-700"}">${evolutions.electricity_consumption < 0 ? "-" : "+"}${Math.abs(evolutions.electricity_consumption * 100).toFixed(2)}%</dd>
                <dd class="w-full flex-none text-3xl/10 font-medium tracking-tight text-gray-900 text-center">${Math.round(lastData.electricity_consumption / daysInYear(latestYear))} kWh / day</dd>
            </div>
        </dl>
    </div>`;

    statsDiv.innerHTML = currentDataRender;
}

function daysInYear(year) {
    return ((year % 4 === 0 && year % 100 > 0) || year % 400 == 0) ? 366 : 365;
}

computeSectionsStats().then(renderSections);