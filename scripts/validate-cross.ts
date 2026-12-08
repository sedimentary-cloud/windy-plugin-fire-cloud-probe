declare const require: (id: string) => any;
declare const process: {
    exit(code?: number): never;
    cwd(): string;
};

import {
    buildCrossSection,
    CROSS_POINTS,
    destinationPoint,
    elevationAtDistance,
    fieldValueAt,
    geopotentialToGeometric,
    HEIGHTS,
    levelsFromSounding,
    localEarthRadiusKm,
    MAX_HEIGHT_M,
    nearestIndex,
    positionAtDistance,
    sampleGreatCircle,
    windAt,
    type CrossPoint,
    type Level,
} from '../src/lib/crossSection';
import { buildBarb } from '../src/lib/barbs';
import { humidityColor, temperatureColor } from '../src/render/colors';
import { detectCloudBands } from '../src/lib/cloudBands';
import { computeSunEvents, roundToLocalHour } from '../src/lib/sun';
import { profileFromCrossPoint } from '../src/lib/profileFromPoint';
import { spectrumAreaPath } from '../src/lib/format';
import { cloudGenusLabel } from '../src/lib/cloudGenus';
import { currentLanguage, currentLocale, setLanguage, t, translate } from '../src/lib/i18n';
import { TOOLTIP, tooltipFontUnits } from '../src/lib/chartTooltip';
import { buildSpectralSeries } from '../src/lib/spectralSeries';
import { blackbodyFitOutOfRange, fitBlackbodyTemperature } from '../src/lib/blackbodyFit';
import { OZONE_CHAPPUIS_TAU_600, ozoneChappuisTau } from '../src/lib/ozone';
import { spectralFeatureAt } from '../src/lib/spectralFeatures';
import { buildAerosolAodUrl, parseAerosolAod } from '../src/lib/aerosolAod';
import {
    assessHabits,
    HABIT_PRIORS,
    HABIT_SCHEMES,
    formToKikuchi,
    habitFamilyLabel,
    habitFormLabel,
    habitLabel,
    habitSubLabel,
    habitSet,
    iceHabitsAt,
    isMixedPhaseTemperature,
    KIKUCHI_ELEMENTARY_COUNT,
    KIKUCHI_GENERAL,
    KIKUCHI_INTERMEDIATE,
    majorIceHabit,
    resolveHabitShape,
} from '../src/lib/iceHabit';
import { applyCloudGenusOverrides, cloudTableAtOrigin } from '../src/lib/cloudTable';
import {
    SOLAR_SPECTRUM,
    WAVELENGTHS,
    DEFAULT_AEROSOL,
    aerosolOptionsFromUi,
    computeFireCloud,
    computeFireCloudAtBase,
    EXTERNAL_TAU_550,
    cloudExtinctionApplies,
    computeGlowSeries,
    localViewingAngleDeg,
    horizonDistanceKm,
    effectiveEarthRadiusM,
    maxVertexElevationDeg,
    rayHeightM,
    rayVertexKm,
    adaptiveSpectrumToRgb,
    spectrumToLinearRgb,
    spectrumToRgb,
} from '../src/lib/fireCloud';
import {
    adaptiveToneMap,
    luminanceOfLinearRgb as luminanceOfLinear,
    rgbToHex,
} from '../src/lib/color';
import { buildFirePalette } from '../src/lib/firePalette';
import {
    CLOUD_ICE_EXTINCTION_PER_KM,
    CLOUD_LIQUID_EXTINCTION_PER_KM,
    CLOUD_OVERLAP_LIMITS,
    CLOUD_PHASE_LIMITS,
    DEFAULT_CLOUD_OVERLAP_POINTS,
    DEFAULT_CLOUD_PHASE_POINTS,
    cloudClearTransition,
    cloudExtinctionPerKm,
    cloudOverlapAt,
    cloudPhaseTransmission,
    resolveCloudOverlapPoints,
    resolveCloudPhasePoints,
} from '../src/lib/cloudOverlap';
import { buildGlowSeriesForBase, buildGlowSeriesForLayer, pickSunEvent } from '../src/lib/fireGlow';
import { sampleHover } from '../src/lib/hover';
import { buildSkySpectrum, transmittedSolarSpectrum } from '../src/lib/skyScattering';
import {
    aerosolScaleHeightFromSounding,
    dryStabilityMarginKPerKm,
    stabilityMarginKPerKm,
    stabilityOverlayColor,
} from '../src/lib/stability';
import { solarAzimuth, solarElevation } from '../src/lib/sun';
import { viewHeightM } from '../src/lib/viewGeometry';
import {
    bunkersMotion,
    computeParcels,
    moistLapseRateKPerM,
    satVapourPressureHpa,
} from '../src/lib/thermo';
import { fitHodographView } from '../src/lib/hodograph';
import { valueAtZ } from '../src/lib/vertical';
import { buildCrossPoint } from '../src/lib/crossPoint';
import {
    pickSoundingPayload,
    type SoundingPayloadLike,
} from '../src/lib/soundingPayload';
import { SectionCache } from '../src/windy/sectionCache';
import { SectionLoader } from '../src/windy/sectionLoader';
import { resolveCalendar, selectCalendar } from '../src/windy/calendar';
import {
    captureLogger,
    deferred,
    makeLinePoints,
    makeSectionForFire,
    makeSectionRequest,
    makeSoundingPayload,
} from './test/windyFixture';
import { buildRenderGolden, buildRenderSnapshot } from './test/renderFixture';
import { plotMarginForWidth, rayDisplayAlpha } from '../src/render/crossSection';
import { verticalCloudCover } from '../src/lib/cloudBands';

let passed = 0;
let failed = 0;

