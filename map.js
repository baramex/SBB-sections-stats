const TRAIN_TYPES = {
    PASSAGER: 0,
    FREIGHT: 1,
}

const TRAIN_DIRECTIONS = {
    FORWARD: 1,
    BACKWARD: 0,
    BOTH: 2,
}

const COLOR_SCALES = {
    TRAIN_COUNT: 0,
    QUANTITY: 1,
    ELECTRICITY_CONSUMPTION: 2,
}

const map = L.map('map').setView([46.80111, 8.22667], 9);
L.tileLayer('https://api.maptiler.com/maps/dataviz-v4-light/{z}/{x}/{y}.png?key=sbi2qg1wETldche9DSCo', {
    maxZoom: 19,
    attribution: '© MapTiler © OpenStreetMap contributors'
}).addTo(map);

const CURRENT_SELECTIONS = {
    direction: TRAIN_DIRECTIONS.BOTH,
    train_type: TRAIN_TYPES.PASSAGER,
    color_scale: COLOR_SCALES.TRAIN_COUNT
}

const upArrow = (color = "text-green-500") => `<svg viewBox="0 0 20 20" fill="currentColor" data-slot="icon" aria-hidden="true" class="mr-0.5 -ml-1 size-5 shrink-0 self-center ${color}">
                <path d="M10 17a.75.75 0 0 1-.75-.75V5.612L5.29 9.77a.75.75 0 0 1-1.08-1.04l5.25-5.5a.75.75 0 0 1 1.08 0l5.25 5.5a.75.75 0 1 1-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0 1 10 17Z" clip-rule="evenodd" fill-rule="evenodd" />
            </svg>`;
const downArrow = (color = "text-red-500") => `<svg viewBox="0 0 20 20" fill="currentColor" data-slot="icon" aria-hidden="true" class="mr-0.5 -ml-1 size-5 shrink-0 self-center ${color}">
                <path d="M10 3a.75.75 0 0 1 .75.75v10.638l3.96-4.158a.75.75 0 1 1 1.08 1.04l-5.25 5.5a.75.75 0 0 1-1.08 0l-5.25-5.5a.75.75 0 1 1 1.08-1.04l3.96 4.158V3.75A.75.75 0 0 1 10 3Z" clip-rule="evenodd" fill-rule="evenodd" />
            </svg>`;

const directionCheckboxes = document.querySelectorAll("input[name=section-direction]");
const trainTypeCheckboxes = document.querySelectorAll("input[name=train-type]");
const colorScaleCheckboxes = document.querySelectorAll("input[name=color-scale]");
directionCheckboxes.forEach(c => c.addEventListener('change', function () {
    switch (this.id) {
        case "both": CURRENT_SELECTIONS.direction = TRAIN_DIRECTIONS.BOTH; break;
        case "forward": CURRENT_SELECTIONS.direction = TRAIN_DIRECTIONS.FORWARD; break;
        case "backward": CURRENT_SELECTIONS.direction = TRAIN_DIRECTIONS.BACKWARD; break;
    }
    renderSections();
}));
trainTypeCheckboxes.forEach(c => c.addEventListener('change', function () {
    switch (this.id) {
        case "passager": CURRENT_SELECTIONS.train_type = TRAIN_TYPES.PASSAGER; break;
        case "freight": CURRENT_SELECTIONS.train_type = TRAIN_TYPES.FREIGHT; break;
    }
    renderSections();
}));
colorScaleCheckboxes.forEach(c => c.addEventListener('change', function () {
    switch (this.id) {
        case "train_count": CURRENT_SELECTIONS.color_scale = COLOR_SCALES.TRAIN_COUNT; break;
        case "quantity": CURRENT_SELECTIONS.color_scale = COLOR_SCALES.QUANTITY; break;
        case "elec": CURRENT_SELECTIONS.color_scale = COLOR_SCALES.ELECTRICITY_CONSUMPTION; break;
    }
    renderSections();
}));

