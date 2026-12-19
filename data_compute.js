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
            const geo = getGeoForSection(line[6], line[8], geoData, parseFloat(line[15]) / parseInt(line[13]));
            if (!geo) {
                console.warn(`No geo data found for section ${line[6]} - ${line[8]}`);
                sectionsStats[pid] = {};
                continue;
            }

            sectionsStats[pid] = {
                line_name: line[4],
                line_number: geo.linienr,
                from_name: line[7],
                to_name: line[9],
                year: parseInt(line[12]),
                length: parseFloat(line[15]) / parseInt(line[13]),
                geo_points: geo.geo_shape.geometry.coordinates,
                km_from: geo.km_agm_von,
                km_to: geo.km_agm_bis,
                gauge: geo.spurweite,
                stats: []
            };
        }
        else if (!sectionsStats[pid].stats) {
            continue; // no geo data found for this section, skip stats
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

function getGeoForSection(bp1, bp2, geoData, length, inverted = false) {
    const secure_length = length * 1200;

    let geo = geoData.find(g => (g.bp_anfang == bp1 && g.bp_ende == bp2));
    if (!inverted && !geo) {
        geo = getGeoForSection(bp2, bp1, geoData, length, true);
    }
    if (geo) return geo;

    console.log(`No direct geo data found for section ${bp1} - ${bp2}, searching for concatenated segments within ${secure_length}m`);
    function step(stage_start, end, stage, depth = 0) {
        console.log(`Searching for geo data for section ${bp1} - ${end} at depth ${depth} with stage ${stage_start} - ${stage ? stage.bp_ende : 'null'}`);
        const st = geoData.filter(g => g.bp_anfang == stage_start && getLengthForSection(g) + getLengthForSection(stage) <= secure_length);

        for (const s of st) {
            concatSections(s, stage);
            if (s.bp_ende == end) {
                console.log(`Found geo data for section ${bp1} - ${end} by concatenating ${depth + 1} segments`);
                return s;
            }
            else if (depth < 50) {
                const result = step(s.bp_ende, end, s, depth + 1);
                if (result) return result;
            }
        }
        return null;
    }

    return step(bp1, bp2, null);
}

function concatSections(section1, section2) {
    if (!section2) return section1;
    section1.geo_shape.geometry.coordinates = section2.geo_shape.geometry.coordinates.concat(section1.geo_shape.geometry.coordinates);
    section1.km_agm_von = Math.min(section1.km_agm_von, section2.km_agm_von);
    section1.km_agm_bis = Math.max(section1.km_agm_bis, section2.km_agm_bis);
    return section1;
}

function getLengthForSection(section) {
    if (!section) return 0;
    return section.km_agm_bis - section.km_agm_von;
}

export { computeSectionsStats, TRAIN_TYPES, TRACK_GAUGES };