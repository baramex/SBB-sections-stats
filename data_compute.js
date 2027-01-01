const TRAIN_TYPES = {
    PASSAGER: 0,
    FREIGHT: 1,
}

const TRACK_GAUGES = {
    NORMAL: "N",
    NARROW: "S",
    OTHER: "M",
}

const TRAIN_DIRECTIONS = {
    FORWARD: 1,
    BACKWARD: 0,
    BOTH: 2,
}

async function computeSectionsStats() {
    const linesStatsRaw = await fetch('https://data.sbb.ch/api/explore/v2.1/catalog/datasets/zugzahlen/exports/json/?lang=en&timezone=Europe%2FZurich').then(response => response.json());
    const geoData = await fetch('https://data.sbb.ch/api/explore/v2.1/catalog/datasets/linie-mit-polygon/exports/json/?lang=en&timezone=Europe%2FZurich').then(response => response.json());
    geoData.forEach(g => {
        g.geo_shape.geometry.coordinates = g.geo_shape.geometry.coordinates.map(coord => coord.reverse());
    });

    const sectionsStats = {};
    for (const line of linesStatsRaw) {
        const pid = line.pid_abschnitt;
        if (!sectionsStats[pid]) {
            let geo = getGeoForSection(line.bp_von_abschnitt, line.bp_bis_abschnitt, geoData, parseFloat(line.trassenkilometer) / parseInt(line.anzahl_zuege));
            if (!geo) {
                if (!line.verbindung) {
                    console.warn(`No geo data found for section ${line.bp_von_abschnitt} - ${line.bp_bis_abschnitt}`);
                    continue;
                }
                geo = {
                    geo_shape: { geometry: { coordinates: line.verbindung.geometry.coordinates.map(coord => coord.reverse()) } },
                }
            }

            sectionsStats[pid] = {
                line_name: line.strecke_bezeichnung,
                line_number: geo.strecke_nummer,
                from_name: line.bp_von_abschnitt_bezeichnung,
                to_name: line.bp_bis_abschnitt_bezeichnung,
                length: parseFloat(line.trassenkilometer) / parseInt(line.anzahl_zuege),
                geo_points: geo.geo_shape.geometry.coordinates,
                km_from: geo.km_agm_von,
                km_to: geo.km_agm_bis,
                gauge: geo.spurweite,
                stats: []
            };
        }
        else if (!sectionsStats[pid].stats) {
            continue;
        }

        const train_type = line.geschaeftscode == "Personenverkehr" ? TRAIN_TYPES.PASSAGER : TRAIN_TYPES.FREIGHT;
        const forward = line.in_richtung == "False" ? false : true;
        const year = parseInt(line.jahr);
        const stat = sectionsStats[pid].stats.find(s => s.train_type == train_type && s.forward == forward && s.year == year);
        if (stat) {
            stat.number_of_trains += parseInt(line.anzahl_zuege);
            stat.quantity += parseFloat(line.gesamtbelastung_bruttotonnen);
            stat.electricity_consumption += parseFloat(line.stromverbrauch_auf_abschnitt);
        } else {
            sectionsStats[pid].stats.push({
                train_type,
                forward,
                number_of_trains: parseInt(line.anzahl_zuege),
                quantity: parseFloat(line.gesamtbelastung_bruttotonnen),
                electricity_consumption: parseFloat(line.stromverbrauch_auf_abschnitt),
                year
            });
        }
    }

    return sectionsStats;
}

function getGeoForSection(bp1, bp2, geoData, length, inverted = false) {
    const secure_length = length * 1200;

    let geo = geoData.find(g => (g.bp_anfang == bp1 && g.bp_ende == bp2));

    if (!geo && !inverted) {
        if (!geoData.find(g => g.bp_anfang == bp1) || !geoData.find(g => g.bp_ende == bp2)) return null;
    }

    if (!inverted && !geo) {
        geo = getGeoForSection(bp2, bp1, geoData, length, true);
    }
    if (geo) {
        if (inverted) geo.geo_shape.geometry.coordinates = geo.geo_shape.geometry.coordinates.reverse();
        return geo;
    }

    function step(stage_start, end, stage, depth = 0) {
        const st = geoData.filter(g => (g.bp_anfang == stage_start || (g.bp_ende == stage_start && g.bp_anfang == end)) && getLengthForSection(g) + getLengthForSection(stage) <= secure_length);
        for (const s of st) {
            const new_section = concatSections(s, stage);
            if (s.bp_ende == end || s.bp_anfang == end) {
                return new_section;
            }
            else if (depth < 50) {
                const result = step(s.bp_ende == stage_start ? s.bp_anfang : s.bp_ende, end, new_section, depth + 1);
                if (result) return result;
            }
        }
        return null;
    }

    const result = step(bp1, bp2, null);
    if (inverted && result) result.geo_shape.geometry.coordinates = result.geo_shape.geometry.coordinates.reverse();
    return result;
}

function concatSections(section1, section2) {
    const s = { geo_shape: { geometry: { coordinates: [...section1.geo_shape.geometry.coordinates] } }, km_agm_von: section1.km_agm_von, km_agm_bis: section1.km_agm_bis, spurweite: section1.spurweite, linienr: section1.linienr };
    if (!section2) return s;
    s.geo_shape.geometry.coordinates = section2.geo_shape.geometry.coordinates.concat(section1.geo_shape.geometry.coordinates);
    if (section1.linienr == section2.linienr) {
        s.km_agm_von = Math.min(section1.km_agm_von, section2.km_agm_von);
        s.km_agm_bis = Math.max(section1.km_agm_bis, section2.km_agm_bis);
    }
    else {
        s.km_agm_bis += section2.km_agm_bis - section2.km_agm_von; // for algorithm
    }
    return s;
}

function getLengthForSection(section) {
    if (!section) return 0;
    return section.km_agm_bis - section.km_agm_von;
}

computeSectionsStats().then(data => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
    });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = "computed_data.json";
    a.click();
});