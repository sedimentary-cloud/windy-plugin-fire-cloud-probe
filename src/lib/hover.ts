/**
 * Hover readout sampling for the cross-section canvas.
 */

import { fieldValueAt, windAt, type CrossSection } from './crossSection';

export interface HoverValues {
    t: number | null;
    rh: number | null;
    cloud: number | null;
    wind: number | null;
    windDir: number | null;
}

export const EMPTY_HOVER_VALUES: HoverValues = {
    t: null,
    rh: null,
    cloud: null,
    wind: null,
    windDir: null,
};

/** Bilinear T/RH/cloud plus circularly interpolated wind at one point. */
export const sampleHover = (
    section: CrossSection,
    distanceKm: number,
    heightM: number,
): HoverValues => {
    const wind = windAt(section, distanceKm, heightM);
    return {
        t: fieldValueAt(section, 't', distanceKm, heightM),
        rh: fieldValueAt(section, 'rh', distanceKm, heightM),
        cloud: fieldValueAt(section, 'cloud', distanceKm, heightM),
        wind: wind.speed,
        windDir: wind.direction,
    };
};
