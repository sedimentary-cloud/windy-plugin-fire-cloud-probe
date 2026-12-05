/**
 * A plotted sounding profile. Levels use geometric height AGL; the source
 * cross-section levels use MSL and are converted in `profileFromPoint.ts`.
 */

import type { ProfileLevel } from './thermo';

export interface Profile {
    levels: ProfileLevel[];
    /** m ASL */
    elevation: number;
    /** hPa */
    surfacePressure: number;
    /** ms */
    ts: number;
}