let sectionsStats;
let oldSelection;
let selectionLatLng;
function renderSections() {
    const currentSelection = oldSelection;
    map.eachLayer(l => {
        if (!l._map || l.getPane().classList.contains("leaflet-overlay-pane")) {
            l.remove();
        }
    });

    const statsDiv = document.getElementById('stats');

    const scaleId = CURRENT_SELECTIONS.color_scale == COLOR_SCALES.TRAIN_COUNT ? "number_of_trains" : CURRENT_SELECTIONS.color_scale == COLOR_SCALES.QUANTITY ? "quantity" : "electricity_consumption";
    const scale = Object.values(sectionsStats).map(s => s.stats && (CURRENT_SELECTIONS.color_scale == COLOR_SCALES.ELECTRICITY_CONSUMPTION ? computeElectricityConsumption(s, getLatestStat(s)) : getLatestStat(s)?.[scaleId])).filter(a => a).sort((a, b) => a - b);
    const quantilInf = scale[Math.round(scale.length * 0.1)];
    const quantilSup = scale[Math.round(scale.length * 0.9)];

    for (const [id, section] of Object.entries(sectionsStats)) {
        if (!section.geo_points) continue;

        const stat = getLatestStat(section);

        const weight = stat ? Math.max(Math.min(((CURRENT_SELECTIONS.color_scale == COLOR_SCALES.ELECTRICITY_CONSUMPTION ? computeElectricityConsumption(section, stat) : stat[scaleId]) - quantilInf) / (quantilSup - quantilInf), 1), 0) : 0;

        const style = { weight: weight * 3 + 1.5, color: colorGradient(weight) };
        const ln = L.polyline(CURRENT_SELECTIONS.direction == TRAIN_DIRECTIONS.BACKWARD ? section.geo_points.toReversed() : section.geo_points, style);

        if (CURRENT_SELECTIONS.direction != TRAIN_DIRECTIONS.BOTH) {
            ln.arrowheads({
                frequency: 1,
                size: '10px',
                yawn: 60,
            });
        }
        ln.addTo(map);

        ln.bindPopup(`
            <b>${section.line_name}</b><br>
            ${section.from_name} - ${section.to_name}<br>
            Length: ${section.length.toFixed(2)} km<br>
            `,);
        ln.bindTooltip(`${section.line_name}: ${section.from_name} - ${section.to_name}`, { sticky: true });
        ln.on("mouseover", function (e) {
            ln.setStyle({ color: 'orange', weight: 6 });
            ln.redraw();
        });
        ln.on("mouseout", function (e) {
            if (!ln.isPopupOpen()) {
                ln.setStyle(style);
                ln.redraw();
            }
        });

        ln.on("popupopen", function (e) {
            showStats(statsDiv, section);
            oldSelection = id;
            selectionLatLng = e.popup.getLatLng();
        });
        ln.on("popupclose", function (e) {
            hideStats(statsDiv);
            ln.setStyle(style);
            ln.redraw();
            oldSelection = null;
        });

        if (id == currentSelection) {
            ln.openPopup(selectionLatLng);
            ln.setStyle({ color: 'orange', weight: 6 });
            ln.redraw();
        }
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
    const latestData = statsPerYear[latestYear];
    const preLatestData = statsPerYear[preLatestYear];

    const evolutions = {
        number_of_trains: (latestData.number_of_trains - preLatestData.number_of_trains) / Math.abs(preLatestData.number_of_trains),
        quantity: (latestData.quantity - preLatestData.quantity) / Math.abs(preLatestData.quantity),
        electricity_consumption: (computeElectricityConsumption(section, latestData) - computeElectricityConsumption(section, preLatestData)) / Math.abs(computeElectricityConsumption(section, preLatestData))
    }

    const currentDataRender = `<div>
        <h2 class="text-lg font-medium">${section.line_name}</h2>
        <p class="mb-3 text-gray-700">${section.from_name} - ${section.to_name}</p>
        <p>Latest data (${latestYear})</p>
        <dl class="mt-3 mb-5 grid grid-cols-1 divide-gray-200 overflow-hidden rounded-lg bg-white shadow-sm lg:grid-cols-2 divide-y lg:divide-x">
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-base font-normal text-gray-900">Daily trains</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${Math.round(latestData.number_of_trains / daysInYear(latestYear))}
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${Math.round(preLatestData.number_of_trains / daysInYear(preLatestYear))}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.number_of_trains > 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.number_of_trains > 0 ? upArrow() : downArrow()}
                    <span class="sr-only"> ${evolutions.number_of_trains > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.number_of_trains * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
            <div class="px-4 py-5 sm:p-6">
                <dt class="text-base font-normal text-gray-900">Daily ${CURRENT_SELECTIONS.train_type == TRAIN_TYPES.PASSAGER ? "passagers" : "load (tons)"}</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${formatDailyQuantity(latestData.quantity / daysInYear(latestYear))}
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${formatDailyQuantity(preLatestData.quantity / daysInYear(preLatestYear))}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.quantity > 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.quantity > 0 ? upArrow() : downArrow()}
                    <span class="sr-only"> ${evolutions.quantity > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.quantity * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
            <div class="px-4 py-5 sm:p-6 lg:col-span-2">
                <dt class="text-base font-normal text-gray-900">Electricity consumption (per train per km)</dt>
                <dd class="mt-1 flex items-baseline justify-between md:block lg:flex">
                    <div class="flex items-baseline text-2xl font-semibold text-red-600">
                    ${computeElectricityConsumption(section, latestData).toFixed(1)} kWh
                    <span class="ml-2 text-sm font-medium text-gray-500">from ${computeElectricityConsumption(section, preLatestData).toFixed(1)}</span>
                    </div>

                    <div class="inline-flex items-baseline rounded-full ${evolutions.electricity_consumption <= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"} px-2.5 py-0.5 text-sm font-medium md:mt-2 lg:mt-0">
                    ${evolutions.electricity_consumption > 0 ? upArrow("text-red-500") : downArrow("text-green-500")}
                    <span class="sr-only"> ${evolutions.electricity_consumption > 0 ? "Increased by" : "Decreased by"} </span>
                    ${(evolutions.electricity_consumption * 100).toFixed(1)}%
                    </div>
                </dd>
            </div>
        </dl>

        <canvas id="trainChart"></canvas>
        <canvas class="mt-3" id="electricityChart"></canvas>
    </div>`;

    statsDiv.innerHTML = currentDataRender;

    new Chart(document.getElementById('trainChart'), {
        type: 'line',
        data: {
            labels: Object.values(statsPerYear).map(a => a.year),
            datasets: [
                {
                    label: "Daily trains",
                    data: Object.values(statsPerYear).map(a => (a.number_of_trains / daysInYear(a.year)).toFixed(1)),
                    borderColor: "#36A2EB",
                    backgroundColor: "#9BD0F5",
                    yAxisID: 'y',
                },
                {
                    label: "Daily " + (CURRENT_SELECTIONS.train_type == TRAIN_TYPES.PASSAGER ? "passagers" : "load (tons)"),
                    data: Object.values(statsPerYear).map(a => Math.round(a.quantity / daysInYear(a.year))),
                    borderColor: "#FF6384",
                    backgroundColor: "#FFB1C1",
                    yAxisID: 'y1',
                }
            ]
        },
        options: {
            animation: false,
            responsive: true,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            stacked: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Train and ' + (CURRENT_SELECTIONS.train_type == TRAIN_TYPES.PASSAGER ? "passagers" : "load") + ' evolution'
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    ticks: {
                        callback: formatDailyQuantity
                    },
                    grid: {
                        drawOnChartArea: false,
                    },
                },
            }
        },
    });

    new Chart(document.getElementById('electricityChart'), {
        type: 'line',
        data: {
            labels: Object.values(statsPerYear).map(a => a.year),
            datasets: [
                {
                    label: "Electricity consumption / train / km",
                    data: Object.values(statsPerYear).map(a => computeElectricityConsumption(section, a).toFixed(2)),
                    borderColor: "#36eb54",
                    backgroundColor: "#9bf5a7"
                }
            ]
        },
        options: {
            animation: false,
            responsive: true,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            stacked: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Electricity consumption evolution'
                }
            },
            scales: {
                y: {
                    ticks: {
                        callback: v => v + " kWh"
                    },
                }
            }
        },
    });
}

function hideStats(statsDiv) {
    statsDiv.innerHTML = `<p class="text-gray-700 p-4">Click on a section to view its statistics.</p>`;
}

function computeElectricityConsumption(section, stat) {
    if (!stat) return null;
    return stat.electricity_consumption / section.length / stat.number_of_trains;
}

function formatDailyQuantity(daily) {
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

fetch('/data/computed_data.json').then(response => response.json()).then(data => {
    sectionsStats = data;
    renderSections();
});