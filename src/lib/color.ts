/**
 * Small colour-science helpers shared by the fire-cloud modules.
 *
 * Everything here is display-oriented and independent of the spectral model:
 * linear/sRGB conversion, luminance, hex/CSS formatting, and the adaptive
 * exposure used by both the glow series and the palette.
 */

export interface RGB {
    r: number;
    g: number;
    b: number;
}

export interface LinearRGB {
    r: number;
    g: number;
    b: number;
}

/** Relative luminance of a linear-light RGB triplet (Rec. 709 weights). */
export const luminanceOfLinearRgb = (rgb: RGB | LinearRGB): number =>
    0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;

/** Gamma/clamp a linear RGB value with a shared exposure. */
export const linearRgbToSrgb = (linear: LinearRGB, exposure = 1): RGB => {
    const gamma = (v: number) => {
        const c = Math.max(0, Math.min(1, v * exposure));
        return Math.round(255 * Math.pow(c, 1 / 2.2));
    };
    return {
        r: gamma(linear.r),
        g: gamma(linear.g),
        b: gamma(linear.b),
    };
};

export const rgbToHex = (
    rgb: RGB | [number, number, number],
    uppercase = true,
): string => {
    const [r, g, b] = Array.isArray(rgb) ? rgb : [rgb.r, rgb.g, rgb.b];
    const hex = `#${[r, g, b]
        .map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
        .join('')}`;
    return uppercase ? hex.toUpperCase() : hex;
};

export const rgbCss = (rgb: RGB | LinearRGB): string => `rgb(${rgb.r},${rgb.g},${rgb.b})`;

export const hexToRgb = (hex: string): [number, number, number] => {
    const v = hex.replace('#', '');
    return [
        parseInt(v.slice(0, 2), 16),
        parseInt(v.slice(2, 4), 16),
        parseInt(v.slice(4, 6), 16),
    ];
};

/**
 * Adaptive absolute exposure:
 *  - preserve each spectrum's chromaticity;
 *  - use a shared reference luminance;
 *  - compress the luminance range with a power curve, so dim spectra stay
 *    visible without every cell becoming the same fixed brightness.
 */
export const adaptiveToneMap = (
    linear: LinearRGB,
    referenceLuminance: number,
    exposureGain = 1,
    saturation = 1,
): RGB => {
    const luminance = Math.max(0, luminanceOfLinearRgb(linear));
    if (!(luminance > 1e-12) || !(referenceLuminance > 1e-12)) {
        return { r: 0, g: 0, b: 0 };
    }
    // Requested adaptive exposure:
    //   gain spectrum -> linear RGB -> L
    //   r = sqrt(L) / L
    //   output = gained RGB * r
    // The gain is shared via referenceLuminance.
    const gain = exposureGain / referenceLuminance;
    const gained = {
        r: linear.r * gain,
        g: linear.g * gain,
        b: linear.b * gain,
    };
    const gainedLuminance = Math.max(0, luminanceOfLinearRgb(gained));
    if (!(gainedLuminance > 1e-12)) return { r: 0, g: 0, b: 0 };
    const ratio = Math.sqrt(gainedLuminance) / gainedLuminance;
    const exposed = {
        r: gained.r * ratio,
        g: gained.g * ratio,
        b: gained.b * ratio,
    };
    if (Math.abs(saturation - 1) < 1e-9) {
        return linearRgbToSrgb(exposed, 1);
    }
    const exposedY = Math.max(0, luminanceOfLinearRgb(exposed));
    return linearRgbToSrgb(
        {
            r: exposedY + (exposed.r - exposedY) * saturation,
            g: exposedY + (exposed.g - exposedY) * saturation,
            b: exposedY + (exposed.b - exposedY) * saturation,
        },
        1,
    );
};
