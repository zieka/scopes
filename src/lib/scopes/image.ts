/** Pixel buffer the scopes read: RGBA, row-major. Structural, so a DOM ImageData fits and Node code can build one. */
export interface ScopeImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export const ANALYSIS_MAX_WIDTH = 480;

/** Size a source is analyzed at: same shape, never enlarged. One rule, so files and live frames match. */
export function analysisSize(sourceWidth: number, sourceHeight: number): [number, number] {
  const scale = Math.min(1, ANALYSIS_MAX_WIDTH / sourceWidth);
  return [Math.max(1, Math.round(sourceWidth * scale)), Math.max(1, Math.round(sourceHeight * scale))];
}

/** BT.709 luma as an integer level, 0-255. */
export function luma709(r: number, g: number, b: number): number {
  // NOTE: round, don't truncate. White sums to 254.99999999999997 in floats.
  return Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
}
