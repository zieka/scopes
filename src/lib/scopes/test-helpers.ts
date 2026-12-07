import type { ScopeImage } from './image';
import type { VectorscopeBins } from './vectorscope';

export function flat(width: number, height: number, rgb: [number, number, number]): ScopeImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return { data, width, height };
}

export function binsAt(points: Array<[px: number, py: number, count: number]>): VectorscopeBins {
  const size = 256;
  const bins = new Uint32Array(size * size);
  let max = 0;
  for (const [px, py, count] of points) {
    bins[py * size + px] = count;
    if (count > max) max = count;
  }
  return { bins, max, size };
}
