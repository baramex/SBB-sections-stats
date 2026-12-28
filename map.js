import { LeafletMap, TileLayer, Polyline } from 'leaflet';
import { computeSectionsStats, TRAIN_DIRECTIONS, TRAIN_TYPES } from './data_compute.js';

const map = new LeafletMap('map').setView([46.80111, 8.22667], 9);
new TileLayer('https://tiles.stadiamaps.com/tiles/stamen_toner_lite/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© Stadia Maps © Stamen Design © OpenStreetMap'
}).addTo(map);

const CURRENT_SELECTIONS = {
    direction: TRAIN_DIRECTIONS.BOTH,
    train_type: TRAIN_TYPES.PASSAGER
}

const upArrow = (color = "text-green-500") => `<svg viewBox="0 0 20 20" fill="currentColor" data-slot="icon" aria-hidden="true" class="mr-0.5 -ml-1 size-5 shrink-0 self-center ${color}">
                <path d="M10 17a.75.75 0 0 1-.75-.75V5.612L5.29 9.77a.75.75 0 0 1-1.08-1.04l5.25-5.5a.75.75 0 0 1 1.08 0l5.25 5.5a.75.75 0 1 1-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0 1 10 17Z" clip-rule="evenodd" fill-rule="evenodd" />
            </svg>`;
const downArrow = (color = "text-red-500") => `<svg viewBox="0 0 20 20" fill="currentColor" data-slot="icon" aria-hidden="true" class="mr-0.5 -ml-1 size-5 shrink-0 self-center ${color}">
                <path d="M10 3a.75.75 0 0 1 .75.75v10.638l3.96-4.158a.75.75 0 1 1 1.08 1.04l-5.25 5.5a.75.75 0 0 1-1.08 0l-5.25-5.5a.75.75 0 1 1 1.08-1.04l3.96 4.158V3.75A.75.75 0 0 1 10 3Z" clip-rule="evenodd" fill-rule="evenodd" />
            </svg>`;

function renderSections(sectionsStats) {
    const statsDiv = document.getElementById('stats');

    const nbTrains = Object.values(sectionsStats).map(s => s.stats && getLatestStat(s)?.number_of_trains).filter(a => a).sort((a, b) => a - b);
    const quantilInf = nbTrains[Math.round(nbTrains.length * 0.1)];
    const quantilSup = nbTrains[Math.round(nbTrains.length * 0.9)];

    for (const section of Object.values(sectionsStats)) {
        if (!section.geo_points) continue;

        const stat = getLatestStat(section);

        const weight = stat ? Math.max(Math.min((stat.number_of_trains - quantilInf) / (quantilSup - quantilInf), 1), 0) : 0;
        const style = { weight: weight * 3 + 1.5, color: colorGradient(weight) };
        const ln = new Polyline(section.geo_points, style).addTo(map);

        ln.bindPopup(`
            <b>${section.line_name}</b><br>
            ${section.from_name} - ${section.to_name}<br>
            Length: ${section.length.toFixed(2)} km<br>
            `,);
        ln.bindTooltip(`${section.line_name}: ${section.from_name} - ${section.to_name}`, { sticky: true });
        ln.on("pointerover", function (e) {
            this.setStyle({ color: 'orange', weight: 6 });
        });
        ln.on("pointerout", function (e) {
            if (!ln.isPopupOpen()) this.setStyle(style);
        });

        ln.on("click", function (e) {
            showStats(statsDiv, section);
        });
        ln.on("popupclose", function (e) {
            hideStats(statsDiv);
            this.setStyle(style);
        });
    }
}

function colorGradient(p) {
    const r = Math.round(0 + 255 * p);
    const g = Math.round(0 + 0 * p);
    const b = Math.round(180 - 180 * p);

    return "#" + componentToHex(r) + componentToHex(g) + componentToHex(b);
}

function componentToHex(c) {
    var hex = c.toString(16);
    return hex.length == 1 ? "0" + hex : hex;
}