const check = (name: string, ok: boolean, detail = '') => {
    if (ok) {
        passed++;
        console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`);
    } else {
        failed++;
        console.error(`  FAIL ${name}${detail ? `  (${detail})` : ''}`);
    }
};

const near = (name: string, actual: number, expected: number, tol: number, unit = '') => {
    check(
        name,
        Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
        `actual=${actual.toFixed(3)} expected=${expected}${unit ? ` ${unit}` : ''}`,
    );
};

console.log('Great-circle sampling');
{
    const start = { lat: 50, lon: 0 };
    const points = sampleGreatCircle(start, 90, 1000, CROSS_POINTS);
    check('21 sample points', points.length === CROSS_POINTS, `${points.length}`);
    near('first point at start', points[0].distanceKm, 0, 1e-9, 'km');
    near('total ray length', points[points.length - 1].distanceKm, 1000, 1e-9, 'km');
    check(
        'distances are monotonic',
        points.every((p, i) => i === 0 || p.distanceKm >= points[i - 1].distanceKm),
    );
    check('great circle is not a latitude line', Math.abs(points[10].lat - 50) > 0.01, `${points[10].lat}`);

    const north = destinationPoint({ lat: 0, lon: 0 }, 0, 1000);
    near('northward destination latitude', north.lat, 8.99, 0.05, '°');
    near('northward destination longitude', north.lon, 0, 1e-9, '°');
    const east = destinationPoint({ lat: 0, lon: 0 }, 90, 1000);
    near('eastward destination latitude', east.lat, 0, 1e-9, '°');
    near('eastward destination longitude', east.lon, 8.99, 0.05, '°');

    const req = localEarthRadiusKm(0);
    const pole = localEarthRadiusKm(90);
    check('WGS84 equatorial radius', Math.abs(req - 6378.137) < 0.01, `${req}`);
    check('WGS84 polar radius', Math.abs(pole - 6356.752) < 0.01, `${pole}`);
}

console.log('Sounding parsing');
{
    const sounding: Record<string, number[]> = {
        'temp-850h': [283.15],
        'dewPoint-850h': [278.15],
        'rh-850h': [70],
        'cloud-850h': [25],
        'gh-850h': [1500],
        'wind-850h': [12],
        'windDir-850h': [270],
        'temp-700h': [273.15],
        'dewPoint-700h': [263.15],
        'rh-700h': [40],
        'cloud-700h': [5],
        'gh-700h': [3000],
        'wind-700h': [20],
        'windDir-700h': [280],
    };
    const levels = levelsFromSounding(sounding, 0);
    check('two pressure levels parsed', levels.length === 2, `${levels.length}`);
    near('850 temperature °C', levels[0].t, 10, 1e-9, '°C');
    near('850 geometric height MSL', levels[0].z, geopotentialToGeometric(1500), 1e-9, 'm');
    near('700 pressure', levels[1].p, 700, 1e-9, 'hPa');
    check(
        'levels sorted surface-first',
        levels[0].p > levels[1].p,
    );
}

console.log('Cross-section grid');
{
    const mk = (distanceKm: number, t: number): CrossPoint => ({
        lat: 50,
        lon: distanceKm / 100,
        distanceKm,
        elevation: 0,
        validTs: 1_700_000_000_000,
        levels: [
            {
                p: 1000,
                z: 100,
                t,
                td: t - 5,
                rh: 60,
                cloud: 30,
                wind: 10,
                windDir: 270,
            },
            {
                p: 700,
                z: 3000,
                t: t - 20,
                td: t - 25,
                rh: 40,
                cloud: 5,
                wind: 20,
                windDir: 280,
            },
        ],
    });
    const section = buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50, lon: 5 },
        [mk(0, 10), mk(500, 0)],
        0,
    );
    near('total length', section.totalKm, 500, 1e-9, 'km');
    const h750 = section.heights.indexOf(750);
    check('750 m row exists', h750 >= 0);
    check(
        '750 m values interpolated at both points',
        section.t[h750][0] !== null && section.t[h750][1] !== null,
    );
    check('cloud row has values', section.cloud[h750][0] !== null);
    check('wind grid has values', section.wind[h750][0] !== null);
    check('wind direction grid has values', section.windDir[h750][0] !== null);
    check('stability grid has values', section.stability[h750][0] !== null);
    const wind = windAt(section, 0, 250);
    check('hover wind speed is finite', wind.speed !== null && wind.speed > 5, String(wind.speed));
    check(
        'hover wind direction is finite',
        wind.direction !== null && Math.abs(wind.direction - 270) < 1,
        String(wind.direction),
    );
    check('timestamps retained', section.validTs === 1_700_000_000_000);
    check('uniform height axis', HEIGHTS.length === 65 && HEIGHTS[1] - HEIGHTS[0] === 250);
    near('max height', section.maxHeightM, MAX_HEIGHT_M, 1e-9, 'm');

    const terrain: CrossPoint = {
        lat: 50,
        lon: 0,
        distanceKm: 0,
        elevation: 1000,
        validTs: 1,
        levels: [
            { p: 900, z: 1000, t: 10, td: 5, rh: 60, cloud: 20, wind: 5, windDir: 270 },
            { p: 700, z: 3000, t: -5, td: -10, rh: 40, cloud: 5, wind: 15, windDir: 280 },
        ],
    };
    const masked = buildCrossSection({ lat: 50, lon: 0 }, { lat: 50, lon: 1 }, [terrain], 0);
    check('below terrain is masked', masked.t[500 / 250][0] === null);
    check('above terrain has data', masked.t[1500 / 250][0] !== null);
    check('zero hold above the top', masked.t[HEIGHTS.length - 1][0] !== null);

    near(
        'hover field at the origin column',
        fieldValueAt(section, 't', 0, 250) ?? NaN,
        8.966,
        0.01,
        '°C',
    );
    near(
        'hover field interpolates horizontally',
        fieldValueAt(section, 't', 250, 250) ?? NaN,
        3.966,
        0.01,
        '°C',
    );
    check('hover field below terrain is null', fieldValueAt(masked, 't', 0, 500) === null);
    check('hover wind below terrain is null', windAt(masked, 0, 500).speed === null);
}

console.log('Skew-T profile');
{
    const point: CrossPoint = {
        lat: 50,
        lon: 0,
        distanceKm: 0,
        elevation: 1000,
        validTs: 1,
        levels: [
            { p: 900, z: 1000, t: 20, td: 15, rh: 70, cloud: 20, wind: 10, windDir: 270 },
            { p: 850, z: 1600, t: 15, td: 10, rh: 70, cloud: 20, wind: 12, windDir: 280 },
            { p: 700, z: 2500, t: 5, td: 0, rh: 70, cloud: 20, wind: 15, windDir: 290 },
            { p: 600, z: 4000, t: -5, td: -10, rh: 70, cloud: 20, wind: 20, windDir: 300 },
            { p: 500, z: 6000, t: -20, td: -30, rh: 70, cloud: 20, wind: 25, windDir: 310 },
        ],
    };
    const profile = profileFromCrossPoint(point);
    check('profile has five levels', profile.levels.length === 5, `${profile.levels.length}`);
    near('profile uses AGL heights', profile.levels[0].z, 0, 1e-9, 'm');
    near('profile surface pressure', profile.surfacePressure, 900, 1e-9, 'hPa');
    check('profile wind components exist', Number.isFinite(profile.levels[0].u) && Number.isFinite(profile.levels[0].v));
    const parcels = computeParcels(profile.levels);
    check('three parcels computed', parcels.length === 3, `${parcels.length}`);
    check(
        'CAPE values are finite',
        parcels.every(p => Number.isFinite(p.cape) && p.cape >= 0),
    );
    const motion = bunkersMotion(profile.levels);
    check(
        'Bunkers motion is finite',
        !!motion && Number.isFinite(motion.rm.u) && Number.isFinite(motion.rm.v),
    );
    const view = fitHodographView(
        [
            { u: 0, v: 0 },
            { u: 10, v: 5 },
            { u: -5, v: 15 },
        ],
        170,
    );
    check('hodograph view scale is finite', Number.isFinite(view.scale) && view.scale > 0);
}

console.log('Skew-T ground filtering');
{
    const groundFiltered: CrossPoint = {
        lat: 50,
        lon: 0,
        distanceKm: 0,
        elevation: 1000,
        validTs: 1,
        levels: [
            { p: 950, z: 800, t: 22, td: 17, rh: 70, cloud: 0, wind: 5, windDir: 270 },
            { p: 900, z: 1000, t: 20, td: 15, rh: 70, cloud: 0, wind: 10, windDir: 270 },
            { p: 800, z: 2000, t: 12, td: 7, rh: 70, cloud: 0, wind: 15, windDir: 280 },
            { p: 700, z: 3500, t: 2, td: -3, rh: 70, cloud: 0, wind: 20, windDir: 290 },
        ],
    };
    const filtered = profileFromCrossPoint(groundFiltered);
    check('below-ground level is rejected', filtered.levels.length === 3, `${filtered.levels.length}`);
    near('ground point is AGL 0', filtered.levels[0].z, 0, 1e-9, 'm');
    check('ground point keeps the 900 hPa level', filtered.levels[0].p === 900, `${filtered.levels[0].p}`);

    const allBelow: CrossPoint = {
        ...groundFiltered,
        levels: groundFiltered.levels.filter(l => l.z < 1000),
    };
    const empty = profileFromCrossPoint(allBelow);
    check('all-below-ground profile is empty', empty.levels.length === 0);
    check('no parcels from an empty profile', computeParcels(empty.levels).length === 0);
}

console.log('Fire-cloud 0 km table');
{
    const firePoint: CrossPoint = {
        lat: 50,
        lon: 0,
        distanceKm: 0,
        elevation: 0,
        validTs: 1,
        levels: [
            { p: 1000, z: 100, t: 20, td: 15, rh: 70, cloud: 10, wind: 5, windDir: 270 },
            { p: 900, z: 1000, t: 12, td: 8, rh: 70, cloud: 60, wind: 10, windDir: 270 },
            { p: 800, z: 2000, t: 5, td: 0, rh: 70, cloud: 20, wind: 15, windDir: 280 },
            { p: 700, z: 3500, t: -5, td: -10, rh: 70, cloud: 0, wind: 20, windDir: 290 },
        ],
    };
    const fireSection = buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50, lon: 10 },
        [firePoint],
        0,
    );
    const rows = cloudTableAtOrigin(fireSection);
    check('0 km cloud table has rows', rows.length > 0, `${rows.length}`);
    check(
        'cloud genus labels use Chinese names and abbreviations',
        cloudGenusLabel('Sc') === '层积云（Sc）' &&
            cloudGenusLabel('DD') === '钻石尘（DD）' &&
            cloudGenusLabel('Ns') === '雨层云（Ns）' &&
            cloudGenusLabel('??') === '未知（??）',
    );
    check(
        'habit labels use canonical names',
        habitLabel('plate') === '片晶' &&
            habitLabel('prism') === '棱柱' &&
            habitLabel('equant') === '多晶/准球状' &&
            habitLabel('liquid') === '液态',
    );
    check(
        'Kikuchi taxonomy has 8 general and 39 intermediate levels',
        KIKUCHI_GENERAL.length === 8 &&
            KIKUCHI_INTERMEDIATE.length === 39 &&
            KIKUCHI_ELEMENTARY_COUNT === 121,
    );
    check(
        'canonical family/form labels are available',
        habitFamilyLabel('column') === '柱晶族' &&
            habitFormLabel('needle') === '针晶' &&
            habitFormLabel('bullet_rosette') === '子弹晶簇',
    );
    check(
        'current prism sub-labels resolve to column forms',
        resolveHabitShape({ broad: 'prism', sub: 'hollow prism' }).family === 'column' &&
            resolveHabitShape({ broad: 'prism', sub: 'hollow prism' }).form ===
                'hollow_column',
    );
    check(
        'liquid and uncertain are not forced into a morphology family',
        resolveHabitShape({ broad: 'liquid', sub: 'liquid' }).family === null &&
            resolveHabitShape({ broad: 'uncertain', sub: 'sublimating / no growth' }).form ===
                null,
    );
    check(
        'habit sub-labels are translated',
        habitSubLabel('single bullet') === '单子弹晶' &&
            habitSubLabel('bullet rosette') === '子弹晶簇' &&
            habitSubLabel('hollow column') === '空心柱' &&
            habitSubLabel('??') === '??',
    );
    if (rows.length > 0) {
        check('cloud type is classified', rows[0].genus.length > 0, rows[0].genus);
        check(
            'unstable Sc is internally promoted to Cu',
            rows[0].unstableFraction !== null &&
                rows[0].unstableFraction > 0.6 &&
                rows[0].genus === 'Cu',
            `${rows[0].genus} / ${rows[0].unstableFraction?.toFixed(2)}`,
        );
        check('cloud uncertain fraction is valid', rows[0].unstableFraction !== null);
        check('cloud layer has ice habit segments', rows[0].habits.length > 0, `${rows[0].habits.length}`);
        check(
            'ice habit segments are not uncertain under assumed saturation',
            rows[0].habits.every(habit => habit.broad !== 'uncertain'),
        );
        check(
            'all detected habit types are aggregated',
            rows[0].habitTypes.length >=
                new Set(rows[0].habits.flatMap(habit => habit.detected)).size,
            `${rows[0].habitTypes.length}`,
        );
    }
    check(
        'habit package exposes two deterministic growth schemes',
        HABIT_SCHEMES.length === 2 &&
            HABIT_SCHEMES.every(scheme => scheme.id.length > 0 && scheme.label.length > 0),
        HABIT_SCHEMES.map(scheme => scheme.id).join(','),
    );
    check(
        'observational priors are separate from deterministic schemes',
        HABIT_PRIORS.length === 5 &&
            HABIT_PRIORS.every(
                prior =>
                    prior.source.length > 0 &&
                    prior.sourceKind.length > 0 &&
                    prior.fidelity.length > 0,
            ),
    );
    check(
        'Um 2015 was removed from the deterministic scheme union',
        !HABIT_SCHEMES.some(scheme => scheme.id === 'um-2015-non-anvil') &&
            HABIT_PRIORS.some(prior => prior.id === 'murray-2015-trigonal'),
    );
    check(
        'ice habit groups carry canonical family and form data',
        habitSet(-30, 0).groups.every(
            group =>
                group.broad === 'uncertain' ||
                (group.family !== null && group.forms.length > 0),
        ) &&
            formToKikuchi('needle') === 'C1' &&
            formToKikuchi('bullet_rosette') === 'C4d',
    );
    check(
        'liquid groups are not assigned an ice family',
        habitSet(1, 0).groups.every(group => group.family === null),
    );
    check(
        'habit schemes expose source provenance',
        HABIT_SCHEMES.every(
            scheme =>
                scheme.source.length > 0 &&
                scheme.sourceKind.length > 0 &&
                scheme.fidelity.length > 0 &&
                scheme.note.length > 0,
        ),
    );
    check(
        'observational priors produce candidate forms without changing groups',
        assessHabits({ tempC: -50, si: 0 }).priors.some(prior => prior.form === 'quasi_spheroid') &&
            assessHabits({ tempC: -50, si: 0 }).priors.every(prior => prior.weight > 0),
    );
    check(
        'Woods 2018 is marked as a derived field prior',
        HABIT_PRIORS.find(prior => prior.id === 'ttl-cirrus-woods-2018')?.fidelity ===
            'derived',
    );
    check(
        'contextual habit assessment matches the scalar API',
        JSON.stringify(
            assessHabits({
                tempC: -30,
                si: 0,
                lat: 45.2,
                lon: 6.8,
                pressureHpa: 500,
                stabilityKPerKm: 2,
            }).groups,
        ) === JSON.stringify(habitSet(-30, 0).groups),
    );
    check('liquid major habit above freezing', majorIceHabit(10) === 'liquid');
    check('column major habit in the coldest regime', majorIceHabit(-70) === 'column');
    check('major habit is never uncertain at ice saturation', majorIceHabit(-60) !== 'uncertain');

    console.log('UI localisation');
check('non-browser language defaults to Chinese', currentLanguage() === 'zh');
setLanguage('en');
check(
    'runtime language switch updates translations and locale',
    currentLanguage() === 'en' && currentLocale() === 'en-US' && t('数据') === 'Data',
);
setLanguage('zh');
check('English dictionary translates labels', translate('模式', 'en') === 'Model');
check(
    'English placeholders are interpolated',
    translate('自定义气块 @ {p} hPa · {t}°C', 'en', { p: '700', t: '-10' }) ===
        'Custom parcel @ 700 hPa · -10°C',
);

console.log('Cloud genus instability overrides');
    check('St with 31% unstable becomes Sc', applyCloudGenusOverrides('St', 0.31) === 'Sc');
    check('St with 61% unstable becomes Cu', applyCloudGenusOverrides('St', 0.61) === 'Cu');
    check('St at 30% is not reclassified', applyCloudGenusOverrides('St', 0.3) === 'St');
    check('Sc with 61% unstable becomes Cu', applyCloudGenusOverrides('Sc', 0.61) === 'Cu');
    check('Sc with 50% unstable stays Sc', applyCloudGenusOverrides('Sc', 0.5) === 'Sc');
    check('mixed-phase range starts below freezing', isMixedPhaseTemperature(-1));
    check('mixed-phase range ends above -38 C', isMixedPhaseTemperature(-37.9));
    check('cold ice is not mixed phase', !isMixedPhaseTemperature(-40));
    const coldPoint: CrossPoint = {
        ...firePoint,
        levels: [
            { p: 900, z: 1000, t: -10, td: -15, rh: 70, cloud: 70, wind: 10, windDir: 270 },
            { p: 800, z: 2000, t: -15, td: -20, rh: 70, cloud: 70, wind: 15, windDir: 280 },
            { p: 700, z: 3000, t: -20, td: -25, rh: 70, cloud: 70, wind: 20, windDir: 290 },
        ],
    };
    const coldSection = buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50, lon: 10 },
        [coldPoint],
        0,
    );
    const coldRows = cloudTableAtOrigin(coldSection);
    check(
        'mixed-phase habit flag is present in a cold layer',
        coldRows.some(row => row.habitTypes.some(habit => habit.mixedPhase)),
    );
    check(
        'cold cloud layers carry habit sub-details',
        coldRows.some(row => row.habitTypes.some(habit => habit.subs.length > 0)),
        JSON.stringify(coldRows.map(row => row.habitTypes.map(habit => habit.subs))),
    );
    check(
        'multiple habit detections are retained',
        iceHabitsAt(-30).length > 1,
        iceHabitsAt(-30).join(', '),
    );
    const clearPoint: CrossPoint = {
        ...firePoint,
        levels: firePoint.levels.map(level => ({ ...level, cloud: 0 })),
    };
    const clearSection = buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50, lon: 10 },
        [clearPoint],
        0,
    );
    const fire = computeFireCloud(fireSection, rows, 0);
    const clearFire = computeFireCloud(clearSection, rows, 0);
    const manualFire = computeFireCloudAtBase(clearSection, 1500, 0);
    const manualSeries = buildGlowSeriesForBase({
        section: clearSection,
        baseZ: 1500,
        aerosol: DEFAULT_AEROSOL,
    });
    const noAerosol = computeFireCloud(clearSection, rows, 0, {
        aod550: 0,
        scaleHeightM: 2000,
    });
    const hazy = computeFireCloud(clearSection, rows, 0, {
        aod550: 0.5,
        scaleHeightM: 2000,
    });
    check('one glow per cloud layer', fire.glows.length === rows.length);
    check(
        'rays leaving the model top receive the external optical-depth correction',
        manualSeries.some(ray => ray.tauExternal === EXTERNAL_TAU_550) &&
            manualSeries.every(ray => ray.blocked || ray.tauExternal >= 0),
        `${manualSeries.filter(ray => ray.tauExternal > 0).length} corrected`,
    );
    check(
        'cloud-free manual rays use the same 50-ray sweep',
        manualSeries.length === 50 && manualSeries.every(ray => ray.time === null),
        `${manualSeries.length}`,
    );
    check(
        'cloud-free manual rays sweep from 0 degrees downward',
        Math.abs(manualSeries[0].elevation) < 1e-9 &&
            manualSeries[manualSeries.length - 1].elevation < 0,
        `${manualSeries[0]?.elevation.toFixed(2)} → ${manualSeries[
            manualSeries.length - 1
        ]?.elevation.toFixed(2)}`,
    );
    const spectralSeries = buildSpectralSeries(manualSeries);
    check(
        'spectral series has five representative bands',
        spectralSeries.length === 5 &&
            spectralSeries.every(item => item.absolute.length === manualSeries.length),
    );
    check(
        'spectral ratio stays within incident bounds',
        spectralSeries.every(item =>
            item.ratio.every(value => value >= 0 && value <= 1),
        ),
    );
    check(
        'cloud-free section can trace rays from an arbitrary base',
        manualFire.glows.length === 1 &&
            manualFire.glows[0].baseZ === 1500 &&
            manualFire.glows[0].rays.length === 5 &&
            manualFire.glows[0].rowIndex === -1,
        `${manualFire.glows.length} glows`,
    );
    if (fire.glows.length > 0) {
        check('five elevation rays per base', fire.glows[0].rays.length === 5);
        check('primary glow has css color', fire.glows[0].primary.css.startsWith('rgb'));
        check(
            'cloudy ray accumulates cloud optical depth',
            fire.glows[0].primary.tauCloud > 0,
            `${fire.glows[0].primary.tauCloud.toFixed(2)}`,
        );
        check(
            'clear-sky primary glow is not black',
            clearFire.glows[0].primary.rgb.r +
                clearFire.glows[0].primary.rgb.g +
                clearFire.glows[0].primary.rgb.b >
                0,
            clearFire.glows[0].primary.css,
        );
        check('AOD 0 gives no aerosol optical depth', noAerosol.glows[0].primary.tauAerosol === 0);
        check(
            'AOD 0.5 gives positive aerosol optical depth',
            hazy.glows[0].primary.tauAerosol > 0,
            `${hazy.glows[0].primary.tauAerosol.toFixed(3)}`,
        );
        check(
            'aerosol darkens the clear-sky glow',
            hazy.glows[0].primary.rgb.r +
                hazy.glows[0].primary.rgb.g +
                hazy.glows[0].primary.rgb.b <
                noAerosol.glows[0].primary.rgb.r +
                    noAerosol.glows[0].primary.rgb.g +
                    noAerosol.glows[0].primary.rgb.b,
        );
    }
    const rayBase = 10000;
    const rayRadius = effectiveEarthRadiusM(rayBase);
    near(
        'ray height at 100 km is +x^2/2R_eff',
        rayHeightM(rayBase, 0, 100),
        rayBase + 100000 ** 2 / (2 * rayRadius),
        1,
        'm',
    );
    check(
        'ray parabola opens upward',
        rayHeightM(rayBase, 0, 200) > rayHeightM(rayBase, 0, 100),
    );
    const maxElevation = maxVertexElevationDeg(rayBase);
    const maxVertex = rayVertexKm(maxElevation, rayBase);
    near(
        'highest vertex x is sqrt(2Rh)',
        maxVertex,
        horizonDistanceKm(rayBase),
        0.5,
        'km',
    );
    near(
        'highest vertex is at ground',
        rayHeightM(rayBase, maxElevation, maxVertex),
        0,
        1,
        'm',
    );
    check(
        'low cloud bases have a larger effective Earth radius',
        effectiveEarthRadiusM(0) > effectiveEarthRadiusM(10000) &&
            effectiveEarthRadiusM(10000) > 6_371_000,
    );
    near('refraction fit at 4 km cloud base', effectiveEarthRadiusM(4000) / 1000, 7325.4, 1, 'km');
    check('cloud extinction applies at 5 degrees local elevation', cloudExtinctionApplies(5));
    const overlapDefaults = resolveCloudOverlapPoints(DEFAULT_CLOUD_OVERLAP_POINTS);
    check(
        'cloud overlap defaults match the temperature profile',
        overlapDefaults.length === 5 &&
            overlapDefaults[0].tempC === -80 &&
            overlapDefaults[0].lhKm === 80 &&
            overlapDefaults[1].tempC === -59 &&
            overlapDefaults[1].lhKm === 40 &&
            overlapDefaults[2].lhKm === 20 &&
            overlapDefaults[3].lhKm === 20 &&
            overlapDefaults[4].lhKm === 10 &&
            overlapDefaults.every(point => point.lvKm === 2),
        JSON.stringify(overlapDefaults),
    );
    const overlapEdited = resolveCloudOverlapPoints([
        { tempC: 0, lhKm: 30, lvKm: 3 },
        { tempC: -40, lhKm: 10, lvKm: 1 },
        { tempC: -40, lhKm: 12, lvKm: 1.5 },
        { tempC: CLOUD_PHASE_LIMITS.tempC.min - 50, lhKm: 0, lvKm: 0 },
    ]);
    check(
        'overlap points are sorted, clamped and de-duplicated',
        overlapEdited.length === 3 &&
            overlapEdited[0].tempC === CLOUD_PHASE_LIMITS.tempC.min &&
            overlapEdited[0].lhKm === CLOUD_OVERLAP_LIMITS.lh.min &&
            overlapEdited[0].lvKm === CLOUD_OVERLAP_LIMITS.lv.min &&
            overlapEdited[1].tempC === -40 &&
            overlapEdited[1].lhKm === 12 &&
            overlapEdited[1].lvKm === 1.5 &&
            overlapEdited[2].tempC === 0,
        JSON.stringify(overlapEdited),
    );
    const overlapProfile = resolveCloudOverlapPoints([
        { tempC: -40, lhKm: 10, lvKm: 1 },
        { tempC: 0, lhKm: 30, lvKm: 3 },
    ]);
    near('overlap Lh interpolates in temperature', cloudOverlapAt(overlapProfile, -20).lhKm, 20, 1e-12);
    near('overlap Lv interpolates in temperature', cloudOverlapAt(overlapProfile, -20).lvKm, 2, 1e-12);
    near('overlap Lh clamps below the first point', cloudOverlapAt(overlapProfile, -60).lhKm, 10, 1e-12);
    near('overlap Lv clamps above the last point', cloudOverlapAt(overlapProfile, 20).lvKm, 3, 1e-12);

    const maxOverlap = cloudClearTransition(0.3, 0.6, 0, 0, {
        lhKm: 20,
        lvKm: 2,
    });
    near('max overlap alpha is 1', maxOverlap.alpha, 1, 1e-12);
    near('max overlap joint probability is min(c)', maxOverlap.p11, 0.3, 1e-12);
    near(
        'max overlap clear-to-cloud transition',
        maxOverlap.a,
        (0.6 - 0.3) / (1 - 0.3),
        1e-12,
    );
    near('max overlap cloud-to-clear transition', maxOverlap.b, 0, 1e-12);

    const randomOverlap = cloudClearTransition(0.3, 0.6, 1e6, 0, {
        lhKm: 20,
        lvKm: 2,
    });
    check(
        'random overlap alpha decays to zero',
        randomOverlap.alpha < 1e-12,
        `${randomOverlap.alpha}`,
    );
    near('random overlap joint probability is product(c)', randomOverlap.p11, 0.18, 1e-12);
    near('random overlap transition equals next fraction', randomOverlap.a, 0.6, 1e-12);
    near(
        'random overlap cloud-to-clear transition',
        randomOverlap.b,
        (0.3 - 0.18) / 0.3,
        1e-12,
    );

    const horizontal = cloudClearTransition(0.5, 0.5, 10, 0, {
        lhKm: 10,
        lvKm: 2,
    });
    const vertical = cloudClearTransition(0.5, 0.5, 0, 10_000, {
        lhKm: 10,
        lvKm: 2,
    });
    near('horizontal overlap uses Lh', horizontal.alpha, Math.exp(-1), 1e-12);
    near('vertical overlap uses Lv', vertical.alpha, Math.exp(-5), 1e-12);

    const phase = resolveCloudPhasePoints(DEFAULT_CLOUD_PHASE_POINTS);
    near('liquid phase at 0 C', cloudExtinctionPerKm(phase, 0), 15, 1e-12);
    near('ice phase at -38 C', cloudExtinctionPerKm(phase, -38), 1, 1e-12);
    near(
        'mixed phase is halfway at -19 C',
        cloudExtinctionPerKm(phase, -19),
        8,
        1e-12,
    );
    near('cold tail is 0.2 at -55 C', cloudExtinctionPerKm(phase, -55), 0.2, 1e-12);
    near('cold tail is 0.1 at -60 C', cloudExtinctionPerKm(phase, -60), 0.1, 1e-12);
    near('cold tail approaches 0.01 at -80 C', cloudExtinctionPerKm(phase, -80), 0.01, 1e-12);
    near(
        'phase points interpolate linearly',
        cloudExtinctionPerKm(phase, -70),
        0.055,
        1e-12,
    );
    check(
        'missing temperature uses the neutral -19 C point',
        cloudExtinctionPerKm(phase, null) === cloudExtinctionPerKm(phase, -19),
    );
    check(
        'liquid clouds are more opaque than ice clouds',
        cloudExtinctionPerKm(phase, 0) === CLOUD_LIQUID_EXTINCTION_PER_KM &&
            cloudExtinctionPerKm(phase, -80) < CLOUD_ICE_EXTINCTION_PER_KM,
        `${cloudExtinctionPerKm(phase, 0)} / ${cloudExtinctionPerKm(phase, -80)}`,
    );
    check(
        'cold cloud segments transmit more than warm ones',
        cloudPhaseTransmission(phase, -60, 1) > cloudPhaseTransmission(phase, 0, 1),
    );
    check(
        '100% deep cirrus remains quite transparent',
        cloudPhaseTransmission(phase, -60, 1) > 0.9,
        `${cloudPhaseTransmission(phase, -60, 1)}`,
    );
    const editedPhase = resolveCloudPhasePoints([
        { tempC: 0, extinctionPerKm: 20 },
        { tempC: -60, extinctionPerKm: 5 },
        { tempC: -60, extinctionPerKm: 7 },
        { tempC: CLOUD_PHASE_LIMITS.tempC.max + 10, extinctionPerKm: -2 },
    ]);
    check(
        'phase points are sorted, clamped and de-duplicated',
        editedPhase.length === 3 &&
            editedPhase[0].tempC === -60 &&
            editedPhase[0].extinctionPerKm === 7 &&
            editedPhase[1].tempC === 0 &&
            editedPhase[1].extinctionPerKm === 20 &&
            editedPhase[2].tempC === CLOUD_PHASE_LIMITS.tempC.max &&
            editedPhase[2].extinctionPerKm === 0,
        JSON.stringify(editedPhase),
    );

    const largeOverlapPoints = resolveCloudOverlapPoints([
        { tempC: -100, lhKm: 200, lvKm: 20 },
        { tempC: 20, lhKm: 200, lvKm: 20 },
    ]);
    const largeOverlap = computeFireCloud(
        fireSection,
        rows,
        0,
        DEFAULT_AEROSOL,
        largeOverlapPoints,
    );
    check(
        'overlap and phase options change the ray optical depth',
        largeOverlap.glows[0].primary.tauCloud !== fire.glows[0].primary.tauCloud,
        `${largeOverlap.glows[0].primary.tauCloud.toFixed(2)} vs ${fire.glows[0].primary.tauCloud.toFixed(2)}`,
    );
    near(
        'local viewing angle uses 0 km ASL ground height',
        localViewingAngleDeg(3000, 2000, 100),
        0.573,
        1e-3,
        '°',
    );
    check(
        'cloud extinction is skipped above 5 degrees local elevation',
        !cloudExtinctionApplies(5.1),
    );
    near(
        'zero-angle guide rises with Earth curvature',
        viewHeightM(0, 0, 100),
        784.9,
        1,
        'm',
    );
    near(
        'guide starts from ASL ground height',
        viewHeightM(2000, 0, 100),
        viewHeightM(0, 0, 100) + 2000,
        1,
        'm',
    );
    check(
        'positive viewing angle is above the curvature-only guide',
        viewHeightM(0, 5, 100) > viewHeightM(0, 0, 100),
    );
    const noon = solarElevation(0, 0, new Date(Date.UTC(2024, 2, 20, 12, 0)));
    check('equinox noon sun is high', noon > 80, `${noon.toFixed(1)}°`);
    const equinoxNoonAz = solarAzimuth(50, 0, new Date(Date.UTC(2024, 2, 20, 12, 0)));
    check(
        'equinox noon azimuth is south',
        equinoxNoonAz > 170 && equinoxNoonAz < 190,
        `${equinoxNoonAz.toFixed(1)}°`,
    );
    const equinoxMorningAz = solarAzimuth(50, 0, new Date(Date.UTC(2024, 2, 20, 6, 0)));
    check(
        'equinox morning azimuth is near east',
        equinoxMorningAz > 70 && equinoxMorningAz < 110,
        `${equinoxMorningAz.toFixed(1)}°`,
    );
    check('sunset ray vertex starts at x=0', Math.abs(rayVertexKm(0, 1000)) < 1e-9);
    const testBase = 1000;
    check(
        'below-horizon ray vertex reaches the fitted horizon',
        rayVertexKm(-2.3, testBase) > 250 && rayVertexKm(-2.3, testBase) < 350,
        `${rayVertexKm(-2.3, testBase).toFixed(0)} km`,
    );
    const h = rows[0]?.baseZ ?? 1000;
    near(
        'horizon distance uses the fitted effective radius',
        horizonDistanceKm(h),
        Math.sqrt((2 * effectiveEarthRadiusM(h) * h) / 1e6),
        1e-9,
        'km',
    );
    const eMax = maxVertexElevationDeg(h);
    check('max vertex elevation is small and negative', eMax < 0 && eMax > -10, `${eMax.toFixed(2)}°`);
    const sunset = computeSunEvents(50, 0, new Date(2024, 5, 21)).sunset;
    const seriesTimes = sunset
        ? [sunset.time.getTime() - 10 * 60_000, sunset.time.getTime() - 5 * 60_000]
        : [];
    const series = computeGlowSeries(clearSection, h, seriesTimes);
    check('glow series has sunset samples', series.length >= 1, `${series.length}`);
    const afterSunsetTimes = sunset
        ? [sunset.time.getTime() + 5 * 60_000, sunset.time.getTime() + 10 * 60_000]
        : [];
    const belowHorizon = computeGlowSeries(clearSection, h, afterSunsetTimes);
    check(
        'fire-cloud glow uses below-horizon sun',
        belowHorizon.length > 0 && belowHorizon.every(ray => ray.elevation < 0),
        belowHorizon.map(ray => ray.elevation.toFixed(1)).join(', '),
    );
    check(
        'blocked rays stop at the terrain edge',
        belowHorizon.every(ray => ray.points.every(point => point.z >= -1e-6)),
    );
    check(
        'glow series colors are not black',
        series.every(ray => ray.css !== 'rgb(0,0,0)'),
    );
    check(
        'glow series uses adaptive brightness',
        series.length > 1 &&
            new Set(series.map(ray => ray.css)).size > 1,
    );
    check(
        'glow ray carries a 301-band spectrum',
        series.length > 0 && series[0].spectrum.length === WAVELENGTHS.length,
    );
    check(
        'spectrum area path closes under the curve',
        (() => {
            const area = spectrumAreaPath([1, 0.5, 0], 280, 64);
            return (
                area.startsWith('M0,64 L0.0,0.0 L140.0,32.0') &&
                area.endsWith('L280,64 Z')
            );
        })(),
    );
    check(
        'all series rays start at the selected cloud base',
        series.every(
            ray =>
                ray.points.length > 0 &&
                Math.abs(ray.points[0].x) < 1e-9 &&
                Math.abs(ray.points[0].z - h) < 1e-6,
        ),
    );
    const palette = buildFirePalette(SOLAR_SPECTRUM);
    check('fire palette has 200 cells', palette.cells.length === 200, `${palette.cells.length}`);
    check(
        'palette has valid hex colors',
        palette.cells.every(cell => /^#[0-9A-F]{6}$/.test(cell.hex)),
    );
    check(
        'palette cells carry spectra for inspection',
        palette.cells.every(cell => cell.spectrum.length === WAVELENGTHS.length),
    );
    check(
        'palette sun and sky fractions are oriented correctly',
        palette.cells[0].skyMix === 0 && palette.cells[19].skyMix === 1,
        `${palette.cells[0].skyMix} / ${palette.cells[19].skyMix}`,
    );
    check(
        'palette mix is a sky-leaning sigmoid',
        palette.cells[5].skyMix > 5 / 19 &&
            palette.cells[10].skyMix > 0.6 &&
            palette.cells[15].skyMix > 15 / 19 &&
            palette.cells[19].skyMix === 1,
        `${palette.cells[5].skyMix.toFixed(3)} / ${palette.cells[10].skyMix.toFixed(3)} / ${palette.cells[15].skyMix.toFixed(3)}`,
    );
    const redSun = WAVELENGTHS.map((_, i) => (i < 8 ? 1 : 0));
    const blueSun = WAVELENGTHS.map((_, i) => (i > 22 ? 1 : 0));
    const redPalette = buildFirePalette(redSun, -0.3, { aod550: 0.1, scaleHeightM: 2000 });
    const bluePalette = buildFirePalette(blueSun, -0.3, { aod550: 0.1, scaleHeightM: 2000 });
    check(
        'palette left corner uses the supplied spectrum',
        redPalette.cells[0].hex !== bluePalette.cells[0].hex,
        `${redPalette.cells[0].hex} / ${bluePalette.cells[0].hex}`,
    );
    check(
        'palette sun and sky corners differ',
        palette.cells[0].hex !== palette.cells[19].hex,
        `${palette.cells[0].hex} vs ${palette.cells[19].hex}`,
    );
    const lowSunForBottom = buildFirePalette(
        transmittedSolarSpectrum(-0.3, { aod550: 0.1, scaleHeightM: 2000 }),
        -0.3,
        { aod550: 0.1, scaleHeightM: 2000 },
    );
    const luma = (rgb: { r: number; g: number; b: number }) =>
        0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    check(
        'palette bottom row is dimmer at sunset',
        luma(
            lowSunForBottom.cells[
                (lowSunForBottom.rows - 1) * lowSunForBottom.columns
            ].rgb,
        ) < luma(lowSunForBottom.cells[0].rgb),
        `${luma(lowSunForBottom.cells[0].rgb).toFixed(1)} → ${luma(
            lowSunForBottom.cells[
                (lowSunForBottom.rows - 1) * lowSunForBottom.columns
            ].rgb,
        ).toFixed(1)}`,
    );
    const skyAerosol = { aod550: 0.1, scaleHeightM: 2000 };
    const lowSkyModel = buildSkySpectrum(5, skyAerosol);
    const highSkyModel = buildSkySpectrum(60, skyAerosol);
    const skyEnergy = (model: typeof lowSkyModel) =>
        model.spectrum.reduce((sum, value) => sum + value, 0);
    check(
        'sky model has 301 wavelengths',
        lowSkyModel.spectrum.length === WAVELENGTHS.length,
        `${lowSkyModel.spectrum.length}`,
    );
    check(
        'sky radiance falls with lower sun',
        skyEnergy(lowSkyModel) < skyEnergy(highSkyModel),
        `${skyEnergy(lowSkyModel).toFixed(4)} vs ${skyEnergy(highSkyModel).toFixed(4)}`,
    );
    check(
        'sub-horizon sky is darker than the horizon',
        skyEnergy(buildSkySpectrum(-3, skyAerosol)) <
            skyEnergy(buildSkySpectrum(1, skyAerosol)),
    );
    const sunLinear = spectrumToLinearRgb(SOLAR_SPECTRUM);
    const sunY = luminanceOfLinear(sunLinear);
    const adaptiveFull = adaptiveToneMap(sunLinear, sunY);
    const adaptiveQuarter = adaptiveToneMap(
        { r: sunLinear.r * 0.25, g: sunLinear.g * 0.25, b: sunLinear.b * 0.25 },
        sunY,
    );
    check(
        'adaptive exposure preserves a dim spectrum',
        adaptiveQuarter.r + adaptiveQuarter.g + adaptiveQuarter.b > 0,
    );
    check(
        'adaptive exposure is not fixed brightness',
        adaptiveQuarter.r + adaptiveQuarter.g + adaptiveQuarter.b <
            adaptiveFull.r + adaptiveFull.g + adaptiveFull.b,
    );
    check(
        'multiple-scattering boost is active',
        highSkyModel.multipleFactor > 1,
        `${highSkyModel.multipleFactor.toFixed(3)}`,
    );
    const lowSky = buildFirePalette(SOLAR_SPECTRUM, 5, skyAerosol);
    const highSky = buildFirePalette(SOLAR_SPECTRUM, 60, skyAerosol);
    check(
        'palette sky share is bounded',
        lowSky.skyLevel >= 0 &&
            lowSky.skyLevel <= 1 &&
            highSky.skyLevel >= 0 &&
            highSky.skyLevel <= 1,
        `${(lowSky.skyLevel * 100).toFixed(1)}% / ${(highSky.skyLevel * 100).toFixed(1)}%`,
    );
    const skySum = (paletteLike: typeof lowSky) => {
        const rgb = paletteLike.cells[19].rgb;
        return rgb.r + rgb.g + rgb.b;
    };
    const lowSunPalette = buildFirePalette(
        transmittedSolarSpectrum(-0.3, skyAerosol),
        -0.3,
        skyAerosol,
    );
    const blockPalette = buildFirePalette(
        series[0].spectrum,
        series[0].elevation,
        skyAerosol,
    );
    check(
        'GLOW block color matches palette sun corner',
        blockPalette.cells[0].css === series[0].css,
        `${blockPalette.cells[0].css} vs ${series[0].css}`,
    );
    const tuneBase = buildFirePalette(transmittedSolarSpectrum(-3, skyAerosol), -3, skyAerosol);
    const tuneLowExposure = buildFirePalette(transmittedSolarSpectrum(-3, skyAerosol), -3, skyAerosol, {
        exposureGain: 0.02,
        skyGain: 0.12,
        hazeDesaturation: 0.78,
        hazeDim: 0.55,
        cityWeight: 0.004,
        saturation: 1,
    });
    check(
        'lower render exposure is darker',
        tuneLowExposure.cells[0].rgb.r +
            tuneLowExposure.cells[0].rgb.g +
            tuneLowExposure.cells[0].rgb.b <
            tuneBase.cells[0].rgb.r + tuneBase.cells[0].rgb.g + tuneBase.cells[0].rgb.b,
    );
    const tuneLowSky = buildFirePalette(transmittedSolarSpectrum(-3, skyAerosol), -3, skyAerosol, {
        exposureGain: 0.1,
        skyGain: 0,
        hazeDesaturation: 0.78,
        hazeDim: 0.55,
        cityWeight: 0.004,
        saturation: 1,
    });
    check(
        'lower sky gain darkens the sky corner',
        tuneLowSky.cells[19].rgb.r +
            tuneLowSky.cells[19].rgb.g +
            tuneLowSky.cells[19].rgb.b <
            tuneBase.cells[19].rgb.r + tuneBase.cells[19].rgb.g + tuneBase.cells[19].rgb.b,
    );
    const lowSunRgb = lowSunPalette.cells[0].rgb;
    const lowSkyRgb = lowSunPalette.cells[19].rgb;
    check(
        'low-sun palette sun is orange',
        lowSunRgb.r > lowSunRgb.g && lowSunRgb.g > lowSunRgb.b,
        lowSunPalette.cells[0].hex,
    );
    check(
        'low-sun palette sky is blue',
        lowSkyRgb.b > lowSkyRgb.r,
        lowSunPalette.cells[19].hex,
    );
    const highRgb = highSky.cells[19].rgb;
    check('high-sun sky corner is blue', highRgb.b > highRgb.r, highSky.cells[19].hex);
    check(
        'palette sun corner is warm at low sun',
        lowSunPalette.cells[0].rgb.r > lowSunPalette.cells[0].rgb.b,
        lowSunPalette.cells[0].hex,
    );
    check(
        '50/50 spectral mix is not pure white at sunset',
        lowSunForBottom.cells[10].hex !== '#FFFFFF' &&
            lowSunForBottom.cells[10].hex !== lowSunForBottom.cells[0].hex &&
            lowSunForBottom.cells[10].hex !== lowSunForBottom.cells[19].hex,
        lowSunForBottom.cells[10].hex,
    );
    check(
        'low-sun palette sky corner is darker',
        skySum(lowSky) < skySum(highSky),
        `${skySum(lowSky)} vs ${skySum(highSky)}`,
    );
    const night = spectrumToRgb(new Array(WAVELENGTHS.length).fill(0));
    check('no-light sun spectrum is black', night.r + night.g + night.b === 0, rgbToHex(night));
    const cityPalette = buildFirePalette(new Array(WAVELENGTHS.length).fill(0), 5, skyAerosol);
    check(
        'palette left is black when the supplied spectrum is black',
        cityPalette.cells[0].hex === '#000000',
        cityPalette.cells[0].hex,
    );
    const blackSunEarly = buildFirePalette(new Array(WAVELENGTHS.length).fill(0), -0.1, skyAerosol);
    const blackSunLate = buildFirePalette(new Array(WAVELENGTHS.length).fill(0), -0.65, skyAerosol);
    check(
        'sky corner does not self-normalize to a constant',
        blackSunEarly.cells[19].hex !== blackSunLate.cells[19].hex,
        `${blackSunEarly.cells[19].hex} vs ${blackSunLate.cells[19].hex}`,
    );
    check(
        'palette haze row still has its own city-light floor',
        cityPalette.cells[
            (cityPalette.rows - 1) * cityPalette.columns
        ].hex !== '#000000',
        cityPalette.cells[(cityPalette.rows - 1) * cityPalette.columns].hex,
    );
}

console.log('Open-Meteo AOD550');
{
    const target = Date.UTC(2026, 11, 5, 18, 10);
    const url = buildAerosolAodUrl(53.15, 8.6181, target);
    check(
        'AOD request uses hourly 550 nm data',
        url.includes('hourly=aerosol_optical_depth') && url.includes('start_date=2026-12-05'),
    );
    const payload = {
        hourly: {
            time: ['2026-12-05T17:00', '2026-12-05T18:00', '2026-12-05T19:00'],
            aerosol_optical_depth: [0.08, 0.12, 0.2],
        },
    };
    check('AOD parser chooses the nearest hour', parseAerosolAod(payload, target) === 0.12);
    check('AOD parser rejects missing data', parseAerosolAod({}, target) === null);
}

console.log('Cloud stability margin');
{
    const lvl = (z: number, p: number, t: number) => ({
        z,
        p,
        t,
        td: t - 5,
        rh: 60,
        cloud: 40,
        wind: 10,
        windDir: 270,
    });
    const stableLevels = [lvl(0, 1000, 20), lvl(1000, 900, 17), lvl(2000, 800, 9)];
    const stable = stabilityMarginKPerKm(stableLevels, 500);
    const unstable = stabilityMarginKPerKm(stableLevels, 1500);
    check('stable lapse has positive margin', stable !== null && stable > 0, String(stable));
    check('steep lapse has negative margin', unstable !== null && unstable < 0, String(unstable));
    check(
        'stable cell overlay is transparent',
        stabilityOverlayColor(1.5) === 'rgba(255,140,40,0.000)',
        stabilityOverlayColor(1.5),
    );
    check(
        'neutral cell overlay is orange',
        stabilityOverlayColor(0) === 'rgba(255,140,40,0.550)',
        stabilityOverlayColor(0),
    );
    check(
        'overlay alpha is scaled by cloud cover',
        stabilityOverlayColor(0, 50) === 'rgba(255,140,40,0.275)',
        stabilityOverlayColor(0, 50),
    );
    check(
        'zero cloud has no stability overlay',
        stabilityOverlayColor(0, 0) === 'rgba(255,140,40,0.000)',
        stabilityOverlayColor(0, 0),
    );

    const stableProfile = [
        lvl(0, 1000, 20),
        lvl(1000, 900, 18),
        lvl(2000, 800, 16),
        lvl(3000, 700, 14),
    ];
    const unstableProfile = [
        lvl(0, 1000, 20),
        lvl(1000, 900, 8),
        lvl(2000, 800, -4),
        lvl(3000, 700, -16),
    ];
    const stableScale = aerosolScaleHeightFromSounding(stableProfile, 0);
    const unstableScale = aerosolScaleHeightFromSounding(unstableProfile, 0);
    const dryStable = dryStabilityMarginKPerKm(stableProfile, 500);
    const dryUnstable = dryStabilityMarginKPerKm(unstableProfile, 1500);
    check('dry stable margin is positive', dryStable !== null && dryStable > 0, String(dryStable));
    check('dry unstable margin is negative', dryUnstable !== null && dryUnstable < 0, String(dryUnstable));
    check(
        'stable 0–3 km profile gives a shallow aerosol scale height',
        stableScale !== null &&
            stableScale.scaleHeightKm >= 1 &&
            stableScale.scaleHeightKm <= 2,
        JSON.stringify(stableScale),
    );
    check(
        'unstable 0–3 km profile gives a deep aerosol scale height',
        unstableScale !== null &&
            unstableScale.scaleHeightKm >= 2 &&
            unstableScale.scaleHeightKm <= 3,
        JSON.stringify(unstableScale),
    );
    check(
        'unstable aerosol scale height exceeds stable',
        stableScale !== null &&
            unstableScale !== null &&
            unstableScale.scaleHeightKm > stableScale.scaleHeightKm,
        `${stableScale?.scaleHeightKm} vs ${unstableScale?.scaleHeightKm}`,
    );
    check(
        'aerosol scale height falls back without a deep sounding',
        aerosolScaleHeightFromSounding([], 0) === null,
    );
}

console.log('Sun events');
{
    const equinox = computeSunEvents(0, 0, new Date(2024, 2, 20));
    check('equinox sunrise exists', !!equinox.sunrise);
    check('equinox sunset exists', !!equinox.sunset);
    if (equinox.sunrise) {
        near('equinox sunrise hour UTC', equinox.sunrise.time.getUTCHours(), 6, 1);
        near('equinox sunrise azimuth', equinox.sunrise.azimuth, 90, 5, '°');
    }
    if (equinox.sunset) {
        near('equinox sunset hour UTC', equinox.sunset.time.getUTCHours(), 18, 1);
        near('equinox sunset azimuth', equinox.sunset.azimuth, 270, 5, '°');
    }

    const northSummer = computeSunEvents(50, 0, new Date(2024, 5, 21));
    check('midlatitude summer has events', !!northSummer.sunrise && !!northSummer.sunset);
    if (northSummer.sunrise && northSummer.sunset) {
        check(
            'summer sunrise is northeast',
            northSummer.sunrise.azimuth > 20 && northSummer.sunrise.azimuth < 90,
            `${northSummer.sunrise.azimuth.toFixed(0)}°`,
        );
        check(
            'summer sunset is northwest',
            northSummer.sunset.azimuth > 270 && northSummer.sunset.azimuth < 340,
            `${northSummer.sunset.azimuth.toFixed(0)}°`,
        );
    }

    check(
        '16:31 rounds to 17:00',
        (() => {
            const d = roundToLocalHour(new Date(2024, 0, 1, 16, 31));
            return d.getHours() === 17 && d.getMinutes() === 0;
        })(),
    );
    check(
        '16:29 rounds to 16:00',
        (() => {
            const d = roundToLocalHour(new Date(2024, 0, 1, 16, 29));
            return d.getHours() === 16 && d.getMinutes() === 0;
        })(),
    );
    check(
        '16:30 rounds up',
        roundToLocalHour(new Date(2024, 0, 1, 16, 30)).getHours() === 17,
    );

    const polarDay = computeSunEvents(80, 0, new Date(2024, 5, 21));
    const polarNight = computeSunEvents(80, 0, new Date(2024, 11, 21));
    check('polar day has no sunrise/sunset', polarDay.polar === 'day');
    check('polar night has no sunrise/sunset', polarNight.polar === 'night');
}

console.log('Cloud bands');
{
    const mk = (z: number, cloud: number) => ({
        p: 1000 - z / 10,
        z,
        t: 10,
        td: 5,
        rh: 60,
        cloud,
        wind: 5,
        windDir: 270,
    });
    const bands = detectCloudBands([
        mk(0, 0),
        mk(1000, 60),
        mk(2000, 10),
        mk(3000, 80),
        mk(4000, 0),
    ]);
    check('two cloud bands detected', bands.length === 2, `${bands.length}`);
    if (bands.length === 2) {
        near('first band base', bands[0].lowZ, 500, 30, 'm');
        near('first band top', bands[0].highZ, 1600, 30, 'm');
        near('second band peak', bands[1].peakZ, 3000, 30, 'm');
        check('bands are ordered', bands[0].lowZ < bands[1].lowZ);
    }
    check(
        'clear profile has no bands',
        detectCloudBands([mk(0, 0), mk(1000, 0), mk(2000, 0)]).length === 0,
    );
    const topBoundary = detectCloudBands([mk(0, 10), mk(1000, 30), mk(2000, 60)]);
    check('boundary maximum at the top is detected', topBoundary.length === 1, `${topBoundary.length}`);
    check('top boundary band reaches the top', topBoundary[0]?.highZ === 2000);
    const bottomBoundary = detectCloudBands([mk(0, 60), mk(1000, 30), mk(2000, 10)]);
    check(
        'boundary maximum at the bottom is detected',
        bottomBoundary.length === 1,
        `${bottomBoundary.length}`,
    );
    check('bottom boundary band reaches the bottom', bottomBoundary[0]?.lowZ === 0);
    const flat = detectCloudBands([mk(0, 50), mk(1000, 50), mk(2000, 50)]);
    check('flat boundary-to-boundary cloud is one band', flat.length === 1, `${flat.length}`);
}

console.log('Hover helpers');
{
    const points = [
        { lat: 50, lon: 0, distanceKm: 0, elevation: 0 },
        { lat: 51, lon: 2, distanceKm: 100, elevation: 1000 },
    ];
    const mid = positionAtDistance(points, 50);
    check('hover position midpoint', !!mid && Math.abs(mid.lat - 50.5) < 1e-9 && Math.abs(mid.lon - 1) < 1e-9);
    near('hover elevation midpoint', elevationAtDistance(points, 50) ?? NaN, 500, 1e-9, 'm');
    const clamped = positionAtDistance(points, -10);
    check('hover position below start clamps', !!clamped && clamped.lat === 50 && clamped.lon === 0);
}

console.log('Consolidated helpers');
{
    const legacyEsw = (tC: number): number =>
        6.112 * Math.exp((17.67 * tC) / (tC + 243.5));
    let maxSaturationDiff = 0;
    for (let t = -80; t <= 50; t += 1) {
        maxSaturationDiff = Math.max(
            maxSaturationDiff,
            Math.abs(satVapourPressureHpa(t) - legacyEsw(t)),
        );
    }
    check(
        'saturation pressure matches the legacy hPa formula',
        maxSaturationDiff < 1e-12,
        `max diff ${maxSaturationDiff.toExponential(2)}`,
    );

    const legacyLapse = (tC: number, pHpa: number): number => {
        const tK = tC + 273.15;
        const es = legacyEsw(tC);
        const rs = (0.622 * es) / Math.max(1, pHpa - es);
        const lv = 2.501e6 - 2370 * tC;
        const rd = 287.04;
        const cpd = 1004;
        const g = 9.80665;
        return (
            (g * (1 + (lv * rs) / (rd * tK))) /
            (cpd + (lv * lv * rs * 0.622) / (rd * tK * tK))
        );
    };
    let maxLapseDiff = 0;
    for (let t = -70; t <= 40; t += 5) {
        for (let p = 100; p <= 1050; p += 50) {
            maxLapseDiff = Math.max(
                maxLapseDiff,
                Math.abs(moistLapseRateKPerM(t, p) - legacyLapse(t, p)),
            );
        }
    }
    check(
        'moist lapse matches the legacy stability formula',
        maxLapseDiff < 1e-12,
        `max diff ${maxLapseDiff.toExponential(2)}`,
    );

    const levels: Level[] = [
        { p: 1000, z: 0, t: 20, td: 10, rh: 60, cloud: 0, wind: 5, windDir: 270 },
        { p: 700, z: 3000, t: 0, td: -10, rh: 40, cloud: 30, wind: 15, windDir: 280 },
    ];
    near('valueAtZ interpolates linearly', valueAtZ(levels, 1500, 't') ?? NaN, 10, 1e-9);
    check('valueAtZ holds the lower boundary', valueAtZ(levels, -100, 't') === 20);
    check('valueAtZ holds the upper boundary', valueAtZ(levels, 5000, 't') === 0);
    check(
        'valueAtZ ignores levels missing the requested field',
        valueAtZ([{ ...levels[0], t: NaN }, levels[1]], 1000, 't') === 0,
    );

    check(
        'rgbToHex keeps the legacy uppercase output',
        rgbToHex({ r: 255, g: 0, b: 171 }) === '#FF00AB',
        rgbToHex({ r: 255, g: 0, b: 171 }),
    );
    check(
        'rgbToHex can keep the legacy lowercase output',
        rgbToHex([255, 0, 171], false) === '#ff00ab',
        rgbToHex([255, 0, 171], false),
    );

    const reference = adaptiveToneMap(spectrumToLinearRgb(SOLAR_SPECTRUM), 1, 3.5);
    const legacy = adaptiveSpectrumToRgb(SOLAR_SPECTRUM, 1, 3.5);
    check(
        'adaptive spectrum exposure matches the shared tone mapper',
        reference.r === legacy.r && reference.g === legacy.g && reference.b === legacy.b,
        `${JSON.stringify(reference)} vs ${JSON.stringify(legacy)}`,
    );
}

console.log('Misc');
{
    check('nearest index', nearestIndex([100, 200, 300], 190) === 1);
    check('temperature colors differ', temperatureColor(20) !== temperatureColor(-40));
    check('calm barb is a calm marker', buildBarb(0, 0, 270, 0).calm);
    check('10 m/s barb has geometry', buildBarb(0, 0, 270, 10).d.length > 0);
    check('RH 0 stop', humidityColor(0) === '#c8a24a', humidityColor(0));
    check('RH 40 stop', humidityColor(40) === '#fdfdfb', humidityColor(40));
    check('RH 80 stop', humidityColor(80) === '#79c8e0', humidityColor(80));
    check('RH 105 stop', humidityColor(105) === '#c0504d', humidityColor(105));
    check('RH above 105 clamps', humidityColor(120) === '#c0504d', humidityColor(120));
}

console.log('Payload unwrapping');
{
    const ts = 1_700_000_000_000;
    const payload = makeSoundingPayload(ts);
    check(
        'payload unwraps a data wrapper',
        pickSoundingPayload({ data: payload }) === payload,
    );
    check(
        'payload unwraps a nested data wrapper',
        pickSoundingPayload({ data: { data: payload } }) === payload,
    );
    check(
        'payload falls back to a header-only object',
        pickSoundingPayload({ data: { header: { elevation: 12 } } })?.header?.elevation === 12,
    );
}
console.log('Cross-point builder and section cache');
{
    const ts = 1_700_000_000_000;
    const point = makeLinePoints(1)[0];
    const payload = makeSoundingPayload(ts, 120);
    const crossPoint = buildCrossPoint(point, payload, ts);
    check(
        'cross point uses the nearest time and model elevation',
        crossPoint !== null &&
            crossPoint.elevation === 120 &&
            crossPoint.validTs === ts &&
            crossPoint.levels.length === 2,
        `${crossPoint?.levels.length ?? 0} levels`,
    );
    check(
        'cross point rejects an empty time grid',
        buildCrossPoint(point, { ...payload, data: { ...payload.data, ts: [] } }, ts) === null,
    );
    check(
        'cross point rejects a payload without a sounding',
        buildCrossPoint(point, { ...payload, sounding: undefined }, ts) === null,
    );

    const cache = new SectionCache(2);
    const a = makeLinePoints(3)[0];
    const b = makeLinePoints(3)[1];
    const c = makeLinePoints(3)[2];
    const payloadA = makeSoundingPayload(ts);
    const payloadB = makeSoundingPayload(ts + 3_600_000);
    const payloadC = makeSoundingPayload(ts + 7_200_000);

    cache.set('ecmwf', a, payloadA);
    check('cache returns a covered payload', cache.get('ecmwf', a, ts) === payloadA);
    check(
        'cache rejects a time outside the payload grid',
        cache.get('ecmwf', a, ts + 10 * 3_600_000) === null,
    );
    check(
        'cache key rounds coordinates to five decimals',
        cache.get('ecmwf', { lat: a.lat + 1e-7, lon: a.lon + 1e-7 }, ts) === payloadA,
    );

    cache.clear();
    cache.set('ecmwf', a, payloadA);
    cache.set('ecmwf', b, payloadB);
    cache.get('ecmwf', a, ts); // touch a
    cache.set('ecmwf', c, payloadC); // evict b
    check('cache evicts the least recently used entry', cache.get('ecmwf', b, ts) === null);
    check('cache keeps the recently used entry', cache.get('ecmwf', a, ts) === payloadA);

    cache.clear();
    cache.set('ecmwf', a, { ...payloadA, data: { ...payloadA.data, ts: [] } });
    check('cache ignores payloads without a time grid', cache.get('ecmwf', a, ts) === null);
}

console.log('Calendar resolution');
{
    const now = 1_700_000_000_000;
    const day = 86_400_000;

    const fallback = resolveCalendar({
        calendar: undefined,
        premium: false,
        loggedIn: false,
        now,
    });
    check(
        'calendar falls back to now + 10 days',
        fallback.min === now && fallback.max === now + 10 * day,
        `${fallback.max - fallback.min}`,
    );
    check('calendar fallback tier', fallback.tierLabel === '访客 · 日历回退');
    check('calendar fallback flag', fallback.hasCalendar === false);

    const calendar = {
        start: now - day,
        end: now + 2 * day,
        premiumStart: now + day,
    };
    const free = resolveCalendar({ calendar, premium: false, loggedIn: false, now });
    check('free users are clamped at premiumStart', free.max === now + day);
    check('free calendar tier', free.tierLabel === '访客');
    check('calendar present flag', free.hasCalendar === true);

    const premium = resolveCalendar({ calendar, premium: true, loggedIn: true, now });
    check('premium users keep the full range', premium.max === now + 2 * day);
    check('premium calendar tier', premium.tierLabel === 'premium');

    const loggedIn = resolveCalendar({ calendar, premium: false, loggedIn: true, now });
    check('logged-in calendar tier', loggedIn.tierLabel === '免费账户');

    const inverted = resolveCalendar({
        calendar: { start: now + day, end: now },
        premium: false,
        loggedIn: false,
        now,
    });
    check('inverted range collapses to its start', inverted.max === inverted.min);

    check(
        'calendar selection prefers the active model',
        selectCalendar({ ecmwf: { calendar }, gfs: { calendar: undefined } }, 'ecmwf', 'gfs') ===
            calendar,
    );
    check(
        'calendar selection falls back to the active product',
        selectCalendar({ ecmwf: {}, gfs: { calendar } }, 'ecmwf', 'gfs') === calendar,
    );
}
console.log('Aerosol options and hover sampling');
{
    const defaults = aerosolOptionsFromUi(NaN, NaN);
    check(
        'aerosol defaults match the module default',
        defaults.aod550 === 0.1 && defaults.scaleHeightM === 2000,
        JSON.stringify(defaults),
    );
    const clamped = aerosolOptionsFromUi(-1, 0.1);
    check(
        'aerosol inputs are clamped like the old UI code',
        clamped.aod550 === 0 && clamped.scaleHeightM === 200,
        JSON.stringify(clamped),
    );
    const custom = aerosolOptionsFromUi(0.3, 3);
    check(
        'aerosol inputs pass through when valid',
        custom.aod550 === 0.3 && custom.scaleHeightM === 3000,
        JSON.stringify(custom),
    );

    const ts = Date.UTC(2024, 5, 21, 12);
    const section = makeSectionForFire(ts);
    const hover = sampleHover(section, 50, 750);
    const wind = windAt(section, 50, 750);
    check(
        'hover T/RH/cloud match direct field sampling',
        hover.t === fieldValueAt(section, 't', 50, 750) &&
            hover.rh === fieldValueAt(section, 'rh', 50, 750) &&
            hover.cloud === fieldValueAt(section, 'cloud', 50, 750),
        `${hover.t}/${hover.rh}/${hover.cloud}`,
    );
    check(
        'hover wind matches direct wind sampling',
        hover.wind === wind.speed && hover.windDir === wind.direction,
        `${hover.wind}/${hover.windDir}`,
    );
}

console.log('Fire glow');
{
    const ts = Date.UTC(2024, 5, 21, 12);
    const syntheticSunrise = { time: new Date(ts - 3_600_000), azimuth: 90 };
    const syntheticSunset = { time: new Date(ts + 3_600_000), azimuth: 270 };
    const syntheticEvents = {
        sunrise: syntheticSunrise,
        sunset: syntheticSunset,
        polar: null,
    };
    check(
        'sun event tie prefers sunset',
        pickSunEvent(syntheticEvents, ts)?.type === 'sunset',
    );
    check(
        'sun event picks the nearer sunrise',
        pickSunEvent(syntheticEvents, ts - 1_800_000)?.type === 'sunrise',
    );
    check(
        'sun event is null without events',
        pickSunEvent({ sunrise: null, sunset: null, polar: 'day' }, ts) === null,
    );
    check('sun event is null without a calendar', pickSunEvent(null, ts) === null);

    const section = makeSectionForFire(ts);
    const events = computeSunEvents(50, 0, new Date(ts));
    if (!events.sunset) {
        check('test sunset exists', false);
    } else {
        const event = { type: 'sunset' as const, event: events.sunset };
        const series = buildGlowSeriesForLayer({
            section,
            row: { baseZ: 1000 },
            event,
            manualBaseZ: null,
            aerosol: DEFAULT_AEROSOL,
        });
        check(
            'glow series has a bounded number of curves',
            series.length > 0 && series.length <= 50,
            `${series.length}`,
        );
        check(
            'glow series is chronological',
            series.every(
                (ray, index) => index === 0 || (ray.time ?? 0) >= (series[index - 1].time ?? 0),
            ),
        );
        check(
            'glow series starts at the row cloud base',
            series[0]?.points[0]?.z === 1000,
            `${series[0]?.points[0]?.z}`,
        );

        // Characterization oracle: the inline implementation this helper
        // replaced. Any change in the 50-curve sweep must update this check.
        const legacySeries = (() => {
            const origin = section.points.find(point => point.distanceKm <= 1);
            if (!origin) return [];
            const eventMs = event.event.time.getTime();
            const baseZ = 1000;
            const firstElevation = -0.1;
            const lastElevation = Math.min(firstElevation, maxVertexElevationDeg(baseZ));
            const targets = Array.from({ length: 50 }, (_, index) =>
                firstElevation + ((lastElevation - firstElevation) * index) / 49,
            );
            const samples = Array.from({ length: 361 }, (_, index) => {
                const time = eventMs + (index - 180) * 60_000;
                return {
                    time,
                    elevation: solarElevation(origin.lat, origin.lon, new Date(time)),
                };
            }).sort((a, b) => a.elevation - b.elevation);
            const timeAtElevation = (target: number): number => {
                if (target <= samples[0].elevation) return samples[0].time;
                const last = samples[samples.length - 1];
                if (target >= last.elevation) return last.time;
                for (let index = 0; index < samples.length - 1; index++) {
                    const a = samples[index];
                    const b = samples[index + 1];
                    if (target >= a.elevation && target <= b.elevation) {
                        const span = b.elevation - a.elevation;
                        const fraction = span > 1e-9 ? (target - a.elevation) / span : 0;
                        return a.time + fraction * (b.time - a.time);
                    }
                }
                return eventMs;
            };
            const times = targets.map(timeAtElevation);
            return computeGlowSeries(
                section,
                baseZ,
                [...new Set(times)].sort((a, b) => a - b),
                DEFAULT_AEROSOL,
            );
        })();
        const summarize = (rays: typeof series) =>
            rays.map(ray => [ray.time, ray.elevation, ray.blocked, ray.css, ray.points.length]);
        check(
            'glow series matches the legacy inline computation',
            JSON.stringify(summarize(series)) === JSON.stringify(summarize(legacySeries)),
        );

        const manual = buildGlowSeriesForLayer({
            section,
            row: { baseZ: 1000 },
            event,
            manualBaseZ: 500,
            aerosol: DEFAULT_AEROSOL,
        });
        check(
            'manual cloud base overrides the row base',
            manual[0]?.points[0]?.z === 500,
            `${manual[0]?.points[0]?.z}`,
        );
        check(
            'glow series is empty without an origin point',
            buildGlowSeriesForLayer({
                section: { ...section, points: [] },
                row: { baseZ: 1000 },
                event,
                manualBaseZ: null,
                aerosol: DEFAULT_AEROSOL,
            }).length === 0,
        );
    }
}

console.log('Vertical cloud transmittance');
{
    const layer = (cloud: number, tempC: number): Level[] => [
        { p: 900, z: 1000, t: tempC, td: tempC - 5, rh: 80, cloud, wind: 5, windDir: 270 },
        { p: 800, z: 2000, t: tempC, td: tempC - 5, rh: 80, cloud, wind: 5, windDir: 280 },
        { p: 700, z: 3000, t: tempC, td: tempC - 5, rh: 80, cloud, wind: 5, windDir: 290 },
    ];
    near(
        'partly cloudy opaque layer yields effective cloud amount above its base fraction',
        verticalCloudCover(layer(50, 5), 1000, 3000, []) ?? -1,
        68.4,
        1,
        '%',
    );
    near(
        'a non-extinguishing cloud contributes no cloud amount',
        verticalCloudCover(layer(50, 5), 1000, 3000, [], [
            { tempC: 0, extinctionPerKm: 0 },
        ]) ?? -1,
        0,
        0.01,
        '%',
    );
    near(
        '100% opaque cloud is fully opaque',
        verticalCloudCover(layer(100, 5), 1000, 3000, []) ?? -1,
        100,
        0.5,
        '%',
    );
    near(
        'thin cold cirrus keeps some vertical transmission',
        verticalCloudCover(layer(100, -60), 1000, 5000, []) ?? -1,
        33,
        1,
        '%',
    );
}

console.log('Stored cloud bands');
{
    const ts = Date.UTC(2024, 5, 21, 12);
    const section = makeSectionForFire(ts);
    const point = section.points[0];
    const customBands = [{ lowZ: 2000, highZ: 4000, peakZ: 3000, peakCloud: 70 }];
    const customSection = {
        ...section,
        points: [{ ...point, cloudBands: customBands }],
    };
    const rows = cloudTableAtOrigin(customSection);
    check(
        'cloud table reuses the stored cloud bands',
        rows.length === 1 && rows[0].baseZ === 2000 && rows[0].topZ === 4000,
        `${rows.length}/${rows[0]?.baseZ}/${rows[0]?.topZ}`,
    );
}
console.log('Fire ray rendering');
{
    check('black ray is fully transparent', rayDisplayAlpha({ r: 0, g: 0, b: 0 }) === 0);
    const orange = rayDisplayAlpha({ r: 255, g: 100, b: 0 });
    check('orange ray remains visible', orange > 0.3, `${orange.toFixed(3)}`);
    check(
        'selected ray is more opaque than background rays',
        rayDisplayAlpha({ r: 255, g: 100, b: 0 }, true) > orange,
    );
}

console.log('Spectral identities');
check(
    'narrow Fraunhofer lines win over the broad ozone band',
    spectralFeatureAt(430)?.label === 'G band · 太阳 CH 吸收' &&
        spectralFeatureAt(589)?.label === 'Na D · 太阳钠吸收' &&
        spectralFeatureAt(656)?.label === 'Hα · 太阳氢吸收',
);
check(
    'broad ozone and continuum ranges are identified',
    spectralFeatureAt(550)?.label === 'O₃ Chappuis 吸收带' &&
        spectralFeatureAt(410)?.label === '紫蓝端连续谱' &&
        spectralFeatureAt(690)?.label === '红端连续谱',
);

console.log('Ozone Chappuis');
check(
    'ozone Chappuis peaks at the horizon estimate',
    Math.abs(ozoneChappuisTau(600) - OZONE_CHAPPUIS_TAU_600) < 1e-12 &&
        ozoneChappuisTau(550) < ozoneChappuisTau(600) &&
        ozoneChappuisTau(700) < ozoneChappuisTau(600),
    `${ozoneChappuisTau(550).toFixed(3)} / ${ozoneChappuisTau(600).toFixed(3)} / ${ozoneChappuisTau(700).toFixed(3)}`,
);

console.log('Blackbody fit');
check(
    'blackbody fit recovers the solar spectrum temperature',
    Math.abs(fitBlackbodyTemperature(SOLAR_SPECTRUM) - 5780) < 250,
    `${fitBlackbodyTemperature(SOLAR_SPECTRUM)} K`,
);
check(
    'blackbody fit reports both interval boundaries',
    blackbodyFitOutOfRange(1000) &&
        blackbodyFitOutOfRange(50_000) &&
        !blackbodyFitOutOfRange(0) &&
        !blackbodyFitOutOfRange(5893),
);
check(
    'a dark spectrum returns 0 K',
    fitBlackbodyTemperature(Array.from({ length: WAVELENGTHS.length }, () => 1e-8)) === 0,
);
const fraunhofer = [430, 486, 589, 657].map(nm => {
    const i = WAVELENGTHS.indexOf(nm);
    const local = Math.max(...SOLAR_SPECTRUM.slice(Math.max(0, i - 3), i + 4));
    return 1 - SOLAR_SPECTRUM[i] / local;
});
check(
    'measured solar spectrum retains visible Fraunhofer lines',
    fraunhofer.every(depth => depth > 0.05),
    fraunhofer.map(depth => `${(depth * 100).toFixed(0)}%`).join(' / '),
);

console.log('Shared tooltip tokens');
check(
    'SVG tooltip font units target the shared CSS size',
    Math.abs(tooltipFontUnits(420, 420) - TOOLTIP.fontPx) < 1e-9 &&
        Math.abs(tooltipFontUnits(600, 600) - TOOLTIP.fontPx) < 1e-9,
);
check(
    'tooltip font grows when the chart is rendered narrower than its viewBox',
    tooltipFontUnits(420, 300) > TOOLTIP.fontPx,
);

console.log('Responsive plot margins');
check(
    'mobile plot margins are narrower',
    plotMarginForWidth(360).left < plotMarginForWidth(900).left &&
        plotMarginForWidth(360).right < plotMarginForWidth(900).right,
);

console.log('Canvas renderer');
{
    const { readFileSync, writeFileSync } = require('node:fs');
    const { join } = require('node:path');
    const goldenPath = join(process.cwd(), 'scripts/fixtures/cross-section-render.golden.json');
    const actualPath = join(process.cwd(), 'build-test/render-actual.json');
    const actual = JSON.stringify(buildRenderGolden(), null, 2);
    let golden = '';
    try {
        golden = readFileSync(goldenPath, 'utf8').trim();
    } catch {
        check(
            'renderer call snapshot matches golden',
            false,
            'golden missing; run node build-test/scripts/gen-render-golden.js',
        );
    }
    if (golden) {
        check(
            'renderer call snapshot matches golden',
            actual === golden,
            `${actual.length} bytes vs ${golden.length} bytes`,
        );
        if (actual !== golden) {
            writeFileSync(actualPath, buildRenderSnapshot());
            let index = 0;
            while (index < actual.length && index < golden.length && actual[index] === golden[index]) {
                index++;
            }
            const from = Math.max(0, index - 80);
            console.error(`  first snapshot diff at byte ${index}`);
            console.error(`  actual: ${JSON.stringify(actual.slice(from, from + 160))}`);
            console.error(`  golden: ${JSON.stringify(golden.slice(from, from + 160))}`);
            console.error(`  full actual calls written to ${actualPath}`);
        }
    }
}

const runAsyncTests = async (): Promise<void> => {
    const ts = 1_700_000_000_000;

    console.log('Section loader');
    {
        const cache = new SectionCache();
        const logger = captureLogger();
        let fetchCalls = 0;
        const loader = new SectionLoader({
            fetchForecast: async () => {
                fetchCalls++;
                return makeSoundingPayload(ts);
            },
            cache,
            now: () => 0,
            dateNow: () => ts,
            logger,
            concurrency: 2,
        });

        const request = makeSectionRequest(3, ts);
        const first = await loader.load(request);
        check(
            'loader builds a section from all points',
            first?.section?.points.length === 3,
            `${first?.section?.points.length ?? 0}`,
        );
        check(
            'loader reports zero failures and zero cache hits',
            first?.stats.failures === 0 && first?.stats.cacheHits === 0,
            JSON.stringify(first?.stats),
        );
        check('loader fetches every point', fetchCalls === 3, `${fetchCalls}`);
        check(
            'loader logs one line per point',
            logger.logs.length === 3 && logger.warnings.length === 0,
            `${logger.logs.length} logs / ${logger.warnings.length} warnings`,
        );

        const second = await loader.load(request);
        check(
            'second load is served entirely from cache',
            second?.stats.cacheHits === 3 && fetchCalls === 3,
            `${second?.stats.cacheHits} hits / ${fetchCalls} fetches`,
        );
        check(
            'cached load keeps every point',
            second?.section?.points.length === 3,
            `${second?.section?.points.length ?? 0}`,
        );
    }

    {
        const loader = new SectionLoader({
            fetchForecast: async (_model, point) =>
                point.distanceKm === 50 ? null : makeSoundingPayload(ts),
            cache: new SectionCache(),
            now: () => 0,
            dateNow: () => ts,
            logger: captureLogger(),
            concurrency: 2,
        });
        const partial = await loader.load(makeSectionRequest(3, ts));
        check(
            'loader keeps successful points when one fails',
            partial?.section?.points.length === 2,
            `${partial?.section?.points.length ?? 0}`,
        );
        check(
            'loader counts failed points',
            partial?.stats.failures === 1,
            `${partial?.stats.failures}`,
        );
    }

    {
        const loader = new SectionLoader({
            fetchForecast: async () => null,
            cache: new SectionCache(),
            now: () => 0,
            dateNow: () => ts,
            logger: captureLogger(),
            concurrency: 2,
        });
        const failed = await loader.load(makeSectionRequest(3, ts));
        check('all-failed load returns no section', failed?.section === null);
        check(
            'all-failed load counts every point',
            failed?.stats.failures === 3,
            `${failed?.stats.failures}`,
        );
    }

    {
        let active = 0;
        let maxActive = 0;
        let fetchCalls = 0;
        const loader = new SectionLoader({
            fetchForecast: async () => {
                fetchCalls++;
                active++;
                maxActive = Math.max(maxActive, active);
                await new Promise(resolve => setTimeout(resolve, 5));
                active--;
                return makeSoundingPayload(ts);
            },
            cache: new SectionCache(),
            now: () => 0,
            dateNow: () => ts,
            logger: captureLogger(),
            concurrency: 3,
        });
        const result = await loader.load(makeSectionRequest(10, ts));
        check('concurrent load fetches every point', fetchCalls === 10, `${fetchCalls}`);
        check(
            'concurrent load respects the cap',
            maxActive === 3,
            `max active ${maxActive}`,
        );
        check(
            'concurrent load keeps every point',
            result?.section?.points.length === 10,
            `${result?.section?.points.length ?? 0}`,
        );
    }

    {
        const gate = deferred<SoundingPayloadLike | null>();
        let fetchCalls = 0;
        const loader = new SectionLoader({
            fetchForecast: async () => {
                fetchCalls++;
                return fetchCalls === 1 ? gate.promise : makeSoundingPayload(ts);
            },
            cache: new SectionCache(),
            now: () => 0,
            dateNow: () => ts,
            logger: captureLogger(),
            concurrency: 1,
        });
        const request = makeSectionRequest(1, ts);
        const supersededPromise = loader.load(request);
        const latest = await loader.load(request);
        gate.resolve(makeSoundingPayload(ts));
        const superseded = await supersededPromise;
        check('superseded load resolves to null', superseded === null);
        check(
            'latest load wins after a rapid reload',
            latest?.section?.points.length === 1,
            `${latest?.section?.points.length ?? 0}`,
        );
    }
};

const finish = (): void => {
    console.log(`\n${failed === 0 ? 'All' : failed} ${passed + failed} checks; ${passed} passed, ${failed} failed.`);
    process.exit(failed === 0 ? 0 : 1);
};

runAsyncTests().then(finish, error => {
    failed++;
    console.error('Async test runner failed:', error);
    finish();
});
