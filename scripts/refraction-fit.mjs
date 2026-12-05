/**
 * Refraction experiment for fire-ray geometry.
 *
 * Integrates a spherically symmetric ray through the ISA standard atmosphere
 * and fits z(x) = h + tan(e0) x + x^2 / (2 R_eff) for the descending part of
 * the path. The fit only estimates the quadratic curvature; the initial slope
 * is held fixed. Run with:
 *   node scripts/refraction-fit.mjs
 */

const R = 6_371_000;
const G0 = 9.80665;
const RGAS = 287.053;
const P0 = 101325;
const T0 = 288.15;
const LAYERS = [
    { z: 0, t: 288.15, p: 101325, lapse: -0.0065 },
    { z: 11_000, t: 216.65, p: 22632.06, lapse: 0 },
    { z: 20_000, t: 216.65, p: 5474.889, lapse: 0.001 },
    { z: 32_000, t: 228.65, p: 868.0187, lapse: 0.0028 },
    { z: 47_000, t: 270.65, p: 110.9063, lapse: 0 },
    { z: 51_000, t: 270.65, p: 66.93887, lapse: -0.0028 },
    { z: 71_000, t: 214.65, p: 3.95642, lapse: -0.002 },
    { z: 84_852, t: 186.946, p: 0.3734, lapse: 0 },
];

const pressureAt = (zM) => {
    if (zM <= 0) return P0;
    for (let i = 0; i < LAYERS.length - 1; i++) {
        const a = LAYERS[i];
        const b = LAYERS[i + 1];
        if (zM <= b.z) {
            const t = a.t + a.lapse * (zM - a.z);
            if (Math.abs(a.lapse) < 1e-12) {
                return a.p * Math.exp((-G0 * (zM - a.z)) / (RGAS * a.t));
            }
            return a.p * Math.pow(t / a.t, -G0 / (RGAS * a.lapse));
        }
    }
    return 0;
};

const temperatureAt = (zM) => {
    if (zM <= 0) return T0;
    for (let i = 0; i < LAYERS.length - 1; i++) {
        const a = LAYERS[i];
        const b = LAYERS[i + 1];
        if (zM <= b.z) return a.t + a.lapse * (zM - a.z);
    }
    return LAYERS[LAYERS.length - 1].t;
};

const refractivity = (zM) => {
    const p = pressureAt(zM) / 100; // hPa
    const t = temperatureAt(zM);
    return 77.6 * (p / t); // N-units, dry standard atmosphere
};
const refractiveIndex = (zM) => 1 + (process.env.NO_ATMO ? 0 : refractivity(Math.max(0, zM)) * 1e-6);

const derivative = (state) => {
    const [r, , e] = state;
    const z = r - R;
    const n = refractiveIndex(z);
    const h = 2;
    const dn = (refractiveIndex(z + h) - refractiveIndex(z - h)) / (2 * h);
    return [Math.sin(e), Math.cos(e) / r, Math.cos(e) * (1 / r + dn / n)];
};