function getCurrentStat(section) {
    const statsPerYear = {};
    for (const stat of section.stats) {
        if (stat.train_type == CURRENT_SELECTIONS.train_type && (CURRENT_SELECTIONS.direction == TRAIN_DIRECTIONS.BOTH || stat.forward == CURRENT_SELECTIONS.direction)) {
            const curr = statsPerYear[stat.year];
            if (curr) {
                curr.number_of_trains += stat.number_of_trains;
                curr.quantity += stat.quantity;
                curr.electricity_consumption += stat.electricity_consumption;
            }
            else statsPerYear[stat.year] = { number_of_trains: stat.number_of_trains, quantity: stat.quantity, electricity_consumption: stat.electricity_consumption, year: stat.year };
        }
    }
    return statsPerYear;
}

function getLatestStat(section) {
    const statsPerYear = getCurrentStat(section);
    return statsPerYear[Object.keys(statsPerYear).sort()[Object.keys(statsPerYear).length - 1]];
}

function showStats(statsDiv, section) {
    const statsPerYear = getCurrentStat(section);

    if (Object.keys(statsPerYear).length < 2) return statsDiv.innerHTML = `<p class="text-gray-700 p-4">Not enough data.</p>`;

    const latestYear = Object.keys(statsPerYear).sort()[Object.keys(statsPerYear).length - 1];
    const preLatestYear = Object.keys(statsPerYear).sort()[Object.keys(statsPerYear).length - 2];
    const lastData = statsPerYear[latestYear];
    const preLastData = statsPerYear[preLatestYear];

    const evolutions = {
        number_of_trains: (lastData.number_of_trains - preLastData.number_of_trains) / Math.abs(preLastData.number_of_trains),
        quantity: (lastData.quantity - preLastData.quantity) / Math.abs(preLastData.quantity),
        electricity_consumption: (computeElectricityConsumption(section, lastData) - computeElectricityConsumption(section, preLastData)) / Math.abs(computeElectricityConsumption(section, preLastData))
    }

    const currentDataRender = `<div>
        <h2 class="text-lg font-medium">${section.line_name}</h2>
        <p class="mb-3 text-gray-700">${section.from_name} - ${section.to_name}</p>
        <p>Latest data (${latestYear})</p>
        <dl class="mt-5 grid grid-cols-1 divide-gray-200 overflow-hidden rounded-lg bg-white shadow-sm md:grid-cols-2 md:divide-y md:divide-x">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-base font-normal text-gray-900">Daily trains</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${Math.round(lastData.number_of_trains / daysInYear(latestYear))}
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${Math.round(preLastData.number_of_trains / daysInYear(preLatestYear))}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.number_of_trains > 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.number_of_trains > 0 ? upArrow() : downArrow()}
                    <span class="sr-only"> ${evolutions.number_of_trains > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.number_of_trains * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-base font-normal text-gray-900">Daily passagers</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${formatDailyPassagers(lastData)}
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${formatDailyPassagers(preLastData)}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.quantity > 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.quantity > 0 ? upArrow() : downArrow()}
                    <span class="sr-only"> ${evolutions.quantity > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.quantity * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
            <div class="px-4 py-5 sm:p-6 md:col-span-2">
                <dt class="text-base font-normal text-gray-900">Electricity consumption (per train per km)</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${computeElectricityConsumption(section, lastData).toFixed(1)} kWh
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${computeElectricityConsumption(section, preLastData).toFixed(1)}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.electricity_consumption <= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.electricity_consumption > 0 ? upArrow("text-red-500") : downArrow("text-green-500")}
                    <span class="sr-only"> ${evolutions.electricity_consumption > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.electricity_consumption * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
        </dl>
    </div>`;

    statsDiv.innerHTML = currentDataRender;
}

function hideStats(statsDiv) {
    statsDiv.innerHTML = `<p class="text-gray-700 p-4">Click on a section to view its statistics.</p>`;
}

function computeElectricityConsumption(section, stat) {
    return stat.electricity_consumption / section.length / stat.number_of_trains;
}

function formatDailyPassagers(stat) {
    const daily = stat.quantity / daysInYear(stat.year);
    const oom = daily > 100000 ? 3 : daily > 10000 ? 2 : daily > 1000 ? 1 : 0;
    switch (oom) {
        case 3: return Math.round(daily / 1000) + "k";
        case 2: return (daily / 1000).toFixed(1) + "k";
        case 1: return (daily / 1000).toFixed(2) + "k";
        case 0: return Math.round(daily);
    }
}

function daysInYear(year) {
    return ((year % 4 === 0 && year % 100 > 0) || year % 400 == 0) ? 366 : 365;
}

computeSectionsStats().then(renderSections);