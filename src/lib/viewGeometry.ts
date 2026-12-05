/** Geometry for surface-based viewing-angle guides. */

export const EARTH_RADIUS_M = 6_371_000;
export const VIEW_ANGLES_DEG = [0, 0.2, 0.5, 1, 2, 3, 5];

/**
 * Height ASL of a straight line of sight at a given ground (arc) distance.
 *
 * The observer is at radius R + groundM and launches a ray at elevation
 * angleDeg above the local horizontal. x is great-circle distance along the
 * ground, matching the cross-section distance axis. Refraction is not included.
 */
export const viewHeightM = (
    groundM: number,
    angleDeg: number,
    distanceKm: number,
    radiusM = EARTH_RADIUS_M,
): number => {
    const theta = (Math.max(0, distanceKm) * 1000) / radiusM;
    const alpha = (angleDeg * Math.PI) / 180;
    const tanTheta = Math.tan(theta);
    const denominator = Math.cos(alpha) - tanTheta * Math.sin(alpha);
    if (!(denominator > 1e-12)) return Number.POSITIVE_INFINITY;
    const r0 = radiusM + groundM;
    const s = (r0 * tanTheta) / denominator;
    const r = Math.hypot(
        r0 + s * Math.sin(alpha),
        s * Math.cos(alpha),
    );
    return r - radiusM;
};
