import { WAVELENGTHS } from './fireCloud';

const C2 = 1.4388e-2; // m K
const DARK_SPECTRUM_MAX = 1e-6;
const T_MIN = 1000;
const T_MAX = 50_000;

/** Relative Planck spectrum; shape only, amplitude is irrelevant. */
const planckShape = (temperature: number): number[] => {
    // Work in log space so 1000 K is still representable: a direct
    // exp(-x) underflows for every visible wavelength at the low end.
    const logs = WAVELENGTHS.map(nm => {
        const x = C2 / (nm * 1e-9 * temperature);
        return -5 * Math.log(nm * 1e-9) - Math.log(-Math.expm1(-x)) - x;
    });
    const maxLog = Math.max(...logs);
    return logs.map(value => Math.exp(value - maxLog));
};

const normalise = (values: number[]): number[] => {
    const norm = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
    return norm > 0 ? values.map(value => value / norm) : values.map(() => 0);
};

const residualAt = (observed: number[], temperature: number): number => {
    const shape = normalise(planckShape(temperature));
    let dot = 0;
    let norm = 0;
    for (let i = 0; i < observed.length; i++) {
        dot += observed[i] * shape[i];
        norm += shape[i] * shape[i];
    }
    if (!(norm > 0)) return Number.POSITIVE_INFINITY;
    // Only the spectral shape matters: fit the multiplicative amplitude.
    const scale = Math.max(0, dot / norm);
    let residual = 0;
    for (let i = 0; i < observed.length; i++) {
        const delta = observed[i] - scale * shape[i];
        residual += delta * delta;
    }
    return residual;
};

/** True when the optimum hit either edge of the fit interval. */
export const blackbodyFitOutOfRange = (temperature: number): boolean =>
    temperature > 0 && (temperature <= T_MIN || temperature >= T_MAX);

/**
 * Fit a blackbody temperature to a spectrum, ignoring absolute intensity.
 * Returns 0 K for a spectrum that is too dark to constrain a shape.
 */
export const fitBlackbodyTemperature = (spectrum: number[]): number => {
    const values = spectrum.slice(0, WAVELENGTHS.length);
    const maxValue = Math.max(0, ...values.map(value => (Number.isFinite(value) ? value : 0)));
    if (!(maxValue > DARK_SPECTRUM_MAX)) return 0;
    const observed = normalise(values.map(value => (Number.isFinite(value) ? Math.max(0, value) : 0)));

    let bestTemperature = T_MIN;
    let bestResidual = Number.POSITIVE_INFINITY;
    const scan = (from: number, to: number, step: number) => {
        for (let temperature = from; temperature <= to; temperature += step) {
            const residual = residualAt(observed, temperature);
            if (residual < bestResidual) {
                bestResidual = residual;
                bestTemperature = temperature;
            }
        }
    };

    scan(T_MIN, T_MAX, 100);
    scan(Math.max(T_MIN, bestTemperature - 100), Math.min(T_MAX, bestTemperature + 100), 10);
    scan(Math.max(T_MIN, bestTemperature - 10), Math.min(T_MAX, bestTemperature + 10), 1);
    return Math.round(bestTemperature);
};
