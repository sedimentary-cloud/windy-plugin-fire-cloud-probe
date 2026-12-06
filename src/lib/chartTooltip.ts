/** Shared visual tokens for every chart readout/tooltip. */
export const TOOLTIP = {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontPx: 12.5,
    background: 'rgba(16, 18, 22, 0.94)',
    border: 'rgba(255, 255, 255, 0.18)',
    text: '#e6e9ef',
    muted: '#b8c2d0',
    radius: 4,
} as const;

/**
 * SVG text is in viewBox units, so the same CSS-pixel size needs a different
 * font-size in each chart. This keeps the rendered tooltip type at TOOLTIP.fontPx.
 */
export const tooltipFontUnits = (
    viewBoxWidth: number,
    renderedWidth: number,
): number => {
    const width = renderedWidth > 0 ? renderedWidth : viewBoxWidth;
    return (TOOLTIP.fontPx * viewBoxWidth) / width;
};
