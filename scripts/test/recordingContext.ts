/**
 * Recording CanvasRenderingContext2D for deterministic renderer snapshots.
 *
 * Only the subset used by `src/render/crossSection.ts` is implemented. Every
 * property assignment and method call is recorded in order, so two renderers
 * that produce the same call log produce the same pixels (given the same
 * canvas implementation).
 */

export class RecordingPath2D {
    constructor(public readonly d: string) {}
}

const serializeValue = (value: unknown): unknown => {
    if (value instanceof RecordingPath2D) {
        return { path: value.d };
    }
    if (Array.isArray(value)) {
        return value.map(serializeValue);
    }
    return value;
};

export class RecordingContext2D {
    readonly calls: unknown[][] = [];

    private _fillStyle: unknown = '';
    private _strokeStyle: unknown = '';
    private _lineWidth = 1;
    private _font = '';
    private _textAlign: unknown = 'start';
    private _globalAlpha = 1;

    get fillStyle(): unknown {
        return this._fillStyle;
    }

    set fillStyle(value: unknown) {
        this._fillStyle = value;
        this.record('set:fillStyle', value);
    }

    get strokeStyle(): unknown {
        return this._strokeStyle;
    }

    set strokeStyle(value: unknown) {
        this._strokeStyle = value;
        this.record('set:strokeStyle', value);
    }

    get lineWidth(): number {
        return this._lineWidth;
    }

    set lineWidth(value: number) {
        this._lineWidth = value;
        this.record('set:lineWidth', value);
    }

    get font(): string {
        return this._font;
    }

    set font(value: string) {
        this._font = value;
        this.record('set:font', value);
    }

    get textAlign(): unknown {
        return this._textAlign;
    }

    set textAlign(value: unknown) {
        this._textAlign = value;
        this.record('set:textAlign', value);
    }

    get globalAlpha(): number {
        return this._globalAlpha;
    }

    set globalAlpha(value: number) {
        this._globalAlpha = value;
        this.record('set:globalAlpha', value);
    }

    private record(name: string, ...args: unknown[]): void {
        this.calls.push([name, ...args.map(serializeValue)]);
    }

    clearRect(x: number, y: number, w: number, h: number): void {
        this.record('clearRect', x, y, w, h);
    }

    setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
        this.record('setTransform', a, b, c, d, e, f);
    }

    fillRect(x: number, y: number, w: number, h: number): void {
        this.record('fillRect', x, y, w, h);
    }

    save(): void {
        this.record('save');
    }

    restore(): void {
        this.record('restore');
    }

    beginPath(): void {
        this.record('beginPath');
    }

    rect(x: number, y: number, w: number, h: number): void {
        this.record('rect', x, y, w, h);
    }

    clip(): void {
        this.record('clip');
    }

    moveTo(x: number, y: number): void {
        this.record('moveTo', x, y);
    }

    lineTo(x: number, y: number): void {
        this.record('lineTo', x, y);
    }

    closePath(): void {
        this.record('closePath');
    }

    fill(path?: unknown): void {
        this.record('fill', ...(path === undefined ? [] : [path]));
    }

    stroke(path?: unknown): void {
        this.record('stroke', ...(path === undefined ? [] : [path]));
    }

    arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void {
        this.record('arc', x, y, radius, startAngle, endAngle);
    }

    translate(x: number, y: number): void {
        this.record('translate', x, y);
    }

    rotate(angle: number): void {
        this.record('rotate', angle);
    }

    fillText(text: string, x: number, y: number): void {
        this.record('fillText', text, x, y);
    }

    setLineDash(segments: number[]): void {
        this.record('setLineDash', segments);
    }
}

/** Install the Path2D stub used by the wind-barb renderer. */
export const installPath2D = (): void => {
    (globalThis as unknown as { Path2D: unknown }).Path2D = RecordingPath2D;
};

export const snapshotCalls = (context: RecordingContext2D): string =>
    JSON.stringify(context.calls, null, 2);
