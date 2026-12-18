const TRAIN_TYPES = {
    PASSAGER: 0,
    FREIGHT: 1,
}

const TRACK_GAUGES = {
    NORMAL: "N",
    NARROW: "S",
    OTHER: "M",
}

async function computeSectionsStats() {
    const linesStatsRaw = await fetch('./data/sections_stats.json').then(response => response.json());
    const geoData = await fetch('./data/sections_geo.json').then(response => response.json());
    geoData.forEach(g => {
        g.geo_shape.geometry.coordinates = g.geo_shape.geometry.coordinates.map(coord => coord.reverse());
    });

    const sectionsStats = {};

    for (const line of linesStatsRaw.records) {
        const pid = line[1];
        if (!sectionsStats[pid]) {
            const geo = getGeoForSection(line[6], line[8], geoData);
            if (!geo) {
                console.warn(`No geo data found for section ${line[6]} - ${line[8]}`);
                continue;
            }

            sectionsStats[pid] = {
                line_name: line[4],
                line_number: geo.linienr,
                from_name: line[7],
                to_name: line[9],
                year: parseInt(line[12]),
                length: parseFloat(line[15]),
                geo_points: geo.geo_shape.geometry.coordinates,
                km_from: geo.km_agm_von,
                km_to: geo.km_agm_bis,
                gauge: geo.spurweite,
                stats: []
            };
        }
        const train_type = line[11] == "Personenverkehr" ? TRAIN_TYPES.PASSAGER : TRAIN_TYPES.FREIGHT;
        const forward = line[10] == "False" ? false : true;
        const stat = sectionsStats[pid].stats.find(s => s.train_type == train_type && s.forward == forward);
        if (stat) {
            stat.number_of_trains += parseInt(line[13]);
            stat.quantity += parseFloat(line[14]);
            stat.electricity_consumption += parseFloat(line[16]);
        } else {
            sectionsStats[pid].stats.push({
                train_type,
                forward,
                number_of_trains: parseInt(line[13]),
                quantity: parseFloat(line[14]),
                electricity_consumption: parseFloat(line[16])
            });
        }
    }

    return sectionsStats;
}

function getGeoForSection(bp1, bp2, geoData, inverted = false) {
    let geo = geoData.find(g => (g.bp_anfang == bp1 && g.bp_ende == bp2));
    if (!inverted && !geo) {
        geo = getGeoForSection(bp2, bp1, geoData, true);
    }
    if (geo) return geo;

    const first_stage = geoData.filter(g => g.bp_anfang == bp1);
    for (const stage of first_stage) {
        geo = geoData.find(g => g.bp_anfang == stage.bp_ende && g.bp_ende == bp2);
        if (geo) {
            geo.geo_shape.geometry.coordinates = stage.geo_shape.geometry.coordinates.concat(geo.geo_shape.geometry.coordinates);
            geo.km_agm_von = stage.km_agm_von;
            return geo;
        }
    }

    return null;
}

export { computeSectionsStats, TRAIN_TYPES, TRACK_GAUGES };