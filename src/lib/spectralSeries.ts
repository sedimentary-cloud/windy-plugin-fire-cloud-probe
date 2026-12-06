import { SOLAR_SPECTRUM, WAVELENGTHS, type FireRay } from './fireCloud';

export interface SpectralBand {
    nm: number;
    color: string;
}

/** Five representative bands for the time-series spectrum chart. */
export const SPECTRAL_SERIES_BANDS: SpectralBand[] = [
    { nm: 450, color: '#6f9dff' },
    { nm: 500, color: '#52d9b0' },
    { nm: 550, color: '#b6e36b' },
    { nm: 600, color: '#ffb35c' },
    { nm: 650, color: '#ff6b6b' },
];

export interface SpectralSeries {
    nm: number;
    color: string;
    /** Absolute spectral radiance, in the same units as SOLAR_SPECTRUM. */
    absolute: number[];
    /** Surviving fraction relative to the incident spectrum at this band. */
    ratio: number[];
}

export const buildSpectralSeries = (rays: FireRay[]): SpectralSeries[] =>
    SPECTRAL_SERIES_BANDS.map(band => {
        const index = WAVELENGTHS.indexOf(band.nm);
        const incident = index >= 0 ? SOLAR_SPECTRUM[index] : 0;
        const absolute = rays.map(ray => {
            const value = index >= 0 ? ray.spectrum[index] : 0;
            return Number.isFinite(value) ? Math.max(0, value) : 0;
        });
        const ratio = absolute.map(value =>
            incident > 0 ? Math.max(0, Math.min(1, value / incident)) : 0,
        );
        return { ...band, absolute, ratio };
    });