const rk4 = (state, ds) => {
    const k1 = derivative(state);
    const k2 = derivative(state.map((v, i) => v + (ds / 2) * k1[i]));
    const k3 = derivative(state.map((v, i) => v + (ds / 2) * k2[i]));
    const k4 = derivative(state.map((v, i) => v + ds * k3[i]));
    return state.map((v, i) => v + (ds / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
};

/** Trace from a cloud base toward the sun; returns points in (x km, z m). */
const trace = (baseM, elevationDeg) => {
    const e0 = (elevationDeg * Math.PI) / 180;
    let state = [R + baseM, 0, e0];
    const pts = [{ x: 0, z: baseM }];
    const ds = 10;
    let lastX = 0;
    let turned = false;
    for (let i = 0; i < 200_000; i++) {
        const next = rk4(state, ds);
        const r = next[0];
        const z = r - R;
        const x = R * next[1] / 1000;
        if (z <= 0) {
            // Interpolate the last above-ground point.
            const f = state[0] > R ? (state[0] - R) / Math.max(1e-9, state[0] - r) : 0;
            const zz = Math.max(0, state[2] !== undefined ? (state[0] - R) * (1 - f) : 0);
            pts.push({ x: lastX + (x - lastX) * f, z: zz });
            break;
        }
        if (z > 80_000) break;
        if (x - lastX >= 1 || i === 0) {
            pts.push({ x, z });
            lastX = x;
        }
        if (e0 < 0 && next[2] >= 0) {
            turned = true;
            pts.push({ x, z });
            break;
        }
        state = next;
    }
    return { pts, turned };
};

const fitEffectiveRadius = (baseM, elevationDeg) => {
    const { pts, turned } = trace(baseM, elevationDeg);
    const e0 = (elevationDeg * Math.PI) / 180;
    const slope = Math.tan(e0);
    let num = 0;
    let den = 0;
    for (const p of pts) {
        if (p.x < 0.2) continue;
        const xM = p.x * 1000;
        const residual = p.z - baseM - slope * xM;
        num += residual * xM * xM;
        den += xM * xM * xM * xM;
    }
    if (den <= 0) return null;
    const a = num / den;
    if (!(a > 0)) return null;
    return { rEffKm: 1 / (2 * a) / 1000, turned, points: pts.length, xMax: pts[pts.length - 1].x };
};

const horizonAngle = (baseM) =>
    (-Math.atan(Math.sqrt((2 * R * Math.max(0, baseM)) / 1e6) * 1000 / R) * 180) / Math.PI;

const heights = [0.2, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 14];
console.log('base km  e range       R_eff km mean   min    max   n');
const samples = [];
for (const h of heights) {
    const eMax = horizonAngle(h * 1000);
    const eMin = -0.1;
    const vals = [];
    for (let j = 0; j <= 12; j++) {
        const e = eMin + ((eMax - eMin) * j) / 12;
        const fit = fitEffectiveRadius(h * 1000, e);
        if (fit && Number.isFinite(fit.rEffKm)) vals.push(fit.rEffKm);
    }
    vals.sort((a, b) => a - b);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    console.log(
        `${h.toFixed(2).padStart(6)}  ${eMin.toFixed(2)}..${eMax.toFixed(2)}  ${mean
            .toFixed(1)
            .padStart(13)}  ${vals[0].toFixed(1).padStart(6)}  ${vals[vals.length - 1]
            .toFixed(1)
            .padStart(6)}  ${vals.length}`,
    );
    samples.push({ h, mean, min: vals[0], max: vals[vals.length - 1], eMax });
}

// Fit R_eff(h) = R + A exp(-h/H) in log space.
const fitData = samples.map(({ h, mean }) => [h, mean]);
let sx = 0;
let sy = 0;
let sxx = 0;
let sxy = 0;
for (const [h, value] of fitData) {
    const q = Math.log(value - R / 1000);
    sx += h;
    sy += q;
    sxx += h * h;
    sxy += h * q;
}
const n = fitData.length;
const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
const intercept = (sy - slope * sx) / n;
const A = Math.exp(intercept);
const H = -1 / slope;
let sumSq = 0;
let maxError = 0;
for (const [h, value] of fitData) {
    const predicted = R / 1000 + A * Math.exp(-h / H);
    const error = predicted - value;
    sumSq += error * error;
    maxError = Math.max(maxError, Math.abs(error));
}
console.log(
    `fit R_eff(h) = ${(R / 1000).toFixed(0)} + ${A.toFixed(0)} exp(-h / ${H.toFixed(
        2,
    )}) km; RMSE ${Math.sqrt(sumSq / n).toFixed(1)} km, max ${maxError.toFixed(1)} km`,
);
console.log('rounded implementation: R_eff(h) = 6371 + 1270 exp(-h / 14) km');
