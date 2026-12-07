export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

/** Parses a computed-style colour (`rgb(r, g, b)` or `rgba(r, g, b, a)`); null when fully transparent. */
export function parseCssColor(css: string): RGB | null {
  const m = css.match(/[\d.]+/g);
  if (!m || m.length < 3) return null;
  if (m.length >= 4 && parseFloat(m[3]) === 0) return null;
  return [Math.round(+m[0]), Math.round(+m[1]), Math.round(+m[2])];
}

function relativeLuminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Black or white, whichever reads better on the colour. Never below 4.58:1. */
export function onColor(rgb: RGB): '#000000' | '#ffffff' {
  return relativeLuminance(rgb) > 0.179 ? '#000000' : '#ffffff';
}
