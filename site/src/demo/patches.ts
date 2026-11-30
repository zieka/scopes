export interface Patch {
  n: number;
  name: string;
  hex: string;
}

// NOTE: the page's whole palette. Every colour used outside the dock is one of these, the wedge, ink or paper.
export const PATCHES: Patch[] = [
  { n: 1, name: 'Vermilion', hex: '#e2401c' },
  { n: 2, name: 'Orange', hex: '#ef7d1a' },
  { n: 3, name: 'Yellow', hex: '#f2c300' },
  { n: 4, name: 'Lime', hex: '#8fbf2f' },
  { n: 5, name: 'Green', hex: '#1f9d55' },
  { n: 6, name: 'Teal', hex: '#00a08a' },
  { n: 7, name: 'Cyan', hex: '#00a3c4' },
  { n: 8, name: 'Blue', hex: '#2a48c9' },
  { n: 9, name: 'Violet', hex: '#6a3fa0' },
  { n: 10, name: 'Magenta', hex: '#c2338f' },
  { n: 11, name: 'Skin, light', hex: '#d9a384' },
  { n: 12, name: 'Skin, dark', hex: '#8a5a44' },
];

// Eleven gray steps, 0 to 100, as 10% steps of sRGB value.
export const WEDGE = Array.from({ length: 11 }, (_, i) => {
  const h = Math.round((i / 10) * 255)
    .toString(16)
    .padStart(2, '0');
  return { step: i * 10, hex: `#${h}${h}${h}` };
});
